# one address in, one measured house out. python3 measure.py "123 Main St, Springfield, IL 62701" > house.json
import json,sys,os,time,math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import geo,lidar,fit,solve,emit,ov,idx
from shapely.geometry import Point
HERE=os.path.dirname(os.path.abspath(__file__))+'/'; TMP='/tmp/house-index.json'
def target(p,B):
    L=[]
    for b in B:
        g=fit.local(b['geometry'],*p); d=g.distance(Point(0,0))
        if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
        if g.area>350 and d<130: L.append((d-min(g.area,2500)*.012,g))
    return min(L,key=lambda t:t[0])[1] if L else None
def street(p,R,addr):
    q=geo.parse(addr); L=[(fit.local(r['line'],*p),r) for r in R if r['cls'] not in('footway','path','steps','cycleway','service','track','motorway')]; L=[(g.distance(Point(0,0)),g,r) for g,r in L]
    m=[t for t in L if q and t[2]['name'] and (q['street']+' ').startswith(t[2]['name']+' ') and t[0]<400]; L=m or L
    return min(L,key=lambda t:t[0])[1] if L else None
def roof(A,g):
    """Fit the roof to four fifths of its scan points, then see whether it predicts the fifth it never saw. A roof that fails gets one more try from another angle.
    Gives the better roof and its test, where test['pass'] says if it can be shown as the real one."""
    best=None
    for square in(False,True):
        try: F=fit.fit(A,g,square)
        except Exception: F=None
        if not F: continue
        held=np.random.default_rng(1).random(len(F['x']))<.2; solve.solve(F,g,~held); q=solve.check(F,held)
        if best is None or (q['pass'],q['hit'])>(best[1]['pass'],best[1]['hit']): best=F,q
        if q['pass'] or g.area>4600: break # big buildings get no price, so no second try
    return best or (None,{'pass':False})
def shape(addr,p,B,R,name,A):
    g=target(p,B)
    if g is None: return dict(err='No building is mapped at that address.')
    F,test=roof(A,g) if A is not None and len(A)>500 else (None,{'pass':False}); good=test['pass']
    spec=emit.build(F,g,street(p,R,addr),dict(rough=not F,A=A,turn=int(os.environ.get('TURN',0)))); area=sum(tri(f['pts']) for f in spec['real']['facets'])
    points=spec.pop('scan',None)
    return dict(spec=spec,points=points,how='measured' if good else 'rough',test=test,year=lidar.year(name) if name else 0,sq=round(area/100,1),scan=name,many=int(g.area>4600))
def tri(P):
    v=[0,0,0]
    for a,b in zip(P,P[1:]+P[:1]): v=[v[0]+a[1]*b[2]-a[2]*b[1],v[1]+a[2]*b[0]-a[0]*b[2],v[2]+a[0]*b[1]-a[1]*b[0]]
    return math.hypot(*v)/2
I=None
def index():
    """The maps this reads come out monthly, and each is deleted after about two months. When ours is gone, index the newest one and keep it for as long as this machine lives."""
    global I
    if I is None:
        for f in (HERE+'index.json',TMP):
            try: J=json.load(open(f))
            except Exception: continue
            if f==TMP or J['release'] in ov.releases(): I=J; break
        else:
            I=idx.all_()
            try: json.dump(I,open(TMP,'w'))
            except OSError: pass
    return I
def find(addr): return geo.find(index(),addr)
def house(addr,p):
    I=index()
    def scan():
        for n in lidar.areas(*p)[:4]:
            try: A=lidar.points(n,*p,50)
            except Exception: continue
            if len(A)>3000: return n,A
        return '',None
    with ThreadPoolExecutor(3) as P: b,r,s=P.submit(geo.buildings,I,*p),P.submit(geo.roads,I,*p),P.submit(scan); B,R,(name,A)=b.result(),r.result(),s.result()
    return shape(addr,p,B,R,name,A)
if __name__=='__main__':
    a=' '.join(sys.argv[1:]); p,e=find(a); print(json.dumps(house(a,p) if p else dict(err=e),separators=(',',':')))
