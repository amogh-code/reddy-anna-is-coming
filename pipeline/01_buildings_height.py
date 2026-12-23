"""Per-building height from the Open Buildings 2.5D raster (2023), sampled inside each footprint."""
import json, numpy as np, rasterio, shapely, pyarrow.parquet as pq, sys
from rasterio.features import rasterize
from rasterio.enums import Resampling
from pyproj import Transformer
from concurrent.futures import ProcessPoolExecutor
from geo import *
R = 2.0
def load():
    t = pq.read_table(D+'building.parquet', columns=['geometry','bbox'])
    return t
def one(a):
    f, (X,Y,Wd,Ht), idx, geoms = a
    with rasterio.open(D+'obt/'+f.split('/')[-1]) as r:
        n = int(Wd/R); m = int(Ht/R)
        h = r.read(2, out_shape=(m,n), resampling=Resampling.average)
        p = r.read(3, out_shape=(m,n), resampling=Resampling.average)
        tr = r.transform*rasterio.Affine.scale(r.width/n, r.height/m)
    h = np.where((h>0)&(h<120), h, 0).astype(np.float32)
    lab = rasterize(((g,i+1) for i,g in enumerate(geoms)), out_shape=(m,n), transform=tr, dtype='int32', all_touched=False)
    ok = (lab>0)&(p>0.12)&(h>0.5)
    L = lab[ok]; H = h[ok]
    o = np.lexsort((H,L)); L=L[o]; H=H[o]
    N = len(geoms)+1
    cnt = np.bincount(L, minlength=N); st = np.concatenate([[0],np.cumsum(cnt)[:-1]])
    q = np.zeros(N,np.float32); has = cnt>0
    q[has] = H[np.minimum(st[has]+(cnt[has]*0.70).astype(int), st[has]+cnt[has]-1)]
    return idx, q[1:], cnt[1:]
if __name__=='__main__':
    t = load(); g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
    T = Transformer.from_crs(4326,32643,always_xy=True)
    c = shapely.get_coordinates(g); e,n = T.transform(c[:,0],c[:,1]); u = shapely.set_coordinates(g.copy(), np.stack([e,n],1))
    b = shapely.bounds(u); cx=(b[:,0]+b[:,2])/2; cy=(b[:,1]+b[:,3])/2
    ix = json.load(open(D+'obt/index.json')); jobs=[]
    for f,(X,Y,Wd,Ht) in ix.items():
        s = np.where((cx>=X)&(cx<X+Wd)&(cy<=Y)&(cy>Y-Ht))[0]
        if len(s): jobs.append((f,(X,Y,Wd,Ht),s,u[s]))
    jobs.sort(key=lambda j:-len(j[2]))
    H = np.zeros(len(g),np.float32); C=np.zeros(len(g),np.int32)
    with ProcessPoolExecutor(4) as ex:
        for idx,q,cnt in ex.map(one,jobs): H[idx]=q; C[idx]=cnt
    np.save(W+'bh.npy',H); print('buildings',len(g),'with height',(H>0).sum(),'quantiles',np.quantile(H[H>0],[.05,.25,.5,.75,.95,.99,.999]).round(1))
