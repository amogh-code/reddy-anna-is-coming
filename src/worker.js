// Fetches, decodes and meshes tiles off the main thread.
import { decode, gunzip, Terrain, T } from './tile.js';
import { prep, walls, roofs, splats, details, streets, RW } from './mesher.js';
import { uh, uf } from './layout.js';
let ter = null, base = ''; const cache = new Map();
const chunk8 = (x, z, ox, oz) => { const a = Math.min(7, Math.max(0, Math.floor((x - ox) / 64))), b = Math.min(7, Math.max(0, Math.floor((z - oz) / 64))); return ((b >> 1) * 4 + (a >> 1)) * 4 + (b & 1) * 2 + (a & 1); };
// Sort fixed-size records into 64 chunks (grouped so that four neighbours form a 128 m block).
function bin(src, st, ox, oz, xi = 0, zi = 2) {
  const n = src.length / st, k = new Uint8Array(n), off = new Uint32Array(65); for (let i = 0; i < n; i++) { k[i] = chunk8(src[i * st + xi], src[i * st + zi], ox, oz); off[k[i] + 1]++; } for (let i = 0; i < 64; i++) off[i + 1] += off[i];
  const p = off.slice(), out = new Float32Array(src.length); const S = new Uint32Array(src.buffer, src.byteOffset, src.length), O = new Uint32Array(out.buffer); for (let i = 0; i < n; i++) { const d = p[k[i]]++ * st, s = i * st; for (let j = 0; j < st; j++) O[d + j] = S[s + j]; } return { d: out, off };
}
// Trees also by species inside each chunk: offsets[chunk * 6 + species]
function binT(src, ox, oz) { const n = src.length / 6, by = new Uint8Array(src.buffer), k = new Uint16Array(n), off = new Uint32Array(64 * 6 + 1); for (let i = 0; i < n; i++) { k[i] = chunk8(src[i * 6], src[i * 6 + 2], ox, oz) * 6 + by[i * 24 + 20]; off[k[i] + 1]++; } for (let i = 0; i < 384; i++) off[i + 1] += off[i]; const p = off.slice(), out = new Float32Array(src.length), S = new Uint32Array(src.buffer), O = new Uint32Array(out.buffer); for (let i = 0; i < n; i++) { const d = p[k[i]]++ * 6; for (let j = 0; j < 6; j++) O[d + j] = S[i * 6 + j]; } return { d: out, off }; }
self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.cmd === 'init') { ter = new Terrain(m.ter); base = m.base; return; }
    if (m.cmd === 'drop') { cache.delete(m.key); return; }
    if (m.cmd === 'tile') {
      const r = await fetch(`${base}t/${m.tx}_${m.tz}.bin`); if (!r.ok) throw new Error('tile ' + r.status); const t = decode(await gunzip(r), m.tx, m.tz), ox = m.tx * T, oz = m.tz * T;
      t.B.forEach(b => { let x = 0, z = 0; for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; } b.k = chunk8(x / b.p.length * 2, z / b.p.length * 2, ox, oz); }); t.B.sort((a, b) => a.k - b.k);
      prep(t, ter); const top = new Float32Array(16).fill(-1e3), bot = new Float32Array(16).fill(1e4); for (const b of t.B) { const q = b.k >> 2; top[q] = Math.max(top[q], b.y + b.h); bot[q] = Math.min(bot[q], b.lo); }
      const W = walls(t), wo = new Uint32Array(17); t.wl.forEach(w => wo[(w.b.k >> 2) + 1]++); for (let i = 0; i < 16; i++) wo[i + 1] += wo[i];
      const Rf = roofs(t), S = splats(t);
      // trees: species from height, neighbours and luck
      const n = t.Tr.length / 3, TR = new Float32Array(n * 6), col = new Uint8Array(TR.buffer); let c = 0;
      for (let i = 0; i < n; i++) { const x = t.Tr[i * 3], z = t.Tr[i * 3 + 1], h = t.Tr[i * 3 + 2]; if (h < 2.2) continue; const q = uh(Math.round(x * 4), Math.round(z * 4)), a = uf(q), b = uf(q >>> 9); let sp; const near = t.B.length > 900; if (h > 15) sp = a < .72 ? 0 : a < .75 ? 4 : 1; else if (h > 8) sp = a < .36 ? 0 : a < .68 ? 1 : a < .82 ? 2 : a < .90 ? 3 : a < .94 ? 4 : 5; else sp = a < .62 ? 1 : a < .74 ? 3 : a < .88 ? 2 : a < .92 ? 4 : 5; if (sp === 3 && !near) sp = 1; TR[c * 6] = x; TR[c * 6 + 1] = ter.at(x, z) - .1; TR[c * 6 + 2] = z; TR[c * 6 + 3] = h; TR[c * 6 + 4] = b * 6.283; const o = (c * 6 + 5) * 4; col[o] = sp; col[o + 1] = q & 255; col[o + 2] = (q >> 8) & 255; col[o + 3] = 0; c++; }
      const tr = binT(TR.slice(0, c * 6), ox, oz);
      const roads = t.R.filter(r => RW(r.cls)).map(r => ({ p: r.p, cls: r.cls, one: r.one, con: r.con, link: r.link, tun: r.tun, lev: r.lev, w: r.w, fp: r.fp, h: r.h, nm: r.nm, t0: r.t0, t1: r.t1, L: r.L }));
      const solid = t.B.filter(b => b.st !== 16 && b.st !== 14).map(b => b.p), shops = t.B.filter(b => b.s0).map(b => [b.cx, b.cz, b.s0, b.y, b.dir]);
      cache.set(m.key, t);
      const out = { key: m.key, tx: m.tx, tz: m.tz, walls: W.near, wo, far: W.far, roof: Rf.v, ri: Rf.i, rfi: Rf.fi, top, bot, splat: S.s, av: S.av, ai: S.ai, tr: tr.d, to: tr.off, roads, solid, shops, pts: t.P, nb: t.B.length };
      self.postMessage({ cmd: 'tile', t: out }, [out.walls.buffer, out.far.buffer, out.roof.buffer, out.ri.buffer, out.rfi.buffer, out.splat.buffer, out.av.buffer, out.ai.buffer, out.tr.buffer]); return;
    }
    if (m.cmd === 'detail') {
      const t = cache.get(m.key); if (!t) throw new Error('no tile'); const ox = t.tx * T, oz = t.tz * T, st = streets(t, ter), d = details(t, ter);
      const all = new Float32Array(d.box.length + st.box.length); all.set(d.box); all.set(st.box, d.box.length); const n = all.length / 9; let nb = 0; const big = new Uint8Array(n); for (let i = 0; i < n; i++) { const a = all[i * 9 + 4], b = all[i * 9 + 5], c = all[i * 9 + 6]; if (Math.max(a * b, b * c, a * c) > 1.15) { big[i] = 1; nb++; } }
      const B = new Float32Array(nb * 9), S = new Float32Array((n - nb) * 9), uB = new Uint32Array(B.buffer), uS = new Uint32Array(S.buffer), uA = new Uint32Array(all.buffer); let b = 0, s = 0; for (let i = 0; i < n; i++) { const o = i * 9; if (big[i]) { for (let k = 0; k < 9; k++) uB[b * 9 + k] = uA[o + k]; b++; } else { for (let k = 0; k < 9; k++) uS[s * 9 + k] = uA[o + k]; s++; } }
      const cy = new Float32Array(d.cyl.length + st.cyl.length); cy.set(d.cyl); cy.set(st.cyl, d.cyl.length);
      const bb = bin(B, 9, ox, oz), bs = bin(S, 9, ox, oz), bc = bin(cy, 9, ox, oz); const out = { key: m.key, big: bb.d, bo: bb.off, small: bs.d, so: bs.off, cyl: bc.d, co: bc.off, lamps: d.lamps, sv: st.m.v, si: st.m.i, dv: st.d.v, di: st.d.i, cables: Float32Array.from(t.cables || []) };
      self.postMessage({ cmd: 'detail', t: out }, [out.big.buffer, out.small.buffer, out.cyl.buffer, out.sv.buffer, out.si.buffer, out.dv.buffer, out.di.buffer]); return;
    }
  } catch (err) { self.postMessage({ cmd: 'error', key: m.key, what: m.cmd, msg: String(err && err.stack || err) }); }
};
