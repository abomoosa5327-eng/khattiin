import json,re,math
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.interpolate import splprep, splev

R=6.0; S=600; COLS=7
L=json.load(open('src/letters.json'))
js=open('src/letters.js',encoding='utf-8').read()
DATA=json.loads(js[js.index('['):js.rindex(']')+1])
GRID=Image.open('/tmp/glyphgrid.png').convert('L')

def thin(img):
    I=img.astype(np.uint8); changed=True
    while changed:
        changed=False
        for step in (0,1):
            p2=np.roll(I,-1,0); p3=np.roll(np.roll(I,-1,0),1,1); p4=np.roll(I,1,1)
            p5=np.roll(np.roll(I,1,0),1,1); p6=np.roll(I,1,0); p7=np.roll(np.roll(I,1,0),-1,1)
            p8=np.roll(I,-1,1); p9=np.roll(np.roll(I,-1,0),-1,1)
            B=p2+p3+p4+p5+p6+p7+p8+p9
            seq=[p2,p3,p4,p5,p6,p7,p8,p9,p2]
            A=sum(((seq[i]==0)&(seq[i+1]==1)).astype(np.uint8) for i in range(8))
            if step==0: cond=((I==1)&(B>=2)&(B<=6)&(A==1)&((p2*p4*p6)==0)&((p4*p6*p8)==0))
            else: cond=((I==1)&(B>=2)&(B<=6)&(A==1)&((p2*p4*p8)==0)&((p2*p6*p8)==0))
            if cond.any(): I[cond]=0; changed=True
    return I.astype(bool)

def pts_of(d):
    nums=[float(v) for v in re.findall(r'-?\d+(?:\.\d+)?',d)]
    return [(nums[i],nums[i+1]) for i in range(0,len(nums)-1,2)]

def kinks(pts):
    k=0
    for i in range(1,len(pts)-1):
        a=np.array(pts[i])-np.array(pts[i-1]); b=np.array(pts[i+1])-np.array(pts[i])
        na,nb=np.linalg.norm(a),np.linalg.norm(b)
        if na<0.4 or nb<0.4: continue
        ang=math.degrees(math.acos(max(-1,min(1,float(a@b)/(na*nb)))))
        if ang>62: k+=1
    return k

def fit(pts, smoothing=0.6, n=42):
    p=np.array(pts,dtype=float)
    # أزل التكرار
    keep=[p[0]]
    for q in p[1:]:
        if np.linalg.norm(q-keep[-1])>0.25: keep.append(q)
    p=np.array(keep)
    if len(p)<4: return pts
    k=min(3,len(p)-1)
    try:
        tck,u=splprep([p[:,0],p[:,1]],s=smoothing*len(p),k=k)
        uu=np.linspace(0,1,n)
        x,y=splev(uu,tck)
        return [(float(a),float(b)) for a,b in zip(x,y)]
    except Exception:
        return pts

out=[]; report=[]
for idx,l in enumerate(DATA):
    cx=(idx%COLS)*S; cy=(idx//COLS)*S
    ink=np.array(GRID.crop((cx,cy,cx+S,cy+S)))<128
    lab,n=ndimage.label(ink); sizes=ndimage.sum(ink,lab,range(1,n+1)); main=int(np.argmax(sizes))+1
    skel=thin(lab==main); ys,xs=np.nonzero(skel); sk=np.stack([xs/R,ys/R],1)
    tree=cKDTree(sk)
    newstrokes=[]; before=0; after=0
    for st in l['strokes']:
        if 'dot' in st:
            newstrokes.append(st); continue
        pts=pts_of(st['d'])
        before+=kinks(pts)
        snapped=[]
        for p in pts:
            d,i=tree.query([p[0],p[1]])
            snapped.append(tuple(sk[i]) if d<=15 else p)
        sm=fit(snapped,0.35,46)
        after+=kinks(sm)
        newstrokes.append({'d':'M'+' L'.join(f'{round(x,2)},{round(y,2)}' for x,y in sm)})
    report.append((l['id'],before,after))
    out.append({**l,'strokes':newstrokes})
open('src/letters.js','w',encoding='utf-8').write("/* بيانات الحروف — الحرف من خط النسخ ومسارات ضرباته بترتيبها */\nconst LETTERS = "+json.dumps(out,ensure_ascii=False,indent=0)+";\n")
print('letter  kinks_before -> after')
for r in sorted(report,key=lambda r:-r[1]): print(r)
