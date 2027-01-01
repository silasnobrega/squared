# one address in, one measured house out. python3 measure.py "123 Main St, Springfield, IL 62701" > house.json
import json,sys,os,time,math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import geo,lidar,tiles,fit,solve,emit,ov,idx
from shapely.geometry import Point
HERE=os.path.dirname(os.path.abspath(__file__))+'/'; TMP='/tmp/house-index.json'
def target(p,B):
    "The building an address point belongs to, and whether that is clear. A point in the yard between two houses could mean either."
    L=[]
    for b in B:
        g=fit.local(b['geometry'],*p); d=g.distance(Point(0,0))
        if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
        if g.area>350 and d<130: L.append((d-min(g.area,2500)*.012,d,g))
    if not L: return None,False
    L.sort(key=lambda t:t[0]); _,d,g=L[0]; return g,d<=3 or not any(e<d*1.35+12 and h.area>.5*g.area for _,e,h in L[1:])
def others(p,B,g):
    "The other buildings near the house: (feet from the house, feet from the nearest other house, outline)"
    L=[h for b in B for q in [fit.local(b['geometry'],*p)] for h in getattr(q,'geoms',[q]) if h.symmetric_difference(g).area>10 and h.intersection(g).area<.5*h.area]
    return [(h.distance(g),min((h.distance(o) for o in L if o is not h and o.area>=700),default=999),h) for h in L]
def high(A,h):
    "how far above the ground around it the scan shows something, over an outline: (middle height, share near the ground)"
    from shapely import contains_xy
    a=A[(A[:,3]!=7)&(A[:,3]!=18)]; c=a[contains_xy(h.buffer(-1),a[:,0],a[:,1])]; r=a[(a[:,3]==2)&contains_xy(h.buffer(9),a[:,0],a[:,1])]
    if len(c)<25 or len(r)<6: return 0,1
    z=c[:,2]-np.median(r[:,2]); return float(np.median(z)),float((z<4).mean())
def garage(p,B,g,A):
    """Some attached garages are mapped as buildings of their own, and their roof would be left out. One is taken in when it stands against this house and no other, is smaller and lower, and the scan shows no ground between the two."""
    from shapely import contains_xy
    for d,o,h in others(p,B,g):
        if d<4.5 and o>20 and 180<h.area<min(1100,.6*g.area):
            k=d/2+.6; gap=h.buffer(d+1.5).intersection(g.buffer(d+1.5)); m=contains_xy(h.buffer(k).intersection(g.buffer(k)),A[:,0],A[:,1]); t,low=high(A,h)
            if gap.area/(d+3)>10 and low<.3 and 6.5<t<high(A,g)[0]-2 and m.sum()>8 and (A[m,3]==2).mean()<.3:
                u=g.union(h).buffer(k,join_style=2).buffer(-k,join_style=2)
                if u.geom_type=='Polygon' and u.area<=4600: return u.simplify(.3)
    return g
def sheds(p,B,g,A):
    "Separate buildings on the lot the size of a garage, as the scan shows them. Ones that could as well be a neighbor's are left out."
    L=[]
    for d,o,h in others(p,B,g):
        if 2<d<60 and d*1.8<o and 200<h.area<1100 and h.area<.7*g.area:
            t,low=high(A,h)
            if 7<t<18 and low<.3: L.append((d,h))
    return [h for _,h in sorted(L,key=lambda t:t[0])[:2]]
def reach(g): return max(map(abs,g.bounds)) # how far from the address point its building goes, in feet
def street(p,R,addr):
    q=geo.parse(addr); L=[(fit.local(r['line'],*p),r) for r in R if r['cls'] not in('footway','path','steps','cycleway','service','track','motorway')]; L=[(g.distance(Point(0,0)),g,r) for g,r in L]
    m=[t for t in L if q and t[2]['name'] and (q['street']+' ').startswith(t[2]['name']+' ') and t[0]<400]; L=m or L
    return min(L,key=lambda t:t[0])[1] if L else None
def roof(A,g,joined=False):
    """Fit the roof to four fifths of its scan points, then see whether it predicts the fifth it never saw. A roof that fails gets one more try from another angle.
    Gives the better roof and its test, where test['pass'] says if it can be shown as the real one."""
    best=None
    for square in(False,True):
        try: F=fit.fit(A,g,square)
        except Exception: F=None
        if not F: continue
        held=np.random.default_rng(1).random(len(F['x']))<.2; solve.solve(F,g,~held); q=solve.check(F,held)
        if joined and .78<=q['cover']<.86 and q['hit']>=.9 and q['loose']<=.08 and q['over']<=.25 and q['off']<=.12 and q['bare']<=.16 and q['hid']<=.28 and q['patch']<=70 and q['n']>=12: q['pass']=True # two outlines put together are looser than one; the scan itself still has to agree
        if best is None or (q['pass'],q['hit'])>(best[1]['pass'],best[1]['hit']): best=F,q
        if q['pass'] or g.area>4600: break # big buildings get no price, so no second try
    return best or (None,{'pass':False})
def sane(F):
    "Heights and pitches a house can have, looking along the roof's own edge."
    U=emit.unary_union([b.poly() for b in F['blocks']]).buffer(-.4); R=max(emit.polys(U),key=lambda g:g.area).exterior; P=np.array([R.interpolate(t,True).coords[0] for t in np.linspace(0,1,80)]); z=fit.top(F['blocks'],P[:,0],P[:,1])[0]
    return bool(6<np.median(z)<60 and (z<3).mean()<.15 and max(math.hypot(p[0],p[1]) for b in F['blocks'][:1] for p in b.P)<2.2)
