import pandas as pd,numpy as np,urllib.request,concurrent.futures as cf,os,zipfile
os.chdir('./data/oi')
c=pd.read_csv('cls.csv',header=None,names=['l','n']) if not open('cls.csv').readline().startswith('LabelName') else pd.read_csv('cls.csv').set_axis(['l','n'],axis=1)
b=pd.read_csv('box.csv').merge(c,left_on='LabelName',right_on='l'); m=pd.read_csv('meta.csv')
lab=b.groupby('ImageID').n.agg(set); area=b.assign(a=(b.XMax-b.XMin)*(b.YMax-b.YMin))
pet={'Dog','Cat'}; an={'Rabbit','Bird','Horse','Hamster','Mouse','Goat','Sheep','Cattle','Fox','Squirrel','Bear','Chicken','Duck','Monkey','Tiger','Lion','Leopard','Pig','Parrot','Turtle','Lizard','Deer','Elephant','Raccoon','Red panda','Teddy bear'}
big=area[area.a>.1].groupby('ImageID').n.agg(set)
A=[i for i,s in big.items() if s&an and not lab[i]&pet]; O=[i for i,s in lab.items() if not s&(pet|an) and not any('nimal' in x or 'arnivore' in x or 'ammal' in x for x in s)]
r=np.random.default_rng(0); A=list(r.permutation(sorted(A))[:600]); O=list(r.permutation(sorted(O))[:900])
def g(x):
    try: return x,urllib.request.urlopen(f'https://open-images-dataset.s3.amazonaws.com/validation/{x}.jpg',timeout=30).read()
    except Exception: return x,None
with cf.ThreadPoolExecutor(24) as p, zipfile.ZipFile('oi.zip','w') as z:
    k={}
    for x,d in p.map(g,A+O):
        if d: q='animal' if x in set(A) else 'other'; z.writestr(f'{q}/{x}.jpg',d); k[q]=k.get(q,0)+1
m[m.ImageID.isin(A+O)][['ImageID','OriginalLandingURL','License','Author']].to_csv('credits.csv',index=False)
print(k, m[m.ImageID.isin(A+O)].License.value_counts().to_dict())
