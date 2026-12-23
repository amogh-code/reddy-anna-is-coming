"""Road widths from the real gap between buildings; bridge heights; road/shop context for each building."""
import numpy as np, shapely, pickle, pyarrow.parquet as pq, collections, time, sys
from scipy import ndimage, sparse
from rasterio.features import rasterize
from rasterio.transform import from_origin
from concurrent.futures import ProcessPoolExecutor
from geo import *
B=4096; M=48
DEF={0:10.5,1:14,2:13,3:11,4:8.5,5:6,6:6.2,7:4.5,8:4.5,9:5,10:3.4,11:6,12:1.8,13:1.4,14:1.8,15:1.8,16:1.4}
DEF1={0:10.5,1:10,2:9.5,3:8.2,4:7,5:5,6:5,7:4,8:4,9:4.5,10:3.2,11:5,12:1.8,13:1.4,14:1.8,15:1.8,16:1.4}
def block(a):
    bx,bz,geoms,pts=a
    n=B+2*M; ox=bx-M; oz=bz-M
    # raster row = z increasing downwards => use origin with negative-y trick: y=-z
    tr=from_origin(ox,-oz,1,1)
    im=rasterize(((g,1) for g in geoms),out_shape=(n,n),transform=tr,dtype='uint8') if len(geoms) else np.zeros((n,n),'uint8')
    dt=ndimage.distance_transform_edt(im==0).astype(np.float32)
    i=np.clip((pts[:,1]-oz).astype(int),0,n-1); j=np.clip((pts[:,0]-ox).astype(int),0,n-1)
    return dt[i,j]
def main():
    t0=time.time()
    R=pickle.load(open(W+'roads.pkl','rb')); E=R['E']
    g=shapely.from_wkb(pq.read_table(D+'building.parquet',columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False))
    c=shapely.get_coordinates(g); x,z=xz(c[:,0],c[:,1]); g=shapely.set_coordinates(g,np.stack([x,-z],1)) # y=-z frame
    np.save(W+'bwkb.npy',shapely.to_wkb(g),allow_pickle=True)
    b=shapely.bounds(g); cx=(b[:,0]+b[:,2])/2; cz=-(b[:,1]+b[:,3])/2
    # sample points along edges every 4 m
    ps=[];ei=[]
    for k,e in enumerate(E):
        P=e[6]; s=np.hypot(*np.diff(P,axis=0).T); L=np.concatenate([[0],np.cumsum(s)]); m=max(2,int(L[-1]/4)+1); q=np.linspace(0.08*L[-1],0.92*L[-1],m)
        ps.append(np.stack([np.interp(q,L,P[:,0]),np.interp(q,L,P[:,1])],1)); ei.append(np.full(m,k))
    ps=np.concatenate(ps); ei=np.concatenate(ei); print('pts',len(ps),round(time.time()-t0,1))
    jobs=[];ref=[]
    kx=np.floor(ps[:,0]/B).astype(int); kz=np.floor(ps[:,1]/B).astype(int)
    for ix in range(kx.min(),kx.max()+1):
        for iz in range(kz.min(),kz.max()+1):
            s=np.where((kx==ix)&(kz==iz))[0]
            if not len(s): continue
            q=np.where((b[:,2]>ix*B-M)&(b[:,0]<(ix+1)*B+M)&(-b[:,1]>iz*B-M)&(-b[:,3]<(iz+1)*B+M))[0]
            jobs.append((ix*B,iz*B,g[q],ps[s])); ref.append(s)
    d=np.zeros(len(ps),np.float32)
    with ProcessPoolExecutor(4) as ex:
        for s,r in zip(ref,ex.map(block,jobs)): d[s]=r
    print('dt',round(time.time()-t0,1))
    # 30th percentile clearance per edge
    o=np.lexsort((d,ei)); de=d[o]; cnt=np.bincount(ei,minlength=len(E)); st=np.concatenate([[0],np.cumsum(cnt)[:-1]])
    clear=de[st+(cnt*0.3).astype(int)]
    w=np.zeros(len(E),np.float32); fp=np.zeros(len(E),np.float32)
    for k,e in enumerate(E):
        cl,ow,F,lev,ni,wd,P=e
        dw=wd if 1.5<wd<30 else (DEF1 if ow else DEF)[cl]
        if F&8: dw=min(dw,6.5)
        if F&1 and lev>0: w[k]=dw; continue
        half=clear[k]
        want=2.2 if cl<=3 else 1.6 if cl==4 else 0.9 if cl in(5,6) else 0
        if cl<12:
            ww=min(dw,2*max(half-0.3,1.3)); room=half-ww/2
            if room<want and cl<=6: ww=max(min(ww,2*(half-want*0.7)),0.72*ww)
            w[k]=max(ww,2.6); fp[k]=np.clip(half-w[k]/2-0.15,0,3.2 if cl<=3 else 2.4) if cl<=6 else 0
        else: w[k]=dw
    print('widths',[(R['CL'][c],round(float(np.median([w[k] for k in range(len(E)) if E[k][0]==c][:20000])),1)) for c in range(9)],round(time.time()-t0,1))
    pickle.dump(dict(w=w,fp=fp,clear=clear),open(W+'fit.pkl','wb'),protocol=5)
if __name__=='__main__': main()
