// Bengaluru's street trees, grown at load time: rain tree, pongamia, coconut, ashoka, tabebuia, gulmohar.
import { gl, program, texture, target, bindTarget, buffer, vao, indexBuffer, depthState, genMips, farZ } from './gl.js';
import { rng, norm, cross, M4, mul } from './math.js';

function leafAtlas() { // 4x2 cells: broad, pinnate, palm frond, ashoka, tabebuia flower, gulmohar, bark, spare
  const S = 512, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d'), R = rng(7);
  const leaf = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .35, -w, l, 0); g.quadraticCurveTo(l * .35, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(230,240,180,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .92, 0); g.stroke(); g.restore(); };
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); f(); g.restore(); };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const spray = (n, fn) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, r = Math.pow(R(), .62) * S * .43; fn(Math.cos(a) * r, Math.sin(a) * r, a + (R() - .5) * 1.6, i / n); } };
  const twigs = n => { g.strokeStyle = '#4a3b28'; for (let i = 0; i < n; i++) { const a = R() * 6.283; g.lineWidth = 2 + R() * 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a) * 80, Math.sin(a) * 80, Math.cos(a + .5) * 190, Math.sin(a + .5) * 190); g.stroke(); } };
  cell(0, () => { twigs(7); spray(120, (x, y, a, t) => leaf(x, y, a, 46 + R() * 26, 13 + R() * 6, hsl(84 + R() * 22, 38 + R() * 16, 15 + t * 17 + R() * 8))); });
  cell(1, () => { twigs(9); spray(52, (x, y, a, t) => { const l = 70 + R() * 35, L = 14 + t * 15 + R() * 8; for (let k = 0; k < 11; k++) { const u = k / 11 * l; for (const s of [-1, 1]) leaf(x + Math.cos(a) * u, y + Math.sin(a) * u, a + s * 1.05, 19, 5.2, hsl(78 + R() * 20, 42, L + R() * 5)); } }); });
  cell(2, () => { g.translate(-S * .48, 0); g.strokeStyle = '#8a8a45'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(S * .95, 0); g.stroke(); for (let k = 0; k < 62; k++) { const u = 18 + k / 62 * S * .9, l = (120 + 90 * Math.sin(Math.min(1, k / 62 * 1.15) * 3.1)) * (.9 + R() * .15); for (const s of [-1, 1]) leaf(u, 0, s * (.95 - k / 62 * .45), l, 8, hsl(74 + R() * 16, 42, 20 + R() * 16)); } });
  cell(3, () => { twigs(5); spray(120, (x, y, a, t) => leaf(x, y, 1.57 + (R() - .5) * .7, 92 + R() * 40, 8, hsl(92 + R() * 16, 45, 13 + t * 15 + R() * 6))); });
  cell(4, () => { twigs(12); spray(120, (x, y, a, t) => { g.fillStyle = hsl(322 + R() * 14, 38 + R() * 16, 56 + t * 14 + R() * 10); for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 8, y + Math.sin(k * 1.257) * 8, 8.5, 0, 7); g.fill(); } g.fillStyle = '#f3e06a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }); });
  cell(5, () => { twigs(9); spray(48, (x, y, a, t) => { const l = 75, L = 18 + t * 12; for (let k = 0; k < 11; k++) for (const s of [-1, 1]) leaf(x + Math.cos(a) * k * 7, y + Math.sin(a) * k * 7, a + s * 1.1, 16, 4, hsl(86, 45, L + R() * 6)); }); spray(46, (x, y) => { g.fillStyle = hsl(8 + R() * 12, 88, 42 + R() * 14); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.257) * 8, y + Math.sin(k * 1.257) * 8, 9, 6, k * 1.257, 0, 7); g.fill(); } }); });
  // bark, tiled vertically
  g.save(); g.beginPath(); g.rect(2 * S, S, S, S); g.clip(); g.fillStyle = '#6a5a48'; g.fillRect(2 * S, S, S, S); for (let i = 0; i < 1500; i++) { const v = 50 + R() * 85; g.fillStyle = `rgba(${v * 1.05},${v * .92},${v * .76},.5)`; g.fillRect(2 * S + R() * S, S + R() * S, 2 + R() * 7, 14 + R() * 60); } g.restore();
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data; // bleed colour under transparent texels
  for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { const y = (i / 4 / c.width | 0) >= S, x = ((i / 4) % c.width / S) | 0; const q = y ? [[60, 78, 34], [150, 60, 28], [106, 90, 72], [60, 78, 34]] : [[58, 74, 32], [62, 80, 34], [86, 96, 42], [46, 68, 30]]; const k = y && x === 0 ? [226, 130, 190] : q[x]; p[i] = k[0]; p[i + 1] = k[1]; p[i + 2] = k[2]; }
  const T = texture({ w: c.width, h: c.height, fmt: 'srgb8', data: new Uint8Array(d.data.buffer), mips: true, levels: 8, aniso: 4 }); return T;
}
// vertex: x y z | nx ny nz | u v | ao, sway, kind   -> 11 floats
class TB {
  constructor(seed) { this.v = []; this.i = []; this.R = rng(seed); this.tips = []; }
  vert(p, n, u, v, ao, sw, k) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, ao, sw, k); return this.v.length / 11 - 1; }
  tube(a, b, ra, rb, seg) { const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let x = norm(cross(Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], d)); const y = cross(d, x), s = []; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (const [q, r, t] of [[a, ra, 0], [b, rb, L]]) for (let i = 0; i <= seg; i++) { const w = i / seg * 6.2832, c = Math.cos(w), e = Math.sin(w), n = [x[0] * c + y[0] * e, x[1] * c + y[1] * e, x[2] * c + y[2] * e]; s.push(this.vert([q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], n, .5 + (i / seg) * .24, .5 + ((q[1] * .9) % 1 + 1) % 1 * .0 + .02 + (t / L) * .44, .8, 0, 0)); } for (let i = 0; i < seg; i++) { const p = s[i], q = s[i + 1], r = s[seg + 1 + i], t = s[seg + 2 + i]; this.i.push(p, q, t, p, t, r); } }
  card(c, n, up, w, h, cell, ctr, sw, kind = 1) { const vr = .72 + this.R() * .42; const z = norm(n); let x = norm(cross(up, z)); const y = cross(z, x), u0 = (cell % 4) / 4 + .002, v0 = (cell >> 2) / 2 + .003, du = .246, dv = .494, out = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [c[0] + x[0] * a * w + y[0] * b * h, c[1] + x[1] * a * w + y[1] * b * h, c[2] + x[2] * a * w + y[2] * b * h]; const q = [p[0] - ctr[0], (p[1] - ctr[1]) * 1.25, p[2] - ctr[2]], l = Math.hypot(...q); const m = norm([q[0], q[1] + l * .15, q[2]]); const ao = Math.min(1, .28 + .8 * (l / ctr[3]) ** 1.5) * (.62 + .38 * Math.min(1, Math.max(0, (p[1] - ctr[1]) / ctr[3] + .6))); out.push(this.vert(p, m, u0 + (a + 1) / 2 * du, v0 + (1 - (b + 1) / 2) * dv, ao * vr, sw, kind)); } this.i.push(out[0], out[1], out[2], out[0], out[2], out[3]); }
}
// All trees are one metre tall here and scaled by their measured height.
function grow(sp, lod) {
  const b = new TB(11 + sp * 7), R = b.R, k = lod ? .36 : 1, big = lod ? 1.6 : 1; const seg = lod ? 4 : 7;
  if (sp === 2) { // coconut
    let p = [0, 0, 0]; const lean = [.09, 0, .04]; for (let i = 0; i < (lod ? 4 : 9); i++) { const n = lod ? 4 : 9, t = (i + 1) / n, q = [lean[0] * t * t, t * .80, lean[2] * t * t]; b.tube(p, q, .017 - .005 * i / n, .017 - .005 * t, seg); p = q; }
    const N = lod ? 11 : 24; for (let i = 0; i < N; i++) { const a = i * 2.399, e = .75 - 1.35 * (i / N), L = .15 + R() * .03; let c = [p[0], p[1], p[2]], el = e; const S = lod ? 2 : 3; for (let s = 0; s < S; s++) { const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], q = [c[0] + d[0] * L * 2 / S, c[1] + d[1] * L * 2 / S, c[2] + d[2] * L * 2 / S], sd = [-Math.sin(a), 0, Math.cos(a)], nn = cross(sd, d), W = .062; const u0 = .5 + .002 + s / S * .246, u1 = .5 + .002 + (s + 1) / S * .246, vv = []; for (const [pt, u] of [[c, u0], [q, u1]]) for (const h of [-1, 1]) { const m = norm([pt[0] - p[0], pt[1] - p[1] + .12, pt[2] - p[2]]); vv.push(b.vert([pt[0] + sd[0] * W * h, pt[1] + sd[1] * W * h - Math.abs(h) * .02, pt[2] + sd[2] * W * h], m, u, h < 0 ? .003 : .497, .55 + .45 * (e + .6) / 1.35, .6 + s * .4, 1)); } b.i.push(vv[0], vv[1], vv[3], vv[0], vv[3], vv[2]); c = q; el -= .42; } }
    return b;
  }
  if (sp === 3) { b.tube([0, 0, 0], [0, .95, 0], .012, .003, seg); const N = 150 * k | 0; for (let i = 0; i < N; i++) { const t = .10 + .88 * i / N, a = i * 2.399, r = .085 * Math.sin(Math.min(1, (1 - t) * 1.9 + .12) * 1.57); b.card([Math.cos(a) * r, t, Math.sin(a) * r], [Math.cos(a), .1, Math.sin(a)], [0, 1, 0], .058 * big, .075 * big, 3, [0, t, 0, .11], .5); } return b; }
  const P = [{ h: .36, sp: .95, up: .30, n: 5, dep: 4, leaf: .072, cell: 1, crown: [.62, .28, .74], N: 640 }, { h: .30, sp: .62, up: .75, n: 4, dep: 3, leaf: .072, cell: 0, crown: [.42, .36, .62], N: 520 }, , , { h: .34, sp: .62, up: .8, n: 4, dep: 3, leaf: .070, cell: 4, crown: [.40, .32, .66], N: 420 }, { h: .30, sp: 1, up: .32, n: 5, dep: 4, leaf: .075, cell: 5, crown: [.58, .24, .70], N: 520 }][sp];
  const branch = (a, d, l, r, dep) => { const q = [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l]; b.tube(a, q, r, r * .68, dep > 2 ? seg : Math.max(3, seg - 3)); if (dep <= (lod ? 1 : 0)) { b.tips.push(q); return; } const n = dep === P.dep ? P.n : 2 + (R() < .4 ? 1 : 0), o = R() * 6.28; for (let i = 0; i < n; i++) { const w = o + i / n * 6.28 + R() * .5, s = P.sp * (.55 + R() * .5), e = norm([d[0] * .8 + Math.cos(w) * s, d[1] * .55 + P.up * (.35 + R() * .5), d[2] * .8 + Math.sin(w) * s]); branch(q, e, l * (.62 + R() * .16), r * .62, dep - 1); } };
  branch([0, 0, 0], norm([.04, 1, .02]), P.h, .024, P.dep); const [cr, ch, cy] = P.crown, C = [0, cy - ch * .35, 0, cr], N = P.N * k | 0;
  for (let i = 0; i < N; i++) { let c; if (i < b.tips.length * 2 && R() < .8) { const t = b.tips[i % b.tips.length]; c = [t[0] + (R() - .5) * .12, t[1] + (R() - .3) * .08, t[2] + (R() - .5) * .12]; } else { const a = R() * 6.283, u = Math.sqrt(R()), y = Math.sqrt(1 - u * u) * (R() < .82 ? 1 : -.42) * (.72 + R() * .28); const wob = 1 + .16 * Math.sin(a * 3 + sp) + .1 * Math.sin(a * 5.3); c = [Math.cos(a) * u * cr * wob, cy + y * ch * (.9 + .2 * Math.sin(a * 4 + u * 5)), Math.sin(a) * u * cr * wob]; } c[1] = Math.min(c[1], 1); const o = norm([c[0], (c[1] - C[1]) * 1.4 + .15, c[2]]), j = [o[0] + (R() - .5) * 1.1, o[1] + (R() - .5) * 1.1, o[2] + (R() - .5) * 1.1], s = P.leaf * big * (.8 + R() * .5); b.card(c, j, norm([R() - .5, 1, R() - .5]), s, s, P.cell, C, .5 + R() * .5); }
  return b;
}
const SP = 6;
const VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec3 aX;layout(location=4) in vec4 i0;layout(location=5) in float i1;layout(location=6) in uvec4 i2;
#include <frame>
uniform mat4 uVP;uniform vec2 uCut;uniform int uSp;out vec3 vP,vN;out vec2 vU;out vec2 vA;flat out vec3 vC;
void main(){float h=i0.w,c=cos(i1),s=sin(i1);vec3 r=toRel(i0.xyz);float D=length(r.xz);if(D<uCut.x||D>=uCut.y){gl_Position=vec4(2.,2.,2.,1.);return;}
 float rs=float(i2.y)/255.;float wd=uSp==2||uSp==3?1.:mix(.85,1.25,rs)*mix(1.25,.9,smoothstep(6.,20.,h));vec3 q=vec3(aP.x*wd,aP.y,aP.z*wd)*h;vec3 p=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z);vec3 w=i0.xyz;
 float g=wind.z*(sin(TIME*1.3+w.x*.05+w.z*.07)*.6+sin(TIME*2.9+w.x*.21)*.3+.4);p.xz+=wind.xy*g*.022*h*aP.y*aP.y*2.;p+=aX.y*wind.z*.05*vec3(sin(TIME*5.1+aP.x*40.+w.x),sin(TIME*6.3+aP.z*43.+w.z)*.7,cos(TIME*4.7+aP.y*39.));
 vP=r+p;vN=vec3(c*aN.x+s*aN.z,aN.y,-s*aN.x+c*aN.z);vU=aU;vA=vec2(aX.x,aX.z);vC=vec3(.82+.36*rs,.86+.26*float(i2.z)/255.,.85);gl_Position=uVP*vec4(vP,1.);}`;
const FS = `in vec3 vP,vN;in vec2 vU,vA;flat in vec3 vC;
#include <frame>
#include <util>
#include <gout>
uniform sampler2D tLeaf;
void main(){vec4 t=texture(tLeaf,vU);float leaf=vA.y;if(leaf>.5){float a=t.a;float l=textureQueryLOD_(vU);a*=1.+l*.16;if(a<.40)discard;}
 vec3 c=t.rgb*(leaf>.5?vC*1.15:vec3(.8));vec3 n=normalize(vN);gOut(c,vA.x,n,leaf>.5?.62:.92,0.,leaf>.5?.75:0.,0.,leaf>.5?1.:0.);}`.replace('void main', 'float textureQueryLOD_(vec2 u){vec2 a=dFdx(u)*vec2(2048.,1024.),b=dFdy(u)*vec2(2048.,1024.);return max(0.,.5*log2(max(dot(a,a),dot(b,b))));}\nvoid main');
const DFS = `in vec3 vP,vN;in vec2 vU,vA;flat in vec3 vC;uniform sampler2D tLeaf;void main(){if(vA.y>.5&&texture(tLeaf,vU).a<.4)discard;}`;
// impostors: 8 views of each species, colour + normal
const IVS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec3 aX;uniform vec2 uA;out vec3 vN;out vec2 vU,vA;void main(){vec3 p=vec3(uA.x*aP.x+uA.y*aP.z,aP.y,-uA.y*aP.x+uA.x*aP.z);vN=vec3(uA.x*aN.x+uA.y*aN.z,aN.y,-uA.y*aN.x+uA.x*aN.z);vU=aU;vA=vec2(aX.x,aX.z);gl_Position=vec4(p.x/.72,p.y*1.9-.95,-p.z*.6,1.);}`;
const IFS = `in vec3 vN;in vec2 vU,vA;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;uniform sampler2D tLeaf;void main(){vec4 t=texture(tLeaf,vU);if(vA.y>.5&&t.a<.4)discard;o0=vec4(sqrt(t.rgb*(vA.y>.5?1.15:.8)),1.);o1=vec4(normalize(vN)*.5+.5,vA.x);}`;
const BVS = `layout(location=4) in vec4 i0;layout(location=5) in float i1;layout(location=6) in uvec4 i2;
#include <frame>
uniform mat4 uVP;uniform vec2 uCut;out vec3 vP;out vec2 vU;flat out vec4 vC;flat out vec2 vR;
void main(){vec3 r=toRel(i0.xyz);float D=length(r.xz);if(D<uCut.x||D>=uCut.y){gl_Position=vec4(2.,2.,2.,1.);return;}
 float h=i0.w;int sp=int(i2.x);float rs=float(i2.y)/255.;float wd=sp==2||sp==3?1.:mix(.85,1.25,rs)*mix(1.25,.9,smoothstep(6.,20.,h));vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));vec2 v=normalize(-r.xz);vec3 x=vec3(v.y,0.,-v.x);
 float a=atan(v.x,v.y)-i1;float f=fract(a/6.2831853+.0625+1.)*8.;float vi=floor(f);vP=r+x*(k.x*2.-1.)*.72*h*wd+vec3(0.,(k.y*1.0526-.0)*h,0.);vP.xz+=v*.15*h;vU=(vec2(vi,float(sp))+vec2(k.x,k.y))/vec2(8.,8.);vC=vec4(.82+.36*rs,.86+.26*float(i2.z)/255.,.85,1.);vR=v;gl_Position=uVP*vec4(vP,1.);}`;
