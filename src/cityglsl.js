// Procedural surfaces for everything man-made, building fronts, ground and road paint.
import { chunk } from './gl.js';
import { KIND } from './layout.js';

// Texture arrays: tPA albedo + height, tPN normal xy, roughness, occlusion.
export const LAY = { asphalt: 0, concrete: 1, soil: 2, grass: 3, paving: 4, plaster: 5, granite: 6, brick: 7, tiles: 8, bark: 9, leaves: 10, rust: 11 };
chunk('pbr', `
uniform sampler2DArray tPA,tPN;
#define L_ASPH 0.
#define L_CONC 1.
#define L_SOIL 2.
#define L_GRASS 3.
#define L_PAVE 4.
#define L_PLAS 5.
#define L_GRAN 6.
#define L_BRICK 7.
#define L_TILES 8.
#define L_LITTER 10.
#define L_RUST 11.
struct Sf{vec3 a;float r,m,e,t,ao;vec3 n;};
// second lookup at another scale and angle hides the repeat
vec4 texA(vec2 u,float l){vec4 a=texture(tPA,vec3(u,l)),b=texture(tPA,vec3(mat2(.829,.559,-.559,.829)*u*.413+.37,l));return mix(a,b,.42);}
vec4 texN(vec2 u,float l){return texture(tPN,vec3(u,l));}
vec3 bump(vec3 N,vec3 T,vec3 B,vec2 n,float k){return normalize(N+(T*n.x+B*n.y)*k);}
`);

chunk('paint', `
// road paint: x white, y yellow. s along, t across (left negative), hw half width, w pixel size
vec2 roadMark(float s,float t,float hw,int cls,bool one,float L,float t0,float t1,float w){
  vec2 o=vec2(0.);if(cls>5||hw<2.6)return o;float a=abs(t);float e0=s-t0,e1=L-s-t1;float in_=smoothstep(0.,.3,min(e0,e1)-4.6);float dash=bars(s/9.,.36,w/9.);
  float lw=.13;
  if(cls<=4){o.x=max(o.x,box1(a,hw-.34,hw-.34+lw,w));int n=int(floor((one?2.:1.)*hw/3.1));
    if(one){float st=2.*hw/float(max(n,1));for(int i=1;i<n;i++)o.x=max(o.x,box1(t+hw,float(i)*st-lw*.5,float(i)*st+lw*.5,w)*dash);}
    else{o.y=max(o.y,box1(a,.09,.09+lw,w));float st=hw/float(max(n,1));for(int i=1;i<n;i++)o.x=max(o.x,box1(a,float(i)*st-lw*.5,float(i)*st+lw*.5,w)*dash);}
  }else if(!one)o.x=box1(a,0.,lw*.5,w)*bars(s/6.,.5,w/6.);
  o*=in_;
  if(cls>=1&&cls<=5&&hw>3.){for(int k=0;k<2;k++){float e=k==0?e0:e1,tt=k==0?t0:t1;if(tt>2.5&&L>26.){o.x=max(o.x,box1(e,.7,3.5,w)*bars(t/.95+.25,.5,w/.95)*step(a,hw-.3));float side=k==0?1.:-1.;o.x=max(o.x,box1(e,4.1,4.4,w)*((one||t*side<0.)?1.:0.)*step(a,hw-.3));}}}
  return o;}
`);

