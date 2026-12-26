# shared grid: LCC, km units -> hexes
import math
CRS="+proj=lcc +lat_0=52 +lon_0=32 +lat_1=46 +lat_2=58 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs"
HX=25.0; RS=HX*math.sqrt(3)/2; R=HX/math.sqrt(3)
COLS=104; ROWS=98
X0=-1300.0   # km left edge
Y1=1075.0    # km top edge
WKM=COLS*HX+HX/2; HKM=(ROWS-1)*RS+2*R
RES=0.5
