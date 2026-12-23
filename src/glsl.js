// Shared GLSL. Positions called "rel" are relative to the camera, in metres.
import { chunk } from './gl.js';

chunk('frame', `
layout(std140) uniform Frame{
  mat4 VP;    // camera-relative -> clip, jittered
  mat4 VPn;   // same without jitter
  mat4 PVP;   // current camera-relative position -> last frame's clip, no jitter
  mat4 iVP;
  mat4 V;     // world -> view rotation
  vec4 camHi; // camera position, coarse part; w = time
  vec4 camLo; // fine part; w = dt
  vec4 res;   // render size and its inverse
  vec4 jit;   // jitter in ndc, frame number, tan(half fov y)
  vec4 sunD;  // towards the main light; w = 1 sun, 0 moon
  vec4 sunC;  // its radiance; w = night 0..1
  vec4 sunR;  // towards the real sun; w = cloud cover
  vec4 wet;   // wetness, puddles, rain, flood
  vec4 fog;   // density per m, height falloff, dust (AQI) 0..1, camera height over ground
  vec4 wind;  // xz, strength, phase
  vec4 misc;  // exposure, mains power 0..1, lamp level, lightning
  vec4 cloudO;// cloud offset xz, spare
};
#define TIME camHi.w
#define NIGHT sunC.w
vec3 camW(){return camHi.xyz+camLo.xyz;}
vec3 toRel(vec3 w){return (w-camHi.xyz)-camLo.xyz;}
`);

chunk('util', `
const float PI=3.14159265;
#define sat(x) clamp(x,0.,1.)
float sq(float x){return x*x;}
vec2 octE(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 p=n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);return p*.5+.5;}
vec3 octD(vec2 e){e=e*2.-1.;vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);float t=max(-n.y,0.);n.x+=n.x>=0.?-t:t;n.z+=n.z>=0.?-t:t;return normalize(n);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec4 h42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// Anti-aliased pulse: 1 inside [a,b].
float box1(float x,float a,float b,float w){w=max(w,1e-4);return sat((min(x+w*.5,b)-max(x-w*.5,a))/w);}
// Coverage of a repeating bar (period 1, duty d) filtered over width w.
float bars(float x,float d,float w){w=max(w,1e-4);float a=x-w*.5,b=x+w*.5;vec2 f=floor(vec2(a,b))*d+min(fract(vec2(a,b)),d);return sat((f.y-f.x)/w);}
`);

chunk('gout', `
layout(location=0) out vec4 g0;
layout(location=1) out vec4 g1;
layout(location=2) out vec4 g2;
layout(location=3) out vec2 g3;
// mat: 0 static, 1 thin/foliage, 2 moving, 3 player's vehicle. emis is a multiple of albedo.
void gOut(vec3 alb,float ao,vec3 n,float rough,float metal,float trans,float emis,float mat){
  g0=vec4(sqrt(sat3(alb)),ao);g1=vec4(octE(n),rough,mat/3.);g2=vec4(metal,trans,sqrt(sqrt(emis/64.)),0.);g3=vec2(9.);
}
void gVel(vec3 c,vec3 p){g3=(c.xy/c.z-p.xy/p.z)*.5;}
`.replace('void gOut', '#define sat3(v) clamp(v,vec3(0.),vec3(1.))\nvoid gOut'));

chunk('gin', `
uniform sampler2D tG0,tG1,tG2,tZ;
#ifdef RZ
#define ISSKY(z) (z<=0.)
#else
#define ISSKY(z) (z>=1.)
#endif
vec3 relPos(vec2 uv,float z){
#ifdef RZ
  vec4 p=iVP*vec4(uv*2.-1.,z,1.);
#else
  vec4 p=iVP*vec4(uv*2.-1.,z*2.-1.,1.);
#endif
  return p.xyz/p.w;}
vec3 rayDir(vec2 uv){
#ifdef RZ
  vec4 p=iVP*vec4(uv*2.-1.,.5,1.);
#else
  vec4 p=iVP*vec4(uv*2.-1.,.9,1.);
#endif
  return normalize(p.xyz/p.w);}
float emisD(float e){e*=e;return e*e*64.;}
`);

chunk('brdf', `
float D_GGX(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float V_SM(float nv,float nl,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-4);}
vec3 F_S(vec3 f0,float vh){float f=pow(1.-vh,5.);return f0+(1.-f0)*f;}
vec3 envBRDF(vec3 f0,float r,float nv){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a+q.zw;return f0*ab.x+sat(50.*f0.g)*ab.y;}
vec3 direct(vec3 N,vec3 V,vec3 L,vec3 alb,vec3 f0,float rough,float metal){
  float nl=sat(dot(N,L));if(nl<=0.)return vec3(0.);vec3 H=normalize(V+L);float nv=abs(dot(N,V))+1e-4,nh=sat(dot(N,H)),vh=sat(dot(V,H)),a=max(rough*rough,.003);
  vec3 F=F_S(f0,vh);return ((1.-F)*(1.-metal)*alb/PI+min(D_GGX(nh,a),60.)*V_SM(nv,nl,a)*F)*nl;}
`);

