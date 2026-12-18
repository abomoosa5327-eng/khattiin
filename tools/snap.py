import json,math,re
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

R=6.0; S=600; COLS=7
L=json.load(open('src/letters.json'))
GRID=Image.open('/tmp/glyphgrid.png').convert('L')
NOCONN=set('ادذرزو')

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

def parse(d):
    toks=re.findall(r'[MLC]|-?\d+(?:\.\d+)?',d); pts=[];cur=(0,0);i=0;cmd=None
    while i<len(toks):
        t=toks[i]
        if t in 'MLC': cmd=t;i+=1;continue
        if cmd=='M': cur=(float(toks[i]),float(toks[i+1]));i+=2;pts.append(cur);cmd='L'
        elif cmd=='L': cur=(float(toks[i]),float(toks[i+1]));i+=2;pts.append(cur)
        elif cmd=='C':
            p1=(float(toks[i]),float(toks[i+1]));p2=(float(toks[i+2]),float(toks[i+3]));p3=(float(toks[i+4]),float(toks[i+5]));i+=6
            n=max(8,int(math.dist(cur,p3)/0.8)+2)
            for k in range(1,n+1):
                t2=k/n;mt=1-t2
                pts.append((mt**3*cur[0]+3*mt*mt*t2*p1[0]+3*mt*t2*t2*p2[0]+t2**3*p3[0],
                            mt**3*cur[1]+3*mt*mt*t2*p1[1]+3*mt*t2*t2*p2[1]+t2**3*p3[1]))
            cur=p3
    return pts

def rdp(pts,eps):
    if len(pts)<3: return pts
    a,b=pts[0],pts[-1]; dmax=0;idx=0
    for i in range(1,len(pts)-1):
        p=pts[i]
        if a==b: dd=math.dist(p,a)
        else:
            t=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/((b[0]-a[0])**2+(b[1]-a[1])**2)
            t=max(0,min(1,t)); dd=math.dist(p,(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])))
        if dd>dmax: dmax=dd;idx=i
    if dmax>eps: return rdp(pts[:idx+1],eps)[:-1]+rdp(pts[idx:],eps)
    return [a,b]

def smooth(pts,k=2):
    if len(pts)<3: return pts
    out=[]
    for i in range(len(pts)):
        a=max(0,i-k);b=min(len(pts),i+k+1)
        out.append((sum(p[0] for p in pts[a:b])/(b-a),sum(p[1] for p in pts[a:b])/(b-a)))
    out[0]=pts[0];out[-1]=pts[-1]
    return out

out=[]; acc={}
for idx,l in enumerate(L):
    cx=(idx%COLS)*S; cy=(idx//COLS)*S
    ink=np.array(GRID.crop((cx,cy,cx+S,cy+S)))<128
    lab,n=ndimage.label(ink)
    sizes=ndimage.sum(ink,lab,range(1,n+1))
    main=int(np.argmax(sizes))+1
    comps=[ci for ci in range(1,n+1) if ci!=main and sizes[ci-1]>=30]
    skel=thin(lab==main)
    ys,xs=np.nonzero(skel)
    sk=np.stack([xs/R,ys/R],1)
    tree=cKDTree(sk)
    final=[]
    def chaikin(pts,it=2):
        for _ in range(it):
            if len(pts)<3: break
            out=[pts[0]]
            for i in range(len(pts)-1):
                p,q=pts[i],pts[i+1]
                out.append((0.75*p[0]+0.25*q[0],0.75*p[1]+0.25*q[1]))
                out.append((0.25*p[0]+0.75*q[0],0.25*p[1]+0.75*q[1]))
            out.append(pts[-1]); pts=out
        return pts
    for st in l['strokes']:
        if st[0]=='dot': continue
        pts=parse(st[0])
        snapped=[]
        for p in pts:
            d,i=tree.query([p[0],p[1]])
            snapped.append(tuple(sk[i]) if d<=15 else p)
        sm=chaikin(snapped,2)
        sp=rdp(sm,0.35)
        if len(sp)>=2:
            final.append({'d':'M'+' L'.join(f'{round(x,2)},{round(y,2)}' for x,y in sp)})
    used=set()
    compinfo=[]
    for ci in comps:
        m=(lab==ci); yy,xx=np.nonzero(m); area=int(m.sum())
        compinfo.append({'cx':xx.mean()/R,'cy':yy.mean()/R,'r':math.sqrt(area/math.pi)/R,'area':area,'ci':ci})
    compinfo.sort(key=lambda c:(-c['cx'],c['cy']))
    if l['id']=='kaf' and compinfo:
        big=max(compinfo,key=lambda c:c['area'])
        m=(lab==big['ci']); skm=thin(m); sy,sx=np.nonzero(skm)
        if len(sx)>5:
            pts=smooth([(x/R,y/R) for x,y in zip(sx,sy)],1)
            sp=rdp(pts,0.3)
            final.append({'d':'M'+' L'.join(f'{round(x,2)},{round(y,2)}' for x,y in sp)})
        compinfo=[c for c in compinfo if c['ci']!=big['ci']]
    for c in compinfo:
        final.append({'dot':[round(c['cx'],2),round(c['cy'],2),round(max(3.0,min(6.5,c['r'])),2)]})
    dist=ndimage.distance_transform_edt(~ink)/R
    ds=[]
    for st in final:
        if 'dot' in st: pts=[(st['dot'][0],st['dot'][1])]
        else:
            nums=[float(v) for v in re.findall(r'-?\d+(?:\.\d+)?',st['d'])]
            pts=[(nums[i],nums[i+1]) for i in range(0,len(nums)-1,2)]
        for p in pts:
            x=max(0,min(S-1,int(round(p[0]*R)))); y=max(0,min(S-1,int(round(p[1]*R))))
            ds.append(dist[y,x])
    acc[l['id']]=(round(float(np.mean(ds)),2),round(float(np.max(ds)),2),len(final))
    out.append({'id':l['id'],'name':l['name'],'ch':l['ch'],'connect':l['ch'] not in NOCONN,'strokes':final})
open('src/letters.js','w',encoding='utf-8').write("/* بيانات الحروف — مسارات مستخرجة من شكل الحرف نفسه */\nconst LETTERS = "+json.dumps(out,ensure_ascii=False,indent=0)+";\n")
print('done')
for k,v in sorted(acc.items(),key=lambda kv:-kv[1][0]): print(k,v)
