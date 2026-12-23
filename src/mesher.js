// Turns a decoded tile into GPU buffers. Runs in a worker.
import { T, earcut } from './tile.js';
import { uh, uf, BAY, kind, opening, PAL, BM } from './layout.js';
import { rng, clamp } from './math.js';

export const RW = c => c <= 9; // carriageway classes
class Buf { constructor(n) { this.f = new Float32Array(n); this.u = new Uint8Array(this.f.buffer); this.n = 0; } need(k) { if (this.n + k > this.f.length) { const f = new Float32Array(this.f.length * 2 + k); f.set(this.f); this.f = f; this.u = new Uint8Array(f.buffer); } } done() { return this.f.slice(0, this.n); } }
const area = p => { let a = 0; const n = p.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return a / 2; };
export const inside = (p, x, z) => { let c = false; const n = p.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const zi = p[i * 2 + 1], zj = p[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (p[j * 2] - p[i * 2]) * (z - zi) / (zj - zi) + p[i * 2]) c = !c; } return c; };

export function prep(t, ter) { // per-building facts used by every level of detail
  const G = new Map(), C = 16, key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C); t.grid = G; t.gkey = key;
  for (const b of t.B) {
    const p = b.p, n = p.length >> 1; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, sx = 0, sz = 0; for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); sx += x; sz += z; }
    b.bb = [x0, z0, x1, z1]; b.cx = sx / n; b.cz = sz / n; b.a = area(p); b.sd = uh(Math.round(b.cx * 10), Math.round(b.cz * 10)); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const y = ter.at(p[i * 2], p[i * 2 + 1]); lo = Math.min(lo, y); hi = Math.max(hi, y); } b.lo = lo; b.y = Math.min(lo + .9, hi) + .12; if (hi - lo < .5) b.y = hi + .15;
    const per = b.st === 4 || b.st === 15 ? 3.9 : b.st === 2 ? 3.02 : b.st === 5 ? 5 : b.st === 3 ? 3.3 : b.st === 6 || b.st === 12 || (b.st >= 7 && b.st <= 9) ? 3.7 : 3.05; b.par = b.st === 5 || b.st === 11 || b.st === 16 || b.st === 14 ? 0 : b.st === 10 ? 0 : b.st === 4 ? 1.2 : .95; b.h = Math.max(b.h, b.st === 11 ? 2.3 : 2.9);
    b.fl = clamp(b.fl && b.fl < 60 && b.fl * 2.4 < b.h && b.h / b.fl < 5.5 ? b.fl : Math.max(1, Math.round((b.h - b.par * .4) / per)), 1, 60);
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) { const k = gx * 100003 + gz; let a = G.get(k); if (!a) G.set(k, a = []); a.push(b); }
    const pal = PAL[b.st] || PAL[0]; b.col = pal[b.sd % pal.length]; const j = ((b.sd >>> 8) & 31) - 16; b.col = b.col.map(v => clamp(v + j * .7, 0, 255) | 0);
  }
}
export const hit = (t, x, z, not) => { const a = t.grid.get(t.gkey(x, z)); if (a) for (const b of a) if (b !== not && x >= b.bb[0] && x <= b.bb[2] && z >= b.bb[1] && z <= b.bb[3] && inside(b.p, x, z)) return b; return null; };

