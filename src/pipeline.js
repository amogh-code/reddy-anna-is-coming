// Deferred pipeline: shadows, g-buffer, ambient occlusion, lighting with screen reflections, temporal upscaling, bloom, tone.
import { gl, caps, fsProgram, texture, target, bindTarget, freeTarget, drawFS, depthState, farZ, upload, genMips } from './gl.js';
import { M4, mul, persp, ortho, lookDir, invert, planes, norm, clamp } from './math.js';

const AO = `in vec2 uv;out vec2 o;
#include <frame>
#include <util>
#include <gin>
vec3 P(vec2 u){return relPos(u,textureLod(tZ,u,0.).r);}
void main(){float z=textureLod(tZ,uv,0.).r;if(ISSKY(z)){o=vec2(1.,0.);return;}
 vec3 p=relPos(uv,z);float D=length(p);vec3 v=-p/D,n=octD(textureLod(tG1,uv,0.).rg);
 float R=1.6+min(D*.03,3.),px=R/(D*jit.w)*.5;px=clamp(px,3.*res.w,.22);float a0=ign(gl_FragCoord.xy+5.588238*mod(jit.z,32.)),r0=fract(ign(gl_FragCoord.yx+31.7)+.618*mod(jit.z,32.)),vis=0.;
 for(int s=0;s<2;s++){float a=(float(s)+a0)*1.5707963;vec2 dir=vec2(cos(a),sin(a));vec2 du=dir*px*vec2(res.y/res.x,1.);
  vec3 sd=normalize(P(uv+dir*res.zw*1.5)-p+1e-5);vec3 pl=normalize(cross(sd,v)+1e-6);vec3 np=n-pl*dot(n,pl);float nl=length(np);vec3 tg=cross(v,pl);tg=-tg;float gm=sign(dot(np,tg))*acos(clamp(dot(np,v)/max(nl,1e-3),-1.,1.));
  float h1=-1.,h2=-1.;for(int i=0;i<4;i++){float t=sq((float(i)+r0)/4.)+.02;vec3 a1=P(uv+du*t)-p,b1=P(uv-du*t)-p;float la=length(a1),lb=length(b1);
   h1=max(h1,mix(-1.,dot(a1,v)/la,sat(1.6-la/R*1.2)));h2=max(h2,mix(-1.,dot(b1,v)/lb,sat(1.6-lb/R*1.2)));}
  float s1=dot(sd,tg)>0.?1.:-1.;float th1=acos(clamp(h1,-1.,1.)),th2=acos(clamp(h2,-1.,1.));float A=s1>0.?th1:th2,B=s1>0.?th2:th1;
  A=gm+min(A-gm,PI*.5);B=gm+max(-B-gm,-PI*.5);vis+=nl*.25*((-cos(2.*A-gm)+cos(gm)+2.*A*sin(gm))+(-cos(2.*B-gm)+cos(gm)+2.*B*sin(gm)));}
 o=vec2(sat(vis*.5),D/400.);}`;
const AOB = `in vec2 uv;out vec2 o;uniform sampler2D tA;uniform vec2 uD;void main(){vec2 c=texture(tA,uv).rg;float s=c.r,w=1.;for(int i=-3;i<4;i++){if(i==0)continue;vec2 q=texture(tA,uv+uD*float(i)).rg;float k=exp(-float(i*i)*.12)*max(0.,1.-abs(q.g-c.g)/(c.g*.06+1e-5));s+=q.r*k;w+=k;}o=vec2(s/w,c.g);}`;

