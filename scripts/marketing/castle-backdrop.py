"""Castle backdrop 240x120 cm (print shop) + box fronts for carton F (45x20 cm, two A4 sheets each).
Units = cm, all vector. Run from the repo root: python castle-backdrop.py <out dir>  (needs shapely)
then print *.html to PDF / screenshot with headless Chrome."""
import math,random,re,sys
from shapely.geometry import Polygon,box,Point
from shapely.ops import unary_union
O=sys.argv[1]
ST,SD,SL,INK='#A99AC4','#8E7DB0','#BBAED3','#3B3158'
ROOF,ROOFD,GOLD,GLOW='#F0604D','#C94536','#FFC93C','#FFD966'
def P(pts,f,s=INK,w=.7,x=''):return f'<polygon points="{" ".join(f"{a:.2f},{b:.2f}" for a,b in pts)}" fill="{f}" stroke="{s}" stroke-width="{w}" stroke-linejoin="round" {x}/>'
def R(x,y,w,h,f,r=0,s='none',sw=0):return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" rx="{r}" fill="{f}" stroke="{s}" stroke-width="{sw}"/>'
n=0
def stones(x,y,w,h,cw,ch,seed,clip=None,dark=False):
    """rounded blocks, every row shifted; clipped to the wall"""
    global n;n+=1;r=random.Random(seed);o=[f'<clipPath id="c{n}">{clip or R(x,y,w,h,"#000")}</clipPath><g clip-path="url(#c{n})">',R(x,y,w,h,'#3F3366' if dark else SD)]
    k=max(1,round(h/ch));ch=h/k
    for i in range(k):
        a=x-(cw*.5 if i%2 else 0)-r.random()*cw*.2
        while a<x+w:
            b=cw*r.uniform(.8,1.2);o.append(R(a+.3,y+i*ch+.3,b-.6,ch-.6,r.choice(['#54467F','#54467F','#5B4D88','#4E4178'] if dark else [ST,ST,ST,SL,'#A08FBE']),1.1));a+=b
    return ''.join(o)+'</g>'
def cren(x,y,w,k,h):
    """battlement outline points left to right along the top"""
    t=w/(2*k-1);p=[]
    for i in range(2*k-1):
        yy=y-h if i%2==0 else y;p+=[(x+i*t,yy),(x+(i+1)*t,yy)]
    return p
def window(cx,cy,w,h):
    a=lambda g:f'M{cx-w/2-g} {cy+h/2+g}V{cy-h/2+w/2}A{w/2+g} {w/2+g} 0 0 1 {cx+w/2+g} {cy-h/2+w/2}V{cy+h/2+g}Z'
    return f'<path d="{a(1.1)}" fill="{SL}" stroke="{INK}" stroke-width=".6"/><path d="{a(0)}" fill="{GLOW}" stroke="{INK}" stroke-width=".6"/><path d="M{cx} {cy-h/2}V{cy+h/2}M{cx-w/2} {cy+h*.08}H{cx+w/2}" stroke="{INK}" stroke-width=".6"/>'
def flag(x,y,h,c,d=1):return f'<path d="M{x} {y}V{y-h}" stroke="{INK}" stroke-width="1.1" stroke-linecap="round"/>'+P([(x,y-h),(x+d*10,y-h+3),(x,y-h+6.5)],c)
def star(cx,cy,r):
    return P([(cx+(r if i%2==0 else r*.48)*math.sin(i*math.pi/5),cy-(r if i%2==0 else r*.48)*math.cos(i*math.pi/5)) for i in range(10)],GOLD,INK,1)
def svg(w,h,b,m=0):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-m} {-m} {w+2*m} {h+2*m}" width="{(w+2*m)*10}mm" height="{(h+2*m)*10}mm">{b}</svg>'
W,H=240,120
# ---- backdrop
sil=[box(3,55,237,H)];art=[]
def mount(cx,top,half,c,shade,snow=True):
    base=H;a=[(cx-half,base),(cx,top),(cx+half,base)];sil.append(Polygon(a).intersection(box(0,0,W,H)))
    k=.24;sx=half*k;sy=top+(base-top)*k
    art.append(P(a,c,INK,.8)+P([(cx,top),(cx+half,base),(cx+half*.25,base),(cx+half*.12,top+(base-top)*.45)],shade,'none',0))
    if snow:art.append(P([(cx,top),(cx+sx,sy),(cx+sx*.45,sy-3),(cx+sx*.1,sy+3),(cx-sx*.4,sy-2.5),(cx-sx,sy)],'#FFFFFF',INK,.7))
