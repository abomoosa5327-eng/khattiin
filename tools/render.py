import json,re,sys
from PIL import Image, ImageDraw, ImageFont

def parse(d):
    toks=re.findall(r'[MLC]|-?\d+(?:\.\d+)?',d)
    pts=[];cur=(0,0);i=0;cmd=None
    while i<len(toks):
        t=toks[i]
        if t in 'MLC': cmd=t;i+=1;continue
        if cmd=='M':
            cur=(float(toks[i]),float(toks[i+1]));i+=2;pts.append(cur);cmd='L'
        elif cmd=='L':
            cur=(float(toks[i]),float(toks[i+1]));i+=2;pts.append(cur)
        elif cmd=='C':
            p1=(float(toks[i]),float(toks[i+1]));p2=(float(toks[i+2]),float(toks[i+3]));p3=(float(toks[i+4]),float(toks[i+5]));i+=6
            for k in range(1,25):
                t2=k/24.0;mt=1-t2
                x=mt**3*cur[0]+3*mt*mt*t2*p1[0]+3*mt*t2*t2*p2[0]+t2**3*p3[0]
                y=mt**3*cur[1]+3*mt*mt*t2*p1[1]+3*mt*t2*t2*p2[1]+t2**3*p3[1]
                pts.append((x,y))
            cur=p3
    return pts

letters=json.load(open('src/letters.json'))
S=300  # cell size
COLS=7
rows=(len(letters)+COLS-1)//COLS
sheet=Image.new('RGB',(COLS*S,rows*(S+30)),'white')
dr=ImageDraw.Draw(sheet)
try: fnt=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
except: fnt=ImageFont.load_default()
pad=30
for idx,L in enumerate(letters):
    cx=(idx%COLS)*S; cy=(idx//COLS)*(S+30)
    sc=(S-2*pad)/100.0
    def T(p): return (cx+pad+p[0]*sc, cy+pad+p[1]*sc)
    # faint grid baseline
    dr.line([T((0,72)),T((100,72))],fill=(230,230,230))
    for si,st in enumerate(L['strokes']):
        if st[0]=='dot':
            x,y=st[1],st[2];X,Y=T((x,y));r=4.5*sc
            dr.ellipse([X-r,Y-r,X+r,Y+r],fill=(20,110,70))
            dr.text((X-5,Y-24),str(si+1),fill=(180,40,40),font=fnt)
        else:
            pts=[T(p) for p in parse(st[0])]
            dr.line(pts,fill=(20,110,70),width=int(8*sc),joint='curve')
            for p in (pts[0],pts[-1]):
                r=1.5
                dr.ellipse([p[0]-r,p[1]-r,p[0]+r,p[1]+r],fill=(220,30,30))
            dr.text((pts[0][0]-4,pts[0][1]-26),str(si+1),fill=(180,40,40),font=fnt)
    dr.text((cx+6,cy+S+4),L['id']+' '+L['ch'],fill=(60,60,60),font=fnt)
sheet.save('/tmp/sheet_letters.png')
print(sheet.size)
