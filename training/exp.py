import numpy as np,pandas as pd,zipfile,json,hashlib,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from common import nz
from sklearn.metrics import roc_auc_score
from scipy.linalg import eigh
rng=np.random.default_rng(7); ROOT='./'
def read(z):
    a=pd.read_csv(z.open('petfinder-adoption-prediction/train/train.csv')); b=pd.read_csv(z.open('petfinder-adoption-prediction/test/test.csv')); return pd.concat([a,b],ignore_index=True)
def prep(E,df):
    pid=np.array([n.rsplit('-',1)[0] for n in E['name']]); k=np.array([int(n.rsplit('-',1)[1].split('.')[0]) for n in E['name']])
    I=pd.DataFrame(dict(PetID=pid,k=k,i=np.arange(len(pid)))).merge(df,on='PetID'); I=I.sort_values(['PetID','k']).reset_index(drop=True)
    I['fold']=I.RescuerID.map(lambda r:int(hashlib.md5(r.encode()).hexdigest(),16)%10); I['split']=np.where(I.fold<6,'train',np.where(I.fold<8,'val','test')); return I
POP=np.array([bin(i).count('1') for i in range(256)],np.uint8)
def ham(a,b): return POP[a^b].sum(-1)
def clean(I,ph,raw):
    """drop photos nearly identical to an earlier photo in the same listing; find listings of one rescuer that share a photo"""
    keep=np.ones(len(I),bool)
    for _,g in I.groupby('PetID',sort=False):
        ix=g.index.values; ii=g.i.values
        for a in range(1,len(ix)):
            p=[b for b in range(a) if keep[ix[b]]]
            if p and ((ham(ph[ii[p]],ph[ii[a]])<=8)|(raw[ii[p]]@raw[ii[a]]>.97)).any(): keep[ix[a]]=False
    J=I[keep].reset_index(drop=True); link=set()
    for _,g in J.groupby('RescuerID',sort=False):
        if g.PetID.nunique()<2: continue
        ii=g.i.values; S=raw[ii]@raw[ii].T; H=ham(ph[ii][:,None],ph[ii][None]); p=g.PetID.values
        for a,b in zip(*np.where(np.triu((S>.97)|(H<=6),1))):
            if p[a]!=p[b]: link.add(tuple(sorted((p[a],p[b]))))
    return J,int((~keep).sum()),link
def lda(X,pet,res,mode,lam,dim,border=None):
    """closed-form discriminant projection. mode 'rescuer': classes are compared inside one rescuer, so shared rooms carry no weight"""
    p=pd.factorize(pet)[0]; n=np.bincount(p); mu=np.zeros((len(n),X.shape[1])); np.add.at(mu,p,X); mu/=n[:,None]
    D=X-mu[p]; Sw=D.T@D/(len(X)-len(n))
    if mode=='scene':   # within-animal spread from photo pairs, weighted by how different their borders are
        o=np.argsort(p,kind='stable'); a,b=[],[]
        for g in (1,2,3): q=p[o[g:]]==p[o[:-g]]; a.append(o[g:][q]); b.append(o[:-g][q])
        a,b=np.concatenate(a),np.concatenate(b); w=np.clip(1-(border[a]*border[b]).sum(1),0,None); d=(X[a]-X[b])*np.sqrt(w/w.sum()/2)[:,None]; Sw=d.T@d
    r=pd.Series(res).groupby(p).first(); r=pd.factorize(r.values)[0]
    if mode=='rescuer':
        m=np.bincount(r); rm=np.zeros((len(m),X.shape[1])); np.add.at(rm,r,mu); rm/=m[:,None]; B=(mu-rm[r])[m[r]>1]
    else: B=mu-mu.mean(0)
    Sb=B.T@B/len(B); w,V=eigh(Sb,Sw+lam*np.trace(Sw)/len(Sw)*np.eye(len(Sw))); return (V[:,::-1][:,:dim]*np.sqrt(np.maximum(w[::-1][:dim],0)/(1+np.maximum(w[::-1][:dim],0)))).astype(np.float32)
def protocol(J,link,split,rng,maxenr=3):
    """one probe per listing, up to 3 enrolment photos; impostor probes come from other listings"""
    T=J[(J.split==split)&(J.Quantity==1)]; g=T.groupby('PetID',sort=False); pets=[]; 
    for p,x in g:
        if len(x)<2: continue
        ii=x.i.values; j=rng.integers(1,len(ii)); e=np.delete(ii,j)[:maxenr]; r=x.iloc[0]; pets.append((p,ii[j],e,r.RescuerID,r.Type,r.Breed1,r.Color1))
    P=pd.DataFrame(pets,columns=['pet','probe','enr','res','type','breed','color']); out=[]
    byr=P.groupby('res').indices; byl=P.groupby(['type','breed','color']).indices; byt=P.groupby('type').indices; bad=lambda a,b:tuple(sorted((a,b))) in link
    for a in range(len(P)):
        A=P.iloc[a]; out.append((a,a,'same animal'))
        def pick(c,kind,m):
            c=[b for b in c if b!=a and not bad(A.pet,P.pet[b])]
            if c: 
                for b in rng.choice(c,min(m,len(c)),replace=False): out.append((a,int(b),kind))
        pick([b for b in byr[A.res] if P.type[b]==A.type],'same rescuer',5)
        pick([b for b in byl[(A.type,A.breed,A.color)] if P.res[b]!=A.res],'look-alike',5)
        c=byt[A.type]; pick([b for b in rng.choice(c,8) if P.res[b]!=A.res],'random',5)
    return P,pd.DataFrame(out,columns=['e','p','kind'])
def score(X,P,Q):  # template = best match over the enrolled photos
    pr=X[P.probe.values]; s=np.full(len(Q),-9.,np.float32); e=Q.e.values; q=pr[Q.p.values]
    for t in range(3):
        m=np.array([len(x)>t for x in P.enr.values])[e]; ix=np.array([x[t] if len(x)>t else 0 for x in P.enr.values])[e]; s=np.where(m,np.maximum(s,(X[ix]*q).sum(1)),s)
    return s
def thr_at(s_imp,far): return float(np.quantile(s_imp,1-far))
def ev(s,Q,t=None):
    g=s[Q.kind.values=='same animal']; o={}
    for k in ['same rescuer','look-alike','random']:
        h=s[Q.kind.values==k]; o[k]={'auc':float(roc_auc_score(np.r_[np.ones(len(g)),np.zeros(len(h))],np.r_[g,h])),'n':int(len(h))}
        if t is not None: o[k]['false_pass']=float((h>=t).mean())
    if t is not None: o['true_pass']=float((g>=t).mean())
    o['n_same']=int(len(g)); return o
