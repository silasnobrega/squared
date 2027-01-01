# laser points + outline -> a house the CRM can draw. The roof is the top of a few simple blocks (gable, hip, shed or flat), each fitted to the points.
import numpy as np, math
from scipy.spatial import cKDTree
from scipy.interpolate import NearestNDInterpolator, LinearNDInterpolator
from scipy.ndimage import label
from shapely.geometry import Polygon, Point, box, LineString, MultiPolygon
from shapely.affinity import rotate, translate, affine_transform
from shapely.ops import unary_union, nearest_points, split
FT=3.28084; DBG=0; NEAR=14 # how far past the mapped outline to look, since outlines can be several feet off
def local(geom,x,y): # lon/lat to feet east/north of the point
    kx=111320*math.cos(math.radians(y))*FT; ky=110574*FT*(1+.0)  # good to a few inches over a lot
    ky=(111132.95-559.82*math.cos(2*math.radians(y)))*FT; kx=(111412.84*math.cos(math.radians(y))-93.5*math.cos(3*math.radians(y)))*FT
    return affine_transform(geom,[kx,0,0,ky,-x*kx,-y*ky])
class Block:
    def __init__(s,planes,rect,a=0.): s.P=[np.array(p,float) for p in planes]; s.r=list(rect); s.a=a # plane: z=a*x+b*y+c ; rect x0,y0,x1,y1, in axes turned by a (an angled wing; 0 for most)
    def own(s,x,y): c,t=math.cos(s.a),math.sin(s.a); return (x,y) if not s.a else (x*c+y*t,y*c-x*t) # house axes -> this block's axes
    def at(s,u,v): c,t=math.cos(s.a),math.sin(s.a); return (u,v) if not s.a else (u*c-v*t,v*c+u*t) # and back
    def z(s,x,y): return np.min([p[0]*x+p[1]*y+p[2] for p in s.P],axis=0)
    def inside(s,x,y,e=0): r=s.r; x,y=s.own(x,y); return (x>=r[0]-e)&(x<=r[2]+e)&(y>=r[1]-e)&(y<=r[3]+e)
    def poly(s): return rotate(box(*s.r),s.a,origin=(0,0),use_radians=True) if s.a else box(*s.r)
    def corners(s): r=s.r; return [s.at(u,v) for u in(r[0],r[2]) for v in(r[1],r[3])]
    def area(s): return (s.r[2]-s.r[0])*(s.r[3]-s.r[1])
def half(p,q,big=400): # where plane p is below plane q
    a,b,c=(q-p); n=math.hypot(a,b)
    if n<1e-6: return box(-big,-big,big,big) if c>=0 else Polygon()
    d=-c/n; ux,uy=a/n,b/n; px,py=ux*d,uy*d; vx,vy=-uy,ux
    return Polygon([(px+vx*big,py+vy*big),(px-vx*big,py-vy*big),(px-vx*big+ux*big*2,py-vy*big+uy*big*2),(px+vx*big+ux*big*2,py+vy*big+uy*big*2)])
def span(v,w=1.0,frac=.3): # where the points really are, ignoring strays
    lo=v.min()-.01; n=np.bincount(((v-lo)/w).astype(int)); k=np.median(n[n>0])*frac; i=np.where(n>=max(1.01 if k>2 else 1,k))[0]; 
    if not len(i): return v.min(),v.max()
    m=(v>=lo+i[0]*w)&(v<=lo+(i[-1]+1)*w); return v[m].min(),v[m].max()