chunk('surf', `
uniform sampler2DArray tSign,tHoard;
void rainStreak(inout Sf s,vec2 uv,vec2 w,float up){float g=texture(tNoise,vec2(uv.x*.10,uv.y*.014)).g;s.a*=1.-.24*smoothstep(.50,.72,g)*up;}
void surf(int m,vec2 uv,vec3 N,vec3 T,vec3 B,vec3 col,float sd,vec3 sz,int face,vec2 f,out Sf s){
  s.a=col;s.r=.85;s.m=0.;s.e=0.;s.t=0.;s.ao=1.;s.n=N;float w=max(length(vec2(dFdx(uv.x),dFdy(uv.x))),length(vec2(dFdx(uv.y),dFdy(uv.y))));
  vec4 nz=texture(tNoise,uv*.11+sd*.137);
  if(m==0||m==16){float l=m==0?L_PLAS:L_CONC;vec4 a=texA(uv*.42,l),n=texN(uv*.42,l);s.a=col*mix(.72,1.12,a.g*1.1)*(.93+.14*nz.r);s.n=bump(N,T,B,n.xy*2.-1.,.5);s.r=.72+.25*n.b;
    float top=face==2?1.:0.;s.a*=mix(1.,.72+.2*nz.g,top);rainStreak(s,uv,vec2(w),1.-top);s.a=mix(s.a,s.a*vec3(.45,.48,.42),smoothstep(.60,.80,nz.r)*.5);}
  else if(m==1){ // rails: bars with gaps
    float g=max(bars(uv.x/.13,.20,w/.13),max(box1(fract(uv.y/ .98)*.98,.0,.05,w),box1(fract(uv.y/.98)*.98,.92,.98,w)));if(g<ign(gl_FragCoord.xy+jit.z*3.1)*.96+.02)discard;s.r=.4;s.m=.6;s.a=mix(col,vec3(.32,.16,.09),smoothstep(.55,.75,nz.g)*.7);}
  else if(m==2||m==22){float c=sin(uv.x*41.89);float k=1.-smoothstep(.03,.12,w);s.n=normalize(N+T*cos(uv.x*41.89)*.55*k);s.a=mix(col,vec3(.36,.18,.10),smoothstep(.56,.74,nz.r+.25*nz.g-.1)*.8)*(1.-.12*k*c);s.r=.5;s.m=.35;}
  else if(m==3){s.r=.5;if(face==0||face==1){vec2 q=f-.5;q.x*=sz.x/sz.y;float d=length(q-vec2(-.18,0.));float g=1.-smoothstep(.36,.38,d);s.a=mix(col,vec3(.05),g*.85);s.a=mix(s.a,col*.7,g*bars(d*16.,.35,.08));}s.a*=.85+.2*nz.r;rainStreak(s,uv,vec2(w),.8);}
  else if(m==4){if((face<=1||sz.x<sz.z)&&abs(N.y)<.5){int id=int(sd)&255;vec2 q=vec2(float(id&3),float((id>>2)&15));vec2 u=f;if(sz.x<sz.z){u=vec2(1.-f.y,f.x);}vec2 gx=dFdx(f)*vec2(.25,.0625),gy=dFdy(f)*vec2(.25,.0625);u=mix(vec2(.006),vec2(.994),u);vec4 t=textureGrad(tSign,vec3((q+vec2(u.x,1.-u.y))*vec2(.25,.0625),float(id>>6)),gx,gy);s.a=t.rgb*t.rgb;s.r=.35;s.e=misc.y*(.10+NIGHT*1.9)*(uf(uint(id)*77u)<.8?1.:.12);s.a*=.9+.15*nz.r;}else{s.a=vec3(.12);s.m=.5;}}
  else if(m==14){if(face<=1){int id=int(sd)&31;vec2 q=vec2(float(id&3),float((id>>2)&3));vec2 gx=dFdx(f)*.25,gy=dFdy(f)*.25;vec4 t=textureGrad(tHoard,vec3((q+vec2(f.x,1.-f.y)*.996+.002)*.25,float(id>>4)),gx,gy);s.a=t.rgb*t.rgb;s.r=.5;s.e=misc.y*NIGHT*1.4;s.n=normalize(N+T*(nz.r-.5)*.12);}else{s.a=vec3(.2);s.m=.6;}}
  else if(m==5){s.a=col*.25;s.r=.06;s.t=.0;s.a=mix(s.a,vec3(.6),box1(f.y,.94,1.,w));}
  else if(m==6){float c=bars(uv.y/.09,.5,w/.09);s.a=col*(.75+.3*c);s.m=.4;s.r=.5;}
  else if(m==7){s.a=col*(.6+.6*texture(tNoise,uv*vec2(1.7,.09)).g);s.r=.6;}
  else if(m==8){s.a=col*(.9+.2*nz.r)+vec3(.05,.045,.035)*smoothstep(.5,.8,nz.r);s.r=.42;float k=cos(uv.y*24.);s.n=normalize(N+B*k*.12*(1.-smoothstep(.05,.2,w)));}
  else if(m==9){float q=mod(sd,5.);vec3 c=col;if(q<1.)c=mix(col,vec3(.9),bars(uv.x/.34,.5,w/.34));else if(q<2.)c=mix(col,col.brg*.6,bars(uv.y/.18,.4,w/.18));else if(q<3.)c=mix(col,vec3(.85,.7,.2),step(.62,nz.b));s.a=c;s.r=.95;s.t=.5;s.n=normalize(N+T*sin(uv.x*9.+sd+TIME*1.7*wind.z)*.28);}
  else if(m==10){if(sd>=199.5){s.a=mix(col,vec3(.92),box1(f.y,.42,.58,w)*float(face<=1));s.r=.3;}else{s.a=col*(.55+.7*bars(uv.y/.12,.8,w/.12))*(.8+.4*nz.g);s.r=.85;}}
  else if(m==11){float g=max(bars(uv.x/.17,.12,w/.17),box1(f.y,0.,.04,w));s.a=mix(vec3(.02,.025,.05),vec3(.35,.3,.25),g*.6);s.r=.12;s.m=.1;}
  else if(m==12){vec4 a=texA(uv*.5,L_BRICK),n=texN(uv*.5,L_BRICK);s.a=a.rgb*a.rgb;s.n=bump(N,T,B,n.xy*2.-1.,1.);s.r=.9;}
  else if(m==13){vec4 a=texA(uv*.6,L_GRAN);s.a=a.rgb*a.rgb*1.1*(.8+.3*nz.r);s.r=.6;}
  else if(m==15){s.a=mix(col,vec3(.30,.15,.08),smoothstep(.58,.76,nz.g)*.75);s.m=.55;s.r=.48;}
  else if(m==17){ // kerb stones, painted black and white (yellow on medians)
    vec4 a=texA(uv*.7,L_CONC);float k=bars(uv.x/1.2,.5,w/1.2);vec3 c=mix(vec3(.05),sd>.5?vec3(.80,.55,.05):vec3(.72),k);float worn=smoothstep(.40,.66,nz.r+.2*nz.g);s.a=mix(c,a.rgb*a.rgb,.25+.6*worn);s.a*=1.-.5*bars(uv.x/.6+.5,.03,w/.6);s.a=mix(s.a,vec3(.26,.15,.09),.4*smoothstep(.12,.0,uv.y));}
  else if(m==18){vec4 a=texA(uv*.4,L_CONC),n=texN(uv*.4,L_CONC);s.a=a.rgb*a.rgb;s.n=bump(N,T,B,n.xy*2.-1.,.5);float k=bars((uv.x+uv.y)/1.6,.5,w/1.6);float worn=smoothstep(.42,.68,nz.r);s.a=mix(mix(vec3(.05),vec3(.78,.52,.05),k),s.a,.2+.65*worn);rainStreak(s,uv,vec2(w),.6);}
  else if(m==19){ // footpath: interlocking tiles or granite slabs, broken and dusty
    float l=mod(sd,3.)<1.5?L_PAVE:L_GRAN;float sc=l==L_PAVE?.55:.4;vec4 a=texA(uv*sc,l),n=texN(uv*sc,l);s.a=a.rgb*a.rgb*1.1;s.a=mix(vec3(lum(s.a)),s.a,.45)*mix(vec3(1.),vec3(1.02,.97,.9),h11(sd));s.n=bump(N,T,B,n.xy*2.-1.,.9);s.r=.6+.35*n.b;
    vec2 q=uv/vec2(.9,.6);vec2 c=floor(q);float h=h21(c+sd);if(l==L_GRAN&&h>.93){s.a*=.25;s.ao=.5;}float d=smoothstep(.44,.72,nz.r+.15*nz.g);s.a=mix(s.a,vec3(.27,.20,.145)*(.7+.5*nz.g),d*.6);s.r=mix(s.r,1.,d);}
  else if(m==21){s.a=col*(.6+.6*bars(uv.x/.06,.5,w/.06));s.t=.4;}
  else if(m==23||m==26){s.a=col;s.r=.4;s.e=(m==26&&face==3)||m==23?NIGHT*misc.y*(m==26?26.:3.):0.;if(m==26&&face==3)s.a=vec3(1.,.72,.42);}
  else if(m==24){vec4 a=texA(uv*.5,L_CONC);s.a=a.rgb*a.rgb*.8;}
  else{s.a=col*(.9+.15*nz.r);s.r=.6;}
}
`);

