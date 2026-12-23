// Reads one 512 m city tile (see pipeline/08_tiles.py for the writer).
export const T = 512;
export function decode(buf, tx, tz) {
  const H = new Uint32Array(buf, 0, 16); if (H[0] !== 0x524C4231) throw new Error('bad tile');
  const [, nB, nBV, nR, nRV, nRH, nA, nAV, nT, nP] = H; let o = 64;
  const u16 = n => { const a = new Uint16Array(buf, o, n); o += n * 2; return a; }, i16 = n => { const a = new Int16Array(buf, o, n); o += n * 2; return a; }, u8 = n => { const a = new Uint8Array(buf, o, n); o += n; return a; };
  const ox = tx * T, oz = tz * T;
  const bh = u16(nB), bdx = i16(nBV), bdz = i16(nBV), rnm = u16(nR), rdx = i16(nRV), rdz = i16(nRV), anv = u16(nA), adx = i16(nAV), adz = i16(nAV), tX = u16(nT), tZ = u16(nT), pX = i16(nP), pZ = i16(nP);
  const bnv = u8(nB), bfl = u8(nB), bst = u8(nB), bs0 = u8(nB), bs1 = u8(nB), brd = u8(nB), brc = u8(nB), brs = u8(nB);
  const rnv = u8(nR), rcl = u8(nR), rfl = u8(nR), rlv = u8(nR), rw = u8(nR), rfp = u8(nR), rt0 = u8(nR), rt1 = u8(nR), rh = u8(nRH), acl = u8(nA), tH = u8(nT), pT = u8(nP);
  const path = (dx, dz, s, n) => { const p = new Float32Array(n * 2); let x = 0, z = 0; for (let i = 0; i < n; i++) { x += dx[s + i]; z += dz[s + i]; p[i * 2] = x * .1 + ox; p[i * 2 + 1] = z * .1 + oz; } return p; };
  const B = [], R = [], A = []; let s = 0;
  for (let i = 0; i < nB; i++) { B.push({ p: path(bdx, bdz, s, bnv[i]), h: bh[i] * .1, fl: bfl[i], st: bst[i], s0: bs0[i], s1: bs1[i], dir: brd[i] / 256 * Math.PI * 2, rc: brc[i], rd: brs[i] === 255 ? 99 : brs[i] * .25, i }); s += bnv[i]; }
  s = 0; let hs = 0;
  for (let i = 0; i < nR; i++) { const n = rnv[i], f = rfl[i]; let hh = null; if (f & 2) { hh = new Float32Array(n); for (let k = 0; k < n; k++) hh[k] = rh[hs + k] * .1; hs += n; } R.push({ p: path(rdx, rdz, s, n), cls: rcl[i], one: f & 1, con: !!(f & 4), link: !!(f & 8), tun: !!(f & 16), lev: (rlv[i] << 24) >> 24, w: rw[i] * .1, fp: rfp[i] * .1, h: hh, nm: rnm[i], t0: rt0[i] * .25, t1: rt1[i] * .25, i }); s += n; }
  s = 0; for (let i = 0; i < nA; i++) { A.push({ p: path(adx, adz, s, anv[i]), c: acl[i] }); s += anv[i]; }
  const Tr = new Float32Array(nT * 3); for (let i = 0; i < nT; i++) { Tr[i * 3] = tX[i] / 128 + ox; Tr[i * 3 + 1] = tZ[i] / 128 + oz; Tr[i * 3 + 2] = tH[i] * .2; }
  const P = []; for (let i = 0; i < nP; i++) P.push({ x: pX[i] * .1 + ox, z: pZ[i] * .1 + oz, t: pT[i] });
  return { tx, tz, B, R, A, Tr, P };
}
export async function gunzip(res) { const s = res.body || res; return new Response(s.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }

// Terrain, same cubic B-spline as the shader.
export class Terrain {
  constructor(d) { Object.assign(this, d); } // h Float32Array, w, hN, gx0, gz0, S
  at(x, z) {
    const gx = (x - this.gx0) / this.S, gz = (z - this.gz0) / this.S, ix = Math.floor(gx), iz = Math.floor(gz), f = gx - ix, g = gz - iz, W = this.w, N = this.hN, h = this.h;
    const f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g, q = 1 - f, r = 1 - g; const a = [q * q * q / 6, (4 - 6 * f2 + 3 * f3) / 6, (1 + 3 * f + 3 * f2 - 3 * f3) / 6, f3 / 6], b = [r * r * r / 6, (4 - 6 * g2 + 3 * g3) / 6, (1 + 3 * g + 3 * g2 - 3 * g3) / 6, g3 / 6];
    let s = 0; for (let y = 0; y < 4; y++) { let zz = iz - 1 + y; zz = zz < 0 ? 0 : zz >= N ? N - 1 : zz; let t = 0; for (let k = 0; k < 4; k++) { let xx = ix - 1 + k; xx = xx < 0 ? 0 : xx >= W ? W - 1 : xx; t += h[zz * W + xx] * a[k]; } s += t * b[y]; } return s;
  }
}

// Ear clipping for footprints (small, mostly convex rings). Returns index triples, up-facing for our winding.
export function earcut(p) {
  const n = p.length >> 1, out = []; if (n < 3) return out; const ix = [...Array(n).keys()]; let guard = n * n + 10;
  const cr = (a, b, c) => (p[b * 2] - p[a * 2]) * (p[c * 2 + 1] - p[a * 2 + 1]) - (p[b * 2 + 1] - p[a * 2 + 1]) * (p[c * 2] - p[a * 2]);
  let i = 0, miss = 0;
  while (ix.length > 3 && guard-- > 0) {
    const m = ix.length, a = ix[(i + m - 1) % m], b = ix[i % m], c = ix[(i + 1) % m]; let ear = cr(a, b, c) > 1e-6;
    if (ear) for (let k = 0; k < m; k++) { const q = ix[k]; if (q === a || q === b || q === c) continue; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { ear = false; break; } }
    if (ear || miss > m) { if (cr(a, b, c) > 0) out.push(a, c, b); ix.splice(i % m, 1); miss = 0; if (i >= ix.length) i = 0; } else { i = (i + 1) % m; miss++; }
  }
  if (ix.length === 3 && cr(ix[0], ix[1], ix[2]) > 0) out.push(ix[0], ix[2], ix[1]); return out;
}
