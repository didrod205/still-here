# variants of test-split photos (never shown), and Open Images embeddings
import sys,os,zipfile,io,re; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from common import *
import numpy as np; from multiprocessing import Pool; from PIL import ImageEnhance
R='./'; ZP=os.environ.get('ZIP',R+'data/petfinder-ai-fur-good.zip'); MODEL=os.environ.get('MODEL',R+'export/model_int8.onnx')
def var(im,k,r):
    w,h=im.size
    if k.startswith('crop'): q=1-int(k[5:7])/100; l,t=r.random()*(1-q)*w,r.random()*(1-q)*h; return im.crop((int(l),int(t),int(l+q*w),int(t+q*h)))
    if k=='jpeg q30, half size': b=io.BytesIO(); im.resize((max(1,w//2),max(1,h//2))).save(b,'JPEG',quality=30); return load(b.getvalue())
    if k=='brightness +30%': return ImageEnhance.Brightness(im).enhance(1.3)
    if k=='brightness -30%': return ImageEnhance.Brightness(im).enhance(.7)
    if k=='mirror + crop 15%': return ImageOps.mirror(var(im,'crop 15%',r))
    if k=='mirror': return ImageOps.mirror(im)
    if k=='screenshot frame': c=Image.new('RGB',(w,int(h*1.3)),(245,245,245)); c.paste(im,(0,int(h*.12))); return c
KS=['crop 10%','crop 20%','jpeg q30, half size','brightness +30%','brightness -30%','mirror','screenshot frame','mirror + crop 15%']
def init():
    global s,inp,zp,zo
    import onnxruntime as ort
    o=ort.SessionOptions(); o.intra_op_num_threads=1; s=ort.InferenceSession(MODEL,o,providers=['CPUExecutionProvider']); inp=s.get_inputs()[0].name; zp=zipfile.ZipFile(ZP); zo=zipfile.ZipFile(R+'data/oi/oi.zip')
def f(im): return feats(s.run(None,{inp:tensor(crop224(im))})[0]).astype(np.float16),hashes(im)
def a(n): im=load(zp.read(n)); return [(n.split('/')[-1],k,*f(var(im,k,np.random.default_rng([i,int.from_bytes(n[-14:-4].encode(),'big')%2**31]))) ) for i,k in enumerate(KS)]
def b(n):
    try: return n.split('/')[0],n.split('/')[1],*f(load(zo.read(n)))
    except Exception: return None
def h(n): im=load(zp.read(n)); return n.split('/')[-1],hashes(im),bank(im)
if __name__=='__main__':
    names=open(R+'data/abuse_src.txt').read().split()
    with Pool(8,init) as p:
        r=[x for y in p.imap(a,names,8) for x in y]; np.savez(R+'data/abuse.npz',src=[x[0] for x in r],kind=[x[1] for x in r],f=np.stack([x[2] for x in r]),ph=np.stack([x[3] for x in r]))
        hn=open(R+'data/hash_src.txt').read().split(); w=p.map(h,hn,16); np.savez(R+'data/hash.npz',name=[x[0] for x in w],q=np.stack([x[1] for x in w]),bank=np.stack([x[2] for x in w]))
        if os.path.exists(R+'data/oi.npz'): sys.exit(print(len(r),len(w)))
        q=[x for x in p.imap(b,sorted(n for n in zipfile.ZipFile(R+'data/oi/oi.zip').namelist()),8) if x]; np.savez(R+'data/oi.npz',grp=[x[0] for x in q],id=[x[1] for x in q],f=np.stack([x[2] for x in q]),ph=np.stack([x[3] for x in q]))
    print(len(r),len(q))