// ---- walls
export const WALL_VS = `
layout(location=0) in vec4 a0;layout(location=1) in vec2 a1;layout(location=2) in uvec4 a2;layout(location=3) in vec4 a3;
#include <frame>
uniform mat4 uVP;uniform float uFar;
out vec3 vP;out vec2 vU;flat out vec4 vW;flat out vec3 vT;flat out uvec4 vI;flat out vec4 vC;
void main(){int k=gl_VertexID;float s=1.-float(k&1),t=float(k>>1);vec2 e=a0.zw-a0.xy;float L=length(e);vec2 d=e/L;
 float lo=-2.2;float v=mix(lo,a1.y,t);vec3 w=vec3(mix(a0.x,a0.z,s),a1.x+v,mix(a0.y,a0.w,s));
 vP=toRel(w);vU=vec2(s*L,v);vW=vec4(L,a1.y,a1.x,uFar);vT=vec3(d.x,0.,d.y);vI=a2;vC=a3;gl_Position=uVP*vec4(vP,1.);}`;

export const WALL_FS = `
in vec3 vP;in vec2 vU;flat in vec4 vW;flat in vec3 vT;flat in uvec4 vI;flat in vec4 vC;
#include <frame>
#include <util>
#include <gout>
#include <pbr>
uniform sampler2D tNoise;
#include <surf0>
${KIND}
const float BAY[18]=float[18](3.1,3.2,3.4,3.6,1.6,6.,3.4,3.2,4.,3.6,3.8,5.,3.2,4.,6.,7.,6.,4.);
// what is behind a window: a small room seen in perspective
vec3 room(vec2 p,vec3 d,vec2 hs,uint h,float lit,bool shop){
  float D=shop?4.5:3.2;vec2 R=vec2(max(hs.x*1.25,1.5),1.4);vec3 o=vec3(p,0.);vec3 id=1./(abs(d)+1e-4)*sign(d+1e-6);vec3 tt=vec3((sign(d.xy)*R-o.xy)*id.xy,D*id.z);float t=min(tt.x,min(tt.y,tt.z));vec3 q=o+d*t;
  vec3 wall=.35+.5*vec3(uf(h>>3),uf(h>>5),uf(h>>7));wall=mix(vec3(lum(wall)),wall,.55);vec3 c=wall;
  if(t==tt.y)c=d.y>0.?vec3(.8):vec3(.28,.2,.15);if(t==tt.z){c=wall*.9;if(!shop&&uf(h>>9)<.6)c=mix(c,vec3(.2,.13,.08),step(abs(q.x-.3),.7)*step(q.y,.4));if(shop){float sh=step(.12,fract(q.y*1.9))*step(.08,fract(q.x*1.3));c=mix(vec3(.45),vec3(h31(dot(floor(vec2(q.x*5.2,q.y*1.9)),vec2(7.,31.))+float(h&255u))),sh);}}
  float f=1./(1.+.35*dot(q-vec3(0.,.9,D*.5),q-vec3(0.,.9,D*.5)));return c*c*(lit*f+.04);}
void main(){
  int st=int(vI.x);uint sd=vI.y;uint fg=vI.z;int fl=max(int(vI.w),1);bool front=(fg&1u)>0u,party=(fg&2u)>0u;int shopT=int(vC.a*255.+.5);
  float L=vW.x,H=vW.y;vec3 T=vT,N=vec3(T.z,0.,-T.x),U=vec3(0.,1.,0.);vec2 uv=vU;vec3 rd=normalize(vP);float dist=length(vP);
  float par=(st==5||st==11||st==10)?0.:st==4?1.2:.95;par=min(par,H*.3);float fh=(H-par)/float(fl);int n=max(1,int(L/BAY[st]+.5));float bw=L/float(n);
  vec2 dx=dFdx(uv),dy=dFdy(uv);float wu=length(vec2(dx.x,dy.x)),wv=length(vec2(dx.y,dy.y));float w=max(wu,wv);
  vec3 col=vC.rgb*vC.rgb;vec4 nz=texture(tNoise,uv*.043+float(sd)*.37),n2=texture(tNoise,uv*.31+float(sd)*.11);
  float l=st==12?L_PLAS:st==10?L_BRICK:L_PLAS;vec4 A=texA(uv*.4,l),M=texN(uv*.4,l);vec3 alb=st==10?A.rgb*A.rgb:col*mix(.74,1.1,A.g*1.1);float r=.75+.2*M.b,me=0.,em=0.,ao=1.,tr=0.;vec3 nn=bump(N,T,U,M.xy*2.-1.,st==10?.9:.45);
  // weather: soot under ledges, streaks from the roof, splash at the bottom
  float up=uv.y/H;float str=texture(tNoise,vec2(uv.x*.09+float(sd)*.31,uv.y*.009)).g;alb*=.90+.2*nz.r;alb*=1.-.26*smoothstep(.50,.80,str*.6+nz.r*.4)*smoothstep(.35,1.,up);alb=mix(alb,alb*vec3(.50,.52,.46),smoothstep(.56,.80,nz.r+.2*n2.g-.05)*.45);alb=mix(alb,vec3(.33,.20,.13),smoothstep(1.1,-.1,uv.y+n2.r*.5)*.45);
  float fy=uv.y/fh;int j=int(floor(clamp(fy,0.,float(fl)-.001)));float bx=uv.x/bw;int i=int(clamp(floor(bx),0.,float(n-1)));bool body=uv.y>=0.&&uv.y<H-par;
  // slab lines and two-tone paint
  if(st<=3||st==12){float b=box1(mod(uv.y+.13,fh),0.,.2,w)*step(.5,fy);if((sd&1u)==0u)alb=mix(alb,alb*.78,b*.8);}
  if((st==7)){float k=bars(uv.x/.5,.5,wu/.5)*smoothstep(1.7,1.6,uv.y);alb=mix(alb,mix(vec3(.75),vec3(.45,.03,.02),k),step(uv.y,1.7));}
  if(uv.y<0.){alb=mix(alb,texA(uv*.6,L_GRAN).rgb*.35,.7);}
  if(uv.y>H-par){alb*=.94;if(st==4)alb=vec3(.42,.44,.46);}
  if(st==5||st==11){float c=cos(uv.x*41.89),k=1.-smoothstep(.03,.12,wu);nn=normalize(N+T*c*.5*k);alb=col*(.8+.2*nz.r);alb=mix(alb,vec3(.33,.17,.10),smoothstep(.55,.75,nz.r+.2*n2.g-.05)*.85);r=.5;me=.3;if(uv.y<1.1){alb=texA(uv*.5,L_BRICK).rgb;alb*=alb;me=0.;r=.9;nn=N;}}
  int kd=body?kind(st,front,party,i,j,n,fl,sd):0;
  if(kd>0){
    vec3 op=opening(kd,bw,fh);vec2 c=vec2((float(i)+.5)*bw,float(j)*fh+op.z),p=uv-c,hs=op.xy;
    vec2 q0=abs(p)-hs;float in_=sat(.5-q0.x/max(wu,1e-3))*sat(.5-q0.y/max(wv,1e-3));if(kd==10){float a=length(vec2(p.x,max(p.y-hs.y+hs.x,0.)))-hs.x;in_=min(in_,sat(.5-a/max(w,1e-3)));}
    uint h=uh(sd*511u+uint(i),uint(j)*13u+uint(st));float r1=uf(h),r2=uf(h>>4),r3=uf(h>>8);
    // painted surround
    if((st<3||st==12||st==6)&&(sd&6u)!=0u&&kd<4){float fr=box1(max(q0.x,q0.y),0.,.11,w);alb=mix(alb,vec3(.80,.78,.72),fr*.8);}
    if(in_>0.){
      vec3 vd=vec3(dot(rd,T),rd.y,max(dot(rd,-N),.02));float dep=kd==5?.05:kd==7||kd==11?3.5:kd==4||kd==9?.18:.14;
      vec3 a;float R=.5,Me=0.,E=0.,O=1.;vec3 nb=N;float fine=1.-smoothstep(.25,.6,w);
      // march to the pane; hit the reveal first if the ray is steep
      float t=dep/vd.z;vec2 q=p+vd.xy*t;vec2 ov=abs(q)-hs;bool side=max(ov.x,ov.y)>0.&&w<.3;
      if(side){vec2 ts=(sign(vd.xy)*hs-p)/(vd.xy+sign(vd.xy)*1e-4);bool sx=ts.x<ts.y;float dz=min(ts.x,ts.y)*vd.z/dep;a=kd==7||kd==11?vec3(.20,.19,.17):col*.8;nb=sx?-T*sign(vd.x):-U*sign(vd.y);O=mix(1.,.45,dz);if(!sx&&vd.y>0.)O*=.6;R=.9;}
      else{q=clamp(q,-hs,hs);float lit=0.;float occ=st==4?.55:st==3?.45:.62;bool on=r1<occ*misc.z&&NIGHT>.02;
        if(kd==5){ // curtain wall or shop-front glass
          vec2 g=vec2(abs(abs(q.x)-hs.x),abs(abs(q.y)-hs.y));float mu=max(box1(g.x,0.,.05,wu),box1(g.y,0.,.07,wv));vec3 tint=col*.30;float blind=step(r2,.35)*step(q.y,hs.y*(1.-2.*r3))*0.+step(.62,r2)*step(hs.y*(1.-1.6*r3),q.y);
          a=mix(tint*.35,vec3(.30,.31,.30)*.6,blind*.6);R=.045;Me=.35;vec2 wob=(texture(tNoise,(uv+float(h&63u))*.05).rg-.5)*.035+(vec2(r1,r2)-.5)*.022;nb=normalize(N+T*wob.x+U*wob.y);
          if(NIGHT>.02&&on&&uf(uh(sd,uint(j)))<.7){vec3 c3=room(q,vd,hs,h,1.,true)*vec3(1.,.96,.86);a=c3+.02;E=1.7*misc.y*NIGHT;R=.1;Me=0.;}
          a=mix(a,vec3(.35),mu);R=mix(R,.4,mu);E*=1.-mu;}
        else if(kd==1||kd==2||kd==10){ // sliding window with iron grill
          float fr=max(max(box1(abs(q.x),hs.x-.05,hs.x+1.,wu),box1(abs(q.y),hs.y-.05,hs.y+1.,wv)),box1(abs(q.x),0.,.025,wu));vec3 fc=r3<.45?vec3(.62):r3<.75?vec3(.13,.07,.035):vec3(.75,.74,.7);
          float cur=step(r2,.62);float open=.25+.6*r3;float ct=cur*step(open*hs.x,abs(q.x));vec3 cc=.25+.65*vec3(uf(h>>2),uf(h>>6),uf(h>>10));vec3 in3=vec3(.018,.02,.022);R=.06;
          if(w<.12||on)in3+=room(q,vd,hs,h,on?1.:.03,false);cc*=.75+.25*cos(q.x*40.);a=mix(in3,cc*cc*(on?.9:.22),ct);if(on){vec3 lc=r3<.55?vec3(1.,.95,.82):r3<.8?vec3(1.,.72,.42):vec3(.72,.86,1.);a*=lc;E=2.3*NIGHT*misc.y;}
          if(kd==10){a=mix(a,vec3(.5,.2,.05)+.4*vec3(r1,r2,r3),.3);}
          a=mix(a,fc*fc,fr);R=mix(R,.5,fr);E*=1.-fr;
          if(st!=4&&kd!=10){vec2 g=p+vd.xy*(.03/vd.z);float b=max(bars(g.y/.13+.5,.14,wv/.13),bars(g.x/(hs.x*.66)+.5,.05,wu/(hs.x*.66)));if(r1>.86){float dd=abs(fract(g.x*3.+g.y*3.)-.5);b=max(b,1.-smoothstep(.04,.07,min(dd,abs(fract(g.x*3.-g.y*3.)-.5)))*1.);}b*=.92;a=mix(a,(sd&3u)==0u?vec3(.55):vec3(.035),b);R=mix(R,.5,b);E*=1.-b*.9;}}
        else if(kd==3){float dr=step(abs(q.x),hs.x);float half_=step(0.,q.x*(r1>.5?1.:-1.));vec3 wd=mix(vec3(.16,.075,.035),vec3(.30,.28,.24),step(.6,r3));a=wd*(.8+.3*n2.g);R=.55;float pn=max(box1(abs(abs(q.x)-hs.x*.5),hs.x*.38,hs.x*.40,w),box1(abs(q.y),.02,.05,w));a*=1.-.5*pn;if(half_>.5){a=vec3(.02)+room(q,vd,hs,h,on?1.:.05,false);R=.08;if(on){a*=vec3(1.,.9,.72);E=2.*NIGHT*misc.y;}}}
        else if(kd==4){float op_=r1<.80?1.:0.;float late=NIGHT>.5?step(.62,r2):0.;op_*=1.-late;float shut=mix(-1.,.55+.4*r3,op_);
          if(q.y>hs.y*shut||op_<.5){float k=bars(q.y/.085,.5,wv/.085);vec3 sc=r3<.5?vec3(.42,.43,.43):r3<.7?vec3(.10,.22,.40):r3<.85?vec3(.42,.10,.06):vec3(.12,.30,.18);a=sc*(.7+.4*k)*(.75+.4*n2.r);Me=.35;R=.5;nb=normalize(N+U*(k-.5)*.5*fine);}
          else{vec3 rm=room(q,vd,hs,h,1.,true);float d1=1.-.8*NIGHT;a=rm*(.35*d1+NIGHT)+.004;float ct=step(q.y,-hs.y+.95)*step(r2,.7);if(ct>.5){vec3 cc=.2+.7*h31(float(h&1023u));a=mix(cc*cc*.6,vec3(.55),box1(q.y,-hs.y+.88,-hs.y+.95,wv));}E=misc.y*(.12*d1+3.4*NIGHT);R=.6;if(r3>.6){R=.05;}}}
        else if(kd==6){float lv=bars(q.y/.1,.6,wv/.1);a=mix(vec3(.02),vec3(.45,.5,.5),lv*.7);R=.2;if(on&&r2<.3){E=1.6*NIGHT*misc.y;a=vec3(.9,.85,.7);}}
        else if(kd==7||kd==11){a=vec3(.055,.052,.048)*(1.+.6*smoothstep(-.5,1.,-q.y/hs.y));O=.6;R=.95;if(kd==7){float car=step(abs(q.x),1.7)*step(q.y,-hs.y+1.35);if(r1<.6)a=mix(a,(.1+.5*h31(float(h&255u)))*.25,car);E=NIGHT*misc.y*.5;a+=NIGHT*vec3(.05,.05,.045);}else if(r2<.5){vec4 bk=texA(uv*.5,L_BRICK);a=bk.rgb*bk.rgb;O=1.;}}
        else if(kd==8){a=st==4?vec3(.03):vec3(.20,.09,.04)*(.7+.6*texture(tNoise,q*vec2(2.,.2)).g);R=st==4?.05:.4;float pn=max(box1(abs(q.x),0.,.02,w),box1(abs(abs(q.y)-.5),.38,.41,w));a*=1.-.6*pn;}
        else{float k=bars(q.y/.12,.5,wv/.12);a=vec3(.25,.33,.38)*(.7+.4*k)*(.7+.5*n2.r);Me=.4;R=.5;}
        // shade the pane near its edges
        if(kd!=5){float e=min(hs.x-abs(q.x),hs.y-q.y);O*=mix(.55,1.,smoothstep(0.,.35,e));}
      }
      alb=mix(alb,a,in_);r=mix(r,R,in_);me=mix(me,Me,in_);em=E*in_;ao=mix(ao,O,in_);nn=normalize(mix(nn,nb,in_));
    }
    // shade under the window ledge
    if(kd<=3){float sh=smoothstep(.55,0.,uv.y-(c.y+hs.y)+.0)*0.;alb*=1.-sh;alb*=1.-.35*smoothstep(.5,.0,(c.y-hs.y)-uv.y)*step(uv.y,c.y-hs.y)*step(abs(p.x),hs.x+.1)*smoothstep(.42,.7,str);}
  }
  float wt=wet.x*.55;alb*=1.-.35*wt;r=mix(r,r*.55,wt);
  gOut(alb,ao,nn,r,me,tr,em,0.);}`;
