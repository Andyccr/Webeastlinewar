import json,numpy as np,heapq,math,sys
from shapely.geometry import shape,box,Polygon,Point,LineString
from shapely.prepared import prep
from shapely.ops import transform as stf
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import transform as wt
from scipy import ndimage as nd
from PIL import Image,ImageDraw
from grid import *
from cities import *
W=int(WKM/RES);H=int(HKM/RES)
T=from_origin(X0*1000,Y1*1000,RES*1000,RES*1000)
dem=np.load('dem.npy');cov=np.load('cov.npy')
def P(lon,lat):
    a,b=wt('EPSG:4326',CRS,list(lon),list(lat));return np.array(a)/1000,np.array(b)/1000
def pj(g):return stf(lambda x,y,z=None:tuple(np.array(v)*1000 for v in P(np.atleast_1d(x),np.atleast_1d(y))),g)
bb=box(5,38,58,65)
def feats(f):
    for x in json.load(open(f+'.geojson'))['features']:
        if x['geometry']:
            g=shape(x['geometry'])
            if g.intersects(bb): yield x['properties'],g.buffer(0).intersection(bb) if g.geom_type.endswith('Polygon') else g.intersection(bb)
land=[pj(g.segmentize(.3)) for p,g in feats('ne_10m_land')]
lm=rasterize([(g,1) for g in land if not g.is_empty],out_shape=(H,W),transform=T).astype(bool)
keepR={"Lake Il'Men'",'Ozero Kubenskoye'}
lk=[pj(g) for p,g in feats('ne_10m_lakes') if (p['featurecla']!='Reservoir' or p['name'] in keepR)]
km=rasterize([(g,1) for g in lk if not g.is_empty],out_shape=(H,W),transform=T).astype(bool)
water=~lm|km
# --- clean land cover: modern water/urban -> neighbours
c=cov.copy();bad=(c==80)|(c==50)|(c==0)
idx=nd.distance_transform_edt(bad,return_distances=False,return_indices=True);c=c[idx[0],idx[1]]
c[(c==100)|(c==20)]=30
sm=lambda a,s:nd.gaussian_filter(a.astype('f4'),s)
tree=sm(c==10,1.6);wet=sm(c==90,3);crop=sm(c==40,3);bare=sm((c==60)|(c==70),2)
# hydrology
lines={}
def addr(f):
    for p,g in feats(f):
        n=p.get('name_en') or p.get('name') or '?'
        if g.is_empty: continue
        g=pj(g);lines.setdefault(n,[]).extend(list(g.geoms) if hasattr(g,'geoms') else [g])
addr('ne_10m_rivers_lake_centerlines');addr('ne_10m_rivers_europe')
# --- hexes
def cen(q,r):return X0+HX/2+q*HX+(HX/2 if r&1 else 0),Y1-R-r*RS
N=COLS*ROWS
ys,xs=np.mgrid[0:H,0:W]
kx=X0+(xs+.5)*RES;ky=Y1-(ys+.5)*RES
best=np.full((H,W),1e9,'f4');own=np.zeros((H,W),'i4')
r0=np.floor((Y1-R-ky)/RS).astype(int)
for dr in (0,1):
    r=np.clip(r0+dr,0,ROWS-1);q=np.clip(np.round((kx-X0-HX/2-np.where(r&1,HX/2,0))/HX).astype(int),0,COLS-1)
    d=(X0+HX/2+q*HX+np.where(r&1,HX/2,0)-kx)**2+(Y1-R-r*RS-ky)**2
    m=d<best;best[m]=d[m];own[m]=(r*COLS+q)[m]