const LIGHT = `in vec2 uv;layout(location=0) out vec4 o;
#include <frame>
#include <util>
#include <gin>
#include <brdf>
#include <dome>
#include <cloudmap>
#include <fogfn>
uniform sampler2D tAO,tDome,tEnv,tPrev;uniform sampler2DArrayShadow tSh;uniform mat4 uSh[4];uniform vec4 uShR;uniform sampler2D tLi;uniform highp usampler2D tLG;uniform vec4 uLG;uniform int uDbg;uniform vec4 uHead[4];uniform vec4 uHeadC;
float pcf(int c,vec3 q,float r,float a){float s=0.;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));for(int i=0;i<6;i++){float f=(float(i)+.5)/6.;float g=float(i)*2.3999632;vec2 k=m*vec2(cos(g),sin(g))*sqrt(f)*r;s+=texture(tSh,vec4(q.xy+k,float(c),q.z));}return s/6.;}
float shadow(vec3 p,vec3 n,float D){float a=6.2831853*ign(gl_FragCoord.xy+5.588238*mod(jit.z,64.)),nl=sat(1.-dot(n,sunD.xyz));
 for(int c=0;c<4;c++){float R=uShR[c];vec3 q=(uSh[c]*vec4(p+n*(R/900.)*(.35+nl*1.6),1.)).xyz;vec3 e=abs(q-.5);if(max(e.x,e.y)<.485&&e.z<.5){float s=pcf(c,q-vec3(0,0,.00025),(c==0?.0026:c==1?.0011:.0008),a);if(c==3){s=mix(s,1.,smoothstep(.42,.485,max(e.x,e.y)));}return s;}}return 1.;}
float contact(vec3 p,float D){float L=min(.05+D*.012,.9),s=ign(gl_FragCoord.xy+2.1*mod(jit.z,32.));for(int i=0;i<7;i++){float t=(float(i)+s)/7.;vec3 q=p+sunD.xyz*L*t;vec4 c=VP*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float z=textureLod(tZ,u,0.).r;if(ISSKY(z))continue;float d=length(relPos(u,z)),e=length(q)-d;if(e>.012*(1.+D*.05)&&e<.16+D*.02)return .25;}return 1.;}
vec4 ssr(vec3 p,vec3 r,float rough){float s=ign(gl_FragCoord.xy+3.7*mod(jit.z,32.));float t=.12,pt=0.;vec2 hu=vec2(-1.);float st=.22+length(p)*.012;
 for(int i=0;i<22;i++){float tt=t+st*s;vec3 q=p+r*tt;vec4 c=VP*vec4(q,1.);if(c.w<=0.)break;vec2 u=c.xy/c.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float z=textureLod(tZ,u,0.).r;if(!ISSKY(z)){float d=length(relPos(u,z)),e=length(q)-d;if(e>0.&&e<st*2.2+.3){float a=pt,b=tt;for(int k=0;k<4;k++){float m=(a+b)*.5;vec3 g=p+r*m;vec4 h=VP*vec4(g,1.);vec2 w=h.xy/h.w*.5+.5;float y=textureLod(tZ,w,0.).r;if(!ISSKY(y)&&length(g)>length(relPos(w,y)))b=m;else a=m;u=w;}hu=u;t=b;break;}}pt=tt;t+=st;st*=1.28;}
 if(hu.x<0.)return vec4(0.);vec4 c=PVP*vec4(p+r*t,1.);vec2 w=c.xy/c.w*.5+.5;vec2 e=smoothstep(vec2(0.),vec2(.08),w)*smoothstep(vec2(0.),vec2(.08),1.-w);return vec4(min(textureLod(tPrev,w,rough*5.).rgb,vec3(60.)),e.x*e.y);}
vec3 stars(vec3 d){if(d.y<0.)return vec3(0.);vec3 q=d*170.;vec3 i=floor(q);vec3 r=h31(dot(i,vec3(1.,57.,113.)));float m=smoothstep(.985,1.,r.x);float k=max(0.,1.-length(fract(q)-.5-(r-.5)*.3)*3.4);return vec3(1.,.95,.9)*m*k*k*.05*smoothstep(.0,.4,d.y);}
void main(){float z=textureLod(tZ,uv,0.).r;vec3 d=rayDir(uv);
 if(ISSKY(z)){vec4 s=textureLod(tDome,domeUV(d),0.);vec3 c=s.rgb;float k=dot(d,sunR.xyz);if(sunR.y>-.05){float a=smoothstep(.999945,.999972,k);c+=s.a*(a*6000.+30.*exp(-(1.-k)*9000.))*vec3(1.,.75,.5)*(.2+sunC.rgb/max(1.,lum(sunC.rgb)))*(1.-NIGHT);}
  if(NIGHT>.3){float m=dot(d,sunD.xyz);if(sunD.w<.5){float a=smoothstep(.99995,.99997,m);vec2 q=octE(d)*900.;c+=s.a*(a*(.9+.5*h21(floor(q*3.)))*vec3(1.,.96,.88)*1.6+.02*exp(-(1.-m)*2600.));}c+=stars(d)*s.a*NIGHT*(1.-.7*fog.z);}
  c+=misc.w*vec3(.5,.55,.8)*.5;vec4 f=vec4(0,0,0,1);o=vec4(c,1.);return;}
 vec3 p=relPos(uv,z);float D=length(p);vec3 V=-p/D;vec4 a=textureLod(tG0,uv,0.),b=textureLod(tG1,uv,0.),c=textureLod(tG2,uv,0.);
 vec3 alb=a.rgb*a.rgb,N=octD(b.rg);float rough=max(b.b,.03),mat=floor(b.a*3.+.5),metal=c.r,trans=c.g,em=emisD(c.b),nv=dot(N,V);
 if(nv<0.){N=normalize(N-V*nv*1.02);nv=max(dot(N,V),.001);}
 vec3 f0=mix(vec3(.04),alb,metal);
 // depth-aware upsample of the half-size occlusion
 float ao=1.;{vec2 h=res.zw*2.;vec2 g=uv/h-.5,f=fract(g);vec2 bs=(floor(g)+.5)*h;float s=0.,w=0.;for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1);vec2 q=textureLod(tAO,bs+k*h,0.).rg;float e=(k.x>0.?f.x:1.-f.x)*(k.y>0.?f.y:1.-f.y)+.02;e*=1./(.001+abs(q.g-D/400.)*400./(D*.02+.02));s+=q.r*e;w+=e;}ao=s/w;}
 ao*=a.a;vec3 mao=ao/(ao+(1.-ao)*mix(vec3(1.),1./(1.-.72*alb),.8)+1e-4);
 // main light
 float nl=dot(N,sunD.xyz);float sh=0.;if(nl>0.||trans>0.){sh=shadow(p,N,D);if(sh>0.&&D<90.)sh*=mix(contact(p,D),1.,smoothstep(50.,90.,D));sh*=cloudShade(p);}
 vec3 L=direct(N,V,sunD.xyz,alb,f0,rough,metal)*sunC.rgb*sh;
 if(trans>0.){float w=pow(sat(dot(V,-sunD.xyz)*.5+.5),3.);vec3 tc=alb*vec3(1.05,1.15,.55);L+=tc*trans*sunC.rgb*sh*(.10+.34*w+.22*sat(-nl))/PI*2.;}
 // sky light
 vec3 up=vec3(0.,1.,0.);vec3 E=textureLod(tEnv,octE(N),4.).rgb;if(trans>0.)E=mix(E,textureLod(tEnv,octE(up),4.).rgb,.35*trans);L+=alb*(1.-metal)*E*mao;
 vec3 r=reflect(-V,N);float so=sat(pow(sat(nv)+ao,exp2(-16.*rough-1.))-1.+ao);vec3 rs;if(rough<.12&&r.y>0.)rs=mix(min(textureLod(tDome,domeUV(r),rough*20.).rgb,vec3(40.)),textureLod(tEnv,octE(r),rough*4.).rgb,smoothstep(.06,.12,rough));else rs=textureLod(tEnv,octE(r),min(rough*4.6,4.)).rgb;
 vec3 eb=envBRDF(f0,rough,nv);
#ifdef SSR
 if(rough<.42&&D<160.){vec4 s=ssr(p+N*.02*(1.+D*.05),r,rough);float k=s.a*(1.-smoothstep(.28,.42,rough))*(1.-smoothstep(100.,160.,D));rs=mix(rs*so,s.rgb,k);so=1.;}
#endif
 L+=rs*eb*so;
 // lamps, headlights and shop lights from a grid around the camera
 if(uLG.w>0.){vec2 g=(camW().xz+p.xz-uLG.xy)/uLG.z;if(g.x>=0.&&g.y>=0.&&g.x<64.&&g.y<64.){for(int k=0;k<2;k++){uvec4 ix=texelFetch(tLG,ivec2(int(g.x)+k*64,int(g.y)),0);for(int j=0;j<4;j++){uint q=ix[j];if(q==0u)break;int n=int(q)-1;vec4 A=texelFetch(tLi,ivec2(0,n),0),B=texelFetch(tLi,ivec2(1,n),0),C=texelFetch(tLi,ivec2(2,n),0);
   vec3 l=A.xyz-p;float d2=dot(l,l);if(d2>A.w*A.w)continue;float dd=sqrt(d2);l/=dd;float at=sq(sat(1.-sq(d2/(A.w*A.w))))/(d2+.25);float cn=C.w>-1.?smoothstep(C.w,C.w+(1.-C.w)*.55,dot(-l,C.xyz)):1.;if(cn<=0.)continue;
   L+=(direct(N,V,l,alb,f0,max(rough,.08),metal)+(trans>0.?alb*trans*.12:vec3(0.)))*B.rgb*at*cn*mix(1.,ao,.5);}}}}
 L+=alb*em*(em>0.?1.:0.);
 L+=misc.w*alb*(.3+.7*sat(N.y))*vec3(6.,6.6,9.)*ao;
 vec3 hz=textureLod(tDome,vec2(domeUV(vec3(d.x,.0,d.z)).x,.16),4.).rgb;vec4 f=airFog(p,hz,sunC.rgb*.10*(1.-NIGHT));L=L*f.a+f.rgb;
 if(uDbg==1)L=alb;if(uDbg==2)L=N*.5+.5;if(uDbg==3)L=vec3(ao);if(uDbg==4)L=vec3(rough);if(uDbg==5)L=vec3(sh);
 o=vec4(max(L,vec3(0.)),1.);}`;