def shape(addr,p,B,R,name,A,more=None):
    """more: an older scan of the same spot, as (name, points), or a function that gives one or None. It confirms the roof, or stands in for a newer scan that is too thin."""
    g,clear=target(p,B)
    if g is None: return dict(err='No building is mapped at that address.')
    g1=g
    try: g=garage(p,B,g,A) if A is not None and g.area<=4600 else g
    except Exception as e: print('garage',repr(e),file=sys.stderr)
    F,test=roof(A,g,g is not g1) if A is not None and len(A)>500 else (None,{'pass':False}); why='' if A is not None else 'scan'
    if g.area<=4600:
        old=more() if callable(more) else more
        if old and F and test['pass']:
            v=solve.again(F,old[1])
            if v is not None:
                test.update(again=round(v,2),against=lidar.year(old[0]))
                if v<.55 and lidar.year(old[0])>=2013: test['pass']=False; why='scans' # the two flights show different roofs
        elif old and not test['pass'] and lidar.year(old[0])>=2012:
            F2,t2=roof(old[1],g,g is not g1)
            if t2['pass']: F,test,name,A=F2,t2,*old
    if F and test['pass'] and not sane(F): test['pass']=False
    if A is not None and reach(g)>min(-A[:,0].min(),A[:,0].max(),-A[:,1].min(),A[:,1].max())+1: test['pass']=False; why='scan' # part of the house is outside what was read
    if not clear: test['pass']=False; why='which'
    good=test['pass']
    spec=emit.build(F,g,street(p,R() if callable(R) else R,addr),dict(rough=not F,A=A,sheds=lambda:sheds(p,B,g,A),turn=int(os.environ.get('TURN',0)))); area=sum(f['area'] for f in spec['real']['facets']); hid=sum(tri(f['pts']) for f in spec['real']['facets'])/area-1
    points=spec.pop('scan',None); test['leaks']=spec.pop('leaks')
    if test['leaks']>.01: good=test['pass']=False
    if not good: test['why']=why or 'fit'
    return dict(spec=spec,points=points,how='measured' if good else 'rough',test=test,year=lidar.year(name) if name else 0,sq=round(area/100,1),range=span(area/100,F['dens'],hid) if good else None,scan=name,many=int(g.area>4600))
def span(sq,dens,hid):
    """The sizes this roof could really be, in squares. Set by comparing with professional roof reports on 13 buildings: on a dense scan we were within 5% every time, on a middling one within 9% and on a thin one within 12%.
    hid: roof hidden under a higher eave, which some reports count."""
    e=max(.05 if dens>=.8 else .09 if dens>=.15 else .12,hid); return [round(sq*(1-e),1),round(sq*(1+e),1)]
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
    t0=time.time(); ms={}; I=index(); ms['index']=round(1000*(time.time()-t0))
    def timed(k,f,*a):
        try: return f(*a)
        finally: ms[k]=round(1000*(time.time()-t0)) # when each part was done
    names=lidar.areas(*p)[:5]
    def scan(n):
        try: A=lidar.points(n,*p,50)
        except Exception: return None
        return (n,A) if len(A)>3000 else None
    P=ThreadPoolExecutor(5)
    try:
        b,r=P.submit(timed,'buildings',geo.buildings,I,*p),P.submit(timed,'roads',geo.roads,I,*p); S=[P.submit(timed,f'scan{i}',scan,n) for i,n in enumerate(names[:2])]; k=0; first=None; busy=False
        while k<len(names) and not first: # newest scan that really has the house in it
            if k>=len(S): S.append(P.submit(scan,names[k]))
            first=S[k].result(); k+=1
        if k<len(names) and k>=len(S): S.append(P.submit(scan,names[k]))
        g,_=target(p,b.result()); far=reach(g) if g is not None else 0 # some address points sit well away from their house
        if first and far>160:
            try: first=(first[0],lidar.points(first[0],*p,far/3.28+4))
            except Exception: pass
        if not first and g is None: return dict(err='No building is mapped at that address.')
        if not first: # nothing from the fast service: the USGS may still have it as whole files
            for n in tiles.areas(*p):
                try: A=tiles.points(n,*p,min(58,max(32,far/3.28+4)))
                except Exception as e: print('tiles',n,repr(e),file=sys.stderr); busy=True; continue
                if len(A)>3000: first=(n,A); break
        if not first and busy: return dict(err='The laser scan for this area comes from a slow public server that is busy right now. Please try again in a minute.')
        def more(): # the next one confirms it, if it is here by the time the roof is done
            try: return S[k].result(timeout=2.5) if k<len(S) else None
            except Exception: return None
        ms['ready']=round(1000*(time.time()-t0)); o=shape(addr,p,b.result(),r.result,*(first or ('',None)),more); ms['done']=round(1000*(time.time()-t0)); o['ms']=ms; return o
    finally: P.shutdown(wait=False,cancel_futures=True)
if __name__=='__main__':
    a=' '.join(sys.argv[1:]); p,e=find(a); print(json.dumps(house(a,p) if p else dict(err=e),separators=(',',':')))
