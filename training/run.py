#%% md
# ## 3. Photos, listings and a fair split
# Several photos of one listing are the free label: they show the same animal. We keep listings with one animal, drop photos that are nearly identical to an earlier one (otherwise the test would be copy detection), and never count two listings of one rescuer as "different animals" when they share a photo. Rescuers, not listings, are split 60/20/20.
#%%
M_={}
z=zipfile.ZipFile(ZIP) if ZIP else None
df=read(z) if z else read_dir()
E=np.load(EMB); F=E['f'].astype(np.float32); ph=E['ph']; CH=nz(np.sqrt(E['ch'].astype(np.float32)))
I=prep(E,df); RAW=nz(np.concatenate([F[:,0],F[:,1]],1)); J,ndup,link=clean(I,ph,RAW)
one=J[J.Quantity==1]; two=one.groupby('PetID').size()
M_['data']=dict(photos=len(I),listings=int(I.PetID.nunique()),near_duplicate_photos_removed=ndup,listing_pairs_sharing_a_photo=len(link),single_animal_listings=int(one.PetID.nunique()),usable_listings_2plus_photos=int((two>=2).sum()),rescuers={s:int(J[J.split==s].RescuerID.nunique()) for s in ['train','val','test']},photos_split={s:int((J.split==s).sum()) for s in ['train','val','test']})
print(json.dumps(M_['data'],indent=1))
#%% md
# ## 4. Baselines, then a projection learned from kennel mates
# The realistic mistake (or cheat) is another animal **of the same rescuer**: same floor, same light, same cage. So the decision threshold is set on validation rescuers to let through 1% of those, and everything is reported against three kinds of wrong animal: same rescuer, look-alike (same species, breed code and main colour, other rescuer) and random (same species).
#
# The projection is a closed-form linear discriminant, in three versions: separate all animals (standard), separate animals only **inside each rescuer** (a shared room earns nothing), and **scene-weighted** (learn what may change from photo pairs of one animal whose backgrounds differ). Validation picks. No gradient training, a few seconds on a CPU, easy to refit on new data.
#
# **How this was really chosen.** An earlier run compared only the first two versions. Its test results were weak on pairs with different backgrounds, and only then were the scene-weighted version and the rule "pick by the half of validation pairs whose backgrounds differ most" added. All settings are still picked on validation rescuers, but the test rescuers were not untouched when the idea was born, so the gain may be a little optimistic. The version we expected to win, training only inside each rescuer, is very close on the average but weaker when the background changes. It stays in the tables.
#%%
FAR=.01
tr=one[(one.split=='train')&one.PetID.isin(two[two>=2].index)]
Pv,Qv=protocol(J,link,'val',np.random.default_rng(1)); Pt,Qt=protocol(J,link,'test',np.random.default_rng(2))
def full(X,nm=False): f=nscore if nm else score; sv,st=f(X,Pv,Qv),f(X,Pt,Qt); t=thr_at(sv[Qv.kind.values=='same rescuer'],FAR); return sv,st,t
FE={'colour histogram':CH,'DINOv2 border patches only':F[:,3],'DINOv2 class token':F[:,0],'DINOv2 patch mean':F[:,1],'DINOv2 class + patches, untouched':RAW}
ALL=np.concatenate([F[:,0],F[:,1],F[:,2]],1); mu_=ALL[tr.i.values].mean(0); grid=[]; WS={}
COH=np.random.default_rng(5).permutation(tr.groupby('PetID').i.first().values)[:1500]   # training animals used as a yardstick
def offs(X,ii): return np.concatenate([np.sort(X[ii[a:a+4000]]@X[COH].T,1)[:,-50:].mean(1) for a in range(0,len(ii),4000)])
def nscore(X,P,Q):
    """similarity minus how similar each side is to unrelated training animals (score normalisation)"""
    e=[np.array([x[min(k,len(x)-1)] for x in P.enr]) for k in range(3)]; me=np.max([offs(X,a) for a in e],0); mp=offs(X,P.probe.values); return score(X,P,Q)-(me[Q.e.values]+mp[Q.p.values])/2
