# fitted blocks -> the measured-house spec that roof.js / house3d.js draw. x left to right from the street, y back from it, feet.
import math,sys,numpy as np,fit,yard
from fit import Block,half,top
from shapely.geometry import Point,LineString,Polygon,box
from shapely.ops import unary_union,nearest_points
from shapely.affinity import translate
from shapely import contains_xy
IN=1.1; r1=lambda v:round(float(v),1); r2=lambda v:round(float(v),2)
def turn(b,k): # quarter turns
    for _ in range(k): b=Block([(-p[1],p[0],p[2]) for p in b.P],[-b.r[3],b.r[0],-b.r[1],b.r[2]],b.a)
    return b
def polys(g): return [] if g.is_empty else [g] if g.geom_type=='Polygon' else [q for q in getattr(g,'geoms',[]) for q in polys(q)]
def rough(F,poly):
    """Points too few or too tangled: one hip roof over the outline, at the height and pitch the points do show."""
    P=F['outline'] if F else poly; c=P.centroid; w=P.bounds; W,H=w[2]-w[0],w[3]-w[1]; k=math.sqrt(P.area/max(1,W*H)); W*=k; H*=k; s=.5; e=10
    if F:
        m=contains_xy(P.buffer(-2),F['x'],F['y'])&F['flat']
        if m.sum()>20: z=F['z'][m]; e=float(np.clip(np.percentile(z,8)-1,8.5,24)); s=float(np.clip((np.percentile(z,97)-e)/(min(W,H)/2),.25,.9))
    x0,x1,y0,y1=c.x-W/2-1,c.x+W/2+1,c.y-H/2-1,c.y+H/2+1
    return [Block([(s,0,e-s*x0),(-s,0,e+s*x1),(0,s,e-s*y0),(0,-s,e+s*y1)],[x0,y0,x1,y1])]
def thin(g): return g.area<4 or g.buffer(-.3).is_empty
def facets(bl):
    """Cut the roof into its flat faces. Every line where two slopes cross or a roof ends is drawn first and the pieces between the lines are kept, so neighbors share the same edge and nothing falls between them."""
    import shapely
    from shapely.ops import polygonize
    lines=[]; R=[b.poly() for b in bl]; S=[(i,j,p) for i,b in enumerate(bl) for j,p in enumerate(b.P)]
    for g in R: lines.append(g.exterior)
    for n,(i,_,p) in enumerate(S):
        for k,_,q in S[:n]:
            d=p-q; m=math.hypot(d[0],d[1])
            if m<1e-4: continue
            X=R[i] if i==k else R[i].intersection(R[k])
            if X.is_empty or X.area<.01: continue
            x,y=-d[2]*d[0]/m/m,-d[2]*d[1]/m/m; c=LineString([(x-d[1]/m*900,y+d[0]/m*900),(x+d[1]/m*900,y-d[0]/m*900)]).intersection(X)
            if c.length>.05: lines.append(c)
    P=[g for g in polygonize(shapely.unary_union(np.array(lines,object),grid_size=.01)) if g.area>1e-3]
    def owner(g): # whichever surface is on top there
        c=g.representative_point(); best=None
        for i,b in enumerate(bl):
            if b.inside(c.x,c.y,1e-6):
                h=[p[0]*c.x+p[1]*c.y+p[2] for p in b.P]; j=int(np.argmin(h))
                if best is None or h[j]>best[0]+1e-6: best=(h[j],i,j)
        return best and best[1:]
    G={}
    for g in P:
        o=owner(g)
        if o: G.setdefault(o,[]).append(g)
    L=[[o,q] for o,gs in G.items() for q in polys(unary_union(gs))]
    for _ in range(200): # a sliver goes to the face it shares most of its edge with
        small=[t for t in L if thin(t[1])]
        if not small or len(L)<2: break
        t=min(small,key=lambda t:t[1].area); u=[u for u in L if u is not t]; l,n=max((t[1].boundary.intersection(v[1].boundary).length,n) for n,v in enumerate(u)); L=u
        if l>.2:
            m=unary_union([u[n][1],t[1]])
            if m.geom_type=='Polygon': u[n][1]=m
            else: u[n][1]=max(polys(m),key=lambda q:q.area)
    out=[]; inner=[box(*(inset(b.r))) if not b.a else rotated(b) for b in bl]
    for (i,j),g in L:
        p=bl[i].P[j]; under=[]; cell=R[i]
        for q in bl[i].P:
            if q is not p: cell=cell.intersection(half(p,q))
        for k,o in enumerate(bl): # where a higher roof hangs over this one, this one carries on underneath to its wall
            if k==i: continue
            e=R[k].difference(inner[k]).intersection(cell)
            for q in o.P:
                if e.is_empty: break
                e=e.intersection(half(p+np.array([0,0,.4]),q))
            under+=[v for v in polys(e) if v.area>.05 and v.boundary.intersection(g.buffer(.02)).length>.3]
        full=g
        if under:
            m=unary_union([g,*[v.buffer(.015,join_style=2) for v in under]]); m=max(polys(m),key=lambda q:q.area); full=m if m.area>=g.area else g
        todo=[(g.simplify(.015),full.simplify(.03))]
        while todo: # no holes: cut through them
            g,full=todo.pop(); h=g.interiors or full.interiors
            if h:
                c=Polygon(h[0]).centroid; B=full.bounds
                for w in(box(B[0]-1,B[1]-1,c.x,B[3]+1),box(c.x,B[1]-1,B[2]+1,B[3]+1)):
                    F2=polys(full.intersection(w))
                    Q=[q for q in polys(g.intersection(w)) if q.area>.3]; had=set()
                    for q in sorted(Q,key=lambda q:-q.area):
                        f=[n for n,v in enumerate(F2) if v.intersection(q).area>.5*q.area]
                        if f and f[0] not in had: # two pieces can share one underside: the bigger takes it, less the other piece, so no roof is counted twice
                            had.add(f[0]); o=[v for v in Q if v is not q and v.intersection(F2[f[0]]).area>.5*v.area]; m=F2[f[0]]
                            if o: m=max(polys(m.difference(unary_union(o))),key=lambda v:v.intersection(q).area,default=q)
                            todo.append((q,m if m.intersection(q).area>.98*q.area else q))
                        else: todo.append((q,q))
            else: out.append(dict(b=i,p=p,g=g,full=full))
    return out
