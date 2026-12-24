// Sky: atmosphere, clouds drawn a slice at a time into a dome map, and a small blurred map for ambient light.
import { gl, program, fsProgram, texture, target, bindTarget, drawFS, depthState, genMips } from './gl.js';

const NOISE2D = `in vec2 uv;out vec4 o;
#include <util>
vec2 g(vec2 p,float n){p=mod(p,n);float a=6.2831853*h21(p+n*3.1);return vec2(cos(a),sin(a));}
float per(vec2 x,float n){vec2 i=floor(x),f=x-i,u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(g(i,n),f),dot(g(i+vec2(1,0),n),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1),n),f-vec2(0,1)),dot(g(i+1.,n),f-1.),u.x),u.y);}
float fb(vec2 x,float n,int k){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*per(x*n,n);n*=2.;a*=.5;}return s;}
vec2 wor(vec2 x,float n){x*=n;vec2 i=floor(x),f=x-i;float a=9.,b=9.;for(int y=-1;y<2;y++)for(int k=-1;k<2;k++){vec2 c=vec2(k,y),q=c+h22(mod(i+c,n)+n*7.7)-f;float d=dot(q,q);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
void main(){vec2 w=wor(uv+.02*vec2(fb(uv+.3,8.,3),fb(uv+.7,8.,3)),12.),w2=wor(uv,48.);
o=vec4(sat(fb(uv,5.,7)*1.15+.5),sat(fb(uv+.51,40.,4)*1.3+.5),sat(1.-smoothstep(0.,.09,(w.y-w.x))),sat(w2.x));}`;

const NOISE3D = `in vec2 uv;out vec4 o;uniform float z;uniform float N;
#include <util>
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float w3(vec3 x,float n){x*=n;vec3 i=floor(x),f=x-i;float d=9.;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){vec3 k=vec3(a,b,c),q=k+h33(mod(i+k,n)+n)-f;d=min(d,dot(q,q));}return 1.-sat(sqrt(d));}
float gr(vec3 i,vec3 f,float n){vec3 r=h33(mod(i,n)+n*2.)*2.-1.;return dot(normalize(r+1e-4),f);}
float p3(vec3 x,float n){x*=n;vec3 i=floor(x),f=x-i,u=f*f*(3.-2.*f);float s=0.;for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2);vec3 w=mix(1.-u,u,c);s+=w.x*w.y*w.z*gr(i+c,f-c,n);}return s;}
void main(){vec3 p=vec3(uv,z);float w=w3(p,4.)*.6+w3(p,8.)*.27+w3(p,16.)*.13,f=p3(p,4.)*.6+p3(p,8.)*.3+p3(p,16.)*.15;
o=vec4(sat(mix(w,1.,sat(f+.42))*.98),w3(p,8.)*.62+w3(p,16.)*.25+w3(p,30.)*.13,w3(p,16.)*.7+w3(p,31.)*.3,1.);}`;

const ATM = `in vec2 uv;out vec4 o;
#include <frame>
#include <util>
#include <dome>
#include <atmos>
uniform float uMie;
void main(){vec3 T,d=domeDir(uv);vec3 L=atmosphere(d,sunR.xyz,uMie,T)*22.;
 // night: air glow and the orange dome of city light
 float n=NIGHT;L+=n*(vec3(.0016,.0022,.0042)+vec3(.030,.019,.011)*misc.y*exp(-d.y*5.)*(.35+fog.z));
 o=vec4(L,lum(T));}`;

