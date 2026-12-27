"""Builds everything data-like in site/ from result files. Nothing on the numbers page is typed by hand."""
import sys,json,shutil,os,zipfile,io; sys.path.insert(0,'src'); from common import *; import onnxruntime as ort
HD='data/kout/results/'; h=json.load(open(HD+'head.json')); pr=np.fromfile(HD+'projection_f32.bin','<f4').reshape(h['projection_shape']); T=h['thresholds']['0.05']
PICK='081 006 007 008 011 012 020 030 042 046 058 064 080 085 093 095 102 110 116 126 135 138 159 165'.split()
G={a['id'][1:]:a for a in json.load(open('export/gallery/gallery.json'))['animals']}; so=ort.InferenceSession('export/model_int8.onnx',providers=['CPUExecutionProvider']); inp=so.get_inputs()[0].name
shutil.rmtree('site/photos',ignore_errors=True); os.makedirs('site/photos'); P=[];R=[];H=[];A=[]
for a in PICK:
    g=G[a]
    for p in g['photos']:
        b=open('export/gallery/photos/'+p,'rb').read(); open('site/photos/'+p,'wb').write(b); im=load(b); f=feats(so.run(None,{inp:tensor(crop224(im))})[0]); P.append(nz((np.concatenate(f[:3])-pr[0])@pr[1:].T)); R.append(nz(np.concatenate(f[:2]))); H.append(bank(im))
    A.append(dict(id='a'+a,name=g['name'],species=g['species'],age=g['age_months'],photos=g['photos']))
P=np.array(P,np.float32); n=len(A); s=P.reshape(n,4,-1); X=np.max(np.einsum('akd,bd->abk',s[:,:3],s[:,3]),2)
for i,a in enumerate(A):
    c=[(X[i,j],j) for j in range(n) if j!=i and A[j]['species']==a['species']]; v,j=max(c); a.update(score=round(float(X[i,i]),4),passes=bool(X[i,i]>=T),twin=A[j]['id'],twin_passes=bool(v>=T))
P.astype('<f4').tofile('site/data/proj.bin'); (np.array(R)*400).round().clip(-127,127).astype(np.int8).tofile('site/data/raw.bin'); np.array(H,np.uint8).tofile('site/data/hash.bin')
json.dump(dict(source='PetFinder.my Adoption Prediction dataset, through the Kaggle competition petfinder-ai-fur-good. Small demonstration subset. Not covered by the MIT licence, do not reuse.',animals=A),open('site/data/animals.json','w'))
print('pass',sum(a['passes'] for a in A),'of',n,'twin passes',sum(a['twin_passes'] for a in A),[a['id'] for a in A if not a['passes']])
json.dump(h,open('site/data/head.json','w')); shutil.copy(HD+'projection_f32.bin','site/data/projection.bin'); shutil.copy('export/model_int8.onnx','site/model/model_int8.onnx')
js=open('export/pipeline.js').read(); os.makedirs('site/js',exist_ok=True); open('site/js/pipeline.js','w').write(js)
K=json.load(open('results/metrics_kaggle.json')); 
if 'operating' not in K: K['operating']=json.load(open('data/mac4/metrics.json'))['operating']; print('WARNING placeholder operating')
D=json.load(open('results/metrics_deploy.json')); M=json.load(open('results/metrics.json')); V=K['verification']
LR=sorted([x for x in json.load(open('results/lead_rank.json')) if x['passes']],key=lambda x:x['mean_pair']); LD=dict(rank=1+[x['id'] for x in LR].index(A[0]['id']),passing=len(LR),gallery=len(json.load(open('results/lead_rank.json'))))
json.dump(dict(lead=LD,data=K['data'],op=K['operating'],n=V['n_test_animals'],rescuers=V['n_test_rescuers'],at1={k:V['models'][k]['true_pass'] for k in ['colour histogram','DINOv2 class + patches, untouched',K['chosen']]},chosen=K['chosen'],gain=K['gain_true_pass']['vs DINOv2 class + patches, untouched'],recycled=K['recycled'],pet=K['pet_check'],policy=K['policy'],deploy=D,size_mb=M['quantisation']['size_mb']['int8'],parity=M['browser_parity'],retrieval={k:v['recall@1'] for k,v in K['retrieval'].items() if isinstance(v,dict)},auc={k:V['models'][k]['auc_same_rescuer'] for k in ['DINOv2 class + patches, untouched',K['chosen']]},groups=[g for g in K['error_groups'] if g['group'] in('species','age')],eco=json.load(open('results/economics.json'))),open('site/data/numbers.json','w'))
z=zipfile.ZipFile('data/oi/oi.zip'); nm=[x for x in z.namelist() if '78e23b8105ed738a' in x][0]; im=load(z.read(nm)); im.thumbnail((640,640)); im.save('site/samples/bowl.jpg',quality=85)
import csv; c=[r for r in csv.DictReader(open('data/oi/credits.csv')) if r['ImageID']=='78e23b8105ed738a'][0]; json.dump(c,open('site/samples/bowl_credit.json','w')); print(c)
