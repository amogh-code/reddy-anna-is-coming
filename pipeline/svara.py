import numpy as np, onnxruntime as ort, soundfile as sf, sys, json, time, os
from llama_cpp import Llama
class TTS:
    def __init__(s, th=4):
        s.m=Llama('models/svara.Q6_K.gguf',n_ctx=4096,n_threads=th,n_batch=256,verbose=False,seed=1)
        o=ort.SessionOptions(); o.intra_op_num_threads=th; s.d=ort.InferenceSession('models/snac_dec.onnx',o); s.inp=[i.name for i in s.d.get_inputs()]
    def gen(s,voice,text,temp=0.75,top_p=0.9,rep=1.1,seed=1,maxs=16):
        t=[128259]+s.m.tokenize(f'{voice}: {text}'.encode(),add_bos=True,special=True)+[128009,128260,128261,128257]
        s.m.reset(); s.m.set_seed(seed); a=[]; n=int(maxs*84)
        for k in s.m.generate(t,temp=temp,top_p=top_p,top_k=0,repeat_penalty=rep):
            if k==128258 or len(a)>=n: break
            if k>=128266: a.append(k-128266)
        a=a[:len(a)//7*7]
        if len(a)<14: return None
        c=np.array(a).reshape(-1,7)-np.arange(7)*4096
        if (c<0).any() or (c>4095).any(): c=np.clip(c,0,4095)
        L=[c[:,:1].reshape(1,-1),c[:,[1,4]].reshape(1,-1),c[:,[2,3,5,6]].reshape(1,-1)]
        w=s.d.run(None,{n:x.astype(np.int64) for n,x in zip(s.inp,L)})[0].reshape(-1)
        return w,len(a)
if __name__=='__main__':
    T=TTS(); os.makedirs('out',exist_ok=True)
    for i,(v,x) in enumerate([('English (Male)','Hello macha, where are you ra? I am coming to Malleshwaram with my full gang. <anger>'),('Kannada (Male)','ಏನ್ ಗುರು, ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡಿ! ಐದು ನಿಮಿಷ, ಬಂದೆ. <happy>')]):
        t=time.time(); w,n=T.gen(v,x); d=time.time()-t; sf.write(f'out/t{i}.wav',w,24000); print(i,v,round(len(w)/24000,2),'s audio',round(d,1),'s wall',round(n/d,1),'tok/s peak',np.abs(w).max().round(2))
