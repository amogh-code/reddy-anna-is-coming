"""Overture segments -> graph edges split at connectors, in world metres."""
import numpy as np, shapely, pyarrow.parquet as pq, pickle, collections
from geo import *
t = pq.read_table(D+'segment.parquet', columns=['id','subtype','class','subclass','names','connectors','road_flags','rail_flags','width_rules','level_rules','access_restrictions','routes','geometry']).to_pylist()
CL = ['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','unknown','track','pedestrian','footway','path','steps','cycleway','bridleway']
CI = {c:i for i,c in enumerate(CL)}
g = shapely.from_wkb([r['geometry'] for r in t])
nm = {}; names=[]; kn=[]
def name(r):
    n = r['names']
    if not n or not n.get('primary'): return 0
    p = n['primary']; k=''
    c = n.get('common')
    if c:
        c = dict(c) if not isinstance(c,dict) else c
        k = c.get('kn',''); p = c.get('en',p)
    if p not in nm: nm[p]=len(names)+1; names.append(p); kn.append(k)
    elif k and not kn[nm[p]-1]: kn[nm[p]-1]=k
    return nm[p]
E=[]; rails=[]; st=collections.Counter()
for r,ge in zip(t,g):
    if ge.geom_type!='LineString': continue
    c = shapely.get_coordinates(ge); x,z = xz(c[:,0],c[:,1]); P=np.stack([x,z],1)
    seg=np.hypot(*np.diff(P,axis=0).T); L=np.concatenate([[0],np.cumsum(seg)]); tot=L[-1]
    if tot<0.5: continue
    fl=[]
    for f in (r['road_flags'] or [])+(r['rail_flags'] or []):
        for v in f['values']: fl.append((v,f['between'] or [0,1]))
    lv=[(l['value'],l['between'] or [0,1]) for l in (r['level_rules'] or [])]
    if r['subtype']=='rail':
        rails.append(dict(P=P,cls=r['class'],fl=fl,lv=lv,name=(r['names'] or {}).get('primary')))
        continue
    cl=CI.get(r['class'],9); ow=0
    for a in (r['access_restrictions'] or []):
        w=a.get('when') or {}
        if a['access_type']=='denied' and w.get('heading') and not w.get('mode') and not w.get('using') and not a.get('between'):
            ow = 1 if w['heading']=='backward' else -1
    if ow==-1: P=P[::-1].copy(); L=tot-L[::-1]; fl=[(v,[1-b[1],1-b[0]]) for v,b in fl]; lv=[(v,[1-b[1],1-b[0]]) for v,b in lv]
    at=sorted({round((1-k['at'] if ow==-1 else k['at']),9) for k in (r['connectors'] or [])}|{0.0,1.0})
    ni=name(r); wd=(r['width_rules'] or [{}])[0].get('value') if r['width_rules'] else None
    link=any(v=='is_link' for v,_ in fl)
    for a,b in zip(at,at[1:]):
        la,lb=a*tot,b*tot
        if lb-la<0.3: continue
        m=(L>la+.05)&(L<lb-.05)
        p0=[np.interp(la,L,P[:,0]),np.interp(la,L,P[:,1])]; p1=[np.interp(lb,L,P[:,0]),np.interp(lb,L,P[:,1])]
        Q=np.vstack([p0,P[m],p1]); mid=(a+b)/2
        F=0
        for v,w in fl:
            if w[0]<=mid<=w[1]:
                if v=='is_bridge': F|=1
                if v=='is_tunnel': F|=2
                if v in('is_under_construction','is_abandoned'): F|=4
        lev=0
        for v,w in lv:
            if w[0]<=mid<=w[1]: lev=v
        E.append((cl,1 if ow else 0,F|(8 if link else 0),lev,ni,wd or 0.0,Q)); st[CL[cl]]+=1
pickle.dump(dict(E=E,names=names,kn=kn,CL=CL,rails=rails),open(W+'roads.pkl','wb'),protocol=5)
print(len(E),'edges',len(names),'names',sum(1 for k in kn if k),'with Kannada',len(rails),'rails'); print(st.most_common())
print('bridge',sum(1 for e in E if e[2]&1),'tunnel',sum(1 for e in E if e[2]&2),'oneway',sum(e[1] for e in E), 'levels',collections.Counter(e[3] for e in E).most_common(9))
