import json,math,re
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
R=4.0
FONT='src/fonts/ScheherazadeNew-Bold.ttf'
G=json.load(open('/tmp/glyphs_clean.json'))
L=json.load(open('src/letters.js').read().split('const LETTERS = ')[1].rstrip(';\n') and 'src/letters.json') if False else None
import subprocess
js=open('src/letters.js',encoding='utf-8').read()
data=json.loads(js[js.index('['):js.rindex(']')+1])
W=int(100*R)
rows=[]
for l in data:
    g=G[l['id']];gx0,gy0,gw,gh=g['x'],g['y'],g['w'],g['h']
    gs=min(92/gw,84/gh,1.55)
    gx=50-(gx0+gw/2)*gs; gy=50-(gy0+gh/2)*gs
    img=Image.new('L',(W,W),255)
    ImageDraw.Draw(img).text((gx*R,gy*R),l['ch'],font=ImageFont.truetype(FONT,100*gs*R),fill=0,anchor='ms')
    ink=(np.array(img)<128)
    iy,ix=np.nonzero(ink)
    bx0,bx1=ix.min()/R,ix.max()/R; by0,by1=iy.min()/R,iy.max()/R
    Gx0=gx+gx0*gs; Gy0=gy+gy0*gs; Gw0=gw*gs; Gh0=gh*gs
    kx=Gw0/max(bx1-bx0,0.001); ky=Gh0/max(by1-by0,0.001)
    cal=lambda p:(Gx0+(p[0]-bx0)*kx, Gy0+(p[1]-by0)*ky)
    # distance to ink
    dist=ndimage.distance_transform_edt(~ink)/R
    def pix(p):
        x=int(round((p[0]-Gx0)/kx+bx0)*R); y=int(round((p[1]-Gy0)/ky+by0)*R)
        x=max(0,min(W-1,x)); y=max(0,min(W-1,y)); return dist[y,x]
    dmax=0;dsum=0;n=0
    for s in l['strokes']:
        pts=[]
        if 'dot' in s: pts=[(s['dot'][0],s['dot'][1])]
        else:
            nums=[float(v) for v in re.findall(r'-?\d+(?:\.\d+)?',s['d'])]
            pts=[(nums[i],nums[i+1]) for i in range(0,len(nums)-1,2)]
        for p in pts:
            d=pix(p); dsum+=d; n+=1; dmax=max(dmax,d)
    rows.append((l['id'],round(dsum/max(1,n),2),round(dmax,2)))
rows.sort(key=lambda r:-r[2])
for r in rows: print(r)