const TAA = `in vec2 uv;layout(location=0) out vec4 o;
#include <frame>
#include <util>
#include <gin>
uniform sampler2D tC,tH,tV;uniform vec4 uO;uniform float uReset;
vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 cy(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 ti(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
vec3 cat(vec2 u){vec2 p=u*uO.xy,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;vec2 a=(c-1.)*uO.zw,b=(c+w2/w12)*uO.zw,d=(c+2.)*uO.zw;
 vec3 s=vec3(0.);float w=0.;
 #define S(x,y,k) {float q=k;s+=tm(textureLod(tH,vec2(x,y),0.).rgb)*q;w+=q;}
 S(b.x,a.y,w12.x*w0.y) S(a.x,b.y,w0.x*w12.y) S(b.x,b.y,w12.x*w12.y) S(d.x,b.y,w3.x*w12.y) S(b.x,d.y,w12.x*w3.y) return max(s/w,vec3(0.));}
void main(){vec2 ip=uv*res.xy;vec2 j=jit.xy*.5*res.xy;ivec2 c0=ivec2(floor(ip+j));vec3 m1=vec3(0.),m2=vec3(0.),cur=vec3(0.);float W=0.,mw=0.;float bz=ISSKY(1.)?2.:-1.;ivec2 bi=c0;float near=ISSKY(0.)?-1.:2.;
 for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 q=clamp(c0+ivec2(x,y),ivec2(0),ivec2(res.xy)-1);vec3 c=yc(tm(max(texelFetch(tC,q,0).rgb,vec3(0.))));m1+=c;m2+=c*c;vec2 e=vec2(q)+.5-j-ip;float k=exp(-2.4*dot(e,e));cur+=c*k;W+=k;mw=max(mw,k);
  float z=texelFetch(tZ,q,0).r;
#ifdef RZ
  if(z>near){near=z;bi=q;}
#else
  if(z<near){near=z;bi=q;}
#endif
 }
 cur/=W;m1/=9.;m2/=9.;vec3 sd=sqrt(max(m2-m1*m1,vec3(0.)));
 vec2 v=texelFetch(tV,bi,0).rg;if(v.x>4.){vec2 bu=(vec2(bi)+.5)*res.zw;vec3 p;float z=near;if(ISSKY(z))p=rayDir(bu)*20000.;else p=relPos(bu,z);vec4 a=VPn*vec4(p,1.),b=PVP*vec4(p,1.);v=(a.xy/a.w-b.xy/b.w)*.5;}
 vec2 hu=uv-v;float mv=length(v*uO.xy);bool off=hu.x<0.||hu.y<0.||hu.x>1.||hu.y>1.;
 float g=mix(1.35,.95,sat(mv*.08));vec3 lo=m1-sd*g,hi=m1+sd*g;vec3 h=yc(cat(hu));vec3 ce=(lo+hi)*.5,ex=(hi-lo)*.5+1e-4,dv=h-ce,ts=abs(dv/ex);float t=max(ts.x,max(ts.y,ts.z));if(t>1.)h=ce+dv/t;
 float al=mix(.055,.16,sat(mv*.05))*sat(mw*1.6+.25);al=max(al,sat(abs(cur.x-h.x)*.25)*.18);if(off||uReset>.5)al=1.;
 o=vec4(ti(max(cy(mix(h,cur,al)),vec3(0.))),1.);}`;

