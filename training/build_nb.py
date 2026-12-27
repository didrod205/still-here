import re,nbformat as nf; from nbformat.v4 import new_notebook,new_markdown_cell as M,new_code_cell as C
R='./'; rd=lambda f:open(R+'src/'+f).read()
store='''
class Store:
    """read-only view of the attached competition folder with the same calls as a zip file"""
    def __init__(s,root): s.root=root
    def namelist(s):
        # listing 174k files on the mounted disk takes very long, so names are built from the photo counts in the tables
        import csv; o=[]
        for t in ('train','test'):
            for r in csv.DictReader(open(f'{s.root}/petfinder-adoption-prediction/{t}/{t}.csv',encoding='utf-8')): o+=[f"petfinder-adoption-prediction/{t}_images/{r['PetID']}-{k}.jpg" for k in range(1,int(float(r['PhotoAmt']))+1)]
        return o
    def read(s,n): return open(os.path.join(s.root,n),'rb').read()
    def open(s,n): return open(os.path.join(s.root,n),'rb')
'''
com='import os\n'+rd('common.py')+store
fx=lambda s:s.replace("open(OUT+'.status','w').write(f'{i}/{len(names)} {time.time()-t:.0f}s')","open(OUT+'.status','w').write(f'{i}/{len(names)} {time.time()-t:.0f}s'); (i%10000==0 and print(i,'photos',round(time.time()-t),'s',flush=True))").replace("zipfile.ZipFile(ZP)","Store(ZP)").replace("zipfile.ZipFile(Z)","Store(Z)").replace("./","/kaggle/working/").replace('Pool(8,','Pool(os.cpu_count(),').replace("os.environ.get('NP',8)","os.environ.get('NP',os.cpu_count())").replace("from common import nz","from common import *")
cells=[M('''# Still Here: is it the same animal this week?
**PetFinder.my AI Fur Good, modelling notebook**

**The product.** A supporter pledges a weekly bowl of food for one rescue animal. Once a week the carer takes one photo. A small model in the browser asks two questions: *is this the same animal?* and *is this a new photo?* If both hold, that week's pledge is released and the supporter receives the photo. If not, a person looks. The model never refuses anybody.

**Why a model is needed.** Weekly photos only build trust if they are real, and nobody at a shelter has time to compare thousands of them.

**The free label.** Many listings in the Adoption Prediction data have several photos of one animal. Two photos of one listing are a true pair, photos of two listings are a false pair.

| Section | Question |
|---|---|
| 2 | What is in the data? |
| 3 | How do we split it fairly? |
| 4 | Which method tells animals apart, and by how much? |
| 5 | Where does it fail, and does it look at the room? |
| 6 | Do a few animals attract most of the wrong passes? |
| 7 | How much work is left for people? |
| 8 | Are recycled photos and photos without a pet caught? |
| 9, 10 | Export, limits |

Data and photos: PetFinder.my. Backbone: DINOv2-small by Meta, Apache 2.0, in the 8-bit ONNX version by Xenova, the same file the web page runs. This notebook was written with an AI coding assistant (Claude). It needs internet for the model file and for the not-a-pet photos (Open Images, CC BY 2.0), and about two hours on a CPU.'''),
C('!pip install -q onnxruntime\nimport os,glob,json,time,urllib.request,warnings; warnings.filterwarnings("ignore")\nos.makedirs("data/oi",exist_ok=True); os.makedirs("export",exist_ok=True); os.makedirs("results",exist_ok=True)\nBASE=[p for k in ("*","*/*","*/*/*") for p in glob.glob("/kaggle/input/"+k) if p.endswith("/petfinder-adoption-prediction")][0]+"/"; ROOT_=os.path.dirname(BASE.rstrip("/"))\nurllib.request.urlretrieve("https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx","export/model_int8.onnx"); print(round(os.path.getsize("export/model_int8.onnx")/1e6,1),"MB", os.cpu_count(),"processors")'),
M('## 1. Shared code\nImage steps are written so that the browser can repeat them exactly.'),C('%%writefile common.py\n'+com),C('%%writefile exp.py\n'+fx(rd('exp.py'))),C('%%writefile embed.py\n'+fx(rd('embed.py'))),C('%%writefile abuse.py\n'+fx(rd('abuse.py'))),C('%%writefile oi.py\n'+fx(rd('oi.py')).replace('m[m.ImageID.isin(A+O)][[','os.makedirs("/kaggle/working/data/oi",exist_ok=True); m[m.ImageID.isin(A+O)][[')),
M('## 2. What is in the data\nCounts only, no rows are printed.'),
C('''from exp import *
import matplotlib.pyplot as plt
z=Store(ROOT_); df=read(z); n=df.PhotoAmt
print(len(df),"listings,",df.RescuerID.nunique(),"rescuers,",int(n.sum()),"photos")
print("single-animal listings: %.1f%%  with 2+ photos: %.1f%%"%(100*(df.Quantity==1).mean(),100*((df.Quantity==1)&(n>=2)).mean()))
fig,ax=plt.subplots(1,2,figsize=(10,3)); ax[0].hist(n.clip(upper=12),bins=range(14),color="#444"); ax[0].set(title="photos per listing",xlabel="photos (12 = 12 or more)"); ax[1].hist(df.groupby("RescuerID").size().clip(upper=30),bins=30,color="#444"); ax[1].set(title="listings per rescuer",xlabel="listings (30 = 30 or more)",yscale="log"); plt.tight_layout(); plt.show()'''),
M('Features for all photos: class token, mean of all patches, mean of centre patches, and mean of **border patches only**. The last one is a probe: it sees the room and little of the animal.'),
C('''t=time.time()
!python embed.py "$ROOT_" export/model_int8.onnx "adoption.*(train|test)_images/.*jpg$" data/emb_int8.npz
print(open("data/emb_int8.npz.status").read())
!cd data/oi && curl -s -o cls.csv https://storage.googleapis.com/openimages/v7/oidv7-class-descriptions-boxable.csv && curl -s -o box.csv https://storage.googleapis.com/openimages/v5/validation-annotations-bbox.csv && curl -s -o meta.csv https://storage.googleapis.com/openimages/2018_04/validation/validation-images-with-rotation.csv
!python oi.py''')]
prepc='''# altered copies for section 8 come from test rescuers only
E=np.load("data/emb_int8.npz"); F=E["f"].astype(np.float32); I=prep(E,df); J,_,lk=clean(I,E["ph"],nz(np.concatenate([F[:,0],F[:,1]],1))); full={os.path.basename(n):n for n in z.namelist() if "adoption" in n and n.endswith(".jpg")}
src=[full[E["name"][i]] for i in np.random.default_rng(4).permutation(I[I.split=="test"].i.values)[:600]]; need=set(src)
for sp,r in [("val",1),("test",2)]:
    P,_=protocol(J,lk,sp,np.random.default_rng(r)); need|={full[E["name"][i]] for i in list(P.probe)+[x for e in P.enr for x in e]}
open("data/abuse_src.txt","w").write("\\n".join(src)); open("data/hash_src.txt","w").write("\\n".join(sorted(need)))
os.environ["ZIP"]=ROOT_
!python abuse.py
print("minutes so far",round((time.time()-t)/60))
ZIP=None; EMB="data/emb_int8.npz"; ABU="data/abuse.npz"; OI="data/oi.npz"; HASH="data/hash.npz"; OUT="results/"; pd.set_option("display.width",220,"display.max_columns",30)'''
cells.append(C(prepc))
plots={'## 5':'''sm=Qt.kind.values=='same animal'; fig,ax=plt.subplots(1,2,figsize=(12,4))
for n,c in [('colour histogram','#bbb'),(ref,'#777'),(CHO,'#c2410c')]:
    a=np.sort(S[n][1][Qt.kind.values=='same rescuer'])[::-1]; g_=S[n][1][sm]; q=np.linspace(.001,.2,100); ax[0].plot(100*q,[100*(g_>=a[int(x*len(a))]).mean() for x in q],color=c,label=n)
ax[0].set(xlabel='wrong animal of the same rescuer passes (%)',ylabel='right animal passes (%)',title='Test rescuers'); ax[0].legend(frameon=False)
r_=[res[n]['true_pass'] for n in res]; y=np.arange(len(res)); ax[1].errorbar([100*v[0] for v in r_],y,xerr=[[100*(v[0]-v[1]) for v in r_],[100*(v[2]-v[0]) for v in r_]],fmt='o',color='#444'); ax[1].set_yticks(y,list(res)); ax[1].set(xlabel='right animal passes (%), threshold from validation',title='95% intervals over rescuers'); plt.tight_layout(); plt.show()'''}
run=rd('run.py'); parts=re.split(r'^#%%(.*)$',run,flags=re.M)[1:]
for k,b in zip(parts[::2],parts[1::2]):
    b=b.strip('\n')
    if 'md' in k:
        t='\n'.join(l[2:] if l.startswith('# ') else l.lstrip('#') for l in b.split('\n'))
        for key,p in plots.items():
            if t.startswith(key): cells.append(C(p))
        cells.append(M(t))
    else: cells.append(C(b.replace("z=zipfile.ZipFile(ZIP) if ZIP else None\ndf=read(z) if z else read_dir()\n","").replace(" if z else pd.read_csv(BASE+'ColorLabels.csv')","")))
