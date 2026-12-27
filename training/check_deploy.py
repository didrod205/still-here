"""Notebook head (fitted on Kaggle) scored with the features the browser produces (ARM int8), same test protocol. Writes results/metrics_deploy.json. Counts only."""
import re,sys,json; R='./'; exec(open(R+'src/exp.py').read().replace('os.path.abspath(__file__)',"R+'src/x'"))
HD=R+'data/kout/results/'; h=json.load(open(HD+'head.json')); z=zipfile.ZipFile(R+'data/petfinder-ai-fur-good.zip'); df=read(z); E=np.load(R+'data/emb_int8.npz'); F=E['f'].astype(np.float32)
I=prep(E,df); J,_,link=clean(I,E['ph'],nz(np.concatenate([F[:,0],F[:,1]],1))); P,Q=protocol(J,link,'test',np.random.default_rng(2)); pr=np.fromfile(HD+'projection_f32.bin','<f4').reshape(h['projection_shape'])
X=nz((np.concatenate([F[:,0],F[:,1],F[:,2]],1)-pr[0])@pr[1:].T); s=score(X,P,Q); k=Q.kind.values; t=h['thresholds']['0.05']; bs=score(F[:,3],P,Q)[k=='same animal']; q=pd.qcut(bs,4,labels=False); g=s[k=='same animal']>=t
o=dict(what='head and threshold from the Kaggle notebook, features from the same int8 file on ARM, which matches the browser build',threshold=t,n_test_animals=len(P),true_pass=float(g.mean()),true_pass_most_different_scene=float(g[q==0].mean()),false_pass_same_rescuer=float((s[k=='same rescuer']>=t).mean()),false_pass_look_alike=float((s[k=='look-alike']>=t).mean()),false_pass_random=float((s[k=='random']>=t).mean()))
json.dump(o,open(R+'results/metrics_deploy.json','w'),indent=1); print(o)
