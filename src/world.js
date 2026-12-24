// The streamed city: tiles in, draw calls out.
import { gl, caps, program, texture, target, bindTarget, buffer, vao, indexBuffer, depthState, genMips, upload } from './gl.js';
import { boxIn, planes, clamp } from './math.js';
import { T, Terrain, gunzip } from './tile.js';
import { segd } from './mesher.js';
import * as S from './cityglsl.js';
import { Trees } from './trees.js';

const CX = i => { const a = i >> 2, b = i & 3; return [(a & 3) * 2 + (b & 1), (a >> 2) * 2 + (b >> 1)]; }; // chunk index -> 64 m column, row
const CABLE_VS = `layout(location=0) in vec4 a0;layout(location=1) in vec3 a1;
#include <frame>
uniform mat4 uVP;out vec3 vP;out float vA;void main(){int k=gl_VertexID;float t=float(k>>1)/12.,s=float(k&1)*2.-1.;int id=gl_InstanceID%4;float o=float(id)*.28-.42;vec3 p=mix(a0.xyz,a1,t);vec3 d=normalize(a1-a0.xyz);p+=vec3(-d.z,0.,d.x)*o;p.y-=(4.*t*(1.-t))*(.35+.25*float(id)+.3*fract(a0.x*.37+float(id)*.31));p.x+=sin(TIME*1.7+a0.z)*.03*wind.z*4.*t*(1.-t);
 vec3 r=toRel(p);float D=length(r);float w=max(.013,D*jit.w*res.w*1.1);vA=min(1.,.026/w);vec3 v=r/D;vec3 u=normalize(cross(d,v));vP=r+u*s*w;gl_Position=uVP*vec4(vP,1.);}`;
const CABLE_FS = `in vec3 vP;in float vA;
#include <frame>
#include <util>
#include <gout>
void main(){if(vA<ign(gl_FragCoord.xy+5.3*mod(jit.z,16.)))discard;gOut(vec3(.012),1.,vec3(0,1,0),.6,0.,0.,0.,0.);}`;