// Walls as 32-byte instances: x0 z0 x1 z1 | floor height, wall height | style seed flags floors | r g b shop
export function walls(t) {
  const W = new Buf(t.B.length * 60), FW = new Buf(4096); t.wl = []; let nf = 0;
  const put = (B, x0, z0, x1, z1, y, h, st, sd, fg, fl, c, sh) => { B.need(8); const o = B.n; B.f[o] = x0; B.f[o + 1] = z0; B.f[o + 2] = x1; B.f[o + 3] = z1; B.f[o + 4] = y; B.f[o + 5] = h; const q = (o + 6) * 4; B.u[q] = st; B.u[q + 1] = sd; B.u[q + 2] = fg; B.u[q + 3] = fl; B.u[q + 4] = c[0]; B.u[q + 5] = c[1]; B.u[q + 6] = c[2]; B.u[q + 7] = sh; B.n += 8; };
  for (const b of t.B) {
    if (b.st === 16 || b.st === 14) continue; const p = b.p, n = p.length >> 1, dx = Math.cos(b.dir), dz = Math.sin(b.dir), shop = b.s0 || 0; let best = -1, bs = .6;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1], L = Math.hypot(ex, ez); if (L < .1) continue; const q = (ez * dx - ex * dz) / L; const s = q * (.5 + Math.min(L, 12) / 12); if (q > .6 && s > bs) { bs = s; best = i; } }
    b.front = best;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[j * 2], z1 = p[j * 2 + 1], ex = x1 - x0, ez = z1 - z0, L = Math.hypot(ex, ez); if (L < .05) continue; const nx = ez / L, nz = -ex / L, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const q = nx * dx + nz * dz, front = b.rd < 26 && q > .8 && L > 1.6; let party = false; if (L > 1.2) { const o = hit(t, mx + nx * .55, mz + nz * .55, b); if (o && o.h > b.h * .55) party = true; } else party = true;
      const sd = uh(b.sd, i) & 255, fg = (front ? 1 : 0) | (party ? 2 : 0) | (b.fl > 1 ? 4 : 0) | (b.rc <= 5 && b.rd < 30 ? 8 : 0);
      put(W, x0, z0, x1, z1, b.y, b.h, b.st, sd, fg, b.fl, b.col, shop); t.wl.push({ b, i, x0, z0, x1, z1, L, nx, nz, front, party, sd });
    }
    // far version: the oriented outline, tall or large buildings only
    if (b.h > 9.5 || b.a > 380) { const m = 4; let S = p; if (n > 6) { S = rect(p); } const k = S.length >> 1; for (let i = 0; i < k; i++) { const j = (i + 1) % k; put(FW, S[i * 2], S[i * 2 + 1], S[j * 2], S[j * 2 + 1], b.y, b.h, b.st, uh(b.sd, i) & 255, (b.rc <= 5 ? 8 : 0) | 4, b.fl, b.col, shop); } nf++; }
  }
  return { near: W.done(), far: FW.done() };
}
export function rect(p) { // minimum-area rectangle, wound like the footprint
  const n = p.length >> 1; let best = 1e18, R = null;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; let ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1]; const L = Math.hypot(ex, ez); if (L < 1) continue; ex /= L; ez /= L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const a = p[k * 2] * ex + p[k * 2 + 1] * ez, b = -p[k * 2] * ez + p[k * 2 + 1] * ex; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const A = (a1 - a0) * (b1 - b0); if (A < best) { best = A; const q = (a, b) => [a * ex - b * ez, a * ez + b * ex]; R = [...q(a0, b0), ...q(a1, b0), ...q(a1, b1), ...q(a0, b1)]; } }
  return R ? Float32Array.from(R) : p;
}
// Roofs: x y z | r g b style   (16 bytes)
export function roofs(t) {
  let nv = 0; for (const b of t.B) nv += b.p.length >> 1; const V = new Float32Array(nv * 4), U = new Uint8Array(V.buffer), I = [], FI = []; let o = 0;
  for (const b of t.B) {
    const p = b.p, n = p.length >> 1, y = b.y + b.h - b.par, s = o; const r = (b.sd >>> 13) & 7; let c = b.st === 5 || b.st === 11 ? (r < 2 ? [58, 104, 150] : r < 4 ? [150, 70, 52] : [150, 152, 150]) : b.st === 12 || (b.st === 0 && r === 0) ? [158, 84, 58] : r < 3 ? [150, 144, 134] : r < 5 ? [172, 166, 156] : r === 5 ? [138, 100, 84] : [190, 188, 182];
    for (let i = 0; i < n; i++) { V[o * 4] = p[i * 2]; V[o * 4 + 1] = y; V[o * 4 + 2] = p[i * 2 + 1]; U[o * 16 + 12] = c[0]; U[o * 16 + 13] = c[1]; U[o * 16 + 14] = c[2]; U[o * 16 + 15] = b.st; o++; }
    const e = earcut(p), far = b.h > 9.5 || b.a > 380; for (const k of e) { I.push(k + s); if (far) FI.push(k + s); }
  }
  return { v: V, i: Uint32Array.from(I), nf: FI.length, fi: Uint32Array.from(FI) };
}
// Ground splat: one instance per road segment. x0 z0 x1 z1 | s0 L hw fp | cls flags trim0 trim1 | seed
export function splats(t) {
  const S = new Buf(t.R.length * 40);
  const ord = t.R.filter(r => !r.tun && !(r.h && Math.max(...r.h) > 1.2)).sort((a, b) => b.cls - a.cls);
  for (const r of ord) {
    const p = r.p, n = p.length >> 1; let L = 0; for (let i = 1; i < n; i++) L += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); let s = 0; r.L = L;
    for (let i = 1; i < n; i++) { const x0 = p[i * 2 - 2], z0 = p[i * 2 - 1], x1 = p[i * 2], z1 = p[i * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0); if (l < .02) continue; S.need(10); const o = S.n; S.f.set([x0, z0, x1, z1, s, L, r.w / 2, r.fp], o); const q = (o + 8) * 4; S.u[q] = r.cls; S.u[q + 1] = r.one | (r.con ? 2 : 0) | (r.link ? 4 : 0); S.u[q + 2] = Math.min(255, r.t0 * 4); S.u[q + 3] = Math.min(255, r.t1 * 4); S.f[o + 9] = uf(uh(r.i, t.tx * 91 + t.tz)); S.n += 10; s += l; }
  }
  // areas: x z | class   and footprints for the distant carpet: x z | colour index
  const AV = [], AI = []; for (const a of t.A) { const e = earcut(a.p), s = AV.length / 3; for (let i = 0; i < a.p.length; i += 2) AV.push(a.p[i], a.p[i + 1], a.c); for (const k of e) AI.push(k + s); }
  return { s: S.done(), av: Float32Array.from(AV), ai: Uint32Array.from(AI) };
}

