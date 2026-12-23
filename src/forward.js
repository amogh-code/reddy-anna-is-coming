// Things drawn over the lit picture: rain, lamp glow, dust, splashes.
import { gl, program, buffer, vao } from './gl.js';
const RV = `layout(location=0) in vec4 a0;
#include <frame>
out float vA;void main(){vec3 B=vec3(26.,16.,26.);vec3 v=vec3(wind.x*3.*wind.z,-9.5-2.*a0.w,wind.y*3.*wind.z);vec3 w=a0.xyz*B+v*TIME;vec3 c=camW();vec3 p=mod(w-c+B*.5,B)-B*.5;p.y+=2.;float k=float(gl_VertexID&1),t=float(gl_VertexID>>1);vec3 q=p+v*.028*t;vec3 s=normalize(cross(v,p+vec3(0.,0.,1e-3)));float D=length(p);q+=s*(k-.5)*max(.004,D*jit.w*res.w*1.3);vA=wet.z*(.10+.10*NIGHT)*smoothstep(.6,2.5,D)*smoothstep(15.,8.,D)*step(a0.w,wet.z+.1);gl_Position=VP*vec4(q,1.);}`;
const RF = `in float vA;out vec4 o;
#include <frame>
void main(){vec3 c=mix(vec3(.9,.95,1.)*.9*(1.-NIGHT),vec3(.5,.42,.3)*.25,NIGHT)+misc.w*2.;o=vec4(c*vA,vA*.5);}`;
const GV = `layout(location=0) in vec4 a0;layout(location=1) in vec4 a1;
#include <frame>
out vec2 vU;flat out vec4 vC;void main(){vec3 p=a0.xyz;float D=length(p);vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vU=k;vec4 c=VP*vec4(p-normalize(p)*.35,1.);float s=a0.w*(1.+wet.z*.5);c.xy+=k*vec2(s*res.y/res.x,s)/jit.w;vC=a1;gl_Position=c;}`;
const GF = `in vec2 vU;flat in vec4 vC;out vec4 o;void main(){float r=length(vU);float g=max(0.,1.-r);g=g*g*g*.35+exp(-r*r*60.)*1.2;o=vec4(vC.rgb*g,0.);}`;
const PV = `layout(location=0) in vec4 a0;layout(location=1) in vec4 a1;
#include <frame>
out vec2 vU;flat out vec4 vC;void main(){vec3 p=toRel(a0.xyz);vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vU=k;vec3 r=vec3(V[0].x,V[1].x,V[2].x),u=vec3(V[0].y,V[1].y,V[2].y);vC=a1;gl_Position=VP*vec4(p+(r*k.x+u*k.y)*a0.w,1.);}`;
const PF = `in vec2 vU;flat in vec4 vC;out vec4 o;void main(){float a=vC.a*pow(max(0.,1.-dot(vU,vU)),1.5);o=vec4(vC.rgb*a,a);}`;
export class Forward {
  constructor() { this.pr = program('rain', RV, RF); this.pg = program('glow', GV, GF); this.pp = program('puff', PV, PF); const n = 5200, d = new Float32Array(n * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random(); this.rn = n; this.rv = vao([[buffer(d), [[0, 4, 'FLOAT', 0, 16, 0, 1]]]]); const mk = c => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, c * 32, gl.DYNAMIC_DRAW); return { b, v: vao([[b, [[0, 4, 'FLOAT', 0, 32, 0, 1], [1, 4, 'FLOAT', 0, 32, 16, 1]]]]), f: new Float32Array(c * 8), c }; }; this.g = mk(420); this.q = mk(300); this.p = []; }
  puff(x, y, z, vx, vy, vz, s, gr, life, c, a, grav = 0) { if (this.p.length < 300) this.p.push({ x, y, z, vx, vy, vz, s, gr, life, t: 0, c, a, grav }); }
  step(dt) { for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.t += dt; if (p.t > p.life) { this.p.splice(i, 1); continue; } p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.gr * dt; } }
  draw(pl, app) {
    const E = app.env, c = pl.cam; if (E.lamps > .02) { const L = [], f = this.g.f; let n = 0; const add = (p, s, col) => { if (n >= this.g.c) return; const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], d = Math.hypot(x, y, z); if (d > 900 || d < 1.5) return; f.set([x, y, z, s * (.55 + 6 / d) * .055 * (1 + E.dust), col[0], col[1], col[2], 1], n++ * 8); }; const k = E.lamps * (1 / (1 + 0)), q = app.w.lamps(c[0], c[2], 420, []); if (E.power > .3) for (const l of q) if (l.d < 330) add(l.p, l.big ? 1.2 : .9, (l.big ? [5, 3.7, 2.1] : [3.2, 2, 1]).map(v => v * k)); for (const v of app.tr.v) { if (v.id % 9 === 0) continue; const x = -Math.sin(v.yaw), z = -Math.cos(v.yaw), w = v.wd < 1 ? [0] : [-v.wd * .33, v.wd * .33]; const face = (c[0] - v.x) * x + (c[2] - v.z) * z; for (const s of w) if (face > 0) add([v.x + x * v.len * .52 - z * s, v.y + .78, v.z + z * v.len * .52 + x * s], .9, [4.5 * k, 4 * k, 3.3 * k]); else add([v.x - x * v.len * .52 - z * s, v.y + .78, v.z - z * v.len * .52 + x * s], .4, [(.7 + v.brake * 2) * k, .03, .02]); } if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.g.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, n * 8); this.pg.use(); gl.bindVertexArray(this.g.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } }
    if (this.p.length) { const f = this.q.f, sun = E.sunC, L = [0, 1, 2].map(i => (sun[i] * .10 + .5 * (1 - E.night) + .02)); this.p.forEach((p, i) => { const a = p.a * (1 - p.t / p.life); f.set([p.x, p.y, p.z, p.s, p.c[0] * L[0], p.c[1] * L[1], p.c[2] * L[2], a], i * 8); }); gl.bindBuffer(gl.ARRAY_BUFFER, this.q.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, this.p.length * 8); this.pp.use(); gl.bindVertexArray(this.q.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.p.length); }
    if (E.rain > .03) { gl.disable(gl.CULL_FACE); this.pr.use(); gl.bindVertexArray(this.rv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(this.rn * Math.min(1, E.rain + .15))); gl.enable(gl.CULL_FACE); }
  }
}