chunk('surf0', '');

// ---- roofs
export const ROOF_VS = `layout(location=0) in vec3 a0;layout(location=1) in vec4 a1;
#include <frame>
uniform mat4 uVP;out vec3 vP;out vec4 vC;void main(){vP=toRel(a0);vC=a1;gl_Position=uVP*vec4(vP,1.);}`;
export const ROOF_FS = `in vec3 vP;in vec4 vC;
#include <frame>
#include <util>
#include <gout>
#include <pbr>
uniform sampler2D tNoise;
void main(){vec2 w=vP.xz+camW().xz;vec3 c=vC.rgb*vC.rgb;int st=int(vC.a*255.+.5);vec4 n=texture(tNoise,w*.05),m=texture(tNoise,w*.31);vec4 a=texA(w*.35,L_CONC),q=texN(w*.35,L_CONC);
 vec3 al=c*mix(.6,1.2,a.g);vec3 N=vec3(0,1,0);float r=.9;if(st==5||st==11){float k=1.-smoothstep(.03,.2,fwidth(w.x));N=normalize(vec3(cos(w.x*24.)*.45*k,1.,0.));al=c*(.8+.3*n.r);al=mix(al,vec3(.32,.16,.09),smoothstep(.54,.74,n.r)*.8);r=.55;}
 else{al*=.72+.5*n.r;al=mix(al,al*.4,smoothstep(.55,.75,n.r+.2*m.g-.05)*.6);N=normalize(vec3((q.xy*2.-1.)*.4,1.).xzy);float pd=smoothstep(.60,.66,n.g*.4+n.r*.6)*wet.y;al*=1.-.5*wet.x-.2*pd;r=mix(r,.05,pd);}
 gOut(al,1.,N,r,0.,0.,0.,0.);}`;