const CLOUD = `in vec2 uv;out vec4 o;
#include <frame>
#include <util>
#include <dome>
#include <atmos>
#include <cloudmap>
uniform sampler3D tN3;uniform sampler2D tAtm;uniform float uMie;uniform float uStorm;
const float B=1500.,H=1250.;
float den(vec3 p,float lod){float h=sat((p.y-B)/H);vec4 wv=textureLod(tN3,vec3(p.x+cloudO.x,p.y*1.3,p.z+cloudO.y)/4700.,1.);float c=cloudAmt(p.xz+(wv.rg-.55)*vec2(1700.,-1700.)*(.25+h));if(c<=0.)return 0.;c*=1.-.42*h*h*(1.-uStorm*.7);
 float prof=smoothstep(0.,.10,h)*smoothstep(1.,.35+.4*uStorm,h);vec3 q=vec3(p.x+cloudO.x,p.y,p.z+cloudO.y);vec4 n=textureLod(tN3,q*vec3(1.,1.5,1.)/3900.,lod);
 float b=n.r*.75+n.g*.25;float d=sat((b*prof-(1.-c*.92))/(max(c*.92,.05)));if(d<=0.)return 0.;
 vec4 m=textureLod(tN3,q/1050.+vec3(0,TIME*.002,0),lod);d=sat(d-(m.b*.55+m.g*.45)*.36*(1.-d));return d*(.35+h*.9);}
float hg(float c,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
void main(){vec3 d=domeDir(uv);o=vec4(0.,0.,0.,1.);if(d.y<.006)return;
 float R=Re;vec3 e=vec3(0.,Re,0.);float t0=sph(e,d,Re+B).y,t1=sph(e,d,Re+B+H).y;if(t0>70000.)return;
 vec3 cp=vec3(camW().x,0.,camW().z);const int N=56;float dt=(min(t1,t0+8000.)-t0)/float(N),t=t0+dt*fract(ign(gl_FragCoord.xy)+.618*mod(jit.z,16.));
 float c=dot(d,sunD.xyz);float ph=mix(hg(c,.72),hg(c,-.18),.38)+.35*hg(c,.93);
 vec3 sc=sunC.rgb*(sunD.w>.5?1.:.6);vec3 amb=textureLod(tAtm,vec2(.25,.93),0.).rgb*.55+textureLod(tAtm,vec2(.75,.55),0.).rgb*.45;amb+=vec3(.05,.032,.018)*NIGHT*misc.y*.35;
 vec3 L=vec3(0.);float T=1.,first=-1.;
 for(int i=0;i<N;i++){vec3 q=e+d*t;float alt=length(q)-Re;vec3 p=vec3(cp.x+d.x*t,alt,cp.z+d.z*t);float s=den(p,t>20000.?2.:0.);
  if(s>.002){if(first<0.)first=t;float od=0.,ls=60.;vec3 lp=p;for(int k=0;k<5;k++){lp+=sunD.xyz*ls;od+=den(lp,1.)*ls;ls*=1.75;}
   float ex=s*.045,bs=od*.045;float be=exp(-bs)*.75+exp(-bs*.22)*.3;float pw=1.-exp(-s*9.);float h=sat((alt-B)/H);
   vec3 S=sc*ph*be*mix(1.,pw,.55)*3.2+amb*(.32+.68*h)*1.15*(1.-.55*uStorm)+vec3(3.,3.4,5.)*misc.w*(1.-h)*.6;
   float st=exp(-ex*dt);L+=T*S*(1.-st);T*=st;if(T<.02)break;}
  t+=dt;}
 T=T<.02?0.:T;if(first>0.){float f=exp(-first*(1.3e-5+fog.x*.10));vec3 hz=textureLod(tAtm,uv,0.).rgb;L=mix(hz*(1.-T),L,f);}
 o=vec4(L,T);}`;

const COMP = `in vec2 uv;out vec4 o;
#include <frame>
#include <util>
#include <dome>
uniform sampler2D tAtm,tCA,tCB;uniform float uMix;
vec4 cl(vec2 p){return mix(textureLod(tCA,p,0.),textureLod(tCB,p,0.),uMix);}
void main(){vec2 e=.75/vec2(textureSize(tCA,0));vec4 a=textureLod(tAtm,uv,0.),c=cl(uv)*.28;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;c+=cl(uv+d*e)*.13+cl(uv+vec2(d.x,-d.y).yx*vec2(i<2?1.9:0.,i<2?0.:1.9)*e)*.05;}o=vec4(a.rgb*c.a+c.rgb,c.a*a.a);}`;

// Octahedral map of what a surface sees: dome above, average city below.
const ENV = `in vec2 uv;out vec4 o;
#include <frame>
#include <util>
#include <dome>
uniform sampler2D tDome;uniform vec3 uGnd;
void main(){vec3 d=octD(uv);vec3 s=vec3(0.);for(int i=0;i<4;i++){vec3 q=normalize(d+(vec3(h21(gl_FragCoord.xy+float(i)*7.),h21(gl_FragCoord.yx+float(i)*3.),h21(gl_FragCoord.xy-float(i)*5.))-.5)*.06);q.y=max(q.y,.004);s+=min(textureLod(tDome,domeUV(q),2.).rgb,vec3(30.));}s*=.25;
 vec3 g=uGnd;o=vec4(mix(g,s,smoothstep(-.03,.05,d.y)),1.);}`;
const BLUR = `in vec2 uv;out vec4 o;
#include <util>
uniform sampler2D tS;uniform float uR,uL;
void main(){vec3 n=octD(uv),u=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),v=cross(n,u),s=vec3(0.);float w=0.;
 for(int i=0;i<40;i++){float a=(float(i)+.5)/40.,r=sqrt(a)*uR,p=float(i)*2.3999632;float z=sqrt(max(0.,1.-min(r*r,1.)));vec3 d=normalize(n*max(z,.02)+(u*cos(p)+v*sin(p))*r);float k=max(dot(d,n),.01);s+=textureLod(tS,octE(d),uL).rgb*k;w+=k;}
 o=vec4(s/w,1.);}`;

