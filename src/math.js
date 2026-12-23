// Column-major 4x4 matrices and small vector helpers. World: x east, y up, z south, metres.
export const M4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export function mul(o, a, b) {
  const r = mul.t; for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
  o.set(r); return o;
}
mul.t = new Float64Array(16);
// Perspective. rz: reversed depth 1 at near to 0 at far, clip z in 0..1. Otherwise GL's -1..1.
export function persp(o, fovy, asp, n, f, rz) {
  o.fill(0); const s = 1 / Math.tan(fovy / 2); o[0] = s / asp; o[5] = s; o[11] = -1;
  if (rz) { o[10] = n / (f - n); o[14] = n * f / (f - n); } else { o[10] = (f + n) / (n - f); o[14] = 2 * f * n / (n - f); } return o;
}
// Orthographic for shadow maps. Always normal depth 0 near to 1 far after the 0..1 mapping.
export function ortho(o, r, n, f, zo) { o.fill(0); o[0] = 1 / r; o[5] = 1 / r; if (zo) { o[10] = -1 / (f - n); o[14] = -n / (f - n); } else { o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); } o[15] = 1; return o; }
export function lookDir(o, d, up = [0, 1, 0]) { // rotation-only view matrix
  const z = norm([-d[0], -d[1], -d[2]]); let x = norm(cross(up, z)); if (!isFinite(x[0])) x = [1, 0, 0]; const y = cross(z, x);
  o[0] = x[0]; o[4] = x[1]; o[8] = x[2]; o[12] = 0; o[1] = y[0]; o[5] = y[1]; o[9] = y[2]; o[13] = 0; o[2] = z[0]; o[6] = z[1]; o[10] = z[2]; o[14] = 0; o[3] = o[7] = o[11] = 0; o[15] = 1; return o;
}
export function invert(o, a) {
  const m = a, i = new Float64Array(16);
  const b0 = m[0] * m[5] - m[1] * m[4], b1 = m[0] * m[6] - m[2] * m[4], b2 = m[0] * m[7] - m[3] * m[4], b3 = m[1] * m[6] - m[2] * m[5], b4 = m[1] * m[7] - m[3] * m[5], b5 = m[2] * m[7] - m[3] * m[6];
  const b6 = m[8] * m[13] - m[9] * m[12], b7 = m[8] * m[14] - m[10] * m[12], b8 = m[8] * m[15] - m[11] * m[12], b9 = m[9] * m[14] - m[10] * m[13], bA = m[9] * m[15] - m[11] * m[13], bB = m[10] * m[15] - m[11] * m[14];
  const d = 1 / (b0 * bB - b1 * bA + b2 * b9 + b3 * b8 - b4 * b7 + b5 * b6);
  i[0] = (m[5] * bB - m[6] * bA + m[7] * b9) * d; i[1] = (m[2] * bA - m[1] * bB - m[3] * b9) * d; i[2] = (m[13] * b5 - m[14] * b4 + m[15] * b3) * d; i[3] = (m[10] * b4 - m[9] * b5 - m[11] * b3) * d;
  i[4] = (m[6] * b8 - m[4] * bB - m[7] * b7) * d; i[5] = (m[0] * bB - m[2] * b8 + m[3] * b7) * d; i[6] = (m[14] * b2 - m[12] * b5 - m[15] * b1) * d; i[7] = (m[8] * b5 - m[10] * b2 + m[11] * b1) * d;
  i[8] = (m[4] * bA - m[5] * b8 + m[7] * b6) * d; i[9] = (m[1] * b8 - m[0] * bA - m[3] * b6) * d; i[10] = (m[12] * b4 - m[13] * b2 + m[15] * b0) * d; i[11] = (m[9] * b2 - m[8] * b4 - m[11] * b0) * d;
  i[12] = (m[5] * b7 - m[4] * b9 - m[6] * b6) * d; i[13] = (m[0] * b9 - m[1] * b7 + m[2] * b6) * d; i[14] = (m[13] * b1 - m[12] * b3 - m[14] * b0) * d; i[15] = (m[8] * b3 - m[9] * b1 + m[10] * b0) * d;
  o.set(i); return o;
}
// Yaw about +y (0 faces -z, i.e. north; positive turns to the west/left), then pitch, then roll.
export function trs(o, x, y, z, yaw, pitch = 0, roll = 0, s = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  o[0] = (cy * cr + sy * sp * sr) * s; o[1] = cp * sr * s; o[2] = (-sy * cr + cy * sp * sr) * s; o[3] = 0;
  o[4] = (-cy * sr + sy * sp * cr) * s; o[5] = cp * cr * s; o[6] = (sy * sr + cy * sp * cr) * s; o[7] = 0;
  o[8] = sy * cp * s; o[9] = -sp * s; o[10] = cy * cp * s; o[11] = 0; o[12] = x; o[13] = y; o[14] = z; o[15] = 1; return o;
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export function rng(seed) { let s = (seed | 0) || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const hash1 = a => hash2(a, 7919);
// Frustum planes (rel-space, inward) from a view-projection matrix; the far plane is skipped.
export function planes(m, rz) {
  const r = (i, s) => { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(v => v / l); };
  return [r(0, 1), r(0, -1), r(1, 1), r(1, -1)];
}
export function boxIn(P, x0, y0, z0, x1, y1, z1) { for (const p of P) if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false; return true; }
