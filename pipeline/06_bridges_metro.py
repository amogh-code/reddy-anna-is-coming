"""Flyover and metro profiles: height above ground along each elevated chain."""
import numpy as np, pickle, heapq, collections, json, math
from geo import *
R=pickle.load(open(W+'roads.pkl','rb')); E=R['E']
key=lambda p:(int(round(p[0]*2)),int(round(p[1]*2)))
def dens(P,s=8.0):
    d=np.hypot(*np.diff(P,axis=0).T); L=np.concatenate([[0],np.cumsum(d)]); n=max(1,int(math.ceil(L[-1]/s))); q=np.unique(np.concatenate([np.linspace(0,L[-1],n+1),L])); q=q[np.concatenate([[True],np.diff(q)>0.4])]
    if len(q)<2: q=np.array([0,L[-1]])
    q[-1]=L[-1]; return np.stack([np.interp(q,L,P[:,0]),np.interp(q,L,P[:,1])],1),q
def solve(items,ground,tgt,slope):
    # items: list of (P,level); returns heights per vertex
    adj=collections.defaultdict(list); lv=collections.defaultdict(int); D_=[]
    for i,(P,l) in enumerate(items):
        Q,q=dens(P); D_.append((Q,q)); a,b=key(P[0]),key(P[-1]); adj[a].append((b,q[-1])); adj[b].append((a,q[-1])); lv[a]=max(lv[a],l); lv[b]=max(lv[b],l)
    dist={}; pq=[(0.0,n) for n in adj if n in ground]; heapq.heapify(pq)
    while pq:
        d,n=heapq.heappop(pq)
        if n in dist: continue
        dist[n]=d
        for m,w in adj[n]:
            if m not in dist: heapq.heappush(pq,(d+w,m))
    out=[]
    for (P,l),(Q,q) in zip(items,D_):
        da=dist.get(key(P[0]),1e4); db=dist.get(key(P[-1]),1e4); d=np.minimum(da+q,db+q[-1]-q); T=tgt(l); u=np.clip(d*slope/T,0,1); h=T*u*u*(3-2*u) if T>3 else T*u
        out.append((Q,h.astype(np.float32)))
    return out
g=set()
for e in E:
    if e[0]<=9 and not (e[2]&1 and e[3]>0): g.add(key(e[6][0])); g.add(key(e[6][-1]))
idx=[i for i,e in enumerate(E) if e[2]&1 and e[3]>0 and e[0]<=9]
sol=solve([(E[i][6],E[i][3]) for i in idx],g,lambda l:6.6*l,0.060)
BR={i:s for i,s in zip(idx,sol)}
print('elevated road edges',len(idx),'max h',max(s[1].max() for s in sol),'km over 5 m',round(sum((np.diff(np.concatenate([[0],np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]))*(h[1:]>5)).sum() for Q,h in sol)/1000,1))
# metro
rl=R['rails']; c=collections.Counter(); ms=[]
for r in rl:
    f={v for v,_ in r['fl']}; c[(r['cls'],tuple(sorted(f)),tuple(l[0] for l in r['lv'])[:1])]+=1
print(c.most_common(16)); print(collections.Counter(r['name'] for r in rl if r['cls']=='subway').most_common(12))
pickle.dump(BR,open(W+'bridges.pkl','wb'),protocol=5)