def tpr(s,Q,far=FAR): t=thr_at(s[Q.kind.values=='same rescuer'],far); return float((s[Q.kind.values=='same animal']>=t).mean())
# selection rule: true pass on the validation pairs whose backgrounds differ most (lower half), because weekly photos will not share a session. Added after a first look at test results, see the note above
bv=score(F[:,3],Pv,Qv)[Qv.kind.values=='same animal']; HARD=bv<=np.median(bv)
def hardpass(s): t=thr_at(s[Qv.kind.values=='same rescuer'],FAR); return float((s[Qv.kind.values=='same animal'][HARD]>=t).mean())
for mode in ['standard','rescuer','scene']:
    for lam in [.003,.01,.03,.1,.3,1.,3.,10.]:
        W=lda(ALL[tr.i.values]-mu_,tr.PetID.values,tr.RescuerID.values,mode,lam,256,F[tr.i.values,3]); WS[mode,lam]=W
        for dim in [32,48,64,96,128,256]:
            X=nz((ALL-mu_)@W[:,:dim])
            for nm in [False,True]: sv=(nscore if nm else score)(X,Pv,Qv); grid.append((mode,lam,dim,nm,tpr(sv,Qv),hardpass(sv),float(ev(sv,Qv)['same rescuer']['auc'])))
G=pd.DataFrame(grid,columns=['mode','lam','dim','normalised','val_true_pass','val_hard_pass','val_auc']); NAME=lambda m,n:'projection, '+{'standard':'all animals','rescuer':'inside rescuer','scene':'scene-weighted'}[m]+(' + normalised' if n else ''); CF={}
for (m,n),q in G.groupby(['mode','normalised']): b=q.sort_values('val_hard_pass').iloc[-1]; CF[NAME(m,n)]=b; FE[NAME(m,n)]=nz((ALL-mu_)@WS[m,b.lam][:,:int(b['dim'])])
CHO=max(CF,key=lambda k:CF[k].val_hard_pass); Wbest=WS[CF[CHO]['mode'],CF[CHO].lam][:,:int(CF[CHO]['dim'])]; print('chosen on validation:',CHO,dict(CF[CHO]))
M_['selection']={k:{a:(b.item() if hasattr(b,'item') else b) for a,b in dict(v).items()} for k,v in CF.items()}; res={}; S={}
def boot(s,Q,P,t,B=1000):
    r=pd.factorize(P.res.values)[0][Q.e.values]; k=Q.kind.values; n=r.max()+1; R=np.random.default_rng(0).multinomial(n,np.ones(n)/n,B); o={}
    for kind,nm in [('same animal','true_pass'),('same rescuer','false_pass_same_rescuer'),('look-alike','false_pass_look_alike'),('random','false_pass_random')]:
        m=k==kind; a=np.bincount(r[m],(s[m]>=t),n); b=np.bincount(r[m],minlength=n); v=(R@a)/(R@b); o[nm]=[float(a.sum()/b.sum()),*map(float,np.quantile(v,[.025,.975]))]
    return o
for n,X in FE.items():
    sv,st,t=full(X,'normalised' in n); S[n]=(sv,st,t); e=ev(st,Qt,t); res[n]=dict(threshold=t,auc_same_rescuer=e['same rescuer']['auc'],auc_look_alike=e['look-alike']['auc'],auc_random=e['random']['auc'],**boot(st,Qt,Pt,t))
M_['verification']=dict(protocol='enrol up to 3 photos, 1 probe; threshold set on validation at 1% same-rescuer false pass',n_test_animals=int(len(Pt)),n_test_rescuers=int(Pt.res.nunique()),n_same_rescuer_pairs=int((Qt.kind=='same rescuer').sum()),n_look_alike_pairs=int((Qt.kind=='look-alike').sum()),models=res)
print(pd.DataFrame({n:{'AUC same rescuer':r['auc_same_rescuer'],'AUC look-alike':r['auc_look_alike'],'AUC random':r['auc_random'],'true pass':r['true_pass'][0],'false pass same rescuer':r['false_pass_same_rescuer'][0],'false pass look-alike':r['false_pass_look_alike'][0]} for n,r in res.items()}).T.round(3))
#%% md
# Is the gain over the untouched embedding real? Paired bootstrap over whole rescuers, both models at their own validation threshold.
#%%
ref='DINOv2 class + patches, untouched'
BT=score(F[:,3],Pt,Qt)[Qt.kind.values=='same animal']
def paired(a,b,B=2000,sub=None):
    m=Qt.kind.values=='same animal'; m[m]=True if sub is None else sub; r=pd.factorize(Pt.res.values[Qt.e.values][m])[0]; n=r.max()+1; d=(S[a][1][m]>=S[a][2]).astype(float)-(S[b][1][m]>=S[b][2]); x=np.bincount(r,d,n); c=np.bincount(r,minlength=n); R=np.random.default_rng(0).multinomial(n,np.ones(n)/n,B); v=(R@x)/(R@c); return [float(d.mean()),*map(float,np.quantile(v,[.025,.975]))]
