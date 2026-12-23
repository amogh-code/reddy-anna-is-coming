"""Bare-earth terrain grid + one record per real tree from the 1 m canopy height map."""
import numpy as np, rasterio, shapely, glob, time, sys
from PIL import Image
from scipy import ndimage
from rasterio.features import rasterize
from rasterio.windows import from_bounds
from concurrent.futures import ProcessPoolExecutor
from geo import *
import math
RM=6378137.0
def merc(x,z):
    lo,la=lonlat(x,z); return np.radians(lo)*RM, np.log(np.tan(np.pi/4+np.radians(la)/2))*RM
def terrain():
    z=12; xs=range(2928,2934); ys=range(1896,1902)
    big=np.zeros((256*6,256*6),np.float32)
    for i,y in enumerate(ys):
        for j,x in enumerate(xs):
            a=np.asarray(Image.open(D+f'dem/{z}_{x}_{y}.png').convert('RGB')).astype(np.float32); big[i*256:i*256+256,j*256:j*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    res=2*math.pi*RM/2**z/256; ox=-math.pi*RM+2928*256*res; oy=math.pi*RM-1896*256*res
    e=ndimage.percentile_filter(big,25,size=5); e=ndimage.gaussian_filter(e,2.6)
    S=64; gx=np.arange(math.floor(X0/S)-2,math.ceil(X1/S)+3); gz=np.arange(math.floor(Z0/S)-2,math.ceil(Z1/S)+3)
    XX,ZZ=np.meshgrid(gx*S,gz*S); mx,my=merc(XX,ZZ)
    h=ndimage.map_coordinates(e,[(oy-my)/res-.5,(mx-ox)/res-.5],order=1,mode='nearest')
    np.savez(W+'terrain.npz',h=h.astype(np.float32),gx0=gx[0],gz0=gz[0],S=S); print('terrain',h.shape,h.min().round(1),h.max().round(1),'slope p99',np.quantile(np.abs(np.diff(h,axis=1))/S,.99).round(3))
def trees(a):
    bx,bz=a; B=2048; M=16
    x0,x1,z0,z1=bx-M,bx+B+M,bz-M,bz+B+M
    (m0,m3),(m1,m2)=merc(x0,z1),merc(x1,z0)
    im=None
    for f in glob.glob(D+'chm/*.tif'):
        with rasterio.open(f) as r:
            b=r.bounds
            if m0>=b.right or m1<=b.left or m3>=b.top or m2<=b.bottom: continue
            w=from_bounds(m0,m3,m1,m2,r.transform).round_offsets().round_lengths(); q=r.read(1,window=w,boundless=True,fill_value=0)
            tr=r.window_transform(w); im=q if im is None else np.maximum(im,q) if q.shape==im.shape else im
    if im is None: return np.zeros((0,3),np.float32)
    G=shapely.from_wkb(np.load(W+'bidx/%d_%d.npy'%(bx,bz),allow_pickle=True))
    im=im.astype(np.float32); im[im>45]=0
    if len(G):
        c=shapely.get_coordinates(G); mx,my=merc(c[:,0],-c[:,1]); G=shapely.set_coordinates(G,np.stack([mx,my],1))
        bl=rasterize(((g,1) for g in G),out_shape=im.shape,transform=tr,dtype='uint8')>0
        im[ndimage.binary_erosion(bl)]=0
    s=ndimage.gaussian_filter(im,0.8); r5=ndimage.maximum_filter(s,size=5); r9=ndimage.maximum_filter(s,size=9)
    pk=((s==r5)&(s>=2.6)&(s<9))|((s==r9)&(s>=9)); i,j=np.nonzero(pk); h=ndimage.maximum_filter(im,3)[i,j]
    X=tr.c+(j+.5)*tr.a; Y=tr.f+(i+.5)*tr.e; lo=np.degrees(X/RM); la=np.degrees(2*np.arctan(np.exp(Y/RM))-np.pi/2); x,z=xz(lo,la)
    k=(x>=bx)&(x<bx+B)&(z>=bz)&(z<bz+B); return np.stack([x[k],z[k],h[k]],1).astype(np.float32)
if __name__=='__main__':
    import os; t0=time.time(); terrain()
    os.makedirs(W+'bidx',exist_ok=True); wk=np.load(W+'bwkb.npy',allow_pickle=True); G=shapely.from_wkb(wk); b=shapely.bounds(G)
    B=2048; jobs=[]
    ix=np.floor((b[:,0]+b[:,2])/2/B).astype(int); iz=np.floor(-(b[:,1]+b[:,3])/2/B).astype(int); key=ix*1000+iz; o=np.argsort(key); ks=key[o]
    for X in range(math.floor(X0/B),math.ceil(X1/B)):
        for Z in range(math.floor(Z0/B),math.ceil(Z1/B)):
            k=X*1000+Z; s=o[np.searchsorted(ks,k):np.searchsorted(ks,k,'right')]; np.save(W+'bidx/%d_%d.npy'%(X*B,Z*B),wk[s],allow_pickle=True); jobs.append((X*B,Z*B))
    with ProcessPoolExecutor(4) as ex: r=list(ex.map(trees,jobs,chunksize=4))
    T=np.concatenate(r); np.save(W+'trees.npy',T); print('trees',len(T),'heights',np.quantile(T[:,2],[.1,.5,.9,.99]),round(time.time()-t0,1))
    # density check near Cubbon Park and Whitefield
    for n,x,z in [('Cubbon Park',0,-400),('Koramangala',3600,4300),('Malleshwaram',-2600,-3300)]: print(n,int(((np.abs(T[:,0]-x)<256)&(np.abs(T[:,1]-z)<256)).sum()),'trees in 512 m')