export class World {
  constructor(base, sky) {
    this.base = base; this.sky = sky; this.tiles = new Map(); this.want = []; this.busy = 0; this.trees = new Trees(); this.N = 3; this.R_WALL = 1150; this.R_FAR = 4300; this.R_DET = 260; this.R_SMALL = 120; this.stats = {};
    this.pW = program('wall', S.WALL_VS, S.WALL_FS); this.pR = program('roof', S.ROOF_VS, S.ROOF_FS); this.pB = program('box', S.PART_VS, S.PART_FS); this.pC = program('cyl', S.PART_VS, S.PART_FS, { CYL: 1 }); this.pM = program('mesh', S.MESH_VS, S.MESH_FS); this.pG = program('ground', S.GROUND_VS, S.GROUND_FS); this.pK = program('cable', CABLE_VS, CABLE_FS);
    this.dW = program('wallD', S.WALL_VS, S.DEPTH_FS); this.dR = program('roofD', S.ROOF_VS, S.DEPTH_FS); this.dB = program('boxD', S.PART_VS, S.DEPTH_FS); this.dC = program('cylD', S.PART_VS, S.DEPTH_FS, { CYL: 1 }); this.dM = program('meshD', S.MESH_VS, S.DEPTH_FS);
    this.sS = program('splat', S.SPLAT_VS, S.SPLAT_FS); this.sA = program('area', S.AREA_VS, S.AREA_FS); this.sC = program('carpet', S.CARPET_VS, S.CARPET_FS);
  }
  async init(progress) {
    const [tb, ix] = await Promise.all([fetch(this.base + 'terrain.bin').then(gunzip), fetch(this.base + 'index.json').then(r => r.json())]);
    const hd = new Float32Array(tb, 0, 8), h = new Float32Array(hd[0] * hd[1]), q = new Uint16Array(tb, 32); for (let i = 0; i < h.length; i++) h[i] = q[i] * .01 + hd[5]; this.ter = new Terrain({ w: hd[0], hN: hd[1], gx0: hd[2], gz0: hd[3], S: hd[4], h }); this.hTex = texture({ w: hd[0], h: hd[1], fmt: 'r32f', filter: 'nearest', data: h }); this.uH = [hd[2], hd[3], hd[4], 0];
    this.index = new Map(ix.map(a => [a[0] + '_' + a[1], a[2]])); this.trees.init();
    const abs = new URL(this.base, location.href).href, tr = this.ter; this.workers = [...Array(this.N)].map(() => { const w = new Worker('worker.js'); w.postMessage({ cmd: 'init', base: abs, ter: { w: tr.w, hN: tr.hN, gx0: tr.gx0, gz0: tr.gz0, S: tr.S, h: tr.h } }); w.onmessage = e => this.recv(e.data); w.onerror = e => console.error('worker', e.message); return w; });
    // ground: rings that grow with distance, so there are no seams
    const A = 192, rs = [0]; for (let r = 1.5; r < 26000; r = r * 1.085 + .4) rs.push(r); const v = new Float32Array(rs.length * A * 2), I = []; rs.forEach((r, i) => { for (let a = 0; a < A; a++) { v[(i * A + a) * 2] = r; v[(i * A + a) * 2 + 1] = a / A * 6.2831853; } }); for (let i = 0; i < rs.length - 1; i++) for (let a = 0; a < A; a++) { const b = (a + 1) % A, p = i * A + a, q = i * A + b, s = p + A, t = q + A; I.push(p, t, s, p, q, t); }
    this.gv = vao([[buffer(v), [[0, 2, 'FLOAT', 0, 8, 0]]]], indexBuffer(new Uint32Array(I))); this.gn = I.length;
    // splat clipmap
    this.CS = caps.soft ? 768 : 1536; this.lv = [38, 150, 620, 3600].map((h, i) => ({ h, c: [1e9, 1e9], dirty: true, ok: 0, i })); const mk = () => texture({ w: this.CS, d: 4, fmt: 'rgba8', mips: true, aniso: 8 }); this.ct = [mk(), mk(), mk()]; this.cr = this.lv.map((_, i) => target(this.ct, null, i));
    this.unit(); this.uLv = new Float32Array(16);
  }
  unit() {
    const V = [], I = []; const f = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]; for (const n of f) { const u = Math.abs(n[1]) > .5 ? [1, 0, 0] : [n[2], 0, -n[0]], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], o = V.length / 8; for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) V.push(n[0] / 2 + u[0] * a + w[0] * b, n[1] / 2 + u[1] * a + w[1] * b, n[2] / 2 + u[2] * a + w[2] * b, ...n, a + .5, b + .5); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    this.box = { v: buffer(new Float32Array(V)), i: indexBuffer(new Uint16Array(I)), n: I.length };
    const C = [], J = [], N = 14; for (let i = 0; i <= N; i++) { const a = i / N * 6.2831853, c = Math.cos(a), s = Math.sin(a); C.push(c / 2, -.5, s / 2, c, 0, s, i / N, 0, c / 2, .5, s / 2, c, 0, s, i / N, 1); } for (let i = 0; i < N; i++) { const o = i * 2; J.push(o, o + 1, o + 3, o, o + 3, o + 2); } const q = C.length / 8; C.push(0, .5, 0, 0, 1, 0, .5, .5); for (let i = 0; i <= N; i++) { const a = i / N * 6.2831853; C.push(Math.cos(a) / 2, .5, Math.sin(a) / 2, 0, 1, 0, .5 + Math.cos(a) / 2, .5 + Math.sin(a) / 2); } for (let i = 0; i < N; i++) J.push(q, q + 2 + i, q + 1 + i);
    this.cyl = { v: buffer(new Float32Array(C)), i: indexBuffer(new Uint16Array(J)), n: J.length };
  }
  partVAO(u, inst) { return vao([[u.v, [[0, 3, 'FLOAT', 0, 32, 0], [1, 3, 'FLOAT', 0, 32, 12], [2, 2, 'FLOAT', 0, 32, 24]]], [inst, [[4, 4, 'FLOAT', 0, 36, 0, 1], [5, 4, 'FLOAT', 0, 36, 16, 1], [6, 4, 'UNSIGNED_BYTE', 1, 36, 32, 1]]]], u.i); }
  meshVAO(v, i) { return vao([[buffer(v), [[0, 3, 'FLOAT', 0, 28, 0], [1, 3, 'BYTE', 1, 28, 12], [7, 1, 'UNSIGNED_BYTE', 0, 28, 15, 0, 1], [2, 2, 'FLOAT', 0, 28, 16], [3, 4, 'UNSIGNED_BYTE', 1, 28, 24]]]], indexBuffer(i)); }
  recv(m) {
    if (m.cmd === 'error') { console.error('tile', m.key, m.what, m.msg); this.busy--; const t = this.tiles.get(m.key); if (t) t.state = 'bad'; return; }
    const d = m.t, t = this.tiles.get(d.key); this.busy--; if (!t || t.dead) return;
    if (m.cmd === 'tile') {
      Object.assign(t, { wo: d.wo, top: d.top, bot: d.bot, to: d.to, roads: d.roads, solid: d.solid, shops: d.shops, pts: d.pts, nb: d.nb, y0: Math.min(...d.bot, this.ter.at(t.cx, t.cz) - 30), y1: Math.max(...d.top, this.ter.at(t.cx, t.cz) + 35) });
      const wa = o => [[0, 4, 'FLOAT', 0, 32, o, 1], [1, 2, 'FLOAT', 0, 32, 16 + o, 1], [2, 4, 'UNSIGNED_BYTE', 0, 32, 24 + o, 1, 1], [3, 4, 'UNSIGNED_BYTE', 1, 32, 28 + o, 1]]; t.wb = buffer(d.walls); t.wv = vao([[t.wb, wa(0)]]); t.wa = wa; t.nw = d.walls.length / 8; t.fv = vao([[buffer(d.far), wa(0)]]); t.nf = d.far.length / 8;
      const rb = buffer(d.roof), ra = [[0, 3, 'FLOAT', 0, 16, 0], [1, 4, 'UNSIGNED_BYTE', 1, 16, 12]]; t.rv = vao([[rb, ra]], indexBuffer(d.ri)); t.nr = d.ri.length; t.rfv = vao([[rb, ra]], indexBuffer(d.rfi)); t.nrf = d.rfi.length;
      t.sv = vao([[buffer(d.splat), [[0, 4, 'FLOAT', 0, 40, 0, 1], [1, 4, 'FLOAT', 0, 40, 16, 1], [2, 4, 'UNSIGNED_BYTE', 0, 40, 32, 1, 1], [3, 1, 'FLOAT', 0, 40, 36, 1]]]]); t.ns = d.splat.length / 10; t.spl = { f: d.splat instanceof Float32Array ? d.splat : new Float32Array(d.splat.buffer || d.splat), u: new Uint8Array(d.splat.buffer || d.splat) }; t.av = vao([[buffer(d.av), [[0, 3, 'FLOAT', 0, 12, 0]]]], indexBuffer(d.ai)); t.na = d.ai.length; t.tb = buffer(d.tr); t.trd = d.tr;
      t.state = 'ok'; this.index2(t); this.touch(t); this.onTile && this.onTile(t);
    } else {
      const D = t.det = { bo: d.bo, so: d.so, co: d.co, lamps: d.lamps, bb: buffer(d.big), sb: buffer(d.small), cb: buffer(d.cyl) }; D.bv = this.partVAO(this.box, D.bb); D.sv = this.partVAO(this.box, D.sb); D.cv = this.partVAO(this.cyl, D.cb); D.mv = this.meshVAO(d.sv, d.si); D.nm = d.si.length; D.dv = this.meshVAO(d.dv, d.di); D.nd = d.di.length; D.nk = d.cables.length / 6 * 4; if (D.nk) { const r = new Float32Array(D.nk * 7); for (let i = 0; i < D.nk; i++) { const o = (i >> 2) * 6; r.set([d.cables[o], d.cables[o + 1], d.cables[o + 2], 1, d.cables[o + 3], d.cables[o + 4], d.cables[o + 5]], i * 7); } D.kv = vao([[buffer(r), [[0, 4, 'FLOAT', 0, 28, 0, 1], [1, 3, 'FLOAT', 0, 28, 16, 1]]]]); }
      this.onDetail && this.onDetail(t);
    }
  }
  touch(t) { for (const l of this.lv) if (Math.abs(t.cx - l.c[0]) < l.h + 300 && Math.abs(t.cz - l.c[1]) < l.h + 300) l.dirty = true; }
  // collision and road lookup grids, 16 m cells
  index2(t) {
    const G = t.sg = new Map(), K = (a, b) => a * 100003 + b, C = 16; t.solid.forEach((p, i) => { for (let k = 0, n = p.length; k < n; k += 2) { const j = (k + 2) % n, x0 = Math.min(p[k], p[j]) - 1, x1 = Math.max(p[k], p[j]) + 1, z0 = Math.min(p[k + 1], p[j + 1]) - 1, z1 = Math.max(p[k + 1], p[j + 1]) + 1; for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const q = K(a, b); let g = G.get(q); if (!g) G.set(q, g = []); g.push(p[k], p[k + 1], p[j], p[j + 1]); } } });
    const Q = t.rg = new Map(); t.roads.forEach(r => { for (let k = 2; k < r.p.length; k += 2) { const e = r.w / 2 + 4, x0 = Math.min(r.p[k], r.p[k - 2]) - e, x1 = Math.max(r.p[k], r.p[k - 2]) + e, z0 = Math.min(r.p[k + 1], r.p[k - 1]) - e, z1 = Math.max(r.p[k + 1], r.p[k - 1]) + e; for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const q = K(a, b); let g = Q.get(q); if (!g) Q.set(q, g = []); g.push([r, k]); } } });
  }
  near9(x, z, f) { const a = Math.floor(x / T), b = Math.floor(z / T); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const t = this.tiles.get((a + i) + '_' + (b + j)); if (t && t.state === 'ok') f(t); } }
  // Height of the drivable surface at x,z for something currently at height y. info gets what it stands on.
  ground(x, z, y, info) {
    const g = this.ter.at(x, z); let best = g, road = null, bd = 1e9, walk = false; const q = Math.floor(x / 16) * 100003 + Math.floor(z / 16);
    this.near9(x, z, t => { const L = t.rg.get(q); if (!L) return; for (const [r, k] of L) { const p = r.p, d = segd(x, z, p[k - 2], p[k - 1], p[k], p[k + 1]); if (r.h) { if (d < r.w / 2 + .3) { const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], s = clamp(((x - p[k - 2]) * dx + (z - p[k - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), h = g + r.h[k / 2 - 1] + (r.h[k / 2] - r.h[k / 2 - 1]) * s + .02; if (h < y + 1.6 && h > best) { best = h; road = r; bd = d; walk = false; } } } else if (best <= g + .2) { const e = d - r.w / 2; if (e < bd) { bd = e; road = e < 0 ? r : road; walk = e >= 0 && e < r.fp; } } } });
    if (best <= g && walk) best = g + .16; if (info) { info.road = road; info.walk = walk; info.edge = bd; info.deck = best > g + .3; } return best;
  }
  // Push a circle out of building walls. Returns [x, z, hit normal x, z] or null.
  collide(x, z, r) {
    let hx = 0, hz = 0, any = false; const q = Math.floor(x / 16) * 100003 + Math.floor(z / 16); const ox = x, oz = z;
    for (let it = 0; it < 3; it++) { let moved = false; this.near9(ox, oz, t => { const g = t.sg.get(q); if (!g) return; for (let i = 0; i < g.length; i += 4) { const ax = g[i], az = g[i + 1], dx = g[i + 2] - ax, dz = g[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-4) continue; const s = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), px = ax + dx * s, pz = az + dz * s, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez), l = Math.sqrt(l2), side = (ex * dz - ez * dx) / l; if (d < r && side > -r * .8) { let nx = ex / (d || 1), nz = ez / (d || 1), k = r - d; if (side < 0) { nx = dz / l; nz = -dx / l; k = r - side; } x += nx * k; z += nz * k; hx = nx; hz = nz; any = moved = true; } } }); if (!moved) break; }
    return any ? [x, z, hx, hz] : null;
  }
  stream(x, z, dirx = 0, dirz = 0) {
    const R = this.R_FAR, tx = Math.floor(x / T), tz = Math.floor(z / T), n = Math.ceil(R / T); this.px = x; this.pz = z;
    if (this.lx !== tx || this.lz !== tz) { this.lx = tx; this.lz = tz; this.want = []; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const k = (tx + a) + '_' + (tz + b); if (this.index.has(k) && !this.tiles.has(k)) { const cx = (tx + a + .5) * T, cz = (tz + b + .5) * T, d = Math.hypot(cx - x, cz - z); if (d < R) this.want.push([d, k, tx + a, tz + b, cx, cz]); } } this.want.sort((a, b) => b[0] - a[0]); for (const [k, t] of this.tiles) if (Math.hypot(t.cx - x, t.cz - z) > R + 900) this.free(k, t); }
    while (this.busy < this.N * 2 && this.want.length) { const [, k, a, b, cx, cz] = this.want.pop(); const t = { key: k, tx: a, tz: b, cx, cz, state: 'load', w: Math.abs(a * 7 + b * 13) % this.N }; this.tiles.set(k, t); this.busy++; this.workers[t.w].postMessage({ cmd: 'tile', key: k, tx: a, tz: b }); }
    for (const t of this.tiles.values()) { if (t.state !== 'ok') continue; const dx = Math.max(Math.abs(x - t.cx) - T / 2, 0), dz = Math.max(Math.abs(z - t.cz) - T / 2, 0), d = Math.hypot(dx, dz); if (!t.asked && d < this.R_DET + 60 && this.busy < this.N * 2 + 2) { t.asked = true; this.busy++; this.workers[t.w].postMessage({ cmd: 'detail', key: t.key }); } else if (t.det && d > this.R_DET + 420) { this.freeDet(t); t.asked = false; } }
  }
  freeDet(t) { const D = t.det; if (!D) return; for (const b of [D.bb, D.sb, D.cb]) gl.deleteBuffer(b); for (const v of [D.bv, D.sv, D.cv, D.mv, D.dv, D.kv]) v && gl.deleteVertexArray(v); t.det = null; }
  free(k, t) { t.dead = true; this.tiles.delete(k); this.workers[t.w].postMessage({ cmd: 'drop', key: k }); if (t.state !== 'ok') return; this.onFree && this.onFree(t); this.freeDet(t); gl.deleteBuffer(t.wb); gl.deleteBuffer(t.tb); for (const v of [t.wv, t.fv, t.rv, t.rfv, t.sv, t.av]) gl.deleteVertexArray(v); }
  ready(x, z, r = 300) { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = Math.floor((x + a * r) / T) + '_' + Math.floor((z + b * r) / T); if (this.index.has(k)) { const t = this.tiles.get(k); if (!t || t.state === 'load' || t.state === 'ok' && !t.det) return false; } } return true; }
  // Repaint at most one level of the road map per frame.
  clip(x, z, all) {
    for (const l of this.lv) {
      const st = l.h * .16; const mv = Math.hypot(x - l.c[0], z - l.c[1]) > st; if (!mv && !l.dirty) continue; const px = 2 * l.h / this.CS; l.c = [Math.round(x / px / 8) * px * 8, Math.round(z / px / 8) * px * 8]; l.dirty = false; l.ok = 1;
      bindTarget(this.cr[l.i]); depthState(null, false); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.blendEquation(gl.MAX); for (let i = 0; i < 3; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
      const L = [...this.tiles.values()].filter(t => t.state === 'ok' && Math.abs(t.cx - l.c[0]) < l.h + T / 2 + 30 && Math.abs(t.cz - l.c[1]) < l.h + T / 2 + 30), u = [l.c[0], l.c[1], l.h, px];
      this.sA.use().tex('tNoise', this.sky.noise).f('uC', ...u); for (const t of L) if (t.na) { gl.bindVertexArray(t.av); gl.drawElements(gl.TRIANGLES, t.na, gl.UNSIGNED_INT, 0); }
      if (l.i >= 2) { this.sC.use().f('uC', ...u); for (const t of L) { gl.bindVertexArray(t.rv); gl.drawElements(gl.TRIANGLES, t.nr, gl.UNSIGNED_INT, 0); } }
      this.sS.use().tex('tNoise', this.sky.noise).f('uC', ...u).f('uMinW', px * .55); for (const t of L) if (t.ns) { gl.bindVertexArray(t.sv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, t.ns); }
      gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); this.ct.forEach(genMips); if (!all) break;
    }
  }
  common(p, sky) { p.tex('tPA', this.pa).tex('tPN', this.pn).tex('tNoise', sky.noise).tex('tSign', this.sign).tex('tHoard', this.hoard); return p; }
  // runs of visible chunks -> callback(first, count)
  runs(off, n, vis, f, mul = 1) { let s = -1; for (let i = 0; i <= n; i++) { const v = i < n && vis(i) && off[(i + 1) * mul] > off[i * mul]; if (v && s < 0) s = i; if (!v && s >= 0) { f(off[s * mul], off[i * mul] - off[s * mul]); s = -1; } } }
  draw(cam, fr, VP, depth, rad, ctr) {
    const sky = this.sky, [cx, cy, cz] = cam, P = fr; const C = ctr || cam, DR = depth ? rad * 1.5 : 1e9; let nt = 0, dc = 0; const w = (depth ? this.dW : this.pW).use().m4('uVP', VP), L = [];
    for (const t of this.tiles.values()) { if (t.state !== 'ok') continue; const dx = Math.max(Math.abs(C[0] - t.cx) - T / 2, 0), dz = Math.max(Math.abs(C[2] - t.cz) - T / 2, 0), d = Math.hypot(dx, dz); if (d > DR || !boxIn(P, t.cx - T / 2 - 12 - cx, t.y0 - cy, t.cz - T / 2 - 12 - cz, t.cx + T / 2 + 12 - cx, t.y1 - cy, t.cz + T / 2 + 12 - cz)) continue; t.d = Math.hypot(Math.max(Math.abs(cx - t.cx) - T / 2, 0), Math.max(Math.abs(cz - t.cz) - T / 2, 0)); L.push(t); } L.sort((a, b) => a.d - b.d);
    const visQ = (t, i, m = 10) => { const x = t.tx * T + (i & 3) * 128, z = t.tz * T + (i >> 2) * 128; if (depth && Math.hypot(Math.max(Math.abs(x + 64 - C[0]) - 64, 0), Math.max(Math.abs(z + 64 - C[2]) - 64, 0)) > DR) return false; return boxIn(P, x - m - cx, t.bot[i] - 3 - cy, z - m - cz, x + 128 + m - cx, t.top[i] + 2 - cy, z + 128 + m - cz); };
    const vis = (t, i, r, m = 4, up = 24) => { const [a, b] = CX(i), x = t.tx * T + a * 64, z = t.tz * T + b * 64, d = Math.hypot(Math.max(Math.abs(x + 32 - cx) - 32, 0), Math.max(Math.abs(z + 32 - cz) - 32, 0)); if (d > r) return false; if (depth && Math.hypot(Math.max(Math.abs(x + 32 - C[0]) - 32, 0), Math.max(Math.abs(z + 32 - C[2]) - 32, 0)) > DR) return false; return boxIn(P, x - m - cx, t.y0 - 3 - cy, z - m - cz, x + 64 + m - cx, Math.max(t.top[i >> 2], t.y0 + up) + 4 - cy, z + 64 + m - cz); };
    if (!depth) this.common(w, sky);
    for (const t of L) { if (t.d < this.R_WALL) { gl.bindVertexArray(t.wv); gl.bindBuffer(gl.ARRAY_BUFFER, t.wb); if (!depth) w.f('uFar', 0); this.runs(t.wo, 16, i => visQ(t, i), (o, n) => { for (const [l, s, ty, no, st, of, , it] of t.wa(o * 32)) it ? gl.vertexAttribIPointer(l, s, gl[ty], st, of) : gl.vertexAttribPointer(l, s, gl[ty], !!no, st, of); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); dc++; nt += n * 2; }); } else if (t.nf && (!depth || rad > 600)) { gl.bindVertexArray(t.fv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, t.nf); dc++; nt += t.nf * 2; } }
    const r = (depth ? this.dR : this.pR).use().m4('uVP', VP); if (!depth) this.common(r, sky); for (const t of L) { const n = t.d < this.R_WALL; if (n ? !t.nr : !t.nrf) continue; gl.bindVertexArray(n ? t.rv : t.rfv); gl.drawElements(gl.TRIANGLES, n ? t.nr : t.nrf, gl.UNSIGNED_INT, 0); dc++; nt += (n ? t.nr : t.nrf) / 3; }
    const parts = (pr, key, okey, u, rr) => { const p = pr.use().m4('uVP', VP); if (!depth) this.common(p, sky); for (const t of L) { const D = t.det; if (!D || t.d > rr) continue; gl.bindVertexArray(D[key[0]]); gl.bindBuffer(gl.ARRAY_BUFFER, D[key[1]]); this.runs(D[okey], 64, i => vis(t, i, rr), (o, n) => { const b = o * 36; gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 36, b); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 36, b + 16); gl.vertexAttribPointer(6, 4, gl.UNSIGNED_BYTE, true, 36, b + 32); gl.drawElementsInstanced(gl.TRIANGLES, u.n, gl.UNSIGNED_SHORT, 0, n); dc++; nt += n * u.n / 3; }); } };
    if (!depth || rad < 300) { parts(depth ? this.dB : this.pB, ['bv', 'bb'], 'bo', this.box, this.R_DET + 60); if (!depth || rad < 80) parts(depth ? this.dB : this.pB, ['sv', 'sb'], 'so', this.box, this.R_SMALL); parts(depth ? this.dC : this.pC, ['cv', 'cb'], 'co', this.cyl, this.R_DET); }
    const m = (depth ? this.dM : this.pM).use().m4('uVP', VP); if (!depth) this.common(m, sky); for (const t of L) if (t.det) { if (t.det.nm && !depth) { gl.bindVertexArray(t.det.mv); gl.drawElements(gl.TRIANGLES, t.det.nm, gl.UNSIGNED_INT, 0); } if (t.det.nd) { gl.bindVertexArray(t.det.dv); gl.drawElements(gl.TRIANGLES, t.det.nd, gl.UNSIGNED_INT, 0); } }
    // trees
    const TT = this.trees, R0 = 60, R1 = 190, R2 = 1500; gl.disable(gl.CULL_FACE);
    if (!depth || rad < 300) { const p = (depth ? TT.pd : TT.p).use().m4('uVP', VP).tex('tLeaf', TT.leaf); for (const lod of depth ? [1] : [0, 1]) { const a = depth ? 0 : lod ? R0 : 0, b = depth ? (rad < 80 ? R1 : 1e4) : lod ? R1 : R0; p.f('uCut', a, b); for (let s = 0; s < 6; s++) { const mm = TT.m[s][lod]; p.i('uSp', s); gl.bindVertexArray(mm.vao); for (const t of L) { if (t.d > b) continue; for (let i = 0; i < 64; i++) { const o = t.to[i * 6 + s], n = t.to[i * 6 + s + 1] - o; if (!n || !vis(t, i, b, 14, 34)) continue; TT.point(t.tb, o); gl.drawElementsInstanced(gl.TRIANGLES, mm.n, gl.UNSIGNED_INT, 0, n); dc++; nt += n * mm.n / 3; } } } } }
    if (!depth) { const p = TT.pb.use().m4('uVP', VP).tex('tI0', TT.i0).tex('tI1', TT.i1).f('uCut', R1, R2); gl.bindVertexArray(TT.bv); for (const t of L) { if (t.d > R2) continue; this.runs(t.to, 64, i => vis(t, i, R2, 14, 34), (o, n) => { TT.point(t.tb, o); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); dc++; nt += n * 2; }, 6); }
      this.pK.use().m4('uVP', VP); for (const t of L) if (t.det && t.det.nk && t.d < 200) { gl.bindVertexArray(t.det.kv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 26, t.det.nk); } }
    gl.enable(gl.CULL_FACE);
    if (!depth) { const g = this.pG.use().m4('uVP', VP).tex('tHgt', this.hTex).f('uHgt', ...this.uH).tex('tC0', this.ct[0]).tex('tC1', this.ct[1]).tex('tC2', this.ct[2]); this.common(g, sky); this.lv.forEach((l, i) => this.uLv.set([l.c[0] - cx, l.c[1] - cz, l.h, l.ok], i * 4)); g.v4('uLv', this.uLv); gl.bindVertexArray(this.gv); gl.drawElements(gl.TRIANGLES, this.gn, gl.UNSIGNED_INT, 0); this.stats = { tris: nt + this.gn / 3 | 0, calls: dc }; }
  }
  lamps(x, z, r, out) { for (const t of this.tiles.values()) if (t.det && Math.abs(t.cx - x) < T / 2 + r && Math.abs(t.cz - z) < T / 2 + r) { const L = t.det.lamps; for (let i = 0; i < L.length; i += 4) { const d = Math.hypot(L[i] - x, L[i + 2] - z); if (d < r) out.push({ d, p: [L[i], L[i + 1], L[i + 2]], big: L[i + 3] }); } } return out; }
}