def inset(r):
    "Walls stand in from the roof's edge."
    a,b=min(IN,(r[2]-r[0])/4),min(IN,(r[3]-r[1])/4); return [r[0]+a,r[1]+b,r[2]-a,r[3]-b]
def rotated(b): return Block(b.P,inset(b.r),b.a).poly()
def leaks(q):
    """Look at the finished house from all round and count the sight lines that reach the inside of a wall or the underside of a ceiling. A closed house has none."""
    T=[(np.array(f['pts'])+[0,0,q['wall']],None,1) for f in q['facets']]+[(np.array([[x,y,z+.49*(w['k']=='wall' and z>1.11)] for x,y,z in w['pts']],float),np.array(w['n'],float),0) for w in q['walls']]; P=np.vstack([t[0] for t in T]); c=(P.min(0)+P.max(0))/2; R=np.linalg.norm(P.max(0)-P.min(0))/2; rng=np.random.default_rng(2); O=[];D=[]
    for el in(12,32,58):
        for az in range(15,375,30):
            a,e=math.radians(az),math.radians(el); d=-np.array([math.cos(e)*math.cos(a),math.cos(e)*math.sin(a),math.sin(e)]); u=np.array([-math.sin(a),math.cos(a),0]); v=np.cross(d,u); k=rng.uniform(-R,R,(70,2)); O.append(c-d*R*4+k[:,:1]*u+k[:,1:]*v); D.append(np.tile(d,(70,1)))
    O,D=np.vstack(O),np.vstack(D); best=np.full(len(O),1e9); bad=np.zeros(len(O),bool); walls=[np.array(w['pts'])[:,:2] for w in q['walls']]
    for p,n,roof in T:
        m=np.zeros(3)
        for i in range(len(p)): m+=np.cross(p[i]-p[0],p[(i+1)%len(p)]-p[0])
        l=np.linalg.norm(m)
        if l<1e-6: continue
        m/=l
        if roof: m=m if m[2]>0 else -m
        elif m@n<0: m=-m
        dn=D@m; t=np.where(abs(dn)>1e-9,((p[0]-O)@m)/np.where(abs(dn)>1e-9,dn,1),1e9); X=O+D*t[:,None]; ax=[i for i in range(3) if i!=abs(m).argmax()]; x,y=X[:,ax[0]],X[:,ax[1]]; inn=np.zeros(len(O),bool); A=p[:,ax]
        for a,b in zip(A,np.roll(A,-1,0)):
            if a[1]!=b[1]: inn^=((a[1]>y)!=(b[1]>y))&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])
        k=inn&(t<best-1e-3); best[k]=t[k]; w=dn>1e-6
        if roof: w&=~hung(X,q)
        bad[k]=w[k]
    hit=(best<1e8)&((O+D*np.minimum(best,1e6)[:,None])[:,2]>.5); q['_bad']=[(O[i]+D[i]*best[i],D[i]) for i in np.where(bad&hit)[0]] if '_in' in q else None; return float(bad[hit].mean()) if hit.any() else 1.
def hung(X,q):
    "Out past the walls, where seeing the underside of an eave is right."
    w=q.get('_in'); return ~np.any([b.inside(X[:,0],X[:,1],-.05) for b in w],axis=0) if w else np.zeros(len(X),bool)