def lines(w,z,tol=.35,least=18,lo=.1): # every straight slope in a (distance, height) picture
    out=[]; idx=np.arange(len(w)); R=np.random.default_rng(3)
    for _ in range(12):
        if len(idx)<least: break
        a=R.choice(idx,600); b=R.choice(idx,600); d=w[b]-w[a]; ok=abs(d)>3; s=(z[b]-z[a])[ok]/d[ok]; c=z[a][ok]-s*w[a][ok]; ok=(abs(s)<2.2); s,c=s[ok],c[ok]
        if not len(s): break
        n=(abs(w[idx][None]*s[:,None]+c[:,None]-z[idx][None])<tol).sum(1); k=n.argmax(); m=abs(w[idx]*s[k]+c[k]-z[idx])<tol
        for _ in range(3):
            if m.sum()<4: break
            sl,cc=np.polyfit(w[idx][m],z[idx][m],1); m=abs(w[idx]*sl+cc-z[idx])<tol
        if m.sum()<least: break
        out.append((sl,cc,idx[m])); idx=idx[~m]
    return out
def comps(P,g=2.5): # groups of touching points
    lo=P.min(0); i=((P-lo)/g).astype(int); G=np.zeros(i.max(0)+1,bool); G[i[:,0],i[:,1]]=1; L,_=label(G,np.ones((3,3))); return L[i[:,0],i[:,1]]
def fit(A,poly,square=False):
    F=fit1(A,poly,square)
    if not F: return None
    try: wing(F,poly)
    except Exception: pass
    peak(F)
    if any(b.a for b in F['blocks']): meet(F['blocks'],F)
    tuck(F['blocks']); F['ok'],F['cover']=grade(F); return F
def tuck(L):
    "A dormer or shed that starts at a ridge stops there, not a foot past it."
    for b in L:
        if len(b.P)!=1: continue
        g=b.own(b.P[0][0],b.P[0][1]); ax=int(abs(g[1])>abs(g[0])); 
        if abs(g[ax])<.08: continue
        d=1 if g[ax]>0 else -1; side=ax+2 if d>0 else ax; e=b.r[side]; mid=np.linspace(b.r[1-ax]+.5,b.r[3-ax]-.5,7); rest=[o for o in L if o is not b]
        if not rest or b.r[ax+2]-b.r[ax]<6: continue
        for n in range(17):
            u=e-d*n*.25; X=b.at(*((np.full(7,u),mid) if ax==0 else (mid,np.full(7,u)))); over=b.z(*X)-top(rest,*X)[0]
            if over.max()>4: break
            if np.median(over)<=.12: b.r[side]=u; break
def peak(F):
    "A steep slope that ends in mid air at its top is half of a roof. Give it the other half, as far as the next roof or the outline."
    L=F['blocks']; x,y,z,f=F['x'],F['y'],F['z'],F['flat']; on=lambda:(abs(top(L,x[f],y[f])[0]-z[f])<.5).sum()
    for b in L:
        if len(b.P)!=1: continue
        p=b.P[0]; g=b.own(p[0],p[1]); s=math.hypot(*g)
        if s<.4 or min(map(abs,g))>.05: continue
        ax=int(abs(g[1])>abs(g[0])); up=g[ax]>0; side=ax+2 if up else ax; d=1 if up else -1; e=b.r[side]; mid=np.linspace(b.r[1-ax]+1,b.r[3-ax]-1,9); line=lambda u:b.at(*((np.full(9,u),mid) if ax==0 else (mid,np.full(9,u))))
        X=line(e+d*1.); rest=[o for o in L if o is not b]; t=top(rest,*X)[0]
        if (t<b.z(*line(e))-1.5).mean()<.3: continue # it leans on a taller roof: a real shed
        q=[0.,0.]; q[ax]=-g[ax]; h=b.at(*q); R=line(e); c=float(np.mean(b.z(*R)-h[0]*R[0]-h[1]*R[1])); was=on(),grade(F)[1]; r0=list(b.r); wide=b.r[ax+2]-b.r[ax]; u=e; b.P.append(np.array([h[0],h[1],c]))
        while abs(u-e)<wide:
            X=line(u+d*.5); inn=np.array([F['outline'].buffer(1).contains(Point(a1,b1)) for a1,b1 in zip(*X)]); t=top(rest,*X)[0]
            if inn.mean()<.5 or (t>=b.z(*X)).all(): break
            u+=d*.5
        b.r[side]=float(u+d*.3)
        if DBG: print('peak',e,u,was,on(),[round(v) for v in r0],[round(v) for v in b.r])
        if on()<was[0]-max(1,.01*was[0]) or abs(u-e)<2: b.P.pop(); b.r=r0