sky=box(8,34,232,H)
clouds=[(50,40,.8),(182,40,1.0),(110,30,.8)]
def cloud(cx,cy,s):return unary_union([Point(cx+a*s,cy+b*s).buffer(r*s) for a,b,r in((-11,2,6),(-3,-2,8),(7,-.5,7),(14,3,5))]+[box(cx-12*s,cy,cx+14*s,cy+8*s)])
def path(g,f,s=INK,w=.8,x=''):
    d=''
    for q in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
        for ring in [q.exterior,*q.interiors]:d+='M'+'L'.join(f'{a:.2f} {b:.2f}' for a,b in ring.coords)+'Z'
    return f'<path d="{d}" fill="{f}" stroke="{s}" stroke-width="{w}" stroke-linejoin="round" fill-rule="evenodd" {x}/>'
mount(18,52,62,'#7FB7D6','#6AA3C6');mount(222,50,64,'#7FB7D6','#6AA3C6')
mount(128,13,74,'#5C9CC4','#4A88B2');mount(188,20,70,'#5C9CC4','#4A88B2')
for c in clouds[:2]:
    g=cloud(*c);sil.append(g);art.append(path(g,'#FFFFFF'))
hill=unary_union([Point(x,y).buffer(r,64) for x,y,r in((10,128,44),(62,142,52),(120,150,62),(182,140,50),(232,128,44))]).intersection(box(0,60,W,H));sil.append(hill);art.append(path(hill,'#4FB286'))
def tower(cx,w,top,roof,seed,win,fl):
    x=cx-w/2;o=stones(x,top,w,H-top,w/2.6,6.4,seed)+f'<path d="M{x} {H}V{top}H{x+w}V{H}" fill="none" stroke="{INK}" stroke-width=".9"/>'
    o+=R(x-2,top-2,w+4,6,SL,1,INK,.8)
    a=[(x-4.5,top-2),(cx,top-2-roof),(x+w+4.5,top-2)];o+=P(a,ROOF,INK,.9)+P([(cx,top-2-roof),(x+w+4.5,top-2),(cx+w*.2,top-2)],ROOFD,'none',0)+P(a,'none',INK,.9)
    o+=''.join(window(cx,y,6.5,11) for y in win)
    sil.append(box(x-2,top-4,x+w+2,H));sil.append(Polygon(a))
    art.append((flag(cx,top-roof,9,GOLD if fl>0 else '#4AA3E0',fl) if fl else '')+o)
    if fl:sil.append(box(min(cx,cx+fl*10),top-roof-9.5,max(cx,cx+fl*10),top-roof+2).buffer(.8))
def wall(x,w,top,k,ch,seed,dark=False):
    top_=cren(x,top,w,k,ch);pts=[(x,H)]+top_+[(x+w,H)];sil.append(Polygon(pts))
    art.append(stones(x,top-ch,w,H-top+ch,13,7,seed,P(pts,'#000','none',0),dark)+P(pts,'none',INK,.9))