def build(F,poly,road,info):
    bl=F['blocks'] if F and not info['rough'] else rough(F,poly); th=F['th'] if F else 0; rot=F['rot'] if F else (lambda x,y,t=0:(x,y)); gz=F['ground'] if F else (lambda u,v:np.zeros(np.size(u)))
    U=unary_union([b.poly() for b in bl]); c=U.centroid; k=0
    if road is not None:
        q=nearest_points(road,Point(*rot(c.x,c.y,th)))[0]; dx,dy=rot(q.x,q.y); a=math.atan2(dy-c.y,dx-c.x); w=U.bounds; side2=[w[2]-w[0],w[3]-w[1]]; big=max(side2); k=max(range(4),key=lambda k:math.cos(a+k*math.pi/2+math.pi/2)+.4*side2[k%2]/big); dist=math.hypot(dx-c.x,dy-c.y)
    else: dist=60
    k=(k+info.get('turn',0))%4; bl=[turn(b,k) for b in bl]; x0=min(b.poly().bounds[0] for b in bl); y0=min(b.poly().bounds[1] for b in bl)
    for b in bl: b.P=[np.array([p[0],p[1],p[2]+p[0]*x0+p[1]*y0]) for p in b.P]; sx,sy=b.own(x0,y0); b.r=[b.r[0]-sx,b.r[1]-sy,b.r[2]-sx,b.r[3]-sy]
    def back(x,y): # drawing -> fitted frame
        x,y=np.asarray(x,float)+x0,np.asarray(y,float)+y0
        for _ in range(k): x,y=y,-x
        return x,y
    L=max(b.poly().bounds[2] for b in bl); W=max(b.poly().bounds[3] for b in bl); main=max([b for b in bl if not b.a] or bl,key=lambda b:b.area()*(1+.02*float(b.z(*b.at((b.r[0]+b.r[2])/2,(b.r[1]+b.r[3])/2)))))
    G=lambda x,y:gz(*back(x,y)); g0=float(np.mean(G(np.linspace(main.r[0]+2,main.r[2]-2,5),np.full(5,main.r[1]-1))))
    for b in bl: b.P=[np.array([p[0],p[1],p[2]-g0]) for p in b.P]
    gnd=lambda x,y:G(x,y)-g0
    low=lambda b:min(float(b.z(x,y)) for x,y in b.corners()); wall=round(low(main),2); fs=facets(bl)
    main_r=max(float(b.z(*b.at(x,y))) for b in bl for x in np.linspace(b.r[0],b.r[2],25) for y in np.linspace(b.r[1],b.r[3],25))
    z=lambda p,x,y:p[0]*x+p[1]*y+p[2]; side={(0,1):'front',(0,-1):'back',(1,0):'left',(-1,0):'right'}; out=[]; names={}
    for n,f in enumerate(fs):
        p=f['p']; s=math.hypot(p[0],p[1]); pd=p if not bl[f['b']].a or s<.05 else ((p[0],0) if abs(p[0])>abs(p[1]) else (0,p[1])); d=side.get((int(np.sign(pd[0])) if abs(pd[0])>.03 else 0,int(np.sign(pd[1])) if abs(pd[1])>.03 else 0),'flat'); b=bl[f['b']]; f['id']='s%d'%n; who='House' if b is main else 'Roof %d'%(f['b']+1)
        out.append(dict(id=f['id'],name=f'{who}, {d}',pts=[[r2(x),r2(y),r2(z(p,x,y)-wall)] for x,y in f['full'].exterior.coords[:-1]],group='main' if b is main else 'b%d'%f['b'],pitch=r1(s*12),area=r1(f['g'].area*math.sqrt(1+p[0]**2+p[1]**2)))) # area: what shows from above. pts also runs on under higher eaves, which roof reports leave out
    edges=[]
    for n,f in enumerate(fs):
        C=list(f['g'].exterior.coords); ccw=f['g'].exterior.is_ccw
        for (ax,ay),(bx,by) in zip(C,C[1:]):
            l=math.hypot(bx-ax,by-ay)
            if l<.8: continue
            nx,ny=(by-ay)/l,-(bx-ax)/l
            if not ccw: nx,ny=-nx,-ny
            run=[] # a side can border more than one thing, so look every foot
            m=max(1,int(l/1.0))
            for i in range(m):
                t=(i+.5)/m; x,y=ax+(bx-ax)*t,ay+(by-ay)*t; px,py=x+nx*.35,y+ny*.35; zz=z(f['p'],x,y); hit=None
                for q,o in enumerate(fs):
                    if q!=n and o['g'].distance(Point(px,py))<.12:
                        h=z(o['p'],px,py)
                        if hit is None or h>hit[1]: hit=(q,h)
                dz=abs(z(f['p'],bx,by)-z(f['p'],ax,ay))/l; level=dz<.06
                if hit is not None and 1<zz-hit[1]<3.5 and bl[f['b']].a!=bl[fs[hit[0]]['b']].a: k2=(None,None) # roofs at an angle brush past each other here
                elif hit is None or hit[1]<zz-1: k2=('eave' if level else 'rake',None)
                elif hit[1]>zz+1: k2=('step',None)
                else:
                    o=fs[hit[0]]; up=z(f['p'],px,py)>z(o['p'],px,py)+.005; k2=((('ridge' if level else 'hip') if up else 'valley'),hit[0]) 
                    if np.allclose(f['p'],o['p'],atol=.05): k2=(None,None)
                run.append(k2)
            i=0
            while i<m:
                j=i
                while j<m and run[j]==run[i]: j+=1
                t,o=run[i]
                if t and (o is None or o>n) and (j-i)*l/m>=1.2:
                    pt=lambda u:[r2(ax+(bx-ax)*u),r2(ay+(by-ay)*u),r2(z(f['p'],ax+(bx-ax)*u,ay+(by-ay)*u)-wall)]
                    edges.append(dict(type=t,a=pt(i/m),b=pt(j/m),facets=[f['id']]+([fs[o]['id']] if o is not None else [])))
                i=j
    # walls: each block's four sides, tucked in under its roof; doors and windows are guesses
    walls=[];boards=[];open_=[];paved=[];bushes=[]; nx=27; GX,GY,ST=-104+L/2,-104+W/2,8; gx,gy=np.meshgrid(GX+np.arange(nx)*ST,GY+np.arange(nx)*ST); gg=gnd(gx,gy).ravel(); gg=np.clip(gg,-25,40)
    FL=1.1; rects=[inset(b.r) for b in bl]; garage=[]
    for i,b in enumerate(bl):
        w,d=b.r[2]-b.r[0],b.r[3]-b.r[1]
        if b is not main and low(b)<13 and w>=12 and d>=17 and w*d<1100 and abs(b.poly().bounds[1]-main.r[1])<26 and not garage and b.poly().bounds[1]<W*.5: garage.append(i)
    try: drive,lot=drives(info.get('A'),bl,rects,road,rot,k,x0,y0,gnd)
    except Exception as e: print('drive',repr(e),file=sys.stderr); drive=None; lot=None # only a detail of the drawing
    if lot: # a low wing with lawn right up to it is no garage
        garage=[i for i in garage for b,q in[(bl[i],rects[i])] if not lot.plain(b.at((q[0]+q[2])/2,q[1]),(math.sin(b.a),-math.cos(b.a)),min(q[2]-q[0],20))]
    if drive: garage=[] # a drive shows where the garage really is; without one, a low wing at the front is the best guess
    doors=0
    for i,b in enumerate(bl):
        q=rects[i]
        if q[2]-q[0]<1 or q[3]-q[1]<1: continue
        for n,a,e in (((0,-1),(q[0],q[1]),(q[2],q[1])),((0,1),(q[0],q[3]),(q[2],q[3])),((-1,0),(q[0],q[1]),(q[0],q[3])),((1,0),(q[2],q[1]),(q[2],q[3]))):
            a,e=b.at(*a),b.at(*e); f0=n; n=(round(n[0]*math.cos(b.a)-n[1]*math.sin(b.a),4),round(n[1]*math.cos(b.a)+n[0]*math.sin(b.a),4)) if b.a else n; face=f0==(0,-1); l=math.hypot(e[0]-a[0],e[1]-a[1]); at=lambda t:(a[0]+(e[0]-a[0])*t/l,a[1]+(e[1]-a[1])*t/l); H=lambda t:max(FL+.02,float(b.z(*at(t)))-.5); cuts=[0,l]
            for p in b.P:
                for o in b.P:
                    A=p-o; u0=A[0]*a[0]+A[1]*a[1]+A[2]; u1=A[0]*e[0]+A[1]*e[1]+A[2]
                    if u0*u1<0: cuts.append(l*u0/(u0-u1))
            cuts=sorted({round(t,2) for t in cuts}); prof=[cuts[0]]+[t for t in cuts[1:-1] if abs(H(t)-(H(t-.3)+H(t+.3))/2)>.01]+[cuts[-1]]
            tt=np.linspace(0,l,9); gl=float(gnd([at(t)[0] for t in tt],[at(t)[1] for t in tt]).min()); nn=[n[0],n[1],0]; P3=lambda t,h:[r2(at(t)[0]),r2(at(t)[1]),r2(h)]
            walls.append(dict(n=nn,k='wall',pts=[P3(0,FL),P3(l,FL)]+[P3(t,H(t)) for t in reversed(prof)])); walls.append(dict(n=nn,k='found',pts=[P3(0,min(gl,0)-1.5),P3(l,min(gl,0)-1.5),P3(l,FL),P3(0,FL)]))
            def clear(t,w,z0,z1): # is this stretch of wall really outside, and in the open
                for u in np.linspace(t-w/2,t+w/2,3):
                    x,y=at(u); x+=n[0]*.6; y+=n[1]*.6
                    for j,o in enumerate(bl):
                        if j!=i and o.inside(x,y,.5-IN) and float(o.z(x,y))>z0-.3: return False
                        if j!=i and o.inside(x,y) and z0-.3<float(o.z(x,y))<z1+1: return False
                return min(H(t-w/2),H(t+w/2))>z1+.5
            gt=float(np.median(gnd([at(t)[0] for t in tt],[at(t)[1] for t in tt]))); inn=(lambda t,w:False); open1=lambda t,w,z0,z1,kind=None:open_.append(dict(n=list(n),at=[r2(at(t)[0]),r2(at(t)[1])],w=w,z0=r1(z0),z1=r1(z1),guess=1,**({'kind':kind} if kind else {})))
            if drive and drive[:2]==(i,f0):
                _,_,mid,wide=drive; m=2 if wide>=17 and l>=20 else 1; mid=min(max(mid,5.3*m+.3),l-5.3*m-.3); xy=at(mid); h0=max(float(gnd([xy[0]],[xy[1]])[0]),-9.5)
                for s in range(m): open1(mid+(s-(m-1)/2)*10.5,9.4,h0+.1,min(h0+7.5,H(mid)-.3),'garage')
                inn=lambda t,w:abs(t-mid)<5.25*m-.5+w/2+1.25
            if i in garage and face:
                m=max(1,int((l-1.5)//10.5)); m=min(m,3); h0=max(gt,-3)
                S=[l*(s+.5)/m for s in range(m)]
                if all(clear(s,8.6,h0+.2,h0+7.4) for s in S):
                    for s in S: open1(s,9.4,h0+.1,h0+7.5,'garage')
                    dr=min(dist*1.0,58); yy=a[1]
                    for s in range(0 if b.a else 5): ya,yb=yy-(s+1)*dr/5,yy-s*dr/5-.15; gm=float(gnd([a[0]+l/2],[(ya+yb)/2])[0]); paved.append([r1(a[0]+.5),r1(ya),r1(e[0]-.5),r1(yb),r2(gm+.25)])
                    continue
            fl=max(1,min(4,int((low(b)+2.2)//9))); nw=max(1,int(l//9)); base=FL
            for s in range(fl):
                for h in range(nw):
                    t=l*(h+.5)/nw; lo=base+s*9+2.6; hi=lo+4.5; roof=min(H(t-1.8),H(t+1.8))-.55
                    if s==0 and hi>roof: hi=roof; lo=max(base+1.6,hi-4.2)
                    if s==0 and face and b is main and not doors and h==nw//2 and not inn(t,4.2) and clear(t,3.6,base,min(base+7.6,roof)):
                        open1(t,4.2,base+.1,min(base+7.7,roof),'door'); doors=1; X=at(t); boards.append([r1(X[0]-3),r1(X[0]+3),r1(X[1]-4),r1(X[1]),-.8,1,'pave',1]); yy=X[1]-4
                        for s2 in range(3): gm=float(gnd([X[0]],[yy-5-s2*10])[0]); paved.append([r1(X[0]-2),r1(yy-(s2+1)*min(10,dist/5)),r1(X[0]+2),r1(yy-s2*min(10,dist/5)-.15),r2(gm+.2)])
                        continue
                    if lo-gt<1.2 or hi-lo<2.4: continue
                    if clear(t,3.4,lo,hi): open1(t,3.6,lo,hi)
            if face and i not in garage:
                for t in np.arange(2.5,l-1.5,3.6):
                    x,y=at(t)
                    if clear(t,2,0,2) : bushes.append([r1(x+n[0]*2.2+.3*math.sin(t*9)),r1(y+n[1]*2.2),r1(1.3+.35*math.sin(t*5))])
    if not doors: # a wing or the garage covers the middle of the front
        at,n=entry(bl,rects,main,open_)
        while n[1]>-.7 and sum(o.get('kind')=='garage' for o in open_)>1: open_.remove([o for o in open_ if o.get('kind')=='garage'][-1]); at,n=entry(bl,rects,main,open_) # garage doors right across the front: one gives way
        x,y,top=at; open_.append(dict(n=list(n),at=[r2(x),r2(y)],w=4.2,z0=r1(FL+.1),z1=r1(min(FL+7.7,top)),guess=1,kind='door')); boards.append([r1(x-3),r1(x+3),r1(y-4),r1(y),-.8,1,'pave',1]); bushes=[q for q in bushes if abs(q[0]-x)>3.6 or abs(q[1]-y)>6]
    keep=[] # two blocks can share one wall, and each gives it windows: leave out any that would touch
    for o in sorted(open_,key=lambda o:{'door':0,'garage':1}.get(o.get('kind'),2)):
        if not any(o['n'][0]*q['n'][0]+o['n'][1]*q['n'][1]>.98 and math.hypot(o['at'][0]-q['at'][0],o['at'][1]-q['at'][1])<(o['w']+q['w'])/2+1.2 and o['z0']<q['z1']+.5 and q['z0']<o['z1']+.5 for q in keep): keep.append(o)
    open_[:]=keep
    doors=[o for o in open_ if o.get('kind')=='door']; bushes=[q for q in bushes if all(abs(q[0]-o['at'][0])>3.4 for o in doors)]
    bushes=[q for q in bushes if not any(o.get('kind')=='garage' and abs((q[0]-o['at'][0])*-o['n'][1]+(q[1]-o['at'][1])*o['n'][0])<o['w']/2+1.4 and 0<(q[0]-o['at'][0])*o['n'][0]+(q[1]-o['at'][1])*o['n'][1]<14 for o in open_)] # nothing grows where the car goes
    size=math.hypot(L,W)*1.04
    spec=dict(kind='gable',L=r1(L),W=r1(W),p=r1(max((math.hypot(p[0],p[1]) for p in main.P))*12),stories=max(1,min(3,int((low(main)+2.2)//9))),layers=1,real=dict(wall=wall,rise=r2(main_r-wall),view=[r1(L/2),r1(W/2),r1(size)],ground=dict(x0=r1(GX),y0=r1(GY),step=ST,nx=nx,ny=nx,z=[r1(v) for v in gg]),facets=out,edges=edges,walls=walls,boards=boards,open=open_,decks=[],paved=paved,bushes=bushes,trees=trees(info.get('A'),back,rot,th,F,L,W,size,g0,paved)))
    spec['leaks']=round(leaks(dict(spec['real'],_in=[Block(b.P,inset(b.r),b.a) for b in bl])),4)
    try: spec['real']['sheds']=[q for q in (shed(h,info['A'],rot,k,x0,y0,g0,F['base'],L,W,size) for h in info['sheds']()) if q] if F and info.get('A') is not None else []
    except Exception as e: print('shed',repr(e),file=sys.stderr); spec['real']['sheds']=[]
    spec['scan']=scan(info.get('A'),rot,th,F,k,x0,y0,g0,U,size,L,W)
    return spec
def entry(bl,rects,main,open_):
    """The best place left for a front door: on a wall that faces the street, in the open, near its middle, and close to the front. Every house gets one, so if no spot is good the least bad one is used."""
    G=[o for o in open_ if o.get('kind')=='garage']; best=None; own=[any(Block(b.P,q,b.a).inside(o['at'][0]-o['n'][0]*2,o['at'][1]-o['n'][1]*2) for o in G) for b,q in zip(bl,rects)] # parts that hold a garage: people go in through the house
    for i,(b,q) in enumerate(zip(bl,rects)):
        for a,e,f in(((q[0],q[1]),(q[2],q[1]),(0,-1)),((q[0],q[1]),(q[0],q[3]),(-1,0)),((q[2],q[1]),(q[2],q[3]),(1,0))):
            a,e=b.at(*a),b.at(*e); l=math.hypot(e[0]-a[0],e[1]-a[1]); n=(round(f[0]*math.cos(b.a)-f[1]*math.sin(b.a),4),round(f[1]*math.cos(b.a)+f[0]*math.sin(b.a),4)) if b.a else f
            for t in np.linspace(min(2.6,l/2),max(l-2.6,l/2),max(1,int(l))):
                x,y=a[0]+(e[0]-a[0])*t/l,a[1]+(e[1]-a[1])*t/l; top=min(float(b.z(x+(e[0]-a[0])/l*d,y+(e[1]-a[1])/l*d)) for d in(-2,2))-1; cost=abs(t/l-.5)+max(0,y)*.03+.3*(b is not main)+1.5*(own[i] and b is not main)+(4 if n[1]>-.7 else 0)+(l<5)*6+max(0,7.9-top)*2
                for u in(-2.1,0,2.1):
                    X,Y=x+(e[0]-a[0])/l*u+n[0]*.6,y+(e[1]-a[1])/l*u+n[1]*.6
                    if any(o is not b and o.inside(X,Y,.5-IN) and float(o.z(X,Y))>1 for o in bl): cost+=8 # inside another part of the house
                    elif any(o is not b and o.inside(X,Y) and 1<float(o.z(X,Y))<9 for o in bl): cost+=3
                if any(math.hypot(o['at'][0]-x,o['at'][1]-y)<(o['w']+4.2)/2+1.25 for o in G): cost+=8
                if best is None or cost<best[0]: best=(cost,(x,y,max(top,8)),n)
    return best[1:]
def drives(A,bl,rects,road,rot,k,x0,y0,gnd):
    "The wall a driveway runs up to, as (block, side, place along it, width of the drive), or None; and the yard it was seen in. It must be tall enough for a car and have room behind it."
    if A is None or road is None or A.shape[1]<7: return None,None
    def to(x,y):
        x,y=rot(x,y)
        for _ in range(k): x,y=-y,x
        return x-x0,y-y0
    from shapely.ops import transform
    roof=unary_union([b.poly() for b in bl]); Y=yard.Yard(*to(A[:,0],A[:,1]),A,roof,transform(lambda x,y:to(np.asarray(x),np.asarray(y)),road),(roof.centroid.x,roof.centroid.y))
    if not Y.ok: return None,None
    best=None; inner=[Block(b.P,q,b.a) for b,q in zip(bl,rects)]
    for i,(b,q) in enumerate(zip(bl,rects)):
        W,D=q[2]-q[0],q[3]-q[1]
        for f,a,e in (((0,-1),(q[0],q[1]),(q[2],q[1])),((0,1),(q[0],q[3]),(q[2],q[3])),((-1,0),(q[0],q[1]),(q[0],q[3])),((1,0),(q[2],q[1]),(q[2],q[3]))):
            a,e=b.at(*a),b.at(*e); l=math.hypot(e[0]-a[0],e[1]-a[1]); n=(f[0]*math.cos(b.a)-f[1]*math.sin(b.a),f[1]*math.cos(b.a)+f[0]*math.sin(b.a)); got=[]
            if l<11: continue
            for t in np.arange(5.5,l-5.4,2):
                x,y=a[0]+(e[0]-a[0])*t/l,a[1]+(e[1]-a[1])*t/l
                if float(b.z(x,y))-.5-max(float(gnd([x],[y])[0]),-9.5)<7.1 or any(o.inside(x+n[0]*d+(e[0]-a[0])/l*u,y+n[1]*d+(e[1]-a[1])/l*u) for o in inner if o is not inner[i] for d in(.6,8) for u in(-4,0,4)): continue
                if not all(any(o.inside(x-n[0]*d,y-n[1]*d,.3) for o in inner) for d in(6,12,17)): continue
                s,w=Y.leads((x+n[0]*IN,y+n[1]*IN),n,9.)
                if s: got.append((s,t,w))
            if got:
                s=max(g[0] for g in got)*(1 if f==(0,-1) else .7 if f[0] else .5)*min(1,.5+len(got)/6); g=[v for v in got if v[0]>=.6*max(u[0] for u in got)]
                if (f==(0,-1) or s>.15) and (best is None or s>best[0]): best=(s,i,f,float(np.mean([v[1] for v in g])),max(float(np.median([v[2] for v in g])),9+max(v[1] for v in g)-min(v[1] for v in g)))
    return best and best[1:],Y
def shed(h,A,rot,k,x0,y0,g0,base,L,W,size):
    """A separate garage, for the drawing only: a plain gable at the height and pitch the scan shows, with its big door toward the street. Its roof is not part of the house's size."""
    from shapely.ops import transform
    def to(x,y):
        x,y=rot(x,y)
        for _ in range(k): x,y=-y,x
        return x-x0,y-y0
    r=np.array(h.minimum_rotated_rectangle.exterior.coords[:4]); x,y=to(r[:,0],r[:,1]); P=np.c_[x,y]
    if np.hypot(*(P.mean(0)-[L/2,W/2]))>size*.95: return None
    a,b=P[1]-P[0],P[2]-P[1]
    if a[0]*b[1]-a[1]*b[0]<0: P=P[::-1]
    f=min(range(4),key=lambda i:(P[i]+P[(i+1)%4])[1]/2+(np.hypot(*(P[(i+1)%4]-P[i]))<10)*50); P=np.roll(P,-f,0); u,v=P[1]-P[0],P[3]-P[0]; w,d=np.hypot(*u),np.hypot(*v); u,v=u/w,v/d # P[0] to P[1] is the side with the door
    if min(w,d)<10: return None
    a=A[(A[:,3]!=7)&(A[:,3]!=18)]; X,Y=to(a[:,0],a[:,1]); Z=a[:,2]-base-g0; s,t=(X-P[0,0])*u[0]+(Y-P[0,1])*u[1],(X-P[0,0])*v[0]+(Y-P[0,1])*v[1]; on=(s>1)&(s<w-1)&(t>1)&(t<d-1); ring=(s>-9)&(s<w+9)&(t>-9)&(t<d+9)&(a[:,3]==2); z0=float(np.median(Z[ring])); up=on&(Z>z0+5)&(Z<z0+24)
    if up.sum()<20: return None
    best=None
    for ax,q,m in((0,s,w),(1,t,d)): # which way the ridge runs: fit height = top - pitch * distance from the middle
        c=np.abs(q[up]-m/2); M=np.c_[np.ones(len(c)),-c]; e=np.ones(len(c))
        for _ in range(6): co=np.linalg.lstsq(M*e[:,None],Z[up]*e,rcond=None)[0]; e=1/np.sqrt(np.abs(M@co-Z[up])+.2)
        n=float(np.median(np.abs(M@co-Z[up])))
        if best is None or n<best[0]-.05: best=(n,ax,float(co[0]),float(np.clip(co[1],0,1.1)),m)
    _,ax,top,s0,m=best; eave=max(z0+7.6,min(top-s0*m/2,z0+13)); top=max(eave+.1,eave+s0*m/2); at=lambda p,q,z:[r2(P[0,0]+u[0]*p+v[0]*q),r2(P[0,1]+u[1]*p+v[1]*q),r2(z)]; o=.9; lo=eave-s0*o; n=lambda a:[r2(a[0]),r2(a[1]),0]; wall=lambda c,a:dict(n=n(a),k='wall',pts=c)
    if ax==0: roof=[[at(-o,-o,lo),at(w/2,-o,top),at(w/2,d+o,top),at(-o,d+o,lo)],[at(w/2,-o,top),at(w+o,-o,lo),at(w+o,d+o,lo),at(w/2,d+o,top)]]; g1,g2=[at(w/2,0,top-.3)],[]
    else: roof=[[at(-o,-o,lo),at(w+o,-o,lo),at(w+o,d/2,top),at(-o,d/2,top)],[at(-o,d/2,top),at(w+o,d/2,top),at(w+o,d+o,lo),at(-o,d+o,lo)]]; g1,g2=[],[at(w,d/2,top-.3)]
    b=z0-1; e=eave-.3; back=[at(w/2,d,top-.3)] if ax==0 else []; left=[at(0,d/2,top-.3)] if ax else []
    walls=[wall([at(0,0,b),at(w,0,b),at(w,0,e),*g1,at(0,0,e)],-v),wall([at(0,d,b),at(w,d,b),at(w,d,e),*back,at(0,d,e)],v),wall([at(0,0,b),at(0,d,b),at(0,d,e),*left,at(0,0,e)],-u),wall([at(w,0,b),at(w,d,b),at(w,d,e),*g2,at(w,0,e)],u)]
    k2=2 if w>=21 else 1; return dict(roof=roof,walls=walls,open=[dict(n=n(-v)[:2],at=at(w/2+(i-(k2-1)/2)*10.2,0,0)[:2],w=9.,z0=r1(z0+.1),z1=r1(z0+7.1),guess=1,kind='garage') for i in range(k2)],area=r1(w*d*math.sqrt(1+s0*s0)))
def scan(A,rot,th,F,k,x0,y0,g0,U,size,L,W):
    """The laser points themselves, in the drawing's own feet: the house, then what stands around it, then the ground. Thinned, and packed as tenths of a foot."""
    import base64
    if A is None or not len(A): return None
    q=A[(A[:,3]!=7)&(A[:,3]!=18)]; x,y=rot(q[:,0],q[:,1]); own=contains_xy(U.buffer(1.2),x,y); g=q[:,3]==2
    base=F['base'] if F else float(np.median(q[g,2])) if g.any() else float(q[:,2].min())
    for _ in range(k): x,y=-y,x
    x,y,z=x-x0,y-y0,q[:,2]-base-g0; near=(np.hypot(x-L/2,y-W/2)<size*1.05)&(z<120)&(z>-60); gh=np.median(z[near&g]) if (near&g).any() else 0
    # neighbors' roofs and decks are not trees: smooth patches, or what the scan itself calls a building, go with the ground
    i=np.where(near&~own&~g)[0]; slab=np.zeros(len(x),bool)
    if len(i)>12:
        from scipy.spatial import cKDTree
        N=np.c_[x,y,z][i]; N=N[cKDTree(N).query(N,k=9)[1]]; c=N-N.mean(1,keepdims=True); slab[i]=(np.linalg.eigvalsh(np.einsum('nij,nik->njk',c,c)/9)[:,0]<.05)|(q[i,3]==6)
    R=np.random.default_rng(5); out=[]; n=[]
    for m,most in((near&own&~g&(z>gh+5),6000),(near&~own&~g&~slab,12500),(near&(g|slab),5500)):
        i=np.where(m)[0]; i=R.permutation(i)[:most]; n.append(len(i)); out.append(np.c_[x[i],y[i],z[i]])
    P=np.round(np.vstack(out)*10).clip(-32000,32000).astype('<i2'); return dict(n=n,seen=int(near.sum()),xyz=base64.b64encode(P.tobytes()).decode())
def trees(A,back,rot,th,F,L,W,size,g0,paved):
    """The lot's own tall trees, where the scan saw them. Ones that would hide the front are left out."""
    if A is None or F is None: return []
    R=size*.98; q=A[(A[:,3]!=2)&(A[:,3]!=7)&(A[:,3]!=18)&(A[:,3]!=6)]; gx,gy=np.meshgrid(np.arange(L/2-R,L/2+R,9),np.arange(W/2-R,W/2+R,9)); gx,gy=gx.ravel(),gy.ravel(); X,Y=rot(*back(gx,gy),th)
    from scipy.spatial import cKDTree
    t=cKDTree(q[:,:2]); out=[]; base=F['base']; fg=F['ground'](*back(gx,gy))
    for i,n in enumerate(t.query_ball_point(np.c_[X,Y],5)):
        if len(n)<12: continue
        h=float(np.percentile(q[n,2],96))-base-fg[i]
        if h<13 or h>110: continue
        x,y=gx[i],gy[i]; dx=max(-x,x-L,0); dy=max(-y,y-W,0)
        if math.hypot(dx,dy)<9 or math.hypot(x-L/2,y-W/2)>R: continue
        if y<2 and -6<x<L+6: continue
        if y<W*.6 and h>24 and dx<16: continue
        if any(p[0]-4<x<p[2]+4 and p[1]-4<y<p[3]+4 for p in paved): continue
        out.append((h,x,y))
    out.sort(reverse=True); keep=[]
    for h,x,y in out:
        if all(math.hypot(x-k[0],y-k[1])>17 for k in keep): keep.append([r1(x),r1(y),r1(min(h,44 if y>W else 30))])
        if len(keep)==6: break
    return keep