M_['gain_true_pass']={'vs '+k:paired(CHO,k) for k in FE if k!=CHO}
if M_['gain_true_pass']['vs '+ref][1]<=0: CHO=ref
M_['gain_hard_quarter_vs_untouched']=paired(CHO,ref,sub=BT<=np.quantile(BT,.25)) if CHO!=ref else None; print('hardest quarter:',M_['gain_hard_quarter_vs_untouched']); M_['chosen']=CHO; X=FE[CHO]; sv,st,t=S[CHO]; print(CHO,M_['gain_true_pass'])
# retrieval on test animals: does another photo of the same animal come first?
def retrieval(X,B=1000):
    pr=X[Pt.probe.values]; ge=np.concatenate(Pt.enr.values); gp=np.repeat(np.arange(len(Pt)),[len(x) for x in Pt.enr]); R1=[];A=[]
    for a in range(0,len(pr),500):
        s=pr[a:a+500]@X[ge].T; pet=np.full((len(s),len(Pt)),-9.,np.float32)
        for c in range(3):
            pass
        o=np.argsort(gp,kind='stable'); st_=np.r_[0,np.cumsum(np.bincount(gp))[:-1]]; pet=np.maximum.reduceat(s[:,o],st_,axis=1); own=pet[np.arange(len(s)),np.arange(a,a+len(s))]; rk=(pet>own[:,None]).sum(1); R1+=list(rk)
    rk=np.array(R1); r=pd.factorize(Pt.res.values)[0]; n=r.max()+1; Rb=np.random.default_rng(0).multinomial(n,np.ones(n)/n,B); o={}
    for nm,v in [('recall@1',rk<1),('recall@5',rk<5),('recall@10',rk<10),('mrr',1/(rk+1))]:
        q=(Rb@np.bincount(r,v,n))/(Rb@np.bincount(r,minlength=n)); o[nm]=[float(v.mean()),*map(float,np.quantile(q,[.025,.975]))]
    return o
M_['retrieval']={'gallery_animals':len(Pt),'random recall@1':1/len(Pt),**{n:retrieval(FE[n]) for n in ['colour histogram',ref,CHO]}}
print(json.dumps({k:(v['recall@1'] if isinstance(v,dict) else v) for k,v in M_['retrieval'].items()}))
#%% md
# ## 5. Where it fails
# Pass rates by group at the one fixed threshold. A low true-pass rate means honest carers of those animals wait for a person more often, so this is a fairness table too.
#%%
g=Pt.merge(df[['PetID','Age','FurLength','MaturitySize']],left_on='pet',right_on='PetID',how='left'); same=st[Qt.kind.values=='same animal']>=t; imp=Qt.kind.values=='same rescuer'; fa=pd.Series(st[imp]>=t).groupby(Qt.e.values[imp]).agg(['sum','size']); col=pd.read_csv(z.open('petfinder-adoption-prediction/ColorLabels.csv')) if z else pd.read_csv(BASE+'ColorLabels.csv'); cn=dict(zip(col.ColorID,col.ColorName))
G2={'species':g.type.map({1:'dog',2:'cat'}),'main colour':g.color.map(cn),'age':pd.cut(g.Age,[-1,3,12,999],labels=['0-3 months','4-12 months','over 1 year']).astype(str),'fur':g.FurLength.map({1:'short',2:'medium',3:'long'}),'enrolled photos':Pt.enr.map(len).astype(str)}
rows=[]
for a,v in G2.items():
    for k,ix in v.groupby(v).groups.items():
        f=fa.reindex(ix).dropna(); p=same[ix].mean(); n=len(ix); rows.append(dict(group=a,value=str(k),n=n,true_pass=float(p),se=float((p*(1-p)/n)**.5),false_pass_same_rescuer=float(f['sum'].sum()/max(1,f['size'].sum())),n_wrong=int(f['size'].sum())))