def wing(F,poly):
    """A wing set at an angle: take the roof points nothing explains yet, find the way their slopes run, and fit blocks along that."""
    from shapely import contains_xy
    x,y,z,flat=F['x'],F['y'],F['z'],F['flat']; gx,gy=F['g']; t,_=top(F['blocks'],x,y); P2=F['outline']
    k=flat&(abs(t-z)>.6)&contains_xy(P2.buffer(1),x,y); least=F['least']
    if k.sum()<max(2.5*least,.07*flat.sum()): return
    # the biggest touching patch
    i=np.where(k)[0]; C=comps(np.c_[x[i],y[i]],F['g0']); i=i[C==np.bincount(C).argmax()]; sl=np.hypot(gx[i],gy[i]); u=i[sl>.15]
    if len(i)<2.5*least or len(u)<2*least: return
    a=np.arctan2(gy[u],gx[u])%(math.pi/2); H=np.histogram(a,18,(0,math.pi/2))[0]; H=H+np.roll(H,1)+np.roll(H,-1); m=(H.argmax()+.5)*math.pi/36; d=(a-m+math.pi/4)%(math.pi/2)-math.pi/4; near=abs(d)<.2
    if near.mean()<.55: return
    m+=float(np.median(d[near])); m=(m+math.pi/4)%(math.pi/2)-math.pi/4
    if abs(m)<math.radians(8): return
    # its own frame; points of the house already explained stay out of it
    c,s=math.cos(m),math.sin(m); free=flat&((abs(t-z)>.6)|(t<-50)); free=free|~flat&(t<-50); X=np.c_[x*c+y*s,y*c-x*s,z]; G=np.c_[gx*c+gy*s,gy*c-gx*s]
    got=blocks_in(X[free,0],X[free,1],z[free],G[free,0],G[free,1],flat[free],rotate(P2,-m,origin=(0,0),use_radians=True),F['dens'],F['least'],F['g0'],F['wide'])
    if not got: return
    new=[Block([(p[0]*c-p[1]*s,p[0]*s+p[1]*c,p[2]) for p in b.P],b.r,m) for b in got]
    old=F['blocks']; on=lambda L:(abs(top(L,x[flat],y[flat])[0]-z[flat])<.5).sum()
    L=old+new
    while len(L)>1:
        n=on(L); q=min(range(len(L)),key=lambda q:n-on(L[:q]+L[q+1:]))
        if n-on(L[:q]+L[q+1:])>=least*.5: break
        L.pop(q)
    if not any(b.a for b in L) or on(L)<on(old)+least: return
    L.sort(key=lambda b:-b.area()); F['blocks']=L
def meet(L,F):
    "Run an angled wing and the blocks it touches into each other until the joint is under a roof."
    for b in L:
        for o in L:
            if o is b or o.a==b.a or b.poly().distance(o.poly())>5: continue
            for side in range(4):
                d=-1 if side<2 else 1; ax=side%2; mid=np.linspace(b.r[1-ax]+.5,b.r[3-ax]-.5,9); e=b.r[side]
                def line(u): return b.at(*((np.full(9,u),mid) if ax==0 else (mid,np.full(9,u))))
                C=o.poly().centroid; cu=b.own(C.x,C.y)[ax]
                if (cu-e)*d<2: continue # the other block is not out this way
                def state(u): X=line(u); ins=o.inside(*X); hid=ins&(o.z(*X)>=b.z(*X)-.05); return hid.mean(),ins.mean()
                if max(state(e+d*q)[1] for q in(0,2,4))<.2: continue
                rest=[q for q in L if q is not b]; best=None; f=F['flat']; on=lambda:int((abs(top(L,F['x'][f],F['y'][f])[0]-F['z'][f])<.5).sum()); was=on() # stop where the least of this wing's end wall shows
                for n in range(-16,50 if b.a else 3):
                    u=e+d*n*.5; X=line(u); t=top(rest,*X)[0]
                    if n>8 and (t<-50).mean()>.6: break
                    sh=np.maximum(b.z(*X)-np.maximum(t,0),0); out=float(sh.mean()+sh.max())+.02*abs(u-e); b.r[side]=u; out+=max(0,was-on()-1)*.3; b.r[side]=e
                    if best is None or out<best[0]: best=(out,u)
                if best: b.r[side]=best[1]