const DOWN = `in vec2 uv;out vec4 o;uniform sampler2D tS;uniform vec2 uT;uniform float uF;
vec3 s(vec2 d){return min(textureLod(tS,uv+d*uT,0.).rgb,vec3(400.));}float k(vec3 c){return 1./(1.+uF*max(c.r,max(c.g,c.b)));}
void main(){vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));vec3 f=s(vec2(-2,0)),g=s(vec2(2,0)),h=s(vec2(0,-2)),i=s(vec2(0,2));float w=.125;vec4 t=vec4(0);
#define A(x,q) {float y=k(x)*q;t+=vec4(x*y,y);}
A(a,.17)A(b,.17)A(c,.17)A(d,.17)A(e,.16)A(f,.04)A(g,.04)A(h,.04)A(i,.04) o=vec4(t.rgb/t.a,1.);}`;
const UP = `in vec2 uv;out vec4 o;uniform sampler2D tS;uniform vec2 uT;uniform float uK;void main(){vec3 s=textureLod(tS,uv,0.).rgb*4.;vec4 d=vec4(1,1,-1,0)*uT.xyxy;s+=(textureLod(tS,uv-d.xw,0.).rgb+textureLod(tS,uv+d.xw,0.).rgb+textureLod(tS,uv-d.wy,0.).rgb+textureLod(tS,uv+d.wy,0.).rgb)*2.;s+=textureLod(tS,uv-d.xy,0.).rgb+textureLod(tS,uv+d.xy,0.).rgb+textureLod(tS,uv-d.zy,0.).rgb+textureLod(tS,uv+d.zy,0.).rgb;o=vec4(s/16.*uK,1.);}`;
const EXPO = `in vec2 uv;out vec4 o;uniform sampler2D tS,tP;uniform vec4 uE;
void main(){float s=0.,w=0.;for(int y=0;y<12;y++)for(int x=0;x<12;x++){vec2 u=(vec2(x,y)+.5)/12.;float l=log2(max(dot(textureLod(tS,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-4));float k=1.-.65*length(u-vec2(.5,.45));s+=clamp(l,-9.,6.)*k;w+=k;}
 float t=exp2(s/w),p=texelFetch(tP,ivec2(0),0).r;float want=uE.x/pow(max(t,1e-4),uE.y);want=clamp(want,uE.z,uE.w);float r=want<p?3.2:1.3;o=vec4(p<=0.?want:exp2(mix(log2(p),log2(want),uv.x*0.+clamp(r*UDT,0.,1.))),0.,0.,1.);}`;