// Everything that sticks out: boxes and cylinders, 36 bytes each: x y z yaw | sx sy sz seed | r g b mat
export class Parts {
  constructor() { this.b = new Buf(9 * 4000); this.c = new Buf(9 * 1000); }
  put(B, x, y, z, yaw, sx, sy, sz, sd, c, m) { B.need(9); const o = B.n; B.f[o] = x; B.f[o + 1] = y; B.f[o + 2] = z; B.f[o + 3] = yaw; B.f[o + 4] = sx; B.f[o + 5] = sy; B.f[o + 6] = sz; B.f[o + 7] = sd; const q = (o + 8) * 4; B.u[q] = c[0]; B.u[q + 1] = c[1]; B.u[q + 2] = c[2]; B.u[q + 3] = m; B.n += 9; }
  box(...a) { this.put(this.b, ...a); } cyl(...a) { this.put(this.c, ...a); }
}
const GREY = [150, 146, 138], WHITE = [226, 224, 216], STEEL = [150, 154, 158], DARK = [40, 42, 46];
export function details(t, ter) {
  const P = new Parts(), lamps = [], R = rng(uh(t.tx + 500, t.tz + 500)), signs = [];
  for (const w of t.wl) {
    const b = w.b; if (w.L < 1.5) continue; const st = b.st, bwS = BAY[st] || 3.2, n = Math.max(1, Math.round(w.L / bwS)), bw = w.L / n, H = b.h - b.par, fh = H / b.fl, tx = (w.x1 - w.x0) / w.L, tz = (w.z1 - w.z0) / w.L, yaw = Math.atan2(-tz, tx);
    const at = (u, v, d, sx, sy, sz, c, m, sd = R()) => P.box(w.x0 + tx * u + w.nx * d, b.y + v, w.z0 + tz * u + w.nz * d, yaw, sx, sy, sz, sd, c, m);
    // inner parapet and coping
    if (b.par > 0 && b.h < 40) { at(w.L / 2, b.h - b.par / 2 + .03, -.09, w.L, b.par + .06, .2, b.col, BM.plaster, 7); }
    if (w.party) continue; const maxf = Math.min(b.fl, 14); const acc = PAL[0][(b.sd >>> 5) % 24];
    for (let j = 0; j < maxf; j++) {
      const v0 = j * fh; if (w.front && j > 0 && st <= 3 && st !== 2) at(w.L / 2, v0, .05, w.L, .14, .12, (b.sd & 3) ? b.col : acc, BM.plaster);
      for (let i = 0; i < n; i++) {
        const k = kind(st, w.front, w.party, i, j, n, b.fl, w.sd), u = (i + .5) * bw, [hw, hh, cy] = opening(k, bw, fh); if (!k) continue; const h = uh(w.sd * 311 + i, j * 7 + 1), r = uf(h), r2 = uf(h >>> 8);
        if (k === 1 || k === 2) { if (st !== 6 && st !== 13 || r < .9) at(u, v0 + cy + hh + .10, .24, hw * 2 + .36, .07, .48, st === 3 ? GREY : b.col, BM.plaster); at(u, v0 + cy - hh - .04, .05, hw * 2 + .1, .06, .14, WHITE, BM.concrete); if (r2 < (st === 3 ? .3 : st === 2 ? .22 : .06)) at(u + (r - .5) * hw, v0 + cy - hh - .42, .2, .82, .56, .32, [214, 214, 208], BM.ac, h & 255); if (r2 > .93) at(u, v0 + cy, .16, hw * 2 + .1, hh * 2 + .1, .3, STEEL, BM.rail, 2); }
        if (k === 3) { const d = 1.05, wdt = Math.min(bw * .94, hw * 2 + 1.1); at(u, v0 - .06, d / 2, wdt, .14, d, WHITE, BM.concrete); const solid = (b.sd >>> 9) % 3; if (solid === 0) { at(u, v0 + .46, d - .05, wdt, .92, .1, b.col, BM.plaster); at(u - wdt / 2 + .05, v0 + .46, d / 2, .1, .92, d, b.col, BM.plaster); at(u + wdt / 2 - .05, v0 + .46, d / 2, .1, .92, d, b.col, BM.plaster); } else { const m = solid === 1 ? BM.rail : BM.glass, c = solid === 1 ? DARK : [120, 150, 150]; at(u, v0 + .52, d - .03, wdt, .98, .04, c, m, 1); at(u - wdt / 2 + .02, v0 + .52, d / 2, .04, .98, d, c, m, 1); at(u + wdt / 2 - .02, v0 + .52, d / 2, .04, .98, d, c, m, 1); } if (r < .33) at(u + (r2 - .5) * .6, v0 + 1.45, d - .12, wdt * .7, .75, .03, PAL[0][h % 24], BM.cloth, h & 255); if (j === b.fl - 1) at(u, v0 + fh + .02, d / 2, wdt, .1, d + .1, b.col, BM.plaster); }
        if (k === 4) { if (i % 2 === 0 || n === 1) { const two = i + 1 < n ? 2 : 1, uu = u + (two - 1) * bw / 2, sy = Math.min(1.05, fh - cy - hh + .25); at(uu, v0 + cy + hh + sy / 2, .16, bw * two * .97, sy, .16, WHITE, BM.sign, b.s0 ? b.s0 + ((h & 7) << 5) : (h & 255)); if (r < .55) signs.push(uu); if (r2 < .3) { const y = v0 + cy + hh; for (const q of [-.5, .5]) at(uu + q * bw * two * .9, v0 + y * .5, 1.5, .05, y, .05, STEEL, BM.metal); at(uu, y + .02, .85, bw * two, .05, 1.6, [70, 120, 170], BM.tin); } } at(u, v0 - .1, .55, bw, .22, 1.1, GREY, BM.granite); if (r > .72) at(u - hw * .5, v0 + .3, .6, .55, .6, .45, [190, 150, 90], BM.crate, h & 255); if (r > .88) at(u + hw * .45, v0 + .42, .55, .7, .85, .5, [200, 40, 40], BM.crate, 200); }
        if (k === 8) { at(u, v0 - .08, .5, hw * 2 + .7, .18, 1, GREY, BM.granite); if (st < 3 || st === 12) at(u, v0 + 2.42, .5, hw * 2 + 1.1, .09, 1.05, b.col, BM.plaster); }
        if (k === 7 && i < n - 1) at((i + 1) * bw, v0 + fh * .46, -.12, .34, fh * .92, .34, b.col, BM.plaster);
        if (k === 11) { at((i) * bw + .16, v0 + fh / 2, -.05, .32, fh, .34, GREY, BM.concrete); if (r < .4) at(u, v0 + .45, .02, bw, .9, .03, [60, 120, 70], BM.green, r); }
      }
      if (st === 10) at(w.L / 2, v0 + fh, .08, w.L + .4, .16, .5, GREY, BM.concrete);
    }
    // compound wall and gate between a house and its road
    if (w.front && w.L > 5 && (st <= 2 || st === 6 || st === 12) && t.blocked) { let d = 0; const mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2; for (d = .8; d < 9; d += .35) if (t.blocked(mx + w.nx * d, mz + w.nz * d, null, 1.7)) break; d -= .5; if (d > 1.3 && d < 8.6 && !hit(t, mx + w.nx * d, mz + w.nz * d, b)) { const g = (.25 + .5 * uf(uh(w.sd, 91))) * w.L, gw = 1.7, H1 = 1.35 + .5 * uf(uh(w.sd, 92)), c2 = (b.sd & 1) ? b.col : [214, 208, 194]; const seg = (a, e) => { if (e - a > .4) { at((a + e) / 2, H1 / 2 - .3, d, e - a, H1 + .6, .18, c2, BM.plaster); at((a + e) / 2, H1 + .03, d, e - a + .06, .07, .28, WHITE, BM.concrete); } }; seg(-.6, g - gw); seg(g + gw, w.L + .6); at(g, H1 * .48, d, gw * 2, H1 * .92, .05, (b.sd & 4) ? DARK : [60, 84, 120], BM.rail, 2); for (const q of [-gw, gw]) at(g + q, H1 / 2 - .1, d, .32, H1 + .55, .32, c2, BM.plaster); } }
    // drain pipes on the unloved sides
    if (!w.front && w.L > 4 && b.h < 24 && st < 4) { const np = 1 + (w.sd & 1); for (let k = 0; k < np; k++) { const u = (.12 + .7 * uf(uh(w.sd, 40 + k))) * w.L; P.cyl(w.x0 + tx * u + w.nx * .08, b.y + (b.h - .9) / 2, w.z0 + tz * u + w.nz * .08, 0, .1, b.h - .9, .1, 0, [205, 205, 198], BM.metal); } }
    // tall vertical sign on commercial corners
    if (st === 3 && w.front && b.fl > 2 && (w.sd & 7) < 3) at(.5, H * .62, .55, .12, Math.min(4.5, H * .5), .95, WHITE, BM.sign, 128 + (w.sd & 127));
  }
  for (const b of t.B) {
    const y = b.y + b.h - b.par, r = rng(b.sd), st = b.st; const pick = m => { for (let k = 0; k < 8; k++) { const x = b.bb[0] + r() * (b.bb[2] - b.bb[0]), z = b.bb[1] + r() * (b.bb[3] - b.bb[1]); if (inside(b.p, x + m, z + m) && inside(b.p, x - m, z - m) && inside(b.p, x + m, z - m) && inside(b.p, x - m, z + m)) return [x, z]; } return null; };
    if (st === 14 || st === 16) { const n = b.p.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.box(b.p[i * 2] * .85 + b.cx * .15, b.lo + b.h / 2, b.p[i * 2 + 1] * .85 + b.cz * .15, 0, .3, b.h, .3, 0, WHITE, BM.metal); const x0 = b.p[i * 2], z0 = b.p[i * 2 + 1], x1 = b.p[j * 2], z1 = b.p[j * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0); P.box((x0 + x1) / 2, y - .35, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), L, .8, .1, .5, st === 14 ? [220, 60, 30] : STEEL, st === 14 ? BM.bulb : BM.metal); } continue; }
    if (st === 5 || st === 11 || st >= 7 && st <= 9 || b.a < 22) continue; const w = b.wl0, yaw = Math.atan2(-(b.p[3] - b.p[1]), b.p[2] - b.p[0]);
    const res = st < 3 || st === 12, nT = clamp(Math.round(b.a / (st === 2 ? 160 : 90)), 1, 5);
    if (b.fl > 1 || r() < .3) { const q = pick(1.5); if (q && b.a > 45 && st !== 12) { P.box(q[0], y + 1.2, q[1], yaw, 2.6, 2.4, 3.1, r(), b.col, BM.plaster); P.box(q[0], y + 2.45, q[1], yaw, 3, .1, 3.5, 0, WHITE, BM.concrete); const c = Math.cos(yaw), s = Math.sin(yaw); P.box(q[0] + c * 1.32, y + 1, q[1] - s * 1.32, yaw, .06, 1.95, .85, 0, [90, 60, 40], BM.wood); if (r() < .75) for (let k = 0; k < 1 + (r() < .4); k++) tank(P, q[0] + (k - .3) * 1.1 * c, y + 2.5, q[1] - (k - .3) * 1.1 * s, r); } }
    for (let k = 0; k < nT; k++) { if (r() < .55) continue; const q = pick(.7); if (q) { P.box(q[0], y + .35, q[1], yaw, 1.3, .7, 1.3, 0, b.col, BM.plaster); tank(P, q[0], y + .7, q[1], r); } }
    if (res && r() < .42) { const q = pick(1.2); if (q) { P.box(q[0], y + .75, q[1], 0, 2, .06, 1.5, 0, DARK, BM.solar); P.cyl(q[0], y + 1.42, q[1] - .75, 100, .5, 1.9, .5, 0, STEEL, BM.metal); for (const s of [-.8, .8]) P.box(q[0] + s, y + .6, q[1] - .7, 0, .05, 1.2, .05, 0, STEEL, BM.metal); } }
    if (res && r() < .4) { const q = pick(1.6); if (q) { for (const s of [-1.5, 1.5]) P.box(q[0] + s, y + .95, q[1], 0, .05, 1.9, .05, 0, STEEL, BM.metal); for (let k = 0; k < 4; k++) P.box(q[0] - 1.1 + k * .72, y + 1.35, q[1], 0, .6, .9, .02, r() * 255, PAL[0][(r() * 24) | 0], BM.cloth); } }
    if (st === 2 || st === 4 || st === 3 && b.fl > 3) for (let k = 0; k < 3; k++) { const q = pick(1.4); if (q) P.box(q[0], y + .8, q[1], yaw, 1.9, 1.5, 1.2, k, [196, 196, 190], BM.ac, k); }
    if (b.fl > 3 && r() < .10) { const q = pick(1); if (q) { P.cyl(q[0], y + 7, q[1], 0, .22, 14, .22, 0, [200, 70, 50], BM.metal); for (let a = 0; a < 6; a++) P.box(q[0] + Math.cos(a * 1.047) * .6, y + 11 + (a & 1) * 1.8, q[1] + Math.sin(a * 1.047) * .6, -a * 1.047, .16, 1.7, .32, 0, WHITE, BM.metal); } }
    // hoardings face the big roads
    if (st === 3 && b.rc <= 4 && b.rd < 24 && b.fl > 1 && r() < .16) { const d = b.dir, c = Math.cos(d), s = Math.sin(d), W = clamp(Math.sqrt(b.a) * .9, 5, 12); const q = pick(1.2); if (q) { const yw = Math.atan2(-c, -s) + 0; P.box(q[0], y + 4.2, q[1], Math.PI / 2 - d, W, 4.4, .25, r() * 255, WHITE, BM.hoard); for (const e of [-.4, .4]) P.box(q[0] - s * W * e, y + 1, q[1] + c * W * e, 0, .16, 2.2, .16, 0, STEEL, BM.metal); } }
  }
  street(t, ter, P, lamps, R); return { box: P.b.done(), cyl: P.c.done(), lamps: Float32Array.from(lamps) };
}
function tank(P, x, y, z, r) { const k = r(), c = k < .7 ? [26, 26, 28] : k < .85 ? [210, 208, 60] : [225, 228, 230], s = 1.05 + r() * .35; P.cyl(x, y + s * .5, z, 0, s * .95, s, s * .95, 0, c, BM.black); P.cyl(x, y + s * 1.05, z, 0, s * .42, s * .14, s * .42, 0, c, BM.black); }