def fit1(A,poly,square=False):
    """A: x y z class ret nret (feet). poly: outline (feet). Gives blocks in a frame turned by th."""
    gr=A[A[:,3]==2]; t=cKDTree(gr[:,:2])
    def ground(x,y,k=6): d,i=t.query(np.c_[np.ravel(x),np.ravel(y)],k=k); w=1/(d+1)**2; return (gr[i,2]*w).sum(1)/w.sum(1)
    b=poly.bounds; M=12; m=(A[:,0]>b[0]-M)&(A[:,0]<b[2]+M)&(A[:,1]>b[1]-M)&(A[:,1]<b[3]+M)&(A[:,3]!=2)&(A[:,3]!=7)&(A[:,3]!=18); Q=A[m]; base=float(np.median(ground(*np.array(poly.exterior.coords).T)))
    up=Q[:,2]-ground(Q[:,0],Q[:,1])>6.5; near=poly.buffer(NEAR); from shapely import contains_xy; gm=(A[:,3]==2)&contains_xy(near,A[:,0],A[:,1]); low=np.vstack([A[gm],Q[~up&contains_xy(near,Q[:,0],Q[:,1])]]); ng=int(gm.sum()); Q=Q[up]; Q=Q[contains_xy(near,Q[:,0],Q[:,1])]
    if len(Q)<60: return None
    X=Q[:,:3]; kt=cKDTree(X[:,:2]); D,I=kt.query(X[:,:2],k=min(11,len(X))); N=X[I]; c=N.mean(1,keepdims=True); U,S,V=np.linalg.svd(N-c); n=V[:,2]; n*=np.sign(n[:,2:3]+1e-9); res=S[:,2]/math.sqrt(N.shape[1]); flat=(res<.28)&(n[:,2]>.42)
    G=-n[:,:2]/np.maximum(n[:,2:3],.2); sl=np.hypot(*G.T); mr=np.array(poly.minimum_rotated_rectangle.exterior.coords); e=np.diff(mr,axis=0); e=e[np.hypot(*e.T).argmax()]; th=math.atan2(e[1],e[0])
    u=flat&(sl>.15)
    if u.sum()>40:
        a=np.arctan2(G[u,1],G[u,0])-th; a=(a+math.pi/4)%(math.pi/2)-math.pi/4; near0=abs(a)<.35
        if near0.sum()>max(30,.2*flat.sum()) and not square: th+=float(np.median(a[near0]))
    gap=1/math.sqrt(max(.02,len(Q)/max(200,near.area))); g0=max(2.5,1.7*gap); wide=max(1.,gap*.85)
    rot=lambda x,y,t=-th:(x*math.cos(t)-y*math.sin(t),x*math.sin(t)+y*math.cos(t))
    x,y=rot(X[:,0],X[:,1]); gx,gy=rot(G[:,0],G[:,1]); z=X[:,2]-base; W=np.c_[x,y]; P2=rotate(poly,-math.degrees(th),origin=(0,0))
    dens=len(x[flat])/max(200,P2.area); least=max(10,int(34*dens))
    blocks=blocks_in(x,y,z,gx,gy,flat,P2,dens,least,g0,wide)
    if not blocks: return None
    F=dict(blocks=blocks,th=th,base=base,x=x,y=y,z=z,flat=flat,outline=P2,ground=lambda u,v:ground(*rot(np.asarray(u,float).ravel(),np.asarray(v,float).ravel(),th))-base,rot=rot,dens=dens,least=least,g0=g0,wide=wide,g=(gx,gy),once=Q[:,5]<=1,low=(*rot(low[:,0],low[:,1]),low[:,2]-base,np.arange(len(low))<ng)); return F