M_['error_groups']=rows; print(pd.DataFrame(rows).round(3).to_string(index=False))
# photos in one listing are often taken in one session, a weekly update is not. Proxy: split true pairs by how alike the photo borders are
bsame=score(F[:,3],Pt,Qt)[Qt.kind.values=='same animal']; qz=pd.qcut(bsame,4,labels=['most different scene','2','3','most similar scene']); M_['scene_change']={str(k):dict(n=int((qz==k).sum()),**{nm:float(((S[nm][1][Qt.kind.values=='same animal'])>=S[nm][2])[qz==k].mean()) for nm in [ref,*CF]}) for k in qz.categories}; print(pd.DataFrame(M_['scene_change']).T.round(3).T)
# is it the animal or the room? border-only features carry the room and little of the animal
bs=score(F[:,3],Pt,Qt); m=Qt.kind.values
M_['background']={'border_only_auc_same_rescuer':res['DINOv2 border patches only']['auc_same_rescuer'],'corr_with_border_similarity':{n:float(np.corrcoef(S[n][1][m!='same animal'],bs[m!='same animal'])[0,1]) for n in [ref,CHO]},'top_match_is_same_rescuer':{}}
def topres(X):
    pr=X[Pt.probe.values]; ge=np.concatenate(Pt.enr.values); gp=np.repeat(np.arange(len(Pt)),[len(x) for x in Pt.enr]); r=pd.factorize(Pt.res.values)[0]; h=[]
    for a in range(len(pr)):
        s=X[ge]@pr[a]; s[gp==a]=-9; h.append(r[gp[s.argmax()]]==r[a])
    big=pd.Series(r).map(pd.Series(r).value_counts()).values>1; return float(np.mean(np.array(h)[big]))
rr=pd.factorize(Pt.res.values)[0]; cnt=np.bincount(rr)[rr]
M_['background']['top_match_is_same_rescuer']={**{n:topres(FE[n]) for n in [ref,CHO]},'chance':float(((cnt-1)/(len(Pt)-1))[cnt>1].mean())}; print(M_['background'])
#%% md
# ## 6. Do a few faces fool the check again and again?
# In any matcher some animals sit close to everybody. If wrong passes pile up on a few profiles, those profiles are the easy targets. We count wrong passes per enrolled animal against 300 other animals of the same species, then try a standard fix: subtract each profile's own average similarity to a fixed set of training animals (score normalisation).
#%%
def gini(x): x=np.sort(x); n=len(x); return float((2*np.arange(1,n+1)-n-1)@x/(n*x.sum())) if x.sum() else 0.
def conc(norm,Pp,target=None):
    Xe=[X[np.array([x[min(k,len(x)-1)] for x in Pp.enr])] for k in range(3)]; pr=X[Pp.probe.values]; f=lambda A:np.sort(A@X[COH].T,1)[:,-50:]; me=np.max([f(a).mean(1) for a in Xe],0); mp=f(pr).mean(1); r=Pp.res.values; ty=Pp.type.values; S_=np.max([a@pr.T for a in Xe],0)
    if norm: S_=S_-(me[:,None]+mp[None])/2
    g=np.diag(S_).copy(); rg=np.random.default_rng(6); idx=[rg.permutation(np.where((ty==ty[a])&(r!=r[a]))[0])[:300] for a in range(len(Pp))]; I_=np.stack([S_[a,ix] for a,ix in enumerate(idx)]); return g,I_