const FINAL = `in vec2 uv;out vec4 o;
#include <frame>
#include <util>
uniform sampler2D tC,tB,tE,tLens;uniform vec4 uO;uniform vec4 uG;uniform vec4 uFx; // grade: contrast,sat,warm,sharpen. fx: fade, vignette, blur, lens rain
vec3 agx(vec3 v){v=mat3(.842479,.0423283,.0423757,.0784336,.878469,.0784336,.0792238,.0791661,.879143)*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
vec3 agxE(vec3 v){v=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.15190,-.0980435,-.0990297,-.0989612,1.15107)*v;return v;}
void main(){vec2 u=uv;
 if(uFx.w>.01){vec2 g=uv*vec2(uO.x/uO.y,1.)*vec2(16.,9.);vec2 i=floor(g);vec4 h=h42(i);float t=fract(TIME*.12*(.4+h.z)+h.w);vec2 c=vec2(.25+.5*h.x,.3+.5*h.y-(t*t)*.25);vec2 d=fract(g)-c;float r=(.05+.16*h.z*h.z)*uFx.w*(1.-t);float k=length(d);if(k<r){u+=d/16.*(-1.1*sqrt(max(0.,1.-k/r)));}}
 vec3 c=textureLod(tC,u,0.).rgb;
 if(uG.w>0.){vec3 a=textureLod(tC,u+vec2(uO.z,0.),0.).rgb,b=textureLod(tC,u-vec2(uO.z,0.),0.).rgb,e=textureLod(tC,u+vec2(0.,uO.w),0.).rgb,f=textureLod(tC,u-vec2(0.,uO.w),0.).rgb;vec3 m=(a+b+e+f)*.25,mn=min(c,min(min(a,b),min(e,f))),mx=max(c,max(max(a,b),max(e,f)));c=clamp(c+(c-m)*uG.w,mn*.92,mx*1.08);}
 vec3 bl=textureLod(tB,u,0.).rgb*.2;c=mix(c,bl,.045+.03*wet.z+.02*NIGHT);if(uFx.z>0.)c=mix(c,bl,uFx.z);
 float ex=texelFetch(tE,ivec2(0),0).r;vec2 q=uv-.5;c*=ex*(1.-uFx.y*dot(q,q)*1.5);
 c*=mix(vec3(1.),vec3(1.06,1.,.90),uG.z);c=agx(c);
 float l=lum(c);c=l+(c-l)*uG.y;c=pow(max(c,0.),vec3(uG.x));c=agxE(c);c=sat(c);
 c+=(h21(gl_FragCoord.xy+fract(TIME)*91.)-.5)*(.012+.014*NIGHT);c*=uFx.x;o=vec4(c,1.);}`;