def blocks_in(x,y,z,gx,gy,flat,P2,dens,least,g0,wide):
    "Blocks whose walls follow x and y."
    planes=[]; W=np.c_[x,y]
    for ax in (0,1): # slopes that run along x, then along y
        g=(gx,gy)[ax]; o=(gy,gx)[ax]; w=(x,y)[ax]
        for sg in (1,-1):
            k=np.where(flat&(g*sg>.1)&(abs(o)<np.maximum(.16,abs(g)*.45)))[0]
            if len(k)<least: continue
            for s,c,i in lines(w[k],z[k],least=least):
                if s*sg<.08: continue
                i=k[i]; C=comps(W[i],g0); keep=np.isin(C,[j for j in np.unique(C) if (C==j).sum()>=least*.7]); i=i[keep]
                if len(i)>=least: planes.append(dict(ax=ax,sg=sg,s=s,c=c,i=i,p=(s,0,c) if ax==0 else (0,s,c)))
    k=np.where(flat&(np.hypot(gx,gy)<.11))[0]
    if len(k)>=least: # flat roofs
        zz=z[k].copy(); left=np.ones(len(k),bool)
        for _ in range(4):
            if left.sum()<least: break
            h=np.histogram(zz[left],np.arange(5,60,.5)); lv=h[1][h[0].argmax()]+.25; mm=left&(abs(zz-lv)<.5)
            if mm.sum()<least: break
            i=k[mm]; C=comps(W[i],g0)
            for j in np.unique(C):
                q=i[C==j]
                if len(q)>=least*1.3: planes.append(dict(ax=2,sg=0,s=0,c=float(np.median(z[q])),i=q,p=(0,0,float(np.median(z[q])))))
            left&=~mm
    blocks=[]; used=set(); free=np.ones(len(x),bool)
    def rects(i): a=span(x[i],wide); b=span(y[i],wide); return [a[0]-.4,b[0]-.4,a[1]+.4,b[1]+.4]
    import time; stop=time.time()+4
    while len(blocks)<16 and time.time()<stop: # the biggest pair of slopes that meet at a ridge, over and over
        best=None
        for a in range(len(planes)):
            for b in range(len(planes)):
                A1,B1=planes[a],planes[b]
                if A1['ax']==2 or A1['ax']!=B1['ax'] or A1['sg']!=1 or B1['sg']!=-1: continue
                ax=A1['ax']; w=(x,y)[ax]; o=(y,x)[ax]; ia=A1['i'][free[A1['i']]]; ib=B1['i'][free[B1['i']]]
                if min(len(ia),len(ib))<least*.7: continue
                rd=(B1['c']-A1['c'])/(A1['s']-B1['s'])
                # split along the ridge direction into touching runs, so two separate gables on the same planes stay apart
                j=np.r_[ia,ib]; sd=np.r_[np.zeros(len(ia)),np.ones(len(ib))]; on=np.where(sd==0,w[j]<rd+1.2,w[j]>rd-1.2); j,sd=j[on],sd[on]
                if len(j)<2*least*.7: continue
                C=comps(W[j],g0*(1.6 if g0>3.8 else 1))
                for q in np.unique(C):
                    jj=j[C==q]; s0=sd[C==q]; n0,n1=(s0==0).sum(),(s0==1).sum()
                    if min(n0,n1)<least*.6: continue
                    wa,wb=w[jj][s0==0],w[jj][s0==1]
                    if wa.max()<rd-5 or wb.min()>rd+5: continue # they never reach the ridge
                    oa,ob=span(o[jj][s0==0],wide),span(o[jj][s0==1],wide); ov=min(oa[1],ob[1])-max(oa[0],ob[0])
                    if ov<(3 if abs(A1['s']+B1['s'])<.12*A1['s'] else 4): continue
                    score=(min(n0,n1)*1.5+max(n0,n1)*.5)*(1.4 if abs(A1['s']+B1['s'])<.12*A1['s'] else 1) # most gables have the same pitch on both sides
                    if best is None or score>best[0]: best=(score,a,b,jj,ax,rd)
        if not best: break
        _,a,b,jj,ax,rd=best; P=[planes[a]['p'],planes[b]['p']]; r=rects(jj); w=(x,y)[ax]; o=(y,x)[ax]; ends=[]
        # hip ends, and anything else that trims this block: keep a slope if more points land on the roof with it than without
        fx,fy,fz=x[flat],y[flat],z[flat]
        def hit(P,r): k=(fx>=r[0])&(fx<=r[2])&(fy>=r[1])&(fy<=r[3]); return (abs(np.min([p[0]*fx[k]+p[1]*fy[k]+p[2] for p in P],axis=0)-fz[k])<.5).sum()
        while len(P)<6:
            pick=None
            for h in range(len(planes)):
                H=planes[h]; i=H['i']
                if H['p'] in P or H['ax']==2: continue
                zr=np.min([p[0]*x[i]+p[1]*y[i]+p[2] for p in P],axis=0); i=i[(z[i]<zr+.5)&(x[i]>r[0]-24)&(x[i]<r[2]+24)&(y[i]>r[1]-24)&(y[i]<r[3]+24)]
                lo,hi=(r[0]-2,r[2]+2) if H['ax']==1 else (r[1]-2,r[3]+2); q=(x,y)[1-H['ax']][i]; i=i[(q>lo)&(q<hi)]
                if len(i)<least*.6: continue
                C=comps(W[np.r_[jj,i]],g0); i=i[np.isin(C[len(jj):],np.unique(C[:len(jj)]))]
                if len(i)<least*.6: continue
                e=rects(i); r2=[min(r[0],e[0]),min(r[1],e[1]),max(r[2],e[2]),max(r[3],e[3])]; gain=hit(P+[H['p']],r2)-hit(P,r2)
                if gain>=least*.5 and (pick is None or gain>pick[0]): pick=(gain,H,i,r2)
            if not pick: break
            P.append(pick[1]['p']); r=pick[3]; jj=np.unique(np.r_[jj,pick[2]])
        jj=jj[abs(np.min([p[0]*x[jj]+p[1]*y[jj]+p[2] for p in P],axis=0)-z[jj])<.7]
        r=rects(jj); B=Block(P,r); blocks.append(B); B.n=len(jj); free[jj]=False
        m=B.inside(x,y)&(abs(B.z(x,y)-z)<.6); free[m]=False
    rest=[]
    for pl in planes: # slopes left over: sheds, porches, flat parts
        i=pl['i'][free[pl['i']]]
        if len(i)<least: continue
        C=comps(W[i],g0)
        for q in np.unique(C):
            j=i[C==q]
            if len(j)>=least: rest.append((len(j),pl['p'],j))
    for n,p,j in sorted(rest,key=lambda t:-t[0]):
        j=j[free[j]]
        if len(j)<least: continue
        r=rects(j); B=Block([p],r); B.n=len(j)
        if B.area()<50 or len(j)<dens*B.area()*.35: continue
        roof=np.max([np.where(k.inside(x[j],y[j]),k.z(x[j],y[j]),-99) for k in blocks],axis=0) if blocks else np.full(len(j),-99)
        if (roof>z[j]-.5).mean()>.5: continue
        blocks.append(B); free[j]=False
    # trees hanging over: a block has to look like a building, not a thicket, and touch the outline
    blocks=[b for b in blocks if b.poly().intersection(P2.buffer(3)).area>.55*b.area()]
    if not blocks: return []
    for b in blocks: grow(b,blocks,x,y,z,dens,wide)
    def total(L): return (abs(top(L,x[flat],y[flat])[0]-z[flat])<.5).sum() if L else 0
    while len(blocks)>1: # drop any block the roof fits just as well without
        n=total(blocks); k=min(range(len(blocks)),key=lambda k:n-total(blocks[:k]+blocks[k+1:]))
        if n-total(blocks[:k]+blocks[k+1:])>=least*.5: break
        blocks.pop(k)
    blocks.sort(key=lambda b:-b.area()); join(blocks)
    return blocks