// Street furniture placed along real roads: poles with cables, lamps, boxes, bins.
function street(t, ter, P, lamps, R) {
  const clear = (x, z) => !hit(t, x, z, null), all = t.R.filter(r => RW(r.cls) && !r.h);
  const onRoad = (x, z, not, m) => { for (const r of all) { if (r === not) continue; const p = r.p; const bb = r.bb || (r.bb = bbox(p)); const e = r.w / 2 + m; if (x < bb[0] - e || x > bb[2] + e || z < bb[1] - e || z > bb[3] + e) continue; for (let i = 2; i < p.length; i += 2) if (segd(x, z, p[i - 2], p[i - 1], p[i], p[i + 1]) < e) return true; } return false; };
  for (const r of all) {
    if (r.L === undefined || r.L < 14 || r.con || r.tun) continue; const big = r.cls <= 4, gap = big ? 28 : r.cls === 8 ? 45 : 32, p = r.p, side = uh(r.i, 5) & 1 ? 1 : -1, off = r.w / 2 + (r.fp > .8 ? .35 : .25); let s = 0, next = Math.max(r.t0 + 2, 6 + (uh(r.i, 9) % 12)), prev = null;
    for (let i = 2; i < p.length; i += 2) {
      const x0 = p[i - 2], z0 = p[i - 1], dx = p[i] - x0, dz = p[i + 1] - z0, l = Math.hypot(dx, dz); if (l < .01) continue; const ux = dx / l, uz = dz / l;
      while (next <= s + l && next < r.L - r.t1 - 1) {
        const q = next - s, sides = big && !r.one ? [1, -1] : [side];
        for (const sd of sides) { const nx = -uz * sd, nz = ux * sd, x = x0 + ux * q + nx * off, z = z0 + uz * q + nz * off; if (!clear(x, z) || onRoad(x, z, r, .1)) { if (sd === sides[0]) prev = null; continue; } const y = ter.at(x, z) + (r.fp > .6 ? .15 : 0), yaw = Math.atan2(-(-nz), -nx);
          if (big) { P.cyl(x, y + 4.3, z, 0, .16, 8.6, .16, 0, STEEL, BM.metal); const a = 1.9; P.box(x - nx * a / 2, y + 8.6, z - nz * a / 2, Math.atan2(nz, -nx), a, .07, .07, 0, STEEL, BM.metal); P.box(x - nx * a, y + 8.55, z - nz * a, Math.atan2(nz, -nx), .7, .09, .26, 0, [90, 92, 96], BM.lampglow); lamps.push(x - nx * a, y + 8.45, z - nz * a, 1); }
          else { P.cyl(x, y + 3.9, z, 0, .2, 7.8, .2, 1, [165, 160, 150], BM.concrete); P.box(x, y + 7.3, z, Math.atan2(-uz, ux) + 1.5708, 1.5, .09, .09, 0, STEEL, BM.metal); if ((uh(r.i, next | 0) & 3) < 3) { P.box(x - nx * .55, y + 5.9, z - nz * .55, Math.atan2(nz, -nx), 1.1, .05, .05, 0, STEEL, BM.metal); P.box(x - nx * 1.1, y + 5.86, z - nz * 1.1, Math.atan2(nz, -nx), .45, .08, .2, 0, [90, 92, 96], BM.lampglow); lamps.push(x - nx * 1.1, y + 5.8, z - nz * 1.1, 0); }
            if (prev) { const D = Math.hypot(x - prev[0], z - prev[2]); if (D < 60) (t.cables || (t.cables = [])).push(prev[0], prev[1] + 7.3, prev[2], x, y + 7.3, z); } prev = [x, y, z];
            if ((uh(r.i, (next | 0) + 3) & 15) === 0) { P.box(x + nx * .1, y + 4.6, z + nz * .1, Math.atan2(-uz, ux), 1, 1.1, .8, 0, [120, 124, 126], BM.metal); P.box(x, y + 3.95, z, Math.atan2(-uz, ux), 1.6, .12, .9, 0, STEEL, BM.metal); } }
        } next += gap;
      } s += l;
    }
  }
}
const bbox = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
export const segd = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, k = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - x0 - dx * k, z - z0 - dz * k); };

