import rasterio,numpy as np,os,sys,urllib.request,io
from rasterio.transform import from_origin
from rasterio.warp import reproject,Resampling
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from grid import *
W=int(WKM/RES);H=int(HKM/RES);print(W,H)
T=from_origin(X0*1000,Y1*1000,RES*1000,RES*1000)
os.environ['GDAL_DISABLE_READDIR_ON_OPEN']='EMPTY_DIR'; os.environ['AWS_NO_SIGN_REQUEST']='YES'
# DEM z7
z=7;n=2**z
def tx(lon):return int((lon+180)/360*n)
def ty(lat):r=math.radians(lat);return int((1-math.asinh(math.tan(r))/math.pi)/2*n)
x0,x1,y0,y1=tx(8),tx(56),ty(64.5),ty(39.5)
def get(a):
    x,y=a;u=f"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
    for i in range(4):
        try:return a,np.array(Image.open(io.BytesIO(urllib.request.urlopen(u,timeout=30).read())).convert('RGB')).astype('f4')
        except Exception as e:err=e
    raise err
mos=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),'f4')
with ThreadPoolExecutor(16) as p:
    for (x,y),a in p.map(get,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]):
        mos[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
C=20037508.342789244;rs=2*C/n/256
dem=np.zeros((H,W),'f4')
reproject(mos,dem,src_transform=from_origin(-C+x0*256*rs,C-y0*256*rs,rs,rs),src_crs='EPSG:3857',dst_transform=T,dst_crs=CRS,resampling=Resampling.bilinear)
np.save('dem.npy',dem.astype('f4'));print('dem',dem.min(),dem.max())
def lc(a):
    la,lo=a;u=f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02d}E{lo:03d}_Map.tif"
    for i in range(3):
        try:
            with rasterio.open(u) as d:
                s=36000//32
                return a,d.read(1,out_shape=(s,s),resampling=Resampling.nearest),None
        except Exception as e:err=str(e)
    return a,None,err
cov=np.zeros((H,W),'u1')
with ThreadPoolExecutor(12) as p:
    for (la,lo),d,e in p.map(lc,[(la,lo) for la in range(39,64,3) for lo in range(9,55,3)]):
        if d is None: print('miss',la,lo,e[:60]);continue
        t=np.zeros((H,W),'u1');s=d.shape[0]
        reproject(d,t,src_transform=from_origin(lo,la+3,3/s,3/s),src_crs='EPSG:4326',dst_transform=T,dst_crs=CRS,resampling=Resampling.nearest,src_nodata=0,dst_nodata=0)
        cov=np.where(t>0,t,cov)
np.save('cov.npy',cov);print(np.unique(cov,return_counts=True))
