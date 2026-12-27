import sys,zipfile,re,os,time,numpy as np
sys.path.insert(0,os.path.dirname(__file__)); from common import *
from multiprocessing import Pool
Z,MODEL,PAT,OUT=sys.argv[1:5]; LIM=int(sys.argv[5]) if len(sys.argv)>5 else 0; NP=int(os.environ.get('NP',8))
def init():
    global z,s,inp
    import onnxruntime as ort
    o=ort.SessionOptions(); o.intra_op_num_threads=1; o.inter_op_num_threads=1
    s=ort.InferenceSession(MODEL,o,providers=['CPUExecutionProvider']); inp=s.get_inputs()[0].name; z=zipfile.ZipFile(Z)
def one(n):
    try:
        im=load(z.read(n)); w,h=im.size; c=crop224(im); return feats(s.run(None,{inp:tensor(c)})[0]).astype(np.float16),dhash(im),phash(im),chist(im).astype(np.float16),(w,h)
    except Exception as e: return None
if __name__=='__main__':
    names=sorted(n for n in zipfile.ZipFile(Z).namelist() if re.search(PAT,n)) if not PAT.startswith('@') else open(PAT[1:]).read().split(); 
    if LIM: names=names[::max(1,len(names)//LIM)][:LIM]
    t=time.time(); R=[]
    with Pool(NP,init) as p:
        for i,r in enumerate(p.imap(one,names,chunksize=16)):
            R.append(r)
            if i%2000==0: open(OUT+'.status','w').write(f'{i}/{len(names)} {time.time()-t:.0f}s')
    ok=[i for i,r in enumerate(R) if r]
    np.savez(OUT,name=np.array([names[i].split('/')[-1] for i in ok]),f=np.stack([R[i][0] for i in ok]),dh=np.stack([R[i][1] for i in ok]),ph=np.stack([R[i][2] for i in ok]),ch=np.stack([R[i][3] for i in ok]),wh=np.array([R[i][4] for i in ok]))
    open(OUT+'.status','w').write(f'done {len(ok)}/{len(names)} {time.time()-t:.0f}s')