// Generic static mesh: x y z | nx ny nz mat (i8/u8) | u v | r g b a   (28 bytes)
export class Mesh {
  constructor() { this.b = new Buf(7 * 4000); this.i = []; }
  v(x, y, z, n, m, u, v, c = GREY, a = 0) { const B = this.b; B.need(7); const o = B.n; B.f[o] = x; B.f[o + 1] = y; B.f[o + 2] = z; const q = (o + 3) * 4; B.u[q] = Math.round(n[0] * 127) & 255; B.u[q + 1] = Math.round(n[1] * 127) & 255; B.u[q + 2] = Math.round(n[2] * 127) & 255; B.u[q + 3] = m; B.f[o + 4] = u; B.f[o + 5] = v; B.u[q + 12] = c[0]; B.u[q + 13] = c[1]; B.u[q + 14] = c[2]; B.u[q + 15] = a; B.n += 7; return o / 7; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  done() { return { v: this.b.done(), i: Uint32Array.from(this.i) }; }
}
// Resample a polyline every `st` metres: [x,z,ux,uz,s] with mitred directions
export function sample(p, st, a = 0, b = 0, hh = null) {
  const n = p.length >> 1, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])); const L = S[n - 1], e = L - b, out = []; if (e - a < .3) return out; const k = Math.max(1, Math.ceil((e - a) / st)); const ss = []; for (let i = 0; i <= k; i++) ss.push(a + (e - a) * i / k); for (let i = 1; i < n - 1; i++) if (S[i] > a + .05 && S[i] < e - .05) ss.push(S[i]); ss.sort((x, y) => x - y); let i = 1;
  for (const s of ss) { while (i < n - 1 && S[i] < s) i++; const l = S[i] - S[i - 1] || 1, t = (s - S[i - 1]) / l, x = p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, z = p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t; let ux = (p[i * 2] - p[i * 2 - 2]) / l, uz = (p[i * 2 + 1] - p[i * 2 - 1]) / l, m = 1; const jn = Math.abs(S[i] - s) < .01 && i < n - 1; if (jn) { const l2 = S[i + 1] - S[i] || 1, vx = (p[i * 2 + 2] - p[i * 2]) / l2, vz = (p[i * 2 + 3] - p[i * 2 + 1]) / l2, wx = ux + vx, wz = uz + vz, q = Math.hypot(wx, wz); if (q > .3) { m = Math.min(1.8, 2 / q); ux = wx / q; uz = wz / q; } } out.push([x, z, ux, uz, s, m, hh ? hh[i - 1] + (hh[i] - hh[i - 1]) * t : 0]); }
  return out;
}
export function streets(t, ter) { // footpaths, medians, flyover decks
  const M = new Mesh(), D = new Mesh(), P = new Parts(), all = t.R.filter(r => RW(r.cls) && !r.h && !r.tun), UP = [0, 1, 0]; all.forEach(r => { r.bb = bbox(r.p); });
  const G = new Map(), C = 24; for (const r of all) for (let i = 2; i < r.p.length; i += 2) { const e = r.w / 2 + 3, x0 = Math.min(r.p[i], r.p[i - 2]) - e, x1 = Math.max(r.p[i], r.p[i - 2]) + e, z0 = Math.min(r.p[i + 1], r.p[i - 1]) - e, z1 = Math.max(r.p[i + 1], r.p[i - 1]) + e; for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const k = a * 100003 + b; let g = G.get(k); if (!g) G.set(k, g = []); g.push(r, i); } }
  const blocked = (x, z, not, m) => { const g = G.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); if (g) for (let k = 0; k < g.length; k += 2) { const r = g[k], i = g[k + 1]; if (r !== not && segd(x, z, r.p[i - 2], r.p[i - 1], r.p[i], r.p[i + 1]) < r.w / 2 + m) return true; } return false; };
  t.blocked = blocked;
  for (const r of all) {
    if (r.fp < .7 || r.con || r.cls > 7) continue; const hw = r.w / 2, sm = sample(r.p, 2.2);
    for (const sd of [1, -1]) {
      let prev = null; const main = r.cls <= 4;
      for (const [x, z, ux, uz, s, m] of sm) {
        const nx = -uz * sd, nz = ux * sd, a = (hw) * m, c = (hw + r.fp) * m, xi = x + nx * a, zi = z + nz * a, xo = x + nx * c, zo = z + nz * c;
        if (blocked(xi, zi, r, -.05) || blocked((xi + xo) / 2, (zi + zo) / 2, r, 0) || blocked(xo, zo, r, -.1)) { prev = null; continue; }
        const y = ter.at(xi, zi), yo = ter.at(xo, zo), h = .16; const N = [-nx, 0, -nz]; const col = main ? [168, 160, 146] : [150, 142, 130];
        const q = [M.v(xi, y - .12, zi, N, BM.kerb, s, 0, GREY, main ? 1 : 0), M.v(xi, y + h, zi, N, BM.kerb, s, .28, GREY, main ? 1 : 0), M.v(xi, y + h, zi, UP, BM.paving, s, 0, col, r.i & 255), M.v(xo, yo + h, zo, UP, BM.paving, s, r.fp, col, r.i & 255), M.v(xo, yo + h, zo, [nx, 0, nz], BM.concrete, s, 0, GREY), M.v(xo, yo - .4, zo, [nx, 0, nz], BM.concrete, s, .56, GREY)];
        if (prev) { const A = prev, B = q; if (sd > 0) { M.quad(A[0], A[1], B[1], B[0]); M.quad(A[2], A[3], B[3], B[2]); M.quad(A[4], A[5], B[5], B[4]); } else { M.quad(A[1], A[0], B[0], B[1]); M.quad(A[3], A[2], B[2], B[3]); M.quad(A[5], A[4], B[4], B[5]); } } prev = q;
      }
    }
    // painted median on wide two-way roads
    if (!r.one && r.w > 13 && r.cls <= 3) { let prev = null; const mw = .35, sm2 = sample(r.p, 3, Math.max(r.t0, 2) + 3, Math.max(r.t1, 2) + 3); for (const [x, z, ux, uz, s] of sm2) { const nx = -uz, nz = ux, y = ter.at(x, z), h = .42; if (blocked(x, z, r, .3)) { prev = null; continue; } const e = (k, yy, n, mm, v) => M.v(x + nx * k, yy, z + nz * k, n, mm, s, v, GREY, 1); const q = [e(-mw, y - .1, [-nx, 0, -nz], BM.kerb, 0), e(-mw, y + h, [-nx, 0, -nz], BM.kerb, .5), e(-mw, y + h, UP, BM.concrete, 0), e(mw, y + h, UP, BM.concrete, .7), e(mw, y + h, [nx, 0, nz], BM.kerb, .5), e(mw, y - .1, [nx, 0, nz], BM.kerb, 0)]; if (prev) { for (const k of [0, 2, 4]) M.quad(prev[k], prev[k + 1], q[k + 1], q[k]); } prev = q; } }
  }
  for (const r of t.R) if (r.h && !r.tun && RW(r.cls)) deck(r, ter, D, P, blocked);
  return { m: M.done(), d: D.done(), box: P.b.done(), cyl: P.c.done() };
}
function deck(r, ter, M, P, blocked) {
  const sm = sample(r.p, 5, 0, 0, r.h), hw = r.w / 2, W = hw + .35, UP = [0, 1, 0], DN = [0, -1, 0], C = [176, 172, 164], L = sm.length ? sm[sm.length - 1][4] : 0; let prev = null, nextP = 14;
  for (const [x, z, ux, uz, s, m, h] of sm) {
    const nx = -uz, nz = ux, y = ter.at(x, z) + h + .02, th = Math.min(1.5, Math.max(.35, h * .5)), v = (k, yy, n, mt, u, vv, c = C, a = 0) => M.v(x + nx * k * m, yy, z + nz * k * m, n, mt, u, vv, c, a), bh = .85, cl = [r.cls, r.one ? 1 : 0, Math.min(255, hw * 10)];
    const q = [v(-hw, y, UP, BM.deck, s, -hw, cl), v(hw, y, UP, BM.deck, s, hw, cl), // surface
      v(-hw, y, [nx, 0, nz], BM.barrier, s, 0), v(-hw, y + bh, [nx, 0, nz], BM.barrier, s, bh), v(-hw, y + bh, UP, BM.concrete, s, 0), v(-W, y + bh, UP, BM.concrete, s, .35), v(-W, y + bh, [-nx, 0, -nz], BM.concrete, s, 0), v(-W, y - .3, [-nx, 0, -nz], BM.concrete, s, 1.2),
      v(-W, y - .3, [-nx * .5, -.86, -nz * .5], BM.concrete, s, 0), v(-W * .45, y - th, [-nx * .5, -.86, -nz * .5], BM.concrete, s, 2), v(-W * .45, y - th, DN, BM.concrete, s, 0), v(W * .45, y - th, DN, BM.concrete, s, W * .9), v(W * .45, y - th, [nx * .5, -.86, nz * .5], BM.concrete, s, 0), v(W, y - .3, [nx * .5, -.86, nz * .5], BM.concrete, s, 2),
      v(W, y - .3, [nx, 0, nz], BM.concrete, s, 1.2), v(W, y + bh, [nx, 0, nz], BM.concrete, s, 0), v(W, y + bh, UP, BM.concrete, s, .35), v(hw, y + bh, UP, BM.concrete, s, 0), v(hw, y + bh, [-nx, 0, -nz], BM.barrier, s, bh), v(hw, y, [-nx, 0, -nz], BM.barrier, s, 0)];
    if (prev) for (let k = 0; k < q.length; k += 2) M.quad(prev[k], q[k], q[k + 1], prev[k + 1]);
    // solid ramp walls where the deck is low
    if (h < 3.2 && h > .15) { const g = ter.at(x, z) - .5; const w0 = [v(-W, y - .3, [-nx, 0, -nz], BM.concrete, s, 0), v(-W, g, [-nx, 0, -nz], BM.concrete, s, y - g), v(W, g, [nx, 0, nz], BM.concrete, s, y - g), v(W, y - .3, [nx, 0, nz], BM.concrete, s, 0)]; if (prev && prev.r) { M.quad(prev.r[0], w0[0], w0[1], prev.r[1]); M.quad(prev.r[2], w0[2], w0[3], prev.r[3]); } q.r = w0; }
    if (h > 3.6 && s >= nextP) { nextP = s + 28; const g = ter.at(x, z), ph = y - th - g, pw = Math.min(2.4, hw * .5 + .8); if (!blocked(x, z, r, .2) || true) { const yaw = Math.atan2(-uz, ux); P.box(x, g + ph / 2 - .4, z, yaw, 1.6, ph + .8, pw, 0, C, BM.concrete); P.box(x, y - th - .7, z, yaw, 1.9, 1.4, Math.max(pw, W * 1.5), 0, C, BM.concrete); P.box(x, g + .7, z, yaw, 1.64, 1.4, pw + .04, 0, C, BM.barrier); } }
    prev = q;
  }
}
