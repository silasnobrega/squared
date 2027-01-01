# every laser point around a house, from the USGS 3DEP public bucket (Entwine tiles), in feet
import requests,json,io,re,math,os,numpy as np,laspy
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape,Point
class Again(requests.Session): # a dropped connection is worth two more tries
    def get(s,*a,**k):
        for n in range(3):
            try: return super().get(*a,**k)
            except requests.exceptions.RequestException:
                if n==2: raise
S=Again(); S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=40,max_retries=4))
B='https://usgs-lidar-public.s3.amazonaws.com/'; TO=lambda x,y:(x*111319.49079327358,6378137*math.log(math.tan(math.pi/4+math.radians(y)/2)))
def year(n): y=[int(x) for x in re.findall(r'(?:19|20)\d\d',n)]+[2000+int(x) for x in re.findall(r'_[A-Z]{1,2}(\d\d)(?:_|$)',n)]; return max(y) if y else 0
AREAS=None
def areas(x,y):
    "Every scan that covers the point, newest first."
    global AREAS
    if AREAS is None: AREAS=[(n,b,g) for n,b,g in json.load(open(os.path.dirname(os.path.abspath(__file__))+'/scans.json'))]
    p=Point(x,y); return sorted([n for n,b,g in AREAS if b[0]<=x<=b[2] and b[1]<=y<=b[3] and shape(g).buffer(0).contains(p)],key=year,reverse=True)
def points(name,x,y,rad):
    E=S.get(B+name+'/ept.json',timeout=60).json(); X,Y=TO(x,y); k=1/np.cos(np.radians(y)); R=rad*k; lo=np.array(E['bounds'][:3]);size=E['bounds'][3]-lo[0]
    def hits(key):
        d,i,j,_=key; s=size/2**d; return lo[0]+i*s<=X+R and lo[0]+(i+1)*s>=X-R and lo[1]+j*s<=Y+R and lo[1]+(j+1)*s>=Y-R
    todo=['0-0-0-0']; keys=[]
    while todo:
        H=S.get(f'{B}{name}/ept-hierarchy/{todo.pop()}.json',timeout=60).json()
        for a,n in H.items():
            q=tuple(map(int,a.split('-')))
            if hits(q):
                if n==-1: todo.append(a)
                elif n>0: keys.append(a)
    def one(a):
        L=laspy.read(io.BytesIO(S.get(f'{B}{name}/ept-data/{a}.laz',timeout=90).content)); px,py=np.asarray(L.x),np.asarray(L.y); m=(abs(px-X)<R)&(abs(py-Y)<R)
        return np.c_[(px[m]-X)/k,(py[m]-Y)/k,np.asarray(L.z)[m],np.asarray(L.classification)[m],np.asarray(L.return_number)[m],np.asarray(L.number_of_returns)[m],np.asarray(L.intensity)[m]]
    with ThreadPoolExecutor(16) as P: A=np.vstack(list(P.map(one,keys)))
    A[:,:3]*=3.28084; return A
