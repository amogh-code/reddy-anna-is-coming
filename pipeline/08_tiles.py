"""Write the streaming tiles (512 m) and the small global files."""
import numpy as np, shapely, pickle, pyarrow.parquet as pq, collections, time, gzip, os, json, math, sys
from concurrent.futures import ProcessPoolExecutor
from geo import *
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/city/'); T5=TILE
AC={'farmland':1,'orchard':1,'farmyard':1,'meadow':2,'grass':2,'park':2,'garden':2,'grassland':2,'village_green':2,'flowerbed':2,'dog_park':2,'recreation_ground':2,'golf_course':2,'green':2,'wood':3,'forest':3,'scrub':3,'wetland':3,'pitch':4,'playground':4,'track':4,'stadium':4,'cemetery':5,'grave_yard':5,'construction':6,'brownfield':6,'greenfield':6,'landfill':6,'quarry':6,'pedestrian':7,'plaza':7,'railway':8,'parking':7}
WC={'lake','water','pond','reservoir','basin','river','canal','wastewater','swimming_pool','fishpond'}
PT={'street_lamp':1,'traffic_signals':2,'crossing':3,'bus_stop':4,'gate':5,'power_tower':6,'toilets':7,'water_tower':8,'transformer':11,'bench':12,'communication_tower':13,'subway_station':14,'fountain':15,'artwork':16,'atm':17,'post_box':18}
def frame(G):
    c=shapely.get_coordinates(G); x,z=xz(c[:,0],c[:,1]); return shapely.set_coordinates(G,np.stack([x,-z],1))
def areas():
    P=[];C=[]
    for f,w in (('land_use',0),('land',0),('water',1)):
        d=pq.read_table(D+f+'.parquet',columns=['geometry','class']).to_pandas()
        k=np.array([(9 if c in WC else 0) if w else AC.get(c,0) for c in d['class']]); G=shapely.from_wkb(d.geometry.values[k>0]); k=k[k>0]
        p,i=shapely.get_parts(G,return_index=True); m=shapely.get_type_id(p)==3; P.append(frame(p[m])); C.append(k[i[m]])
    d=pq.read_table(D+'infra.parquet',columns=['geometry','class']).to_pandas(); k=np.array([7 if c=='parking' else 0 for c in d['class']]); G=shapely.from_wkb(d.geometry.values[k>0]); m=shapely.get_type_id(G)==3; P.append(frame(G[m])); C.append(np.full(m.sum(),7))
    P=np.concatenate(P); C=np.concatenate(C); P=shapely.make_valid(shapely.polygons(shapely.get_exterior_ring(P)))
    return P,C
def q16(a,s=10): return np.clip(np.round(a*s),-32767,32767).astype(np.int16)
def deltas(P):
    q=np.round(P*10).astype(np.int32); d=q.copy(); d[1:]-=q[:-1]; return np.clip(d,-32767,32767).astype(np.int16)
def trims(E,rk,W):
    """How far road paint must stop before each end of a road: the half width of whatever it meets."""
    N=collections.defaultdict(list)
    for i in rk:
        if E[i][0]>9 or (E[i][2]&4): continue
        P=E[i][6]
        for e,(a,b) in enumerate(((P[0],P[1]),(P[-1],P[-2]))):
            v=b-a; N[(round(a[0]*2),round(a[1]*2))].append((i,e,math.atan2(v[1],v[0]),W[i],E[i][0]))
    t=np.zeros((len(E),2),np.float32)
    for L in N.values():
        if len(L)<3: continue
        for i,e,a,w,c in L:
            m=0
            for j,f,b,q,cj in L:
                if (j==i and f==e) or cj>8: continue
                s=abs(math.sin(a-b))
                if s<.35: continue
                if cj>=7 and c<=4: continue
                m=max(m,(q/2)/max(s,.5)+.3)
            t[i,e]=min(m,28)
    return t