const BFS = `in vec3 vP;in vec2 vU;flat in vec4 vC;flat in vec2 vR;
#include <frame>
#include <util>
#include <gout>
uniform sampler2D tI0,tI1;void main(){vec4 t=texture(tI0,vU);vec2 d=fwidth(vU)*vec2(2048.);float l=max(0.,log2(max(d.x,d.y)));if(t.a*(1.+l*.10)<.42)discard;vec4 q=texture(tI1,vU);vec3 n=q.xyz*2.-1.;n=normalize(vec3(vR.y*n.x+vR.x*n.z,n.y,-vR.x*n.x+vR.y*n.z));vec3 c=t.rgb/max(t.a,.3);c*=c;gOut(c*vC.rgb,q.a/max(t.a,.3),n,.7,0.,.7,0.,1.);}`;
export class Trees {
  constructor() { this.p = program('tree', VS, FS); this.pd = program('treeD', VS, DFS); this.pi = program('treeI', IVS, IFS); this.pb = program('treeB', BVS, BFS); this.pbd = program('treeBD', BVS, `in vec2 vU;uniform sampler2D tI0;void main(){if(texture(tI0,vU).a<.45)discard;}`); }
  init() {
    this.leaf = leafAtlas(); this.m = [];
    for (let s = 0; s < SP; s++) this.m.push([0, 1].map(l => { const b = grow(s, l), v = buffer(new Float32Array(b.v)), i = indexBuffer(new Uint32Array(b.i)); const A = [[v, [[0, 3, 'FLOAT', 0, 44, 0], [1, 3, 'FLOAT', 0, 44, 12], [2, 2, 'FLOAT', 0, 44, 24], [3, 3, 'FLOAT', 0, 44, 32]]]]; const o = { vao: vao(A, i), n: b.i.length }; gl.bindVertexArray(o.vao); for (const q of [4, 5, 6]) { gl.enableVertexAttribArray(q); gl.vertexAttribDivisor(q, 1); } gl.bindVertexArray(null); return o; }));
    const W = 2048; this.i0 = texture({ w: W, fmt: 'rgba8', mips: true, levels: 7 }); this.i1 = texture({ w: W, fmt: 'rgba8', mips: true, levels: 7 }); const z = texture({ w: W, fmt: 'd24', filter: 'nearest' }), R = target([this.i0, this.i1], z); bindTarget(R); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clearBufferfv(gl.COLOR, 0, [.25, .3, .15, 0]); gl.clearBufferfv(gl.COLOR, 1, [.5, .8, .5, 0]); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    this.pi.use().tex('tLeaf', this.leaf); for (let s = 0; s < SP; s++) for (let a = 0; a < 8; a++) { gl.viewport(a * 256, s * 256, 256, 256); const t = a / 8 * 6.2831853; this.pi.f('uA', Math.cos(t), -Math.sin(t)); const m = this.m[s][0]; gl.bindVertexArray(m.vao); for (const q of [4, 5, 6]) gl.disableVertexAttribArray(q); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); for (const q of [4, 5, 6]) gl.enableVertexAttribArray(q); } gl.enable(gl.CULL_FACE); genMips(this.i0); genMips(this.i1); gl.deleteFramebuffer(R.f); gl.deleteTexture(z.t);
    this.bv = gl.createVertexArray(); gl.bindVertexArray(this.bv); for (const q of [4, 5, 6]) { gl.enableVertexAttribArray(q); gl.vertexAttribDivisor(q, 1); } gl.bindVertexArray(null);
  }
  // instances in one buffer, sorted by chunk then species; o = first instance
  point(buf, o) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); const b = o * 24; gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 24, b); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 24, b + 16); gl.vertexAttribIPointer(6, 4, gl.UNSIGNED_BYTE, 24, b + 20); }
}