def grow(b,bl,x,y,z,dens,wide=1.):
    "Eaves and gable ends lose points to the smoothing above. Push each side out (or in) to where points stop lying on the block's own surface."
    for _ in range(2):
        for side in range(4):
            d=-1 if side<2 else 1; ax=side%2; a=(x,y)[ax]; o=(y,x)[ax]; lo,hi=b.r[1-ax],b.r[3-ax]; on=(o>lo+.5)&(o<hi-.5)&(abs(b.z(x,y)-z)<.5); e=b.r[side]; need=max(1,dens*(hi-lo-1)*wide*.45)
            u=e-d*4; last=u
            for k in range(14): # one-foot strips, from 4 ft inside outwards
                n=(on&((a-u)*d>=0)&((a-u)*d<wide)).sum()
                if n>=need: q=a[on&((a-u)*d>=0)&((a-u)*d<wide)]; last=(q.max() if d>0 else q.min())
                elif u*d>e*d+.5: break
                u+=d
            b.r[side]=float(last+d*.35)
def join(bl):
    """Run each block into its bigger neighbour, so roofs meet in valleys and against walls with no gaps."""
    for s,b in enumerate(bl):
        for side in range(4): # 0 x0, 1 y0, 2 x1, 3 y1
            d=-1 if side<2 else 1; ax=side%2
            for o in bl:
                if o is b: continue
                lo,hi=max(b.r[1-ax],o.r[1-ax]),min(b.r[3-ax],o.r[3-ax])
                if hi-lo<.5*min(b.r[3-ax]-b.r[1-ax],o.r[3-ax]-o.r[1-ax]) : continue
                e=b.r[side]; gap=(o.r[ax]-e) if d>0 else (e-o.r[ax+2]); deep=(e-o.r[ax]) if d>0 else (o.r[ax+2]-e)
                far=(o.r[ax+2]-e) if d>0 else (e-o.r[ax])
                if far<1 or gap>3.5: continue
                mid=np.linspace(b.r[1-ax]+1,b.r[3-ax]-1,7); q=e
                def tall(u):
                    a=(np.full(7,u),mid) if ax==0 else (mid,np.full(7,u)); ins=o.inside(*a); return ins.any() and (np.where(ins,o.z(*a),99)>=b.z(*a)-.05).all()
                step=.5*d; u=max(e,o.r[ax]+.3) if d>0 else min(e,o.r[ax+2]-.3); n=0
                while not tall(u) and n<60 and o.r[ax]<=u<=o.r[ax+2]: u+=step; n+=1
                if o.r[ax]<=u<=o.r[ax+2] and tall(u): b.r[side]=(max if d>0 else min)(e,u+d*.5); break
def top(bl,x,y):
    Z=np.array([np.where(b.inside(x,y),b.z(x,y),-99.) for b in bl]); return Z.max(0),Z.argmax(0)
def grade(F):
    from shapely import contains_xy
    k=F['flat']&contains_xy(F['outline'].buffer(-1),F['x'],F['y']); t,_=top(F['blocks'],F['x'][k],F['y'][k]); ok=float((abs(t-F['z'][k])<.5).mean()) if k.any() else 0
    U=unary_union([b.poly() for b in F['blocks']]); return ok,float(U.intersection(F['outline']).area/F['outline'].area)