del xs,ys
o=own.ravel();cnt=np.bincount(o,minlength=N)
mean=lambda a:np.bincount(o,a.ravel().astype('f8'),minlength=N)/cnt
wf=mean(water);lw=np.maximum(mean(~water),1e-6)
tf=mean((c==10)&~water)/lw;we=mean((c==90)&~water)/lw
hm=mean(np.maximum(dem,0));hs=np.sqrt(np.maximum(mean(np.maximum(dem,0)**2)-hm**2,0))
seaf=mean(~lm)
cx=np.array([cen(i%COLS,i//COLS)[0] for i in range(N)]);cy=np.array([cen(i%COLS,i//COLS)[1] for i in range(N)])
lon,lat=wt(CRS,'EPSG:4326',list(cx*1000),list(cy*1000));lon=np.array(lon);lat=np.array(lat)
# marshes, hand-drawn historical extents (lon,lat)
MARSH=[[(24.6,51.7),(25.5,52.5),(26.6,52.6),(27.8,52.7),(28.9,52.3),(29.4,51.8),(28.2,51.5),(26.8,51.5),(25.6,51.6)],
[(31.6,58.7),(32.0,59.6),(31.7,59.75),(31.2,59.4),(31.0,58.7)],[(30.6,57.5),(31.4,57.9),(32.4,57.8),(32.0,57.4)],[(30.9,59.65),(31.6,59.85),(32.4,59.7),(32.4,59.4),(31.4,59.4)],
[(36.6,58.2),(37.9,58.2),(38.4,58.7),(37.3,58.9)],[(39.5,55.2),(41.0,55.0),(41.0,55.7),(39.6,55.7)],[(37.6,45.2),(38.5,45.3),(38.2,46.0),(37.6,45.7)],[(28.8,45.0),(29.9,44.8),(29.8,45.4),(28.9,45.35)]]
mp=[Polygon(p) for p in MARSH]
ter=np.zeros(N,int)
for i in range(N):
    pt=Point(lon[i],lat[i])
    if wf[i]>0.6: ter[i]=0 if seaf[i]>.3 else 9;continue
    if hs[i]>230 or hm[i]>1300: t=5
    elif hs[i]>85: t=4
    elif any(p.contains(pt) for p in mp) or we[i]>.2: t=6
    elif tf[i]>.62: t=3
    elif tf[i]>.34: t=2
    else: t=1
    ter[i]=t
def nb(i):
    q,r=i%COLS,i//COLS;o=r&1
    for d,(dq,dr) in enumerate([(1,0),(o,-1),(o-1,-1),(-1,0),(o-1,1),(o,1)]):
        a,b=q+dq,r+dr
        yield d,(b*COLS+a if 0<=a<COLS and 0<=b<ROWS else -1)
def hexat(x,y):
    return min(range(N),key=lambda i:(cx[i]-x)**2+(cy[i]-y)**2)
# cities
cs=[];used={}
for l in C.strip().split('\n'):
    f=l.split('|');la,lo=float(f[2]),float(f[3]);x,y=P([lo],[la])
    x,y=float(x[0]),float(y[0])
    if not(X0+5<x<X0+WKM-5 and Y1-HKM+5<y<Y1-5): print('off map',f[0]);continue
    for h in np.argsort((cx-x)**2+(cy-y)**2)[:7]:
        h=int(h)
        if h not in used and (ter[h] not in(0,9) or (cx[h]-x)**2+(cy[h]-y)**2<30): break
    else: print('clash',f[0])
    d=math.hypot(cx[h]-x,cy[h]-y)
    if d>16: print('shifted',f[0],round(d))
    used[h]=f[0]
    pop=int(f[4]);
    if ter[h] in(0,9): ter[h]=1
    if pop>=9 : ter[h]=8
    elif pop>=2: ter[h]=7
    cs.append(dict(id=f[0],n=f[1],h=h,pop=pop,ind=int(f[5]),vp=int(f[6]),f=f[7]))
ch={c['id']:c['h'] for c in cs}
# Crimea/Kerch sanity: ensure land link
# countries
polys={k:Polygon(v).buffer(0) for k,v in CT.items()}
order=['SOV','SVK','HUN','ROM','BUL','YUG','ITA','SWE','FIN'];code='GSVHRBYIWF'
cty=[]
for i in range(N):
    pt=Point(lon[i],lat[i]);k=0
    for j,n in enumerate(order):
        if polys[n].contains(pt): k=j+1;break
    cty.append(k)
fix={'memel':0,'przemysl':1,'brest':1,'lvov':1,'chernovtsy':1,'kronstadt':1,'suwalki':0,'galati':4,'iasi':4,'tallinn':1,'constanta':4,'varna':5,'helsinki':9,'vyborg':1,'grodno':1,'stettin':0,'timisoara':4,'szeged':3,'belgrade':6}
for k,v in fix.items(): cty[ch[k]]=v
# rivers -> hexsides. vertex graph
def verts(i):
    return [(round(cx[i]+R*math.cos(math.radians(a)),1),round(cy[i]+R*math.sin(math.radians(a)),1)) for a in (30,90,150,210,270,330)]
VK={};VP=[]
def vid(p):
    for dx in(0,.1,-.1):
        for dy in (0,.1,-.1):
            k=(round(p[0]+dx,1),round(p[1]+dy,1))
            if k in VK:return VK[k]
    VK[p]=len(VP);VP.append(p);return VK[p]
E={} # (v1,v2)->(hex,dir)
adj={}
for i in range(N):
    v=[vid(p) for p in verts(i)]
    # edge dir d: E between 330&30 ; NE 30-90; NW 90-150; W 150-210; SW 210-270; SE 270-330
    pr=[(5,0),(0,1),(1,2),(2,3),(3,4),(4,5)]
    for d,(a,b) in enumerate(pr):
        k=(min(v[a],v[b]),max(v[a],v[b]))
        if k not in E:
            E[k]=(i,d);adj.setdefault(k[0],[]).append(k[1]);adj.setdefault(k[1],[]).append(k[0])
VPa=np.array(VP)
GR={"Volga":2,"Danube":2,"Dnieper":2,"Dnepre":2,"Don":1,"Oka":1,"Dniester":1,"Zapadnaya Dvina":1,"Vistula":2,"Elbe":1,"Donets":1,"Oder":1,"Desna":1,"Khopr":1,"Khopyor":1,"Warta":1,"Southern Bug":1,"Sava":1,"Kuban":1,"Bug":1,"Prut":1,"Seym":1,"Pripyat":1,"Prypiat":1,"Drau":1,"Velikaya":1,"Svir":2,"Msta":1,"Nemunas":1,"Narva":1,"Volkhov":1,"Tisa":1,"Neva":2,"Mologa":1,"Sozh":1,"Terek":1,"Siret":1,"Luga":1,"Narew":1,"Berezina":1,"Horyn":1,"Styr":1,"San":1,"Oskol":1,"Sal":1,"Chir":1,"Lovat":1,"Pilica":1,"Teteriv":1,"Mures":1,"Olt":1,"Vilija":1,"Ingulets":1,"Medveditsa":1,"Manych":1,"Lusatian Neisse":1,"Sura":1,"Klyazma":1,"Váh":1,"Ugra":1,"Vltava":0}
riv={}
vw=np.array([0]*len(VP))
for n,lv in GR.items():
    if not lv: continue
    if n not in lines: print('no river',n);continue
    for g in lines[n]:
        g=LineString([(a/1000,b/1000) for a,b,*_ in g.coords])
        g=g.intersection(box(X0,Y1-HKM,X0+WKM,Y1))
        for s in (g.geoms if hasattr(g,'geoms') else [g]):
            if s.length<18 or s.geom_type!='LineString': continue
            a=np.array(s.interpolate(0).coords[0]);b=np.array(s.interpolate(s.length).coords[0])
            va=int(np.argmin(((VPa-a)**2).sum(1)));vb=int(np.argmin(((VPa-b)**2).sum(1)))
            if va==vb: continue
            dist={va:0};prev={};pq=[(0,va)]
            cd={}
            while pq:
                d,u=heapq.heappop(pq)
                if u==vb:break
                if d>dist[u]:continue
                for w in adj[u]:
                    if w not in cd: cd[w]=s.distance(Point(VP[w]))
                    k=(min(u,w),max(u,w))
                    nd_=d+1+(cd[w]/5)**2*1.0-(.5 if k in riv else 0)
                    if nd_<dist.get(w,1e18): dist[w]=nd_;prev[w]=u;heapq.heappush(pq,(nd_,w))
            u=vb
            while u in prev:
                w=prev[u];k=(min(u,w),max(u,w))
                L=lv
                if n=='Dnieper' or n=='Volga':
                    m=((VPa[u]+VPa[w])/2)
                    if n=='Dnieper' and m[1]>-20: L=1   # upper Dnieper
                    if n=='Volga' and m[0]<430: L=1
                if n in('Don',) and VPa[u][1]<-240 and VPa[u][0]>560: L=2
                if n=='Zapadnaya Dvina' and VPa[u][0]<-250: L=2
                riv[k]=max(riv.get(k,0),L);u=w
R_out=[]
for k,l in riv.items():
    i,d=E[k];j=dict(nb(i))[d]
    if j<0 or ter[i] in(0,9) or ter[j] in(0,9): continue
    R_out.append([i,d,l])
# strait crossings (Kerch): allow movement across
# rails
rail={}
cost={1:1,2:1.15,3:1.35,4:1.8,5:3.2,6:1.7,7:.9,8:.9}
redge={(e[0],e[1]):e[2] for e in R_out}
def rc(i,d,j):
    a=redge.get((i,d),0) or redge.get((j,(d+3)%6),0);return a
def path(a,b):
    dist={a:0};prev={};pq=[(0,0,a)]
    while pq:
        f,g,u=heapq.heappop(pq)
        if u==b:break
        if g>dist[u]:continue
        for d,j in nb(u):
            if j<0 or ter[j] in(0,9):continue
            e=(min(u,j),max(u,j))
            w=cost[int(ter[j])]*(.55 if e in rail else 1)+.5*rc(u,d,j)
            ng=g+w
            if ng<dist.get(j,1e9): dist[j]=ng;prev[j]=u;heapq.heappush(pq,(ng+.55*math.hypot(cx[j]-cx[b],cy[j]-cy[b])/25,ng,j))
    if b not in prev and a!=b: print('norail',used.get(a),used.get(b));return
    u=b
    while u!=a: rail[(min(u,prev[u]),max(u,prev[u]))]=1;u=prev[u]
for l in RAIL.strip().split('\n'):
    s=[x for x in l.split() if x in ch or print('?',x)]
    for a,b in zip(s,s[1:]): path(ch[a],ch[b])
out=dict(cols=COLS,rows=ROWS,hx=HX,x0=X0,y1=Y1,wkm=WKM,hkm=HKM,ter=''.join(map(str,ter)),cty=''.join(code[k] for k in cty),
 lat=[round(float(v),1) for v in lat],riv=R_out,rail=[list(map(int,k)) for k in rail],cities=cs)
json.dump(out,open('map.json','w'),ensure_ascii=False,separators=(',',':'))
print('ter',np.bincount(ter),'riv',len(R_out),'rail',len(rail),'cities',len(cs))
if len(sys.argv)<2: sys.exit()
# --- PAINT
rng=np.random.default_rng(7)
def noise(s):
    a=sm(rng.random((H//s+2,W//s+2)),1);a=(a-a.min())/(a.max()-a.min());a=nd.zoom(a,(H/a.shape[0],W/a.shape[1]),order=1)
    z=np.zeros((H,W),'f4');hh,ww=min(H,a.shape[0]),min(W,a.shape[1]);z[:hh,:ww]=a[:hh,:ww];return z-.5
e=np.where(water&~km,0,np.maximum(dem,-28));e=sm(e,1.0)
gy,gx=np.gradient(e,RES*1000);ex=7.0
nz=1/np.sqrt((gx*ex)**2+(gy*ex)**2+1);sh=(-(gx*ex)*-.55+-(gy*ex)*-.6+.58)/1  
sh=((gx*ex*-.55*-1)*0+(-gx*ex*-.55)+(-gy*ex*-.55)+.63)*nz
sh=np.clip(sh/.63,.35,1.5)
n1=noise(3);n2=noise(24);n3=noise(120)
def mix(base,col,a):
    a=np.clip(a,0,1)[...,None];return base*(1-a)+np.array(col,'f4')*a
def paint(kind):
    el=np.maximum(dem,0)
    if kind=='s':
        b=np.ones((H,W,3),'f4')*np.array([190,184,138],'f4')
        b=mix(b,(209,196,146),crop*.95);b=mix(b,(176,172,122),np.clip(n2*1.3,0,1)*.5)
        b=mix(b,(214,193,140),np.clip((el-0)/300,0,1)*0+np.clip(-n3*1.2,0,1)*.35)
        b=mix(b,(118,134,88),tree*.86);b=mix(b,(92,112,74),np.clip(tree-.55,0,1)*1.3)
        b=mix(b,(136,152,122),wet*.8)
        b=mix(b,(168,146,108),np.clip((el-450)/1100,0,.75));b=mix(b,(222,216,204),np.clip((el-2000)/900,0,.9))
        w1,w2=(122,152,158),(88,120,132);lake=(116,148,156)
    else:
        b=np.ones((H,W,3),'f4')*np.array([221,223,220],'f4')
        b=mix(b,(232,232,226),crop*.8);b=mix(b,(206,210,210),np.clip(n2*1.3,0,1)*.6)
        b=mix(b,(136,148,142),tree*.78);b=mix(b,(112,126,122),np.clip(tree-.55,0,1)*1.2)
        b=mix(b,(200,210,214),wet*.7);b=mix(b,(190,184,176),np.clip((el-450)/1100,0,.5));b=mix(b,(244,246,248),np.clip((el-1700)/900,0,.9))
        w1,w2=(142,162,170),(96,122,136);lake=(196,210,218)
    s=sh if kind=='s' else .25+.75*sh
    b*=s[...,None];b*=(1+.10*n1+.05*n3)[...,None]
    dw=nd.distance_transform_edt(water)*RES
    t=np.clip(dw/60,0,1)[...,None];wc=np.array(w1,'f4')*(1-t)+np.array(w2,'f4')*t
    wc*=(1+.04*n2)[...,None]
    for k in (3,8,15):   # engraved coast lines
        wc*=(1-.13*np.exp(-((dw-k)/.55)**2))[...,None]
    kk=km&lm
    wc[kk]=np.array(lake,'f4')*(1-.10*np.clip(dw[kk]/12,0,1))[...,None]
    a=np.clip(sm(water,.8),0,1)[...,None];b=b*(1-a)+wc*a
    ed=np.exp(-((nd.distance_transform_edt(~water)*RES-.4)/.7)**2)*(~water);b*=(1-.45*ed)[...,None]
    im=Image.fromarray(np.clip(b,0,255).astype('u1'))
    dr=ImageDraw.Draw(im,'RGBA')
    for n,gs in lines.items():
        if GR.get(n): continue
        for g in gs:
            pts=[((x/1000-X0)/RES,(Y1-y/1000)/RES) for x,y,*_ in g.coords]
            if g.length>30000: dr.line(pts,fill=(96,134,146,150) if kind=='s' else (150,172,184,150),width=2)
    return im
import os
os.makedirs('out',exist_ok=True)
TW,TH=6,5
for k in 'sw':
    im=paint(k)
    # pad so that tiles are equal
    tw=-(-W//TW);th=-(-H//TH);pad=Image.new('RGB',(tw*TW,th*TH),(88,120,132));pad.paste(im,(0,0))
    for y in range(TH):
        for x in range(TW): pad.crop((x*tw,y*th,(x+1)*tw,(y+1)*th)).save(f'out/{k}{x}_{y}.webp',quality=80,method=5)
    pad.resize((tw*TW//4,th*TH//4),Image.LANCZOS).save(f'out/{k}_low.webp',quality=82)
    im.resize((1300,1060)).save(f'prev_{k}.png');im.crop((2300,1500,3500,2300)).save(f'crop_{k}.png')
    print(k,tw,th)