logo=re.search(r'(?s)<g>.*</g>',open('public/logo-white.svg').read()).group().replace('class="st0"','fill="#ef443a"').replace('class="st1"','fill="#ffffff"')
LW=47;LK=LW/140.89                 # real logo, white text version, straight on the dark keep: no plate behind it
tower(150,20,40,24,7,(53,),-1)
wall(24,192,66,14,6,9)             # curtain wall
for x in(134,177):art.append(window(x,84,7,12))
KX,KT,SY,SR=86,31,65,12            # keep left of the middle seam, above what the boxes hide
wall(KX-29,58,KT,5,6,5,True)
art.append(f'<g transform="translate({KX-LW/2} 36.5) scale({LK})">{logo}</g>')
art.append(star(KX,SY,SR))
for d in(-20,20):art.append(window(KX+d,66,6.5,11)+window(KX+d,90,6.5,11))
tower(26,28,46,33.7,11,(64,90),1);tower(214,28,46,33.7,12,(64,90),-1)
bush=unary_union([Point(x,y).buffer(r,48) for x,y,r in((4,120,14),(20,124,13),(36,126,10),(204,126,10),(220,124,13),(236,120,14))]).intersection(box(0,90,W,H));sil.append(bush);art.append(path(bush,'#2F8F6B'))
cut=unary_union(sil).buffer(2,join_style=1).buffer(15,64).buffer(-15,64)
cut=cut.intersection(box(0,0,W,H));cut=max(cut.geoms,key=lambda g:g.area) if cut.geom_type=='MultiPolygon' else cut
cut=Polygon(cut.exterior).simplify(.04);inn=cut.buffer(-1.1)
print('cut',[round(v,1) for v in cut.bounds])
body=path(cut,'#FFFFFF','none',0)+f'<clipPath id="cut">{path(inn,"#000","none",0)}</clipPath><g clip-path="url(#cut)">'+R(0,0,W,H,'#BFE4F5')+''.join(art)+'</g>'
open(f'{O}/backdrop.svg','w').write(svg(W,H,body))
cl=path(cut,'none','#FF00FF',.12)
open(f'{O}/backdrop-print.svg','w').write(svg(W,H,body+cl+f'<path d="M120 0V120" stroke="#FF00FF" stroke-width=".12"/>'))
# ---- box fronts, 0.4 cm smaller than the 45x20 face so stacked boxes sit flat
FW,FH=44.6,19.6
def front(kind,seed):
    o=stones(0,0,FW,FH,11,6.5,seed)
    if kind=='window':o+=window(FW/2-9,FH/2,6.5,11.5)+window(FW/2+9,FH/2,6.5,11.5)
    if kind=='door':
        cx=FW/2;a=lambda w,t:f'M{cx-w} {FH}V{t+w}A{w} {w} 0 0 1 {cx+w} {t+w}V{FH}Z'
        o+=f'<path d="{a(11.2,1.6)}" fill="{SL}" stroke="{INK}" stroke-width=".6"/><path d="{a(9,3.8)}" fill="#B8703F" stroke="{INK}" stroke-width=".6"/>'
        o+=''.join(f'<path d="M{cx+d} {FH}V{3.8+9-math.sqrt(81-d*d):.2f}" stroke="{INK}" stroke-width="{.7 if d==0 else .3}"/>' for d in(-6,-3,0,3,6))
        o+=''.join(f'<circle cx="{cx+d}" cy="13.6" r="1.1" fill="none" stroke="{GOLD}" stroke-width=".7"/>' for d in(-1.9,1.9))
        o+=f'<path d="M{cx-8.6} 11H{cx-3.4}M{cx+3.4} 11H{cx+8.6}M{cx-8.9} 17H{cx-3.4}M{cx+3.4} 17H{cx+8.9}" stroke="{INK}" stroke-width=".9" stroke-linecap="round"/>'
    o=f'<clipPath id="f{seed}{kind}"><rect width="{FW}" height="{FH}"/></clipPath><g clip-path="url(#f{seed}{kind})">{o}</g>'
    return o+f'<rect x=".25" y=".25" width="{FW-.5}" height="{FH-.5}" fill="none" stroke="{INK}" stroke-width=".5"/>'
for k in('stone','window','door'):open(f'{O}/box-{k}.svg','w').write(svg(FW,FH,front(k,3)))
T='font-family="IBM Plex Sans Thai" font-weight="600" fill="#0E1116"'
def txt(x,y,s,size,a='middle',x_=''):return f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{a}" {T} {x_}>{s}</text>'
def dim(x1,y1,x2,y2,s,size=7.5,c='#0E1116',bg=None):
    """arrow line with the size in the middle"""
    v=x1==x2;m=((x1+x2)/2,(y1+y2)/2);t=1.6
    ar=f'M{x1-t} {y1+t*1.6}L{x1} {y1}L{x1+t} {y1+t*1.6}M{x2-t} {y2-t*1.6}L{x2} {y2}L{x2+t} {y2-t*1.6}' if v else f'M{x1+t*1.6} {y1-t}L{x1} {y1}L{x1+t*1.6} {y1+t}M{x2-t*1.6} {y2-t}L{x2} {y2}L{x2-t*1.6} {y2+t}'
    o=f'<path d="M{x1} {y1}L{x2} {y2}{ar}" fill="none" stroke="{c}" stroke-width=".7" stroke-linecap="round"/>'
    if v:return o+f'<g transform="translate({m[0]-(4 if size>5 else 2)} {m[1]}) rotate(-90)">{txt(0,0,s,size)}</g>'
    return o+txt(m[0],m[1]-2.4,s,size)