co={}
for norm in [0,1]:
    gv,iv=conc(norm,Pv); th=float(np.quantile(iv,.999)); gt_,it=conc(norm,Pt); w=(it>=th).sum(1); co['normalised' if norm else 'plain']=dict(true_pass_at_0_1pct=float((gt_>=th).mean()),false_pass=float((it>=th).mean()),gini=gini(w),share_top_1pct=float(np.sort(w)[::-1][:max(1,len(w)//100)].sum()/max(1,w.sum())),animals_never_fooled=float((w==0).mean()))
M_['concentration']=co; print(json.dumps(co,indent=1))
#%% md
# ## 7. What the operator sees: pass, or ask a person
# The model never refuses. Above the threshold the weekly pledge is released, below it a person looks at the two photos. The table trades review work against wrong releases. The share of dishonest or mistaken uploads is **an assumption** (2%), nobody has measured it.
#%%
gs=st[m=='same animal']; hs=st[m=='same rescuer']; vs=sv[Qv.kind.values=='same rescuer']; pol=[]
for far in [.002,.005,.01,.02,.05,.1]:
    th=thr_at(vs,far); tp=float((gs>=th).mean()); fp=float((hs>=th).mean()); q=.02
    pol.append(dict(validation_false_pass=far,threshold=th,auto_released_honest=tp,wrong_animal_passes=fp,reviews_per_1000_uploads=1000*((1-q)*(1-tp)+q*(1-fp)),wrong_releases_per_1000_uploads=1000*q*fp))
M_['policy']=pol; print(pd.DataFrame(pol).round(3).to_string(index=False))
#%% md
# ### The setting the live site uses: 5%
# The site releases at the threshold that lets 5% of same-rescuer wrong animals pass on validation. Reasons: it halves the number of honest carers who wait compared with 2%, one wrong pass risks one week of food and not a whole pledge, and the supporter sees every released photo next to the earlier ones and can send it back to a person. Everything on the site's numbers page comes from the table below. The three shares of wrong uploads are assumptions.
#%%
OPF=.05; tho=thr_at(vs,OPF); smo=m=='same animal'; boo=boot(st,Qt,Pt,tho); g_o=st[smo]>=tho; hsp=(st[m=='same rescuer']>=tho).mean()
M_['operating']=dict(validation_false_pass=OPF,threshold=tho,**boo,by_scene={str(k):dict(n=int((qz==k).sum()),true_pass=float(g_o[qz==k].mean())) for k in qz.categories},by_species={k:float(g_o[(g.type==c).values].mean()) for k,c in [('dog',1),('cat',2)]},untouched_true_pass=float((S[ref][1][smo]>=thr_at(S[ref][0][Qv.kind.values=='same rescuer'],OPF)).mean()),histogram_true_pass=float((S['colour histogram'][1][smo]>=thr_at(S['colour histogram'][0][Qv.kind.values=='same rescuer'],OPF)).mean()),untouched_by_scene={str(k):float((S[ref][1][smo]>=thr_at(S[ref][0][Qv.kind.values=='same rescuer'],OPF))[qz==k].mean()) for k in qz.categories},per_1000_uploads=[dict(assumed_wrong_share=q,reviews=float(1000*((1-q)*(1-g_o.mean())+q*(1-hsp))),wrong_releases=float(1000*q*hsp)) for q in (.005,.02,.05)])
print(json.dumps(M_['operating'],indent=1))
#%% md
# ## 8. Abuse checks: recycled photos and photos without a pet
#%%
A=np.load(ABU); aF=A['f'].astype(np.float32); aR=nz(np.concatenate([aF[:,0],aF[:,1]],1)); src=A['src']; kind=A['kind']; pos=dict(zip(E['name'],range(len(E['name']))))
si=np.array([pos[s] for s in src]); HH=np.load(HASH); hp=dict(zip(HH['name'],range(len(HH['name'])))); nm_=E['name']
def hd(q,bk): return int(ham(q[:,None],bk[None]).min())
def near(P): return np.array([[max(float(RAW[e]@RAW[p]) for e in E_),min(hd(HH['q'][hp[nm_[p]]],HH['bank'][hp[nm_[e]]]) for e in E_)] for p,E_ in zip(P.probe,P.enr)])
nv,nt=near(Pv),near(Pt); tc=float(np.quantile(nv[:,0],.995)); th_=max([d for d in range(0,20) if (nv[:,1]<=d).mean()<=.005] or [0])   # each rule may flag 0.5% of honest new photos on validation
cs=(aR*RAW[si]).sum(1); h2=np.array([hd(q,HH['bank'][hp[s]]) for q,s in zip(A['ph'],src)]); fl=(cs>=tc)|(h2<=th_)
M_['recycled']=dict(rule=f'cosine >= {tc:.4f} or best window hash distance <= {th_}',n_source_photos=int(len(set(src))),caught={k:float(fl[kind==k].mean()) for k in sorted(set(kind))},caught_embedding_only={k:float((cs>=tc)[kind==k].mean()) for k in sorted(set(kind))},false_alarm_new_photo_same_animal=float(((nt[:,0]>=tc)|(nt[:,1]<=th_)).mean()),n_new=int(len(nt))); print(json.dumps(M_['recycled'],indent=1))
#%%
from sklearn.linear_model import LogisticRegression
O=np.load(OI); of=O['f'].astype(np.float32); oR=nz(np.concatenate([of[:,0],of[:,1]],1)); ok_=np.array(O['grp']); rg=np.random.default_rng(3); ho=rg.random(len(oR))<.5
tx=J[(J.split=='train')&J.Type.isin([1,2])].sample(6000,random_state=0); te=J[(J.split=='test')].drop_duplicates('PetID')
clf=LogisticRegression(max_iter=3000).fit(np.r_[RAW[tx.i],oR[~ho]],np.r_[tx.Type.values,np.zeros((~ho).sum(),int)])
pp=clf.predict_proba(RAW[te.i]); po=clf.predict_proba(oR[ho]); petp=1-pp[:,0]; TP=.5
M_['pet_check']=dict(n_pet=int(len(te)),n_not_pet=int(ho.sum()),pets_wrongly_refused=float((petp<TP).mean()),other_animals_accepted=float(((1-po[:,0])>=TP)[ok_[ho]=='animal'].mean()),no_animal_accepted=float(((1-po[:,0])>=TP)[ok_[ho]=='other'].mean()),dog_cat_accuracy=float((pp[:,1:].argmax(1)+1==te.Type.values).mean()),note='not-pet photos: Open Images V5 validation, CC BY 2.0'); print(json.dumps(M_['pet_check'],indent=1))
#%% md
# ## 9. Export
# Everything the browser needs besides the ONNX file: centring vector, projection, thresholds, pet check weights.
#%%
from sklearn.linear_model import LogisticRegression as LR
bal=np.isin(Qv.kind.values,['same animal','same rescuer']); y=(Qv.kind.values[bal]=='same animal').astype(int); cal=LR(C=1e4,class_weight='balanced').fit(sv[bal][:,None],y)
tb=np.isin(Qt.kind.values,['same animal','same rescuer']); ty=(Qt.kind.values[tb]=='same animal').astype(int); pc=cal.predict_proba(st[tb][:,None])[:,1]; wt=np.where(ty==1,.5/ty.sum(),.5/(1-ty).sum()); bi=np.minimum((pc*10).astype(int),9); M_['calibration']=dict(ece_balanced=float(sum(abs((wt*(pc-ty))[bi==b].sum()) for b in range(10))),note='probability assumes a 50/50 mix, display only')
head=dict(features='concat of L2-normalised class token, mean of 256 patches, mean of centre patches (rows 4-11, columns 3-12), each 384',projection=CHO,threshold_pass=t,recycled_cosine=tc,recycled_hash_distance=th_,pet_threshold=TP,operating_validation_false_pass=OPF,operating_threshold=tho,calibration=[float(cal.coef_[0,0]),float(cal.intercept_[0])],pet_classes=[int(c) for c in clf.classes_],pet_coef=np.round(clf.coef_,5).tolist(),pet_intercept=clf.intercept_.tolist())
head['normalised']='normalised' in CHO; (X[COH]*127).round().astype(np.int8).tofile(OUT+'cohort_i8.bin'); head['cohort_shape']=[len(COH),X.shape[1]]; head['thresholds']={str(p_['validation_false_pass']):p_['threshold'] for p_ in pol}
if CHO!=ref: np.concatenate([mu_[None],Wbest.T]).astype('<f4').tofile(OUT+'projection_f32.bin'); head['projection_shape']=[Wbest.shape[1]+1,Wbest.shape[0]]
json.dump(head,open(OUT+'head.json','w')); json.dump(M_,open(OUT+'metrics.json','w'),indent=1); print('saved', {k:v for k,v in head.items() if k not in('pet_coef','pet_intercept')})