cells.append(M('''## 10. Limits, stated plainly
1. **Photos in one listing are easier than weekly photos.** They are often taken in one session. Section 5 shows the pass rate falling steeply when the background changes, so real weekly use will send more photos to a person than the average suggests. The product adds every confirmed photo to the profile, which should help, but this data has no dates and cannot test that.
2. **Puppies and kittens grow.** The data cannot show the same animal months apart.
3. **"Different animal" is assumed from different listings.** A rescuer may list one animal twice with different photos. Such pairs would count as wrong passes and make the result look worse than it is.
4. **The centre crop** loses animals at the edge of the frame.
5. **No giving data exists here.** Nothing in this notebook shows that weekly photos make people give longer. Published experiments on feedback to donors point both ways.
6. **The share of dishonest uploads is assumed**, not measured.
7. A determined person can photograph a similar animal. Look-alike wrong passes are reported above, and the operator can move the threshold.'''))
cells.append(C('''# keep only the exported model head and the metrics: no photo names, features or downloaded photos stay in the public output
import shutil
for d in ["data","__pycache__","export"]: shutil.rmtree("/kaggle/working/"+d,ignore_errors=True)
print(sorted(os.listdir("/kaggle/working")),sorted(os.listdir("/kaggle/working/results")))'''))
nb=new_notebook(cells=cells,metadata=dict(kernelspec=dict(name='python3',display_name='Python 3',language='python'),language_info=dict(name='python')))
s=nf.writes(nb)
open(R+'notebook/still_here.ipynb','w').write(s); print(len(cells))
