"""Scans the USGS has published only as whole files of one square kilometer each, for places its point service skips, such as Pueblo, Colorado.
A file is about 60 MB and the server is slow, so only the pieces around the house are read: the points are sorted into cells about 116 m wide, row by row from the northwest corner, and packed in pieces of 50,000."""
import io, json, math, os, re, struct, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, lazrs, requests
B='https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/'; CELL=1000/8.59; FT=3.28084
S=requests.Session(); I=None
def index():
    "file name of every tile: '13SEC3235' -> (project, part)"
    global I
    if I is None: I={k+n:(p,q) for p,Q in json.load(open(os.path.dirname(os.path.abspath(__file__))+'/tiles.json')).items() for q,T in Q.items() for k,v in T.items() for n in v.split()}
    return I
def utm(x,y,zone):
    "lon, lat to meters east and north"
    a,f=6378137.,1/298.257222101; n=f/(2-f); A=a/(1+n)*(1+n*n/4+n**4/64); al=(n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240); p,l=math.radians(y),math.radians(x-(zone*6-183)); e=2*math.sqrt(n)/(1+n)
    t=math.sinh(math.atanh(math.sin(p))-e*math.atanh(e*math.sin(p))); u=math.atan2(t,math.cos(l)); v=math.atanh(math.sin(l)/math.hypot(1,t))
    return 5e5+.9996*A*(v+sum(c*math.cos(2*(j+1)*u)*math.sinh(2*(j+1)*v) for j,c in enumerate(al))),.9996*A*(u+sum(c*math.sin(2*(j+1)*u)*math.cosh(2*(j+1)*v) for j,c in enumerate(al)))
def name(zone,E,N,lat):
    "the military grid name of the square kilometer with this corner"
    e,n=int(E//1000),int(N//1000); return f"{zone:02d}{'CDEFGHJKLMNPQRSTUVWX'[int((lat+80)//8)]}{('ABCDEFGH','JKLMNPQR','STUVWXYZ')[(zone-1)%3][e//100-1]}{'ABCDEFGHJKLMNPQRSTUV'[(n//100+(0 if zone%2 else 5))%20]}{e%100:02d}{n%100:02d}"
def near(x,y,rad=32):
    "the tiles within rad meters of a point"
    z=int((x+180)//6)+1; E,N=utm(x,y,z); out={}
    for de in(-rad,0,rad):
        for dn in(-rad,0,rad):
            k=name(z,E+de,N+dn,y)
            if k in index(): out[k]=1
    return z,E,N,list(out)
def areas(x,y): return sorted({index()[k][0] for k in near(x,y)[3]})
def get(url,a,b,end):
    for n in range(7): # the server turns away some requests when it is busy
        if time.time()>end: break
        r=S.get(url,headers={'Range':f'bytes={a}-{b}'},timeout=40)
        if r.status_code==206: return r
        if r.status_code!=429: r.raise_for_status(); break
        time.sleep(min(4,.5*2**n))
    raise IOError('the scan server is busy')
def read(key,E,N,rad,end):
    "points within rad meters of E,N in one tile: east, north, height, class, return, returns, brightness"
    p,q=index()[key]; url=f'{B}{p}/{q}/LAZ/USGS_LPC_{p}_{key}.laz'; d=get(url,0,8191,end).content; h,=struct.unpack('<H',d[94:96]); off,nv=struct.unpack('<2I',d[96:104]); rl,=struct.unpack('<H',d[105:107]); sc=np.frombuffer(d[131:179],'<f8'); x1,x0,y1,y0=struct.unpack('<4d',d[179:211]); P=h
    if d[104]&63<6: raise IOError('old file')
    for _ in range(nv):
        l,=struct.unpack('<H',d[P+20:P+22])
        if struct.unpack('<H',d[P+18:P+20])[0]==22204: vlr=d[P+54:P+54+l]
        P+=54+l
    tail,=struct.unpack('<q',d[off:off+8]); T=lazrs.read_chunk_table(io.BytesIO(struct.pack('<q',8)+get(url,tail,tail+200000,end).content),lazrs.LazVlr(vlr)); o=off+8+np.r_[0,np.cumsum([c[1] for c in T])]; n=len(T); wide=int(math.ceil((x1-x0)/CELL)); seen={}
    cell=lambda x,y:int((y1-y)//CELL)*wide+int(np.clip((x-x0)//CELL,0,wide-1)); last=cell(x1,y0)+1
    def at(k):
        if k not in seen: X,Y=struct.unpack('<2i',get(url,int(o[k]),int(o[k])+7,end).content); seen[k]=cell(X*sc[0]+sc[3],Y*sc[1]+sc[4])
        return seen[k]
    def first(c): # the first piece that starts in cell c or later
        lo,hi=0,n; g=int(n*c/last); step=max(3,n//40)
        while lo<hi:
            k=min(max(g,lo),hi-1)
            if at(k)>=c: hi=k; g=k-step
            else: lo=k+1; g=k+step
            step*=2
            if step>=hi-lo: g=(lo+hi)//2
        return lo
    want=sorted({cell(np.clip(E+a,x0,x1-.01),np.clip(N+b,y0+.01,y1)) for a in(-rad,rad) for b in(-rad,rad)}); runs=[]
    for c in want:
        if runs and c==runs[-1][1]+1: runs[-1][1]=c
        else: runs.append([c,c])
    parts=[]
    for a,b in runs:
        i,j=max(0,first(a)-1),first(b+1); m=(i+j+1)//2; parts+=[t for t in((i,m),(m,j)) if t[1]>t[0]]
    def load(t):
        i,j=t; raw=get(url,int(o[i]),int(o[j])-1,end).content; c=[T[k] for k in range(i,j)]; buf=np.zeros(sum(k[0] for k in c)*rl,np.uint8); lazrs.decompress_points_with_chunk_table(raw,vlr,buf,c); R=buf.reshape(-1,rl); X=np.frombuffer(R[:,:12].tobytes(),'<i4').reshape(-1,3)*sc[:3]+sc[3:]; k=(abs(X[:,0]-E)<rad)&(abs(X[:,1]-N)<rad); r=R[k]; return np.c_[X[k],r[:,16],r[:,14]&15,r[:,14]>>4,r[:,12]+256.*r[:,13]]
    with ThreadPoolExecutor(2) as W: return np.vstack(list(W.map(load,parts)))
def points(project,x,y,rad=32,wait=75):
    "the same table lidar.points gives: feet east and north of the point, height, class, return, returns, brightness"
    end=time.time()+wait; z,E,N,K=near(x,y,rad); A=np.vstack([read(k,E,N,rad,end) for k in K if index()[k][0]==project]); d=1e-4; a,b=utm(x+d,y,z),utm(x,y+d,z); J=np.array([[a[0]-E,b[0]-E],[a[1]-N,b[1]-N]])/d; r=math.radians(y); k=np.array([111412.84*math.cos(r)-93.5*math.cos(3*r),111132.95-559.82*math.cos(2*r)]); A[:,:2]=(np.linalg.inv(J)@(A[:,:2]-[E,N]).T).T*k; A[:,:3]*=FT; return A