export class Sky {
  constructor() {
    this.noise = texture({ w: 1024, fmt: 'rgba8', wrap: 'repeat', mips: true, aniso: 4 });
    this.n3 = texture({ w: 96, h: 96, d: 96, vol: true, fmt: 'rgba8', wrap: 'repeat', mips: true });
    this.atm = texture({ w: 192, h: 96, fmt: 'rgba16f', wrapS: 'repeat' }); this.atmT = target([this.atm]);
    this.DW = 2048; this.DH = 512; const c = () => { const t = texture({ w: this.DW, h: this.DH, fmt: 'rgba16f', wrapS: 'repeat' }); return { t, r: target([t]) }; };
    this.c = [c(), c(), c()]; this.dome = texture({ w: this.DW, h: this.DH, fmt: 'rgba16f', mips: true, levels: 6, wrapS: 'repeat' }); this.domeT = target([this.dome]);
    this.env = texture({ w: 64, fmt: 'rgba16f', mips: true, levels: 5 }); this.envSrc = texture({ w: 64, fmt: 'rgba16f', mips: true }); this.envSrcT = target([this.envSrc]);
    this.envT = [0, 1, 2, 3, 4].map(l => target([this.env], null, -1, l));
    this.pN2 = fsProgram('noise2', NOISE2D); this.pN3 = fsProgram('noise3', NOISE3D); this.pA = fsProgram('atm', ATM); this.pC = fsProgram('cloud', CLOUD); this.pX = fsProgram('domecomp', COMP); this.pE = fsProgram('env', ENV); this.pB = fsProgram('envblur', BLUR);
    this.slot = 0; this.a = 0; this.b = 1; this.w = 2; this.mie = 4e-6; this.storm = 0; this.gnd = [.2, .19, .17]; this.first = true;
  }
  init() {
    depthState(null, false); gl.disable(gl.BLEND);
    let r = target([this.noise]); bindTarget(r); this.pN2.use(); drawFS(); gl.deleteFramebuffer(r.f); genMips(this.noise);
    this.pN3.use(); for (let z = 0; z < 96; z++) { r = target([this.n3], null, z); bindTarget(r); gl.viewport(0, 0, 96, 96); this.pN3.f('z', (z + .5) / 96); drawFS(); gl.deleteFramebuffer(r.f); } genMips(this.n3);
  }
  slice(i, all) {
    const R = this.c[this.w].r; bindTarget(R); const nx = 8, ny = 4, w = this.DW / nx, h = this.DH / ny;
    this.pC.use().tex('tNoise', this.noise).tex('tN3', this.n3).tex('tAtm', this.atm).f('uMie', this.mie).f('uStorm', this.storm);
    if (all) { drawFS(); return; }
    gl.enable(gl.SCISSOR_TEST); gl.scissor((i % nx) * w, Math.floor(i / nx) * h, w, h); drawFS(); gl.disable(gl.SCISSOR_TEST);
  }
  // One slice of clouds per frame; everything else is small enough to redo on a rota.
  update(frame, force) {
    depthState(null, false); gl.disable(gl.BLEND);
    if (force || this.first || frame % 16 === 0) { bindTarget(this.atmT); this.pA.use().f('uMie', this.mie); drawFS(); }
    if (force || this.first) { this.slice(0, true); [this.a, this.b, this.w] = [this.w, this.w, this.b === this.w ? this.a : this.b]; if (this.w === this.a) this.w = (this.a + 1) % 3; this.slot = 0; }
    else { this.slice(this.slot++); if (this.slot === 32) { const o = this.a; this.a = this.b; this.b = this.w; this.w = [0, 1, 2].find(k => k !== this.a && k !== this.b); this.slot = 0; } }
    if (force || this.first || frame % 2 === 0) { bindTarget(this.domeT); this.pX.use().tex('tAtm', this.atm).tex('tCA', this.c[this.a].t).tex('tCB', this.c[this.b].t).f('uMix', this.slot / 32); drawFS(); genMips(this.dome); }
    if (force || this.first || frame % 8 === 3) {
      bindTarget(this.envSrcT); this.pE.use().tex('tDome', this.dome).f('uGnd', ...this.gnd); drawFS(); genMips(this.envSrc);
      this.pB.use().tex('tS', this.envSrc); [0.02, .16, .38, .7, 1].forEach((r, l) => { bindTarget(this.envT[l]); this.pB.f('uR', r).f('uL', [0, 1, 2, 2.5, 3][l]); drawFS(); });
    }
    this.first = false;
  }
}