// The sky dome map: u = azimuth, v = elevation with more texels near the horizon.
chunk('dome', `
vec2 domeUV(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(sat(asin(clamp(d.y,-1.,1.))/1.5707963)));}
vec3 domeDir(vec2 u){float a=(u.x-.5)*6.2831853,e=u.y*u.y*1.5707963;return vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));}
`);

// Single scattering through a 100 km atmosphere with a cheap multiple-scattering term.
chunk('atmos', `
const float Re=6360e3,Ra=6460e3;
const vec3 bR=vec3(5.8,13.5,33.1)*1e-6,bO=vec3(.65,1.881,.085)*1e-6;
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 sunT(vec3 p,vec3 s,float mie){
  float t=sph(p,s,Ra).y;vec2 g=sph(p,s,Re-3000.);if(g.x>0.&&g.y>0.)return vec3(0.);
  vec3 o=vec3(0.);float dt=t/6.;for(int i=0;i<6;i++){float x=(float(i)+.5)/6.;x=x*x;float w=2.*(float(i)+.5)/6.;o+=dens(length(p+s*t*x)-Re)*dt*w;}
  return exp(-(bR*o.x+mie*1.1*o.y+bO*o.z));}
vec3 atmosphere(vec3 d,vec3 s,float mie,out vec3 T){
  vec3 o=vec3(0.,Re+920.,0.);d.y=max(d.y,-.02);d=normalize(d);float t=sph(o,d,Ra).y;vec3 L=vec3(0.);T=vec3(1.);float c=dot(d,s);
  float pR=.0596831*(1.+c*c),g=.76,pM=.1193662*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));float pt=0.;
  for(int i=0;i<20;i++){float x=(float(i)+1.)/20.,q=t*x*x*x,dt=q-pt;vec3 p=o+d*(pt+dt*.5);pt=q;float h=length(p)-Re;vec3 n=dens(h);vec3 ext=bR*n.x+mie*1.1*n.y+bO*n.z,st=exp(-ext*dt);
    vec3 S=sunT(p,s,mie);float up=dot(normalize(p),s);vec3 ms=vec3(.055,.07,.09)*smoothstep(-.18,.25,up);
    vec3 src=(bR*n.x*pR+mie*n.y*pM)*S+(bR*n.x+mie*n.y)*ms*.55;L+=T*src*(1.-st)/max(ext,vec3(1e-9));T*=st;}
  return L;}
`);

chunk('cloudmap', `
uniform sampler2D tNoise;
float cloudCov(vec2 p){p=p+cloudO.xy;vec4 a=textureLod(tNoise,p/26000.,0.),b=textureLod(tNoise,p/7100.+.37,0.);vec4 c=textureLod(tNoise,p/2300.+.11,0.);float n=a.r*.5+b.r*.34+c.r*.16;return n;}
float cloudAmt(vec2 p){float c=sunR.w;return smoothstep(.70-c*.52,.86-c*.40,cloudCov(p));}
float cloudShade(vec3 rel){vec2 w=camW().xz+rel.xz;vec2 q=w+sunD.xz/max(sunD.y,.12)*(1500.-camW().y+920.)*0.+sunD.xz/max(sunD.y,.12)*1500.;return 1.-.86*cloudAmt(q);}
`);

chunk('fogfn', `
// Height fog with dust from the live air quality. Returns transmittance in a.
vec4 airFog(vec3 rel,vec3 skyCol,vec3 sunGlow){
  float d=length(rel);vec3 v=rel/max(d,1e-3);float k=fog.y*v.y*d,ht=exp(-fog.y*max(fog.w,0.));
  float od=fog.x*ht*d*(abs(k)>1e-3?(1.-exp(-k))/k:1.);float T=exp(-od);
  float c=max(dot(v,sunD.xyz),0.);vec3 col=skyCol+sunGlow*(pow(c,6.)*.22+pow(c,40.)*.5);
  return vec4(col*(1.-T),T);}
`);

// Terrain height: cubic B-spline over the 64 m elevation grid. world.js has the same function in JS.
chunk('terrain', `
uniform sampler2D tHgt;uniform vec4 uHgt; // origin xz, cell, spare
float terr(vec2 w){
  vec2 g=(w-uHgt.xy)/uHgt.z,i=floor(g),f=g-i;vec2 f2=f*f,f3=f2*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.;
  float s=0.;ivec2 b=ivec2(i),m=textureSize(tHgt,0)-1;
  for(int y=-1;y<3;y++){float wy=y<0?w0.y:y==0?w1.y:y==1?w2.y:w3.y;for(int x=-1;x<3;x++){float wx=x<0?w0.x:x==0?w1.x:x==1?w2.x:w3.x;s+=texelFetch(tHgt,clamp(b+ivec2(x,y),ivec2(0),m),0).r*wx*wy;}}
  return s;}
`);
