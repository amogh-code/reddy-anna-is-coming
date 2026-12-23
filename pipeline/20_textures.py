"""Pack Poly Haven (CC0) surfaces into three sheets of 4 x 3 tiles: colour, normal, and (roughness, occlusion, height)."""
import os, numpy as np
from PIL import Image
P=os.environ.get('POLYHAVEN','polyhaven/'); S=512; O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/tex/')
L=[('asphalt_02',.40),('concrete_floor_worn_001',.56),('red_dirt_mud_01',.47),('leafy_grass',.44),('interlocking_concrete_pavers',.50),('plastered_wall_04',.80),('large_grey_tiles',.56),('red_brick_03',.45),('floor_tiles_02',.6),('worn_asphalt',.3),('dry_decay_leaves',.42),('rusty_metal_02',.5)]
A=Image.new('RGB',(S*4,S*3));N=A.copy();R=A.copy()
def g(n,s,m='RGB'): return np.asarray(Image.open(P+n+'_'+s+'.jpg').convert(m).resize((S,S),Image.LANCZOS)).astype(np.float32)/255
for i,(n,t) in enumerate(L):
    xy=((i%4)*S,(i//4)*S); a=g(n,'a'); a=np.clip(a*(t/a.mean()),0,1)
    if n.startswith('large_grey') or n.startswith('floor'): a=a*.6+a.mean(2,keepdims=True)*.4
    if n=='leafy_grass': a=a*np.array([.95,1.12,.9])
    if n=='red_dirt_mud_01': a=a*.7+a.mean(2,keepdims=True)*np.array([.36,.30,.25])
    A.paste(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)),xy); N.paste(Image.fromarray((g(n,'n')*255).astype(np.uint8)),xy)
    r=np.stack([g(n,'r','L'),g(n,'o','L'),g(n,'h','L')],2); R.paste(Image.fromarray((r*255).astype(np.uint8)),xy)
A.save(O+'albedo.webp',quality=86,method=6);N.save(O+'normal.webp',quality=90,method=6);R.save(O+'rough.webp',quality=80,method=6)
