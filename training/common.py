import io, numpy as np
from PIL import Image, ImageOps
M=np.array([.485,.456,.406],np.float32); S=np.array([.229,.224,.225],np.float32)
def load(b): return ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB')
def crop224(im):
    w,h=im.size; s=min(w,h); l=(w-s)//2; t=(h-s)//2
    return im.crop((l,t,l+s,t+s)).resize((224,224),Image.BICUBIC)
def tensor(im224): return ((np.asarray(im224,np.float32)/255-M)/S).transpose(2,0,1)[None]
ii,jj=np.mgrid[0:16,0:16]; CEN=((ii>=4)&(ii<12)&(jj>=3)&(jj<13)).ravel(); BOR=((ii<2)|(ii>13)|(jj<2)|(jj>13)).ravel()
def nz(x): return x/(np.linalg.norm(x,axis=-1,keepdims=True)+1e-9)
def feats(h):  # last_hidden_state (1,257,384) -> 4x384: cls, all patches, centre patches, border patches
    p=h[0,1:]; return nz(np.stack([h[0,0],p.mean(0),p[CEN].mean(0),p[BOR].mean(0)]))
def dhash(im):
    a=np.asarray(im.convert('L').resize((9,8),Image.BILINEAR),np.int16); return np.packbits((a[:,1:]>a[:,:-1]).ravel())
def phash(im):
    from scipy.fft import dctn
    a=np.asarray(im.convert('L').resize((32,32),Image.BILINEAR),np.float32); d=dctn(a,norm='ortho')[:8,:8].ravel(); return np.packbits(d>np.median(d[1:]))
def chist(im):
    a=np.asarray(im.resize((64,64)).convert('HSV')); q=(a[...,0]//32).astype(int)*16+(a[...,1]//64)*4+(a[...,2]//64); h=np.bincount(q.ravel(),minlength=128).astype(np.float32); return h/h.sum()
def trim(im):
    """cut flat borders (screenshot frames) from the edges"""
    a=np.asarray(im.convert('L').resize((128,128),Image.BILINEAR),np.float32); fr=a.std(1)<5; fc=a.std(0)<5
    def run(f):
        n=0
        while n<58 and f[n]: n+=1
        return n
    t,b,l,r=run(fr),run(fr[::-1]),run(fc),run(fc[::-1]); w,h=im.size
    return im.crop((int(l*w/128),int(t*h/128),int(w-r*w/128),int(h-b*h/128))) if t+b+l+r else im
def hashes(im):
    """query hashes: the photo and its mirror"""
    im=trim(im); return np.stack([phash(im),phash(ImageOps.mirror(im))])
def bank(im):
    """hashes of windows of a stored photo: 100, 90, 85, 80, 75 percent, 9 positions each"""
    im=trim(im).convert('L'); im.thumbnail((256,256)); w,h=im.size; o=[phash(im)]
    for s in (.9,.85,.8,.75):
        for y in (0,.5,1):
            for x in (0,.5,1): l,t=x*(1-s)*w,y*(1-s)*h; o.append(phash(im.crop((int(l),int(t),int(l+s*w),int(t+s*h)))))
    return np.stack(o)
