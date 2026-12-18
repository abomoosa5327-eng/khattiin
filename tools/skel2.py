import json,math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

R=6.0
FONT='/workspace/khattiin/src/fonts/ScheherazadeNew-Bold.ttf'
G=json.load(open('/tmp/glyphs_clean.json'))
L=json.load(open('src/letters.json'))
NOCONN=set('ادذرزو')
MARK={'kaf'}          # الحروف التي فيها علامة داخلية تُرسم كضربة لا كنقطة
START_HINT={}         # تلميحات اختيارية لبداية الرسم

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
            if step==0:
                cond=((I==1)&(B>=2)&(B<=6)&(A==1)&((p2*p4*p6)==0)&((p4*p6*p8)==0))
            else:
                cond=((I==1)&(B>=2)&(B<=6)&(A==1)&((p2*p4*p8)==0)&((p2*p6*p8)==0))
            if cond.any(): I[cond]=0; changed=True
    return I.astype(bool)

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

def walk(pix, start, rad=1.75):
    """يمشي على البكسل من نقطة البداية مع قصور ذاتي في الاتجاه."""
    pts=[start]; used={start}; d=np.array([1.0,0.0])
    cur=np.array(start,dtype=float)
    while True:
        best=None;bs=-9
        for dx in (-2,-1,0,1,2):
            for dy in (-2,-1,0,1,2):
                if dx==0 and dy==0: continue
                q=(int(round(cur[0]))+dx,int(round(cur[1]))+dy)
                if q not in pix or q in used: continue
                dist=math.hypot(q[0]-cur[0],q[1]-cur[1])
                if dist>rad: continue
                v=np.array([q[0]-cur[0],q[1]-cur[1]]);v/=max(1e-6,np.linalg.norm(v))
                score=float(v@d)-0.12*dist
                if score>bs: bs=score;best=q
        if best is None: break
        v=np.array([best[0]-cur[0],best[1]-cur[1]]);v/=max(1e-6,np.linalg.norm(v))
        d=0.65*d+0.35*v; d/=max(1e-6,np.linalg.norm(d))
        cur=np.array(best,dtype=float); pts.append(best); used.add(best)
    return pts,used

out=[]
for l in L:
    g=G[l['id']];gx0,gy0,gw,gh=g['x'],g['y'],g['w'],g['h']
    gs=min(92/gw,84/gh,1.55)
    gx=50-(gx0+gw/2)*gs; gy=50-(gy0+gh/2)*gs
    W=int(100*R)
    img=Image.new('L',(W,W),255)
    ImageDraw.Draw(img).text((gx*R,gy*R),l['ch'],font=ImageFont.truetype(FONT,100*gs*R),fill=0,anchor='ms')
    ink=(np.array(img)<128)
    iy,ix=np.nonzero(ink)
    bx0,bx1=ix.min()/R,ix.max()/R; by0,by1=iy.min()/R,iy.max()/R
    Gx0=gx+gx0*gs; Gy0=gy+gy0*gs; Gw0=gw*gs; Gh0=gh*gs
    kx=Gw0/max(bx1-bx0,0.001); ky=Gh0/max(by1-by0,0.001)
    cal=lambda p:(Gx0+(p[0]-bx0)*kx, Gy0+(p[1]-by0)*ky)
    lab,n=ndimage.label(ink)
    sizes=ndimage.sum(ink,lab,range(1,n+1))
    main=int(np.argmax(sizes))+1
    comps=[ci for ci in range(1,n+1) if ci!=main and sizes[ci-1]>=30]
    skel=thin(lab==main)
    ys,xs=np.nonzero(skel)
    pix=set((int(x),int(y)) for x,y in zip(xs,ys))
    # start: أبعد نقطة يمينًا ثم أعلى
    sx=max(pix,key=lambda p:(p[0],-p[1]))
    strokes=[]
    remaining=set(pix)
    while remaining:
        if strokes and remaining:
            # ابدأ من أقرب بكسل متبقٍّ لآخر نقطة
            last=strokes[-1][-1]
            start=min(remaining,key=lambda p:math.hypot(p[0]-last[0],p[1]-last[1]))
            if math.hypot(start[0]-last[0],start[1]-last[1])/R>9:
                start=max(remaining,key=lambda p:(p[0],-p[1]))
        else:
            start=max(remaining,key=lambda p:(p[0],-p[1]))
        pts,used=walk(pix,start)
        used&=remaining
        if len(used)<8:
            remaining-=used; continue
        remaining-=used
        strokes.append(pts)
    final=[]
    for pts in strokes:
        p2=[cal((x/R,y/R)) for x,y in pts]
        p2=smooth(p2,2)
        sp=rdp(p2,0.3)
        if len(sp)<2: continue
        final.append({'d':'M'+' L'.join(f'{round(x,2)},{round(y,2)}' for x,y in sp)})
    for ci in comps:
        m=(lab==ci); yy,xx=np.nonzero(m)
        area=int(m.sum()); c=cal((xx.mean()/R,yy.mean()/R))
        if l['id'] in MARK:
            sk=thin(m); sy,sx2=np.nonzero(sk)
            pts=[cal((x/R,y/R)) for x,y in zip(sx2,sy)]
            pts=smooth(pts,1); sp=rdp(pts,0.3)
            if len(sp)>=2:
                final.append({'d':'M'+' L'.join(f'{round(x,2)},{round(y,2)}' for x,y in sp)})
        else:
            final.append({'dot':[round(c[0],2),round(c[1],2),round(max(3.2,min(6.4,math.sqrt(area/math.pi)*math.sqrt(kx*ky))),2)]})
    out.append({'id':l['id'],'name':l['name'],'ch':l['ch'],'connect':l['ch'] not in NOCONN,
                'gs':round(gs,4),'gx':round(gx,2),'gy':round(gy,2),'strokes':final})
    print(l['id'],'strokes',len(final),[ (s.get('dot') or len(s['d'].split('L'))) for s in final])
open('src/letters.js','w',encoding='utf-8').write("/* بيانات الحروف — مسارات مستخرجة من هيكل خط النسخ (Scheherazade New) */\nconst LETTERS = "+json.dumps(out,ensure_ascii=False,indent=0)+";\n")
