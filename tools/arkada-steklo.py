# Углы картинки = углы стекла по маске дыры (assets/avtomaty/*-maska.png: дыра + 3 px под артом).
# Прямые по 4 краям маски (средние 60% каждого края, МНК), их пересечения — новые ugly, rastyazhka = 1.
# Зачем (04.12, Сергей: «картинки всё ещё криво в экранах»): углы от Глаз + раздутие ×1,06 выводили кадр за стекло
# на 6–22 px в каждом углу, края кадра срезались неровно. Запускать после каждой пересборки tools/arkada-art.mjs.
# Запуск: python3 tools/arkada-steklo.py [--zapisat]  — без флага только печатает расхождение старых углов
import json,subprocess,sys
d=json.load(open('data/arkada-art.json'))['avtomaty']
def fit(ps):  # x = a*t + b  по парам (t,x)
    n=len(ps); st=sum(p[0] for p in ps); sx=sum(p[1] for p in ps); stt=sum(p[0]**2 for p in ps); stx=sum(p[0]*p[1] for p in ps)
    a=(n*stx-st*sx)/(n*stt-st*st); return a,(sx-a*st)/n
out={}
for id,a in d.items():
    m=a.get('maska')
    if not m: continue
    W,H=[int(x) for x in subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height','-of','csv=p=0',m]).decode().strip().split(',')]
    raw=subprocess.check_output(['ffmpeg','-v','error','-i',m,'-vf','alphaextract','-f','rawvideo','-pix_fmt','gray','-'])
    on=lambda x,y: raw[y*W+x]>128
    # самая большая связная по строкам область: берём строки/столбцы с длиной хода
    rows={};cols={}
    for y in range(H):
        xs=[x for x in range(W) if on(x,y)]
        if len(xs)>W*0.15: rows[y]=(xs[0],xs[-1])
    for x in range(W):
        ys=[y for y in range(H) if on(x,y)]
        if len(ys)>H*0.1: cols[x]=(ys[0],ys[-1])
    ry=sorted(rows); cx=sorted(cols)
    def mid(l): n=len(l); return l[int(n*.2):int(n*.8)]
    L=fit([(y,rows[y][0]) for y in mid(ry)]); R=fit([(y,rows[y][1]) for y in mid(ry)])
    T=fit([(x,cols[x][0]) for x in mid(cx)]); B=fit([(x,cols[x][1]) for x in mid(cx)])
    def cross(V,Hh): # x=V.a*y+V.b ; y=Hh.a*x+Hh.b
        y=0
        for _ in range(20): x=V[0]*y+V[1]; y=Hh[0]*x+Hh[1]
        return [x,y]
    s=a['razmer'][0]/W
    c=[cross(L,T),cross(R,T),cross(R,B),cross(L,B)]
    c=[[round(x*s+.5*s,1),round(y*s+.5*s,1)] for x,y in c]
    u=a['ugly']; dd=[round(((u[i][0]-c[i][0])**2+(u[i][1]-c[i][1])**2)**.5) for i in range(4)]
    out[id]={'steklo':c,'ugly':u,'dd':dd,'rast':a.get('rastyazhka')}
if '--zapisat' in sys.argv:
    full=json.load(open('data/arkada-art.json'))
    for id,o in out.items(): full['avtomaty'][id]['ugly']=[[round(x) for x in p] for p in o['steklo']]; full['avtomaty'][id]['rastyazhka']=1
    open('data/arkada-art.json','w').write(json.dumps(full,ensure_ascii=False,indent=2)+'\n')
for id,o in sorted(out.items(),key=lambda kv:-max(kv[1]['dd'])): print(max(o['dd']),id,o['dd'],o['rast'])