def frame(w,h,l,t_,b):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-l} {-t_} {w} {h}">{R(-l,-t_,w,h,"#F4F5F7")}{b}</svg>'
ex=lambda *p:f'<path d="{"".join(f"M{a} {b}L{c} {d}" for a,b,c,d in p)}" stroke="#9AA3AF" stroke-width=".4"/>'
B=clean=body
d=B+f'<path d="M120 0V120" stroke="#FF00FF" stroke-width=".8" stroke-dasharray="3 2"/>'
d+=ex((0,122,0,152),(240,122,240,152),(120,122,120,136),(-2,0,-19,0),(-2,120,-19,120),(KX-LW/2,34,KX-LW/2,-9),(KX+LW/2,34,KX+LW/2,-9),(KX+SR,SY,258,SY),(242,120,258,120))
d+=dim(0,133,120,133,'120 ซม.')+dim(120,133,240,133,'120 ซม.')+dim(0,148,240,148,'กว้างรวม 240 ซม.',8.5)+dim(-15,0,-15,120,'สูง 120 ซม.',8.5)
d+=dim(KX-LW/2,-7,KX+LW/2,-7,f'โลโก้ {LW} ซม.')+dim(254,SY,254,120,f'ดาวสูง {120-SY} ซม.',7)
open(f'{O}/size-backdrop.svg','w').write(frame(290,174,-0+27,20,d))
# ---- A4 sheets: one box front = left half + right half, printed at 100%
SET=['door']+['window']*4+['stone']*2;HW=FW/2;pg=[];F=[front(k,20+i) for i,k in enumerate(SET)]
for i,f in enumerate(F):
    for s,name in enumerate(('ซ้าย','ขวา')):
        b=f'<svg x="1" y=".7" width="{HW}" height="{FH}" viewBox="{s*HW} 0 {HW} {FH}">{f}</svg><rect x="1" y=".7" width="{HW}" height="{FH}" fill="none" stroke="#777" stroke-width=".03" stroke-dasharray=".3 .2"/>'
        x=1+HW+.7
        b+=txt(x,2.6,f'กล่อง {i+1}',1.3,'start')+txt(x,4.1,f'แผ่น{name}',1.05,'start')
        b+=''.join(txt(x,6.2+j*.75,q,.5,'start') for j,q in enumerate(('พิมพ์ A4 แนวนอน','ขนาด 100%','ตัดตามขอบลาย')))
        b+=f'<path d="M{x} 9.6h5M{x} 9.3v.6M{x+5} 9.3v.6" stroke="#0E1116" stroke-width=".05"/>'+txt(x,10.6,'เส้นนี้ต้องยาว 5 ซม.',.5,'start')
        pg.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29.7 21">{b}</svg>')
open(f'{O}/a4.html','w').write('<meta charset="utf-8"><style>@page{size:297mm 210mm;margin:0}body{margin:0}svg svg{display:inline}body>svg{display:block;width:297mm;height:209.9mm;break-after:page}body>svg:last-child{break-after:auto}</style>'+''.join(pg))
# picture for the plan page: 2 sheets -> 1 front with its size, then the whole set
ids=lambda s,n:re.sub(r'(id="|url\(#)',lambda m:m.group(1)+n,s)
o=''
for j in(0,1):o+=f'<svg x="{4+j*34}" y="10" width="29.7" height="21">{R(0,0,29.7,21,"#fff",0,"#9AA3AF",.2)}{ids(pg[j],f"p{j}")}</svg>'+txt(4+j*34+14.85,7.5,f'A4 แผ่น{"ซ้าย" if j==0 else "ขวา"}',3.6)
o+=f'<path d="M72 20.5h9m-3-3 3 3-3 3" fill="none" stroke="#0E1116" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/>'
o+=f'<g transform="translate(97 11)">{ids(F[0],"j")}</g>'+dim(97,8,97+FW,8,'45 ซม.',3.8)+dim(94,11,94,11+FH,'20 ซม.',3.8)
for i,f in enumerate(F):
    x=4+(i%4)*36;y=40+(i//4)*21;o+=f'<svg x="{x}" y="{y}" width="33" height="{33*FH/FW}" viewBox="0 0 {FW} {FH}">{ids(f,f"s{i}")}</svg>'+txt(x+16.5,y+18.4,f'กล่อง {i+1}',3.4)
open(f'{O}/size-a4.svg','w').write(frame(149,87.4,0,0,o))