def tile(a):
    tx,tz,B,Rds,Ar,Tr,Pt,name=a
    ox,oz=tx*T5,tz*T5; H=np.zeros(16,np.uint32); H[0]=0x524C4231
    polys,bh,bfl,bs,s0,s1,rd,rc,rs=B; nv=[];vx=[];keep=[]
    for i,p in enumerate(polys):
        c=p[:-1]
        if len(c)>120: c=c[::max(1,len(c)//100)]
        if len(c)<3: continue
        x,z=c[:,0],c[:,1]; A=0.5*np.sum(x*np.roll(z,-1)-np.roll(x,-1)*z)
        if A<0: c=c[::-1]
        nv.append(len(c)); vx.append(deltas(c-[ox,oz])); keep.append(i)
    keep=np.array(keep,int); V=np.concatenate(vx) if vx else np.zeros((0,2),np.int16)
    H[1]=len(keep); H[2]=len(V)
    rn=[];rv=[];rh=[];rm=[]
    for P,cls,ow,F,lev,ni,w,fp,hh,t0,t1 in Rds:
        d=deltas(P-[ox,oz]); rn.append(ni); rv.append(d[:255]); fl=ow|(2 if hh is not None else 0)|(4 if F&4 else 0)|(8 if F&8 else 0)|(16 if F&2 else 0)
        rm.append((min(len(d),255),cls,fl,max(-3,min(6,lev))&255,min(255,round(w*10)),min(255,round(fp*10)),min(255,round(t0*4)),min(255,round(t1*4))))
        if hh is not None: rh.append(np.clip(np.round(hh[:255]*10),0,255).astype(np.uint8))
    RV=np.concatenate(rv) if rv else np.zeros((0,2),np.int16); RH=np.concatenate(rh) if rh else np.zeros(0,np.uint8); RM=np.array(rm,np.uint8).reshape(-1,8)
    H[3]=len(rn);H[4]=len(RV);H[5]=len(RH)
    an=[];av=[];ac=[]
    for p,c in Ar:
        q=np.round((p[:-1]-[ox,oz])*10).astype(np.int32); d=q.copy(); d[1:]-=q[:-1]; an.append(len(d)); av.append(d.astype(np.int16)); ac.append(c)
    AV=np.concatenate(av) if av else np.zeros((0,2),np.int16); H[6]=len(an);H[7]=len(AV);H[8]=len(Tr);H[9]=len(Pt)
    u=lambda x:np.asarray(x,np.uint16).tobytes(); s=lambda x:np.asarray(x,np.int16).tobytes(); k8=lambda x:np.asarray(x,np.uint8).tobytes()
    buf=H.tobytes()+u(np.round(bh[keep]*10))+s(V[:,0])+s(V[:,1])+u(rn)+s(RV[:,0])+s(RV[:,1])+u(an)+s(AV[:,0])+s(AV[:,1])+u(np.clip((Tr[:,0]-ox)*128,0,65535))+u(np.clip((Tr[:,1]-oz)*128,0,65535))+s(q16(Pt[:,0]-ox))+s(q16(Pt[:,1]-oz))
    buf+=k8(nv)+k8(bfl[keep])+k8(bs[keep])+k8(s0[keep])+k8(s1[keep])+k8(rd[keep])+k8(rc[keep])+k8(rs[keep])+RM.T.tobytes()+RH.tobytes()+k8(ac)+k8(np.clip(Tr[:,2]*5,0,255))+k8(Pt[:,2])
    g=gzip.compress(buf,9,mtime=0); open(OUT+f't/{tx}_{tz}.bin','wb').write(g); return tx,tz,len(g),len(keep),len(Tr)
def carve(G,ok,E,w,rdrop,BR):
    """Footprints traced from photos sometimes sit on the street. Cut the street out of them; drop what little is left."""
    sel=[i for i in range(len(E)) if not rdrop[i] and E[i][0]<=8 and i not in BR and not (E[i][2]&6)]
    L=shapely.linestrings(np.concatenate([E[k][6]*[1,-1] for k in sel]),indices=np.concatenate([np.full(len(E[k][6]),i) for i,k in enumerate(sel)]))
    hw=np.array([min(w[k]/2+.15,1.7) if E[k][0]>=7 else w[k]/2+.35 for k in sel]); B=shapely.buffer(L,hw,cap_style='flat',quad_segs=2)
    gi=np.where(ok)[0]; a,b=shapely.STRtree(B).query(G[gi],predicate='intersects'); o=np.argsort(a,kind='stable'); a,b=a[o],b[o]; u,st=np.unique(a,return_index=True); U=shapely.union_all; n=c=0
    for q,s,e in zip(u,st,np.r_[st[1:],len(a)]):
        i=gi[q]; g=G[i]; A=g.area
        if A>9000: continue
        r=g
        for k in b[s:e]: r=shapely.difference(r,B[k])
        if A-r.area<.6: continue
        P=[x for x in shapely.get_parts(r) if x.geom_type=='Polygon']; m=max(P,key=lambda x:x.area) if P else None
        if m is not None: m=shapely.simplify(m,.25)
        if m is None or m.is_empty or m.geom_type!='Polygon' or m.area<max(14,.3*A) or m.area/(m.length+.01)<.9: ok[i]=False; n+=1
        else: G[i]=shapely.Polygon(m.exterior); c+=1
    print('footprints on streets: cut',c,'dropped',n,flush=True)
def split(key_x,key_z):
    kx=np.floor(key_x/T5).astype(int); kz=np.floor(key_z/T5).astype(int); k=(kx+500)*1000+(kz+500); o=np.argsort(k,kind='stable'); ks=k[o]; u,st=np.unique(ks,return_index=True); en=np.r_[st[1:],len(ks)]
    return {int(a):o[s:e] for a,s,e in zip(u,st,en)}
if __name__=='__main__':
    t0=time.time(); os.makedirs(OUT+'t',exist_ok=True)
    R=pickle.load(open(W+'roads.pkl','rb')); E=R['E']; fit=pickle.load(open(W+'fit.pkl','rb')); BR=pickle.load(open(W+'bridges.pkl','rb')); p=np.load(W+'prep.npz'); shop=np.load(W+'bshop.npy')
    G=shapely.from_wkb(np.load(W+'gclean.npy',allow_pickle=True)); ok=~p['drop']; carve(G,ok,E,fit['w'],p['rdrop'],BR); print('carved',round(time.time()-t0,1),flush=True); bi=np.where(ok)[0]
    co,ix=shapely.get_coordinates(shapely.get_exterior_ring(G[bi]),return_index=True); co[:,1]*=-1; off=np.r_[0,np.cumsum(np.bincount(ix,minlength=len(bi)))]
    bt=split(p['cx'][bi],p['cz'][bi]); print('b',round(time.time()-t0,1),flush=True)
    rk=[i for i in range(len(E)) if not p['rdrop'][i]]; mid=np.array([E[i][6][len(E[i][6])//2] for i in rk]); rt=split(mid[:,0],mid[:,1]); TM=trims(E,rk,fit['w']); print('trims',(TM>0).sum(),round(time.time()-t0,1),flush=True)
    # trees: push trunks off the carriageway, drop those inside buildings
    TR=np.load(W+'trees.npy'); pt=shapely.points(TR[:,0],-TR[:,1]); sel=[i for i in rk if E[i][0]<=9 and i not in BR]
    L=shapely.linestrings(np.concatenate([E[k][6]*[1,-1] for k in sel]),indices=np.concatenate([np.full(len(E[k][6]),i) for i,k in enumerate(sel)])); ST=shapely.STRtree(L)
    (ti,li),d=ST.query_nearest(pt,max_distance=9,return_distance=True,all_matches=False); hw=fit['w'][np.array(sel)[li]]/2+0.55; m=d<hw; ti,li,d,hw=ti[m],li[m],d[m],hw[m]
    q=shapely.get_coordinates(shapely.shortest_line(L[li],pt[ti])).reshape(-1,2,2); v=q[:,1]-q[:,0]; n=np.maximum(np.hypot(v[:,0],v[:,1]),1e-3); v=v/n[:,None]; bad=n<0.05; v[bad]=[1,0]
    TR[ti,0]=q[:,0,0]+v[:,0]*hw; TR[ti,1]=-(q[:,0,1]+v[:,1]*hw); pt=shapely.points(TR[:,0],-TR[:,1])
    ins,_=shapely.STRtree(G[bi]).query(pt,predicate='within'); kt=np.ones(len(TR),bool); kt[ins]=False
    (tj,_),d2=ST.query_nearest(pt,max_distance=9,return_distance=True,all_matches=False); near=np.zeros(len(TR),bool); lw=fit['w'][np.array(sel)[_]]/2+0.2; near[tj[d2<lw]]=True; kt&=~near; TR=TR[kt]; tt=split(TR[:,0],TR[:,1]); print('trees',len(TR),'moved',len(ti),round(time.time()-t0,1),flush=True)
    AP,ACc=areas(); at=shapely.STRtree(AP); print('areas',len(AP),round(time.time()-t0,1),flush=True)
    d=pq.read_table(D+'infra.parquet',columns=['geometry','class','names']).to_pandas(); k=np.array([PT.get(c,0) for c in d['class']]); Gp=shapely.from_wkb(d.geometry.values); m=(k>0)&(shapely.get_type_id(Gp)==0); c=shapely.get_coordinates(Gp[m]); x,z=xz(c[:,0],c[:,1]); PP=np.stack([x,z,k[m]],1); ptl=split(PP[:,0],PP[:,1])
    keys=set(bt)|set(rt)|set(tt); jobs=[]
    ang=(np.round(p['rang']/(2*np.pi)*256).astype(int)&255).astype(np.uint8)
    E_=np.zeros(0,int); pri=[1,2,3,4,5,8,6,7,9]
    for k in sorted(keys):
        tx,tz=k//1000-500,k%1000-500; bb=bt.get(k,E_); g=bi[bb]
        polys=[co[off[j]:off[j+1]] for j in bb]
        B=(polys,p['H'][g],p['fl'][g],p['S'][g],shop[g,0],shop[g,1],ang[g],p['rcls'][g],np.clip(np.where(p['rdist'][g]<0,255,p['rdist'][g]*4),0,255))
        Rd=[]
        for j in rt.get(k,E_):
            i=rk[j]; cl,ow,F,lev,ni,wd,P=E[i]; hh=None
            if i in BR: P,hh=BR[i]
            elif len(P)>2: P=shapely.get_coordinates(shapely.simplify(shapely.linestrings(P),0.18))
            Rd.append((P,cl,ow,F,lev,ni,float(fit['w'][i]),float(fit['fp'][i]),hh,float(TM[i,0]),float(TM[i,1])))
        bx=shapely.box(tx*T5-3,-(tz+1)*T5-3,(tx+1)*T5+3,-tz*T5+3); Ar=[]
        for i in at.query(bx,predicate='intersects'):
            r=shapely.simplify(shapely.intersection(AP[i],bx),0.6)
            for q in shapely.get_parts(r):
                if q.geom_type=='Polygon' and q.area>25:
                    e=np.array(q.exterior.coords); e[:,1]*=-1; Ar.append((e,int(ACc[i]),q.area))
        Ar.sort(key=lambda a:(pri.index(a[1]),-a[2])); jobs.append((tx,tz,B,Rd,[(a,b) for a,b,_ in Ar],TR[tt.get(k,E_)],PP[ptl.get(k,E_)],None))
    print('jobs',len(jobs),round(time.time()-t0,1),flush=True)
    with ProcessPoolExecutor(4) as ex: r=list(ex.map(tile,jobs,chunksize=16))
    tot=sum(x[2] for x in r); print('tiles',len(r),'total MB',round(tot/1e6,1),'max KB',max(x[2] for x in r)//1024,'buildings',sum(x[3] for x in r),'trees',sum(x[4] for x in r),round(time.time()-t0,1))
    json.dump([[x[0],x[1],x[3]] for x in r],open(OUT+'index.json','w'),separators=(',',':'))
    t=np.load(W+'terrain.npz'); h=t['h']; lo=float(np.floor(h.min())); hd=np.array([h.shape[1],h.shape[0],float(t['gx0']),float(t['gz0']),float(t['S']),lo,0,0],np.float32)
    open(OUT+'terrain.bin','wb').write(gzip.compress(hd.tobytes()+np.round((h-lo)*100).astype(np.uint16).tobytes(),9,mtime=0)); print('terrain',h.shape,lo,os.path.getsize(OUT+'terrain.bin')//1024,'KB')
