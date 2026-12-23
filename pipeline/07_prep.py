"""Clean footprints, resolve road/building conflicts, choose floors and building style."""
import numpy as np, shapely, pickle, pyarrow.parquet as pq, collections, time
from geo import *
t0=time.time()
G=shapely.from_wkb(np.load(W+'bwkb.npy',allow_pickle=True)); N=len(G)
ty=shapely.get_type_id(G); mp=np.where(ty==6)[0]
if len(mp):
    pr,pi=shapely.get_parts(G[mp],return_index=True); a=shapely.area(pr); o=np.lexsort((a,pi)); last=np.r_[np.where(np.diff(pi[o]))[0],len(o)-1]; G[mp]=pr[o][last]
G=shapely.polygons(shapely.get_exterior_ring(G)); G=shapely.simplify(G,0.35)
area=shapely.area(G); per=shapely.length(G); cen=shapely.centroid(G); cx=shapely.get_x(cen); cz=-shapely.get_y(cen)
R=pickle.load(open(W+'roads.pkl','rb')); E=R['E']; fit=pickle.load(open(W+'fit.pkl','rb')); BR=pickle.load(open(W+'bridges.pkl','rb'))
sel=np.array([k for k,e in enumerate(E) if e[0]<=9 and k not in BR and not e[2]&2])
L=shapely.linestrings(np.concatenate([E[k][6]*[1,-1] for k in sel]),indices=np.concatenate([np.full(len(E[k][6]),i) for i,k in enumerate(sel)]))
T=shapely.STRtree(G); li,bi=T.query(L,predicate='intersects'); il=shapely.length(shapely.intersection(L[li],G[bi]))
cls=np.array([E[k][0] for k in sel]); m=il>2.0; li,bi,il=li[m],bi[m],il[m]; c=cls[li]
print('road/building conflicts',len(np.unique(bi)),'by class',collections.Counter(c.tolist()).most_common(8))
drop=np.zeros(N,bool); rdrop=np.zeros(len(E),bool)
small=area[bi]<450; major=c<=7
drop[bi[(small&(c<=6))|((c<=4)&(area[bi]<3000))]]=True
rest=~drop[bi]; rdrop[sel[li[rest&(il>4)]]]=True
print('drop buildings',drop.sum(),'drop roads',rdrop.sum(),collections.Counter(E[k][0] for k in np.where(rdrop)[0]).most_common(6))
# buildings standing under elevated roads are fine; those poking through a deck are not
bl=np.array(list(BR.keys())); BL=shapely.linestrings(np.concatenate([BR[k][0]*[1,-1] for k in bl]),indices=np.concatenate([np.full(len(BR[k][0]),i) for i,k in enumerate(bl)]))
_,q=T.query(shapely.buffer(BL,4.5),predicate='intersects'); drop[np.unique(q[area[q]<2500])]=True
drop|=(area<7)|~shapely.is_valid(G)|shapely.is_empty(G)
B=pq.read_table(D+'building.parquet',columns=['class','subtype','num_floors','height','names','sources']).to_pandas()
bcls=B['class'].fillna('').values; nm=np.array([ (x or {}).get('primary') or '' for x in B['names']])
sat=np.load(W+'bh.npy'); shop=np.load(W+'bshop.npy'); land=np.load(W+'bland.npy'); rd=np.load(W+'broad.npy')
rcls=np.where(rd[:,0]>=0,np.array([e[0] for e in E]+[255])[rd[:,0].astype(int)],255); rdist=rd[:,1]; rang=rd[:,2]
rng=np.random.default_rng(560001); u=rng.random(N); u2=rng.random(N); u3=rng.random(N)
fl=np.where(sat<16,np.round(sat/2.65),np.round(sat/3.0)).astype(int); nof=sat<=0
fl=np.where(nof,np.where(area<30,1,np.where(area<220,1+(u*3.2).astype(int),2+(u*4).astype(int))),fl); fl=np.maximum(fl,1)
of=B.num_floors.fillna(0).values.astype(int); oh=B.height.fillna(0).values; fl=np.where(of>0,of,np.where(oh>4,np.round(oh/3.05),fl)).astype(int)
fl=np.where((area<26)&(of==0),1,np.where((area<60)&(of==0),np.minimum(fl,3),fl)); fl=np.minimum(fl,60)
S=np.zeros(N,np.uint8); has=shop[:,0]>0; s0=shop[:,0]
road_big=rcls<=4
S[(area>190)&(fl>=3)]=1
S[(fl>=4)&(area>140)]=1
com=((land==1)|(has&(rcls<=5)&(rdist<14))|(road_big&(rdist<10)&(u<0.62))|np.isin(bcls,['commercial','retail'])); S[com&(area>25)]=3
S[(land==2)&(area>300)&(fl<=3)]=5; S[np.isin(bcls,['industrial','warehouse'])]=5
S[(land==5)|(land==4)|np.isin(bcls,['school','college','university','hospital','kindergarten','library','post_office','dormitory','government','public'])|((s0==16)&(area>500))|((s0==7)&(area>400))]=6
S[(fl>=8)]=2
off=(np.isin(bcls,['office'])|((fl>=5)&(area>850)&((land==1)|(s0==21)|((land==2)&(fl>=5)))))|((fl>=5)&(area>1600)&(u<0.55)); S[off&(fl>=3)]=4
S[(np.isin(s0,[22]))&(area>1500)]=15; S[bcls=='mall']=15
S[(land==3)&(u<0.55)|((nof)&(area>90)&(u2<0.16))]=10
S[(area<26)|((fl<=1)&(area<48)&(u3<0.5))]=11
her=(fl<=2)&(area>230)&(area<1500)&(S<=1)&(((cx+700)**2+(cz-900)**2<2600**2)|((cx+3300)**2+(cz+3300)**2<1900**2)|((cx+2400)**2+(cz-3700)**2<1600**2)); S[her&(u2<0.5)]=12
S[(s0==17)&(area<900)&(fl<=3)&(u<0.5)|(bcls=='temple')]=7; S[(bcls=='church')|((s0==18)&(area>150)&(area<1500)&(fl<=3)&(u<0.4))]=8; S[(bcls=='mosque')|((s0==19)&(area>100)&(fl<=4)&(u<0.6))]=9
S[bcls=='train_station']=13; S[(s0==15)&(area<900)&(fl<=2)]=14; S[bcls=='roof']=16
S[(land==6)&(S<=1)]=6
print('styles',dict(sorted(collections.Counter(S[~drop].tolist()).items())),'kept',(~drop).sum(),round(time.time()-t0,1))
print('floors',np.bincount(np.minimum(fl[~drop],30)))
gh=np.where(np.isin(S,[3,15,4]),3.9,3.2); H=gh+(fl-1)*np.where(S==4,3.7,3.05)
H=np.where(S==5,np.clip(sat*1.1,5.5,14),H); H=np.where(S==11,np.where(u<.5,2.5,2.9),H); H=np.where(S==16,4.2,H); H=np.where(S==14,5.2,H); H=np.where(S==13,np.maximum(sat,13),H)
np.savez(W+'prep.npz',drop=drop,S=S,fl=fl.astype(np.uint8),H=H.astype(np.float32),rcls=rcls.astype(np.uint8),rdist=rdist,rang=rang,rdrop=rdrop,area=area.astype(np.float32),cx=cx,cz=cz)
np.save(W+'gclean.npy',shapely.to_wkb(G),allow_pickle=True)
k=np.where((nm!='')&(~drop)&(area>1500))[0]; print(len(k),'large named'); 
for n in ['Vidhana','Vikasa','High Court','UB City','UB Tower','Chinnaswamy','Glass House','Lalbagh','Bangalore Palace','Town Hall','ISKCON','Kanteerava','Utility','Central Library','Orion','Mantri','Forum','Nexus','Phoenix','World Trade','Infosys','Majestic','Kempegowda','Raj Bhavan','Bull Temple','Basilica','Tipu','Planetarium','Visvesvaraya']:
    j=[i for i in np.where(np.char.find(nm.astype(str),n)>=0)[0]]; j=sorted(j,key=lambda i:-area[i])[:3]
    print(n,[(nm[i][:34],int(area[i]),int(fl[i]),round(cx[i]),round(cz[i]),i) for i in j])