const NC = 4;
export class Pipeline {
  constructor(sky, opts = {}) {
    this.sky = sky; this.q = Object.assign({ scale: 1, shadow: 2048, ssr: true, out: 1 }, opts);
    this.ubo = gl.createBuffer(); this.F = new Float32Array(16 * 5 + 4 * 13); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.F.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    this.shT = texture({ w: this.q.shadow, d: NC, fmt: 'd24', compare: true, filter: 'linear' }); this.shR = [...Array(NC)].map((_, i) => target([], this.shT, i));
    this.R = [16, 62, 250, 1150]; this.cas = this.R.map(r => ({ r, c: [0, 0, 0], m: M4(), ok: false, age: 99 }));
    this.pAO = fsProgram('ao', AO); this.pAOB = fsProgram('aoblur', AOB); this.pL = fsProgram('light', LIGHT, { SSR: this.q.ssr }); this.pT = fsProgram('taa', TAA); this.pD = fsProgram('down', DOWN); this.pU = fsProgram('up', UP); this.pE = fsProgram('expo', EXPO.replace('UDT', 'uDT').replace('uniform vec4 uE;', 'uniform vec4 uE;uniform float uDT;')); this.pF = fsProgram('final', FINAL);
    this.expo = [0, 1].map(() => target([texture({ w: 1, h: 1, fmt: 'rgba16f', filter: 'nearest', data: null })])); this.ei = 0;
    this.LN = 255; this.li = texture({ w: 4, h: 256, fmt: 'rgba32f', filter: 'nearest' }); this.lg = texture({ w: 128, h: 64, fmt: 'rgba16ui', filter: 'nearest' }); this.liD = new Float32Array(4 * 256 * 4); this.lgD = new Uint16Array(128 * 64 * 4); this.nl = 0;
    this.VP = M4(); this.VPn = M4(); this.pVPn = M4(); this.V = M4(); this.P = M4(); this.iVP = M4(); this.PVP = M4(); this.pcam = [0, 0, 0]; this.cam = [0, 0, 0]; this.frame = 0; this.reset = true; this.hi = 0;
    this.grade = [1.12, 1.12, .25, .55]; this.fx = [1, .6, 0, 0]; this.expoP = [.17, .80, .05, 14]; this.shU = new Float32Array(16 * NC); this.dbg = 0;
  }
  resize(W, H, scale) {
    const w = Math.max(64, Math.round(W * scale)), h = Math.max(64, Math.round(H * scale)); if (W === this.W && H === this.H && w === this.w && h === this.h) return;
    const outCh = W !== this.W || H !== this.H; this.W = W; this.H = H; this.w = w; this.h = h;
    freeTarget(this.gb); freeTarget(this.hdr); freeTarget(this.ao1); freeTarget(this.ao2); if (this.hdrz) gl.deleteFramebuffer(this.hdrz.f);
    const t = (fmt, ww = w, hh = h, f = 'linear') => texture({ w: ww, h: hh, fmt, filter: f });
    this.z = t('d32', w, h, 'nearest'); this.gb = target([t('rgba8'), t('rgb10'), t('rgba8'), t('rg16f', w, h, 'nearest')], this.z);
    this.hdr = target([t('rgba16f')]); this.hdrz = target([this.hdr.colors[0]], this.z);
    const aw = w >> 1, ah = h >> 1; this.ao1 = target([t('rg16f', aw, ah)]); this.ao2 = target([t('rg16f', aw, ah)]);
    if (outCh) {
      (this.hist || []).forEach(x => freeTarget(x)); (this.bl || []).forEach(x => freeTarget(x)); (this.bu || []).forEach(x => freeTarget(x));
      this.hist = [0, 1].map(() => target([texture({ w: W, h: H, fmt: 'rgba16f', mips: true, levels: 5 })])); this.bl = []; this.bu = []; let bw = W >> 1, bh = H >> 1;
      for (let i = 0; i < 6 && bw > 4 && bh > 4; i++) { this.bl.push(target([t('r11', bw, bh)])); this.bu.push(target([t('r11', bw, bh)])); bw >>= 1; bh >>= 1; }
    }
    this.reset = true;
  }
  // cam: {p:[x,y,z], d:[dir], up, fov, near}; env: see world.js
  begin(cam, env, dt, time) {
    const F = this.F, f = this.frame++; this.pcam = this.cam; this.cam = [...cam.p]; const rz = caps.rz, asp = this.W / this.H; this.fov = cam.fov;
    persp(this.P, cam.fov, asp, cam.near || .12, 40000, rz); lookDir(this.V, cam.d, cam.up); this.pVPn.set(this.VPn); mul(this.VPn, this.P, this.V);
    const hal = (i, b) => { let r = 0, k = 1; while (i > 0) { k /= b; r += k * (i % b); i = Math.floor(i / b); } return r; }, n = (f % 16) + 1; const jx = (hal(n, 2) - .5) * 2 / this.w, jy = (hal(n, 3) - .5) * 2 / this.h;
    const Pj = this.P.slice(); Pj[8] -= jx; Pj[9] -= jy; mul(this.VP, Pj, this.V); invert(this.iVP, this.VP);
    if (cam.cut) this.reset = true;
    // previous matrix takes positions relative to today's camera
    const dc = [this.cam[0] - this.pcam[0], this.cam[1] - this.pcam[1], this.cam[2] - this.pcam[2]], T = M4(); T[12] = dc[0]; T[13] = dc[1]; T[14] = dc[2]; mul(this.PVP, this.pVPn, T); this.dcam = dc;
    F.set(this.VP, 0); F.set(this.VPn, 16); F.set(this.PVP, 32); F.set(this.iVP, 48); F.set(this.V, 64); let o = 80; const v = (a, b, c, d) => { F[o++] = a; F[o++] = b; F[o++] = c; F[o++] = d; };
    const hi = this.cam.map(x => Math.round(x * 4) / 4); this.camHi = hi; v(hi[0], hi[1], hi[2], time); v(this.cam[0] - hi[0], this.cam[1] - hi[1], this.cam[2] - hi[2], dt);
    v(this.w, this.h, 1 / this.w, 1 / this.h); v(jx, jy, f, Math.tan(cam.fov / 2)); v(...env.sunD, env.sunUp ? 1 : 0); v(...env.sunC, env.night); v(...env.sunR, env.cloud); v(env.wet, env.puddle, env.rain, env.flood); v(env.fogD, env.fogH, env.dust, env.camAG); v(env.wind[0], env.wind[1], env.wind[2], env.wind[3]); v(1, env.power, env.lamps, env.flash); v(env.cloudO[0], env.cloudO[1], 0, 0);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F); this.env = env; this.dt = dt; this.fr = planes(this.VPn);
  }
  // draw(cascadeIndex, viewProjection from camera-relative space, radius, centre)
  shadows(draw) {
    const L = this.env.sunD, z = [-L[0], -L[1], -L[2]], V = lookDir(M4(), z, Math.abs(L[1]) > .97 ? [1, 0, 0] : [0, 1, 0]), f = this.frame; const every = [1, 2, 6, 24], sun = this.lastSun || [0, 0, 0], moved = Math.hypot(sun[0] - L[0], sun[1] - L[1], sun[2] - L[2]) > .0015;
    if (moved) { this.lastSun = [...L]; this.cas.forEach(c => c.stale = true); } gl.enable(gl.POLYGON_OFFSET_FILL); this.drawn = 0;
    this.cas.forEach((c, i) => {
      const fw = [this.V[2] * -1, 0, this.V[10] * -1], fl = Math.hypot(fw[0], fw[2]) || 1, k = i < 3 ? c.r * .62 : c.r * .2; const want = [this.cam[0] + fw[0] / fl * k, this.cam[1], this.cam[2] + fw[2] / fl * k];
      const far = Math.hypot(want[0] - c.c[0], want[2] - c.c[2]) > c.r * .12; const due = (f + i) % every[i] === 0;
      if (i === 0 || !c.ok || (due && (i === 1 || far || c.stale)) || this.reset) {
        const s = 2 * c.r / this.q.shadow; const p = [V[0] * want[0] + V[4] * want[1] + V[8] * want[2], V[1] * want[0] + V[5] * want[1] + V[9] * want[2], V[2] * want[0] + V[6] * want[1] + V[10] * want[2]]; p[0] = Math.round(p[0] / s) * s; p[1] = Math.round(p[1] / s) * s;
        c.c = [V[0] * p[0] + V[1] * p[1] + V[2] * p[2], V[4] * p[0] + V[5] * p[1] + V[6] * p[2], V[8] * p[0] + V[9] * p[1] + V[10] * p[2]]; c.V = V; c.ok = true; c.stale = false; const dep = Math.max(120, c.r * 1.6); c.O = ortho(M4(), c.r, -dep, dep, caps.rz);
        this.casM(c); bindTarget(this.shR[i]); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.polygonOffset(1.6, 2.5); draw(i, c.m, c.r, c.c); this.drawn++;
      } else this.casM(c);
      const b = M4(); b[0] = b[5] = .5; b[12] = b[13] = .5; if (!caps.rz) { b[10] = .5; b[14] = .5; } this.shU.set(mul(M4(), b, c.m), i * 16);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  casM(c) { const T = M4(); T[12] = this.cam[0] - c.c[0]; T[13] = this.cam[1] - c.c[1]; T[14] = this.cam[2] - c.c[2]; mul(c.m, mul(M4(), c.O, c.V), T); }
  // lights: {p,r,c:[rgb],d:[dir],cos}
  setLights(list) {
    const D = this.liD, G = this.lgD, S = 64, C = 6, ox = Math.floor(this.cam[0] / C) * C - S * C / 2, oz = Math.floor(this.cam[2] / C) * C - S * C / 2, n = Math.min(list.length, this.LN); G.fill(0); this.nl = n; if (!n) return;
    for (let i = 0; i < n; i++) {
      const l = list[i], o = i * 16; D[o] = l.p[0] - this.cam[0]; D[o + 1] = l.p[1] - this.cam[1]; D[o + 2] = l.p[2] - this.cam[2]; D[o + 3] = l.r; D[o + 4] = l.c[0]; D[o + 5] = l.c[1]; D[o + 6] = l.c[2]; D[o + 8] = l.d ? l.d[0] : 0; D[o + 9] = l.d ? l.d[1] : -1; D[o + 10] = l.d ? l.d[2] : 0; D[o + 11] = l.d ? l.cos : -2;
      let cx = l.p[0], cz = l.p[2], R = l.r; if (l.d && Math.abs(l.d[1]) < .7) { cx += l.d[0] * l.r * .5; cz += l.d[2] * l.r * .5; R *= .62; }
      const x0 = clamp(Math.floor((cx - R - ox) / C), 0, S - 1), x1 = clamp(Math.floor((cx + R - ox) / C), 0, S - 1), z0 = clamp(Math.floor((cz - R - oz) / C), 0, S - 1), z1 = clamp(Math.floor((cz + R - oz) / C), 0, S - 1);
      if (cx + R < ox || cz + R < oz || cx - R > ox + S * C || cz - R > oz + S * C) continue;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const dx = Math.max(ox + x * C - cx, cx - ox - (x + 1) * C, 0), dz = Math.max(oz + z * C - cz, cz - oz - (z + 1) * C, 0); if (dx * dx + dz * dz > R * R) continue; for (let k = 0; k < 8; k++) { const a = (z * 128 + x + (k >> 2) * 64) * 4 + (k & 3); if (!G[a]) { G[a] = i + 1; break; } } }
    }
    upload(this.li, D); upload(this.lg, G); this.lgU = [ox, oz, C, 1];
  }
  gbuffer() { bindTarget(this.gb); gl.disable(gl.BLEND); depthState('test', true); gl.clearDepth(farZ()); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [.5, 1, 1, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 3, [9, 9, 0, 0]); gl.clear(gl.DEPTH_BUFFER_BIT); }
  finish(forward, toScreen = null) {
    const g = this.gb.colors, z = this.z, S = this.sky; depthState(null, false); gl.disable(gl.BLEND);
    bindTarget(this.ao1); this.pAO.use().tex('tZ', z).tex('tG1', g[1]); drawFS(); const a = this.ao1.colors[0], b = this.ao2.colors[0];
    this.pAOB.use(); bindTarget(this.ao2); this.pAOB.tex('tA', a).f('uD', 1 / a.w, 0); drawFS(); bindTarget(this.ao1); this.pAOB.tex('tA', b).f('uD', 0, 1 / a.h); drawFS();
    const H = this.hist[this.hi].colors[0], N = this.hist[1 - this.hi];
    bindTarget(this.hdr); this.pL.use().tex('tG0', g[0]).tex('tG1', g[1]).tex('tG2', g[2]).tex('tZ', z).tex('tAO', a).tex('tDome', S.dome).tex('tEnv', S.env).tex('tPrev', H).tex('tSh', this.shT).tex('tNoise', S.noise).tex('tLi', this.li).tex('tLG', this.lg).m4('uSh', this.shU).f('uShR', ...this.R).i('uDbg', this.dbg);
    if (this.nl) this.pL.f('uLG', ...this.lgU); else this.pL.f('uLG', 0, 0, 1, 0); drawFS();
    if (forward) { bindTarget(this.hdrz); depthState('test', false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); forward(this); gl.disable(gl.BLEND); depthState(null, false); }
    bindTarget(N); this.pT.use().tex('tC', this.hdr.colors[0]).tex('tH', H).tex('tV', g[3]).tex('tZ', z).f('uO', this.W, this.H, 1 / this.W, 1 / this.H).f('uReset', this.reset ? 1 : 0); drawFS(); this.hi = 1 - this.hi; const C = N.colors[0]; if (this.q.ssr && this.env.wet > .05 || this.frame % 4 === 0) genMips(C);
    let src = C; this.bl.forEach((t, i) => { bindTarget(t); this.pD.use().tex('tS', src).f('uT', 1 / src.w, 1 / src.h).f('uF', i === 0 ? .4 : 0); drawFS(); src = t.colors[0]; });
    const last = this.bl.length - 1; const e0 = this.expo[this.ei], e1 = this.expo[1 - this.ei]; bindTarget(e1); this.pE.use().tex('tS', this.bl[Math.min(4, last)].colors[0]).tex('tP', e0.colors[0]).f('uE', ...this.expoP).f('uDT', this.reset ? 9 : this.dt); drawFS(); this.ei = 1 - this.ei;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.pU.use(); for (let i = last; i > 0; i--) { const s = this.bl[i].colors[0]; bindTarget(this.bl[i - 1]); this.pU.tex('tS', s).f('uT', 1 / s.w, 1 / s.h).f('uK', .92); drawFS(); } gl.disable(gl.BLEND);
    bindTarget(toScreen, this.W, this.H); if (!toScreen) gl.viewport(0, 0, this.W, this.H); const nb = this.bl.length; this.pF.use().tex('tC', C).tex('tB', this.bl[0].colors[0]).tex('tE', e1.colors[0]).f('uO', this.W, this.H, 1 / this.W, 1 / this.H).f('uG', ...this.grade).f('uFx', ...this.fx).f('uBN', nb); drawFS(); this.reset = false;
  }
}