// ---- boxes and cylinders
export const PART_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=4) in vec4 i0;layout(location=5) in vec4 i1;layout(location=6) in vec4 i2;
#include <frame>
uniform mat4 uVP;out vec3 vP;out vec2 vU,vF;out vec3 vN;flat out vec3 vT,vB,vS;flat out vec4 vC;flat out float vSd;flat out int vFc;
void main(){float y=i0.w;vec3 p=aP*i1.xyz,n=aN,t,b;if(y>50.){y-=100.;p=p.yxz;n=n.yxz;}
 float c=cos(y),s=sin(y);mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
 #ifdef CYL
 t=vec3(-aN.z,0.,aN.x);b=vec3(0,1,0);if(abs(aN.y)>.5){t=vec3(1,0,0);b=vec3(0,0,1);}vU=vec2(aU.x*3.14159*i1.x,aU.y*i1.y);vFc=aN.y>.5?2:aN.y<-.5?3:0;
 #else
 vec3 q=(aP+.5);if(abs(aN.z)>.5){vU=vec2((aN.z>0.?aP.x:-aP.x)*i1.x,q.y*i1.y);vF=vec2(aN.z>0.?q.x:1.-q.x,q.y);t=vec3(sign(aN.z),0,0);b=vec3(0,1,0);vFc=aN.z>0.?0:1;}
 else if(abs(aN.x)>.5){vU=vec2((aN.x>0.?-aP.z:aP.z)*i1.z,q.y*i1.y);vF=vec2(aN.x>0.?1.-q.z:q.z,q.y);t=vec3(0,0,-sign(aN.x));b=vec3(0,1,0);vFc=4;}
 else{vU=aP.xz*i1.xz;vF=q.xz;t=vec3(1,0,0);b=vec3(0,0,1);vFc=aN.y>0.?2:3;}
 #endif
 vN=R*n;vT=R*t;vB=R*b;vP=toRel(i0.xyz)+R*p;vC=vec4(i2.rgb*i2.rgb,i2.a*255.);vS=i1.xyz;vSd=i1.w;gl_Position=uVP*vec4(vP,1.);}`;
export const PART_FS = `in vec3 vP;in vec2 vU,vF;in vec3 vN;flat in vec3 vT,vB,vS;flat in vec4 vC;flat in float vSd;flat in int vFc;
#include <frame>
#include <util>
#include <gout>
#include <pbr>
uniform sampler2D tNoise;
uint uh(uint a,uint b){uint h=a*374761393u+b*668265263u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
float uf(uint h){return float(h&65535u)/65535.;}
#include <surf>
void main(){Sf s;surf(int(vC.a+.5),vU,normalize(vN),vT,vB,vC.rgb,vSd,vS,vFc,vF,s);float wt=wet.x*(.35+.4*sat(s.n.y));s.a*=1.-.35*wt;s.r=mix(s.r,s.r*.5,wt);gOut(s.a,s.ao,s.n,s.r,s.m,s.t,s.e,s.t>0.?1.:0.);}`;
// depth-only fragment for shadows; rails need their gaps
export const DEPTH_FS = `void main(){}`;

// ---- generic static mesh (footpaths, decks, metro)
export const MESH_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aC;layout(location=7) in uint aM;
#include <frame>
uniform mat4 uVP;out vec3 vP,vN;out vec2 vU;flat out vec4 vC;flat out int vM;
void main(){vP=toRel(aP);vN=aN.xyz;vU=aU;vC=aC;vM=int(aM);gl_Position=uVP*vec4(vP,1.);}`;
export const MESH_FS = `in vec3 vP,vN;in vec2 vU;flat in vec4 vC;flat in int vM;
#include <frame>
#include <util>
#include <gout>
#include <pbr>
uniform sampler2D tNoise;
uint uh(uint a,uint b){uint h=a*374761393u+b*668265263u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
float uf(uint h){return float(h&65535u)/65535.;}
#include <surf>
#include <paint>
#include <roadsurf>
void main(){vec3 N=normalize(vN);vec3 T=abs(N.y)>.5?normalize(vec3(dFdx(vP)*dFdy(vU.y)-dFdy(vP)*dFdx(vU.y))+1e-6):normalize(cross(vec3(0,1,0),N));vec3 B=cross(N,T);Sf s;
 if(vM==20){vec4 c=vC*255.+.5;float w=length(vec2(length(dFdx(vU)),length(dFdy(vU))))*.7;vec2 mk=roadMark(vU.x,vU.y,c.z*.1,int(c.x),c.y>=1.,1e5,0.,0.,w);roadSurf(vP.xz+camW().xz,vU,mk,0.,0.,0.,N,s);}
 else surf(vM,vU,N,T,B,vC.rgb*vC.rgb,vC.a*255.,vec3(1.),0,vec2(.5),s);
 float wt=wet.x*(.35+.5*sat(N.y));if(vM!=20){s.a*=1.-.4*wt;s.r=mix(s.r,s.r*.42,wt);}gOut(s.a,s.ao,s.n,s.r,s.m,0.,s.e,0.);}`;

chunk('roadsurf', `
void roadSurf(vec2 w,vec2 uv,vec2 mk,float patch_,float pot,float conc,vec3 N,out Sf s){
  s.m=0.;s.e=0.;s.t=0.;s.ao=1.;vec4 n=texture(tNoise,w*.037),m=texture(tNoise,w*.23);
  vec4 a=texA(w*.36,L_ASPH),q=texN(w*.36,L_ASPH);vec3 c=a.rgb*a.rgb*1.05;c*=.78+.5*n.r;vec3 nn=vec3((q.xy*2.-1.)*.55,1.);float r=.62+.32*q.b;
  if(conc>0.){vec4 b=texA(w*.3,L_CONC);vec3 cc=b.rgb*b.rgb*.92*(.85+.3*n.r);c=mix(c,cc,conc);}
  c=mix(c,c*.52,patch_*.85);
  // cracks filled with tar, oil down the middle, red dust everywhere it isn't driven on
  float cr=smoothstep(.72,.95,texture(tNoise,w*.052+.3+.02*m.rg).b)*smoothstep(.46,.62,n.r);c*=1.-.42*cr;r=mix(r,.5,cr);
  float dust=smoothstep(.44,.78,n.g*.45+n.r*.6);c=mix(c,vec3(.24,.165,.115),dust*.38);
  float wear=smoothstep(.72,.36,n.r*.6+m.r*.5)*.8+.12;c=mix(c,vec3(.72,.71,.68),mk.x*wear);c=mix(c,vec3(.72,.44,.04),mk.y*wear);r=mix(r,.5,max(mk.x,mk.y)*wear*.6);
  if(pot>0.){vec3 so=texA(w*.7,L_SOIL).rgb;so*=so;so=mix(so*.62,vec3(lum(so))*.8,.45);c=mix(c,so,smoothstep(.2,.65,pot+(m.g-.5)*.5));c*=1.-.45*box1(pot,.10,.42,.12);r=mix(r,1.,pot);}
  // water: dark film first, then puddles in the low spots
  float low=sat(n.r*.55+n.g*.25+(1.-m.r)*.2);float pd=smoothstep(1.02-wet.y*.62,1.08-wet.y*.62,low+pot*.45);float film=wet.x;
  c*=1.-.48*film;r=mix(r,r*.42,film);c=mix(c,c*.55+vec3(.02,.014,.008),pd);r=mix(r,.03,pd);
  vec2 rp=vec2(0.);if(wet.z>.02){vec2 g=w*3.2;for(int k=0;k<2;k++){vec2 i=floor(g),f=fract(g)-.5;vec4 h=h42(i+float(k)*37.);float t=fract(TIME*1.4*(.7+.6*h.x)+h.y);vec2 d=f-(h.zw-.5)*.5;float l=length(d);rp+=d/max(l,.01)*sin((l-t*.5)*46.)*smoothstep(.10,0.,abs(l-t*.45))*(1.-t);g=g*1.37+11.;}rp*=wet.z;}
  nn.xy*=1.-pd;nn.xy+=rp*(.25*film+.5*pd);s.n=normalize(vec3(nn.x,1.4,nn.y)+(N-vec3(0,1,0))*1.4);s.a=c;s.r=r;}
`);

// ---- ground splat clipmap
export const SPLAT_VS = `layout(location=0) in vec4 a0;layout(location=1) in vec4 a1;layout(location=2) in uvec4 a2;layout(location=3) in float a3;
uniform vec4 uC; // centre hi/lo folded, half extent, pixel
uniform float uMinW;out vec2 vL;flat out vec4 vA,vB;flat out uvec4 vI;flat out float vSd;
void main(){vec2 e=a0.zw-a0.xy;float l=length(e);vec2 d=e/l,n=vec2(-d.y,d.x);float E=max(a1.z,uMinW)+max(a1.w,1.4)+.8;float s=(gl_VertexID&1)==0?-E:l+E,t=(gl_VertexID>>1)==0?-E:E;
 vec2 w=(a0.xy-uC.xy)+d*s+n*t;vL=vec2(s,t);vA=vec4(l,a1.x,a1.y,max(a1.z,uMinW));vB=vec4(a1.w,float(a2.z)*.25,float(a2.w)*.25,0.);vI=a2;vSd=a3;gl_Position=vec4(w/uC.z,0.,1.);}`;
export const SPLAT_FS = `in vec2 vL;flat in vec4 vA,vB;flat in uvec4 vI;flat in float vSd;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;
uniform vec4 uC;uniform sampler2D tNoise;
#include <util>
#include <paint>
void main(){float l=vA.x,hw=vA.w,fp=vB.x,w=uC.w;int cls=int(vI.x);bool one=(vI.y&1u)>0u,con=(vI.y&2u)>0u;float sc=clamp(vL.x,0.,l),d=length(vec2(vL.x-sc,vL.y)),s=vA.y+sc,t=vL.y,L=vA.z;
 vec2 wp=vec2(s,t)+vSd*913.;vec4 n=textureLod(tNoise,wp*.09,0.),m=textureLod(tNoise,wp*.017,0.);
 float hw2=hw+(cls>=6?(n.r-.5)*.9-.05:(n.r-.5)*.12*step(fp,.7));bool walk=cls>=11;bool track=cls==10||con;
 float road=(walk||track)?0.:sat((hw2-d)/w+.5);float pav=walk?(cls==12?sat((hw-d)/w+.5)*.8:sat((hw-d)/w+.5)):fp>.6?sat((hw+fp+.1-d)/w+.5):0.;
 float dirt=track?sat((hw2+.3-d)/w+.5):smoothstep(hw+1.6,hw-.3,d+(n.g-.5)*1.6);
 vec2 mk=vec2(0.);bool in_=vL.x>=0.&&vL.x<=l;if(in_&&road>0.)mk=roadMark(s,t,hw,cls,one,L,vB.y,vB.z,w)*road;
 float hump=0.;if(in_&&cls>=5&&cls<=6&&L>60.&&vSd>.35){float c=abs(s-L*.5);hump=step(c,1.7);mk.y=max(mk.y,hump*bars((s-L*.5)/.85+t*.35,.5,w)*road*.9);}
 // trenches dug by one agency right after another laid the road
 float pt=0.;{float c=floor(s/17.);vec4 h=h42(vec2(c,vSd*777.));if(h.x<.42){float a=fract(s/17.)*17.;float x0=h.y*9.,len=1.5+h.z*9.,y0=(h.w*2.-1.)*(hw-.8),wd=.5+h.y*1.1;pt=box1(a,x0,x0+len,w)*box1(t,y0-wd,y0+wd,w);}if(h.y>.8){float a=(h.z*2.-1.)*(hw-.5);pt=max(pt,box1(t,a-.35,a+.35,w));}}
 float pr=cls<=2?.10:cls<=4?.17:.26,pot=0.;for(int k=0;k<2;k++){float P=k==0?7.:11.;vec2 g=vec2(s/P,t/3.1+float(k)*.5);vec2 c=floor(g);vec4 h=h42(c+vSd*331.+float(k)*17.);if(h.x<pr){vec2 q=(fract(g)-.5-(h.yz-.5)*.5)*vec2(P,3.1);float r=.28+h.w*h.w*.85;vec4 pn=textureLod(tNoise,wp*.31,0.);float e=length(q*vec2(1.,1.25))+(n.r-.5)*.9+(pn.r-.5)*.55+(pn.g-.5)*.2;pot=max(pot,1.-smoothstep(r*.55,r,e));}}
 pot*=road*step(d,hw-.35);
 float mh=0.;{float c=floor(s/31.);vec4 h=h42(vec2(c,vSd*177.+5.));vec2 q=vec2(fract(s/31.)*31.-15.,t-(h.x*2.-1.)*hw*.5);float r=length(q);mh=(1.-smoothstep(.33,.36,r))*road;pt=max(pt,mh);}
 float cc=(cls<=4&&vSd<.24)?road:0.;
 o0=vec4(road,mk,pt*road);o1=vec4(0.,pav,0.,max(dirt,0.));o2=vec4(pot,cc,0.,0.);}`;
export const AREA_VS = `layout(location=0) in vec3 a0;uniform vec4 uC;flat out int vK;out vec2 vW;void main(){vec2 w=a0.xy-uC.xy;vW=a0.xy;vK=int(a0.z+.5);gl_Position=vec4(w/uC.z,0.,1.);}`;
export const AREA_FS = `flat in int vK;in vec2 vW;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;uniform sampler2D tNoise;void main(){o0=vec4(0.);o1=vec4(0.);o2=vec4(0.);
 if(vK==9)o1.b=1.;else if(vK==2||vK==5)o1.r=1.;else if(vK==1)o1.r=.72;else if(vK==3)o1=vec4(.8,0,0,.5),o2.b=.8;else if(vK==4)o1=vec4(.25,0,0,.9);else if(vK==6||vK==8)o1.a=1.;else if(vK==7)o0.r=.95;}`;
export const CARPET_VS = `layout(location=0) in vec3 a0;layout(location=1) in vec4 a1;uniform vec4 uC;flat out float vL;void main(){vec2 w=a0.xz-uC.xy;vL=dot(a1.rgb,vec3(.33));gl_Position=vec4(w/uC.z,0.,1.);gl_PointSize=1.;}`;
export const CARPET_FS = `flat in float vL;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;void main(){o0=vec4(0.);o1=vec4(0.);o2=vec4(0.,0.,vL,1.);}`;

// ---- ground
export const GROUND_VS = `layout(location=0) in vec2 a0;
#include <frame>
#include <terrain>
uniform mat4 uVP;out vec3 vP;out vec2 vW;out vec3 vN;void main(){float r=a0.x,a=a0.y;vec2 q=vec2(cos(a),sin(a))*r;vec2 w=camHi.xz+camLo.xz+q;float h=terr(w);vP=vec3(q.x,h-camHi.y-camLo.y,q.y);float e=max(6.,r*.05);vN=vec3(terr(w-vec2(e,0.))-terr(w+vec2(e,0.)),2.*e,terr(w-vec2(0.,e))-terr(w+vec2(0.,e)));vW=q;gl_Position=uVP*vec4(vP,1.);}`;
export const GROUND_FS = `in vec3 vP;in vec2 vW;in vec3 vN;
#include <frame>
#include <util>
#include <gout>
#include <pbr>
#include <roadsurfN>
uniform sampler2D tNoise;uniform sampler2DArray tC0,tC1,tC2;uniform vec4 uLv[4];uniform float uLake;
#include <roadsurf>
void main(){vec3 N=normalize(vN);vec2 w=camHi.xz+vW+camLo.xz;vec4 a=vec4(0.),b=a,c=a;float k=1.;
 for(int i=0;i<4;i++){vec2 u=(vP.xz-uLv[i].xy)/(2.*uLv[i].z)+.5;vec2 e=abs(u-.5);float f=1.-smoothstep(.42,.48,max(e.x,e.y));if(f>0.&&uLv[i].w>.5){float q=f*k;vec3 t=vec3(u,float(i));vec2 gx=dFdx(vP.xz)/(2.*uLv[i].z),gy=dFdy(vP.xz)/(2.*uLv[i].z);a+=q*textureGrad(tC0,t,gx,gy);b+=q*textureGrad(tC1,t,gx,gy);c+=q*textureGrad(tC2,t,gx,gy);k-=q;}if(k<.01)break;}
 float D=length(vP);vec4 n=texture(tNoise,w*.021),m=texture(tNoise,w*.17);
 // bare ground: concrete, dust, bits of rubbish
 vec4 s0=texA(w*.45,L_SOIL),sn=texN(w*.45,L_SOIL),c0=texA(w*.3,L_CONC);vec3 soil=s0.rgb*s0.rgb;float kc=smoothstep(.40,.60,n.r+.15*m.g-.05);vec3 al=mix(soil,c0.rgb*c0.rgb*.75,kc*.75*(1.-b.a));vec3 nn=vec3((sn.xy*2.-1.)*.8,1.);float r=.95,tr=0.,ao=1.;
 float lt=max(c.b*(1.-c.a),smoothstep(.62,.80,m.r+.2*n.g)*.5);if(lt>.01){vec4 lf=texA(w*.8,L_LITTER);al=mix(al,lf.rgb*lf.rgb,lt*.8);}
 if(b.r>.01){vec4 g=texA(w*.5,L_GRASS),gn=texN(w*.5,L_GRASS);float gg=sat(b.r*1.35-.35*smoothstep(.45,.7,n.r+.2*m.r));vec3 gc=g.rgb*g.rgb*vec3(1.05,1.,.8)*(.75+.5*n.r);al=mix(al,gc,gg);nn=mix(nn,vec3((gn.xy*2.-1.),1.),gg);tr=gg*.25;}
 if(b.g>.01){vec4 p=texA(w*.5,L_PAVE),pn=texN(w*.5,L_PAVE);vec3 pc=p.rgb*p.rgb*1.05;pc=mix(vec3(lum(pc)),pc,.45);pc=mix(pc,vec3(.26,.19,.14),smoothstep(.45,.72,n.r)*.55);float q=b.g*(1.-a.r);al=mix(al,pc,q);nn=mix(nn,vec3((pn.xy*2.-1.)*.8,1.),q);r=mix(r,.75,q);tr*=1.-q;}
 N=normalize(vec3(nn.x,1.3,nn.y)+(N-vec3(0,1,0))*1.3);float wt=wet.x;float pd0=smoothstep(1.02-wet.y*.6,1.1-wet.y*.6,n.r*.6+m.g*.4);al*=1.-.42*wt;r=mix(r,.55,wt*.7);r=mix(r,.04,pd0*(1.-b.r));
 if(a.r>.01){Sf s;roadSurf(w,w,a.gb,a.a,c.r,c.g,normalize(vN),s);al=mix(al,s.a,a.r);r=mix(r,s.r,a.r);N=normalize(mix(N,s.n,a.r));tr*=1.-a.r;}
 if(c.a>.01){vec3 rf=c.b*c.b*vec3(1.05,.98,.9)*(.7+.5*m.r);al=mix(al,rf*.8,c.a);tr*=1.-c.a;r=mix(r,.9,c.a);}
 float me=0.;if(b.b>.3){float q=smoothstep(.3,.6,b.b);vec2 f=vec2(0.);float A=1.;vec2 p=w*.35;for(int i=0;i<3;i++){vec4 t=texture(tNoise,p*.11+TIME*.006*vec2(1.,.6)*A);f+=(t.rg-.5)*A;p=p.yx*1.9+3.;A*=.6;}f*=.10+.12*wind.z;vec3 wn=normalize(vec3(f.x,1.,f.y));float hy=smoothstep(.55,.68,n.r+.15*m.g);vec3 wc=mix(vec3(.018,.024,.016),vec3(.05,.12,.03),hy);N=normalize(mix(N,mix(wn,N,hy*.7),q));al=mix(al,wc,q);r=mix(r,mix(.05,.85,hy),q);tr=mix(tr,hy*.5,q);}
 float fo=smoothstep(2500.,9000.,D);al=mix(al,mix(vec3(.16,.15,.12),vec3(.07,.10,.04),smoothstep(.45,.6,n.r)),fo);r=mix(r,1.,fo);
 gOut(al,ao,N,r,me,tr,0.,0.);}`;
chunk('roadsurfN', '');
