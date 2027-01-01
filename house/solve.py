"""Second pass over a fitted roof. One number, the cost, says how badly a set of blocks disagrees with the scan and the outline:
every roof point off the surface, every piece of ground under it, and every foot of outline missed or overrun. Blocks are added, dropped, moved and re-pitched until the cost stops falling."""
import numpy as np, math, shapely
from shapely import contains_xy
from shapely.affinity import translate
from shapely.ops import unary_union
from fit import Block,comps
import rules,fast
WORK=12000,8000,5000 # how many tries the free fit, the first strict fit and each looser one may take: a count and not a clock, so that a busy machine gives the same roof
OVER=1.2 # most eaves hang about this far past the wall
def shift(poly,x,y,w,gx,gy,far=10):
    "Map outlines are traced from photos that can sit several feet off the scan. Slide this one to where the roof points are."
    b=poly.bounds; m=(x>b[0]-far-3)&(x<b[2]+far+3)&(y>b[1]-far-3)&(y<b[3]+far+3); x,y,w=x[m],y[m],w[m]; k=(gx>b[0]-far)&(gx<b[2]+far)&(gy>b[1]-far)&(gy<b[3]+far); gx,gy=gx[k],gy[k]; big,small=poly.buffer(OVER),poly.buffer(-.5)
    def good(u,v): return (w*contains_xy(big,x-u,y-v)).sum()-contains_xy(small,gx-u,gy-v).sum()-.0015*math.hypot(u,v)*w.sum()
    best=(good(0,0),0,0)
    for step,n in((2,far//2),(.5,3)):
        _,cu,cv=best
        for i in range(-n,n+1):
            for j in range(-n,n+1):
                u,v=cu+i*step,cv+j*step; best=max(best,(good(u,v),u,v))
    return best[1],best[2]
class Roof:
    "One block: a rectangle r in axes turned by a, under planes (ax,slope,c), each running along one of those axes."
    __slots__=('a','r','P')
    def __init__(s,a,r,P): s.a=a; s.r=[float(v) for v in r]; s.P=[tuple(p) for p in P]
    def copy(s): return Roof(s.a,s.r,s.P)
    def block(s):
        c,t=math.cos(s.a),math.sin(s.a); return Block([((k,0,h) if ax==0 else (0,k,h)) if not s.a else ((k*c,k*t,h) if ax==0 else (-k*t,k*c,h)) for ax,k,h in s.P],s.r,s.a)
    def area(s): return (s.r[2]-s.r[0])*(s.r[3]-s.r[1])
def of(b):
    P=[]
    for p in b.P: g=b.own(p[0],p[1]); ax=int(abs(g[1])>abs(g[0])); P.append((ax,float(g[ax]),float(p[2])))
    return Roof(b.a,b.r,P)
class Scene:
    def __init__(s,x,y,z,w,lx,ly,lz,poly,dens,least):
        """x y z w: roof points and how much each is worth. lx ly lz: ground and low things, which a roof can't cover."""
        s.n=len(x); b=poly.bounds; q=1.5; gx,gy=np.meshgrid(np.arange(b[0]-9,b[2]+9,q),np.arange(b[1]-9,b[3]+9,q)); gx,gy=gx.ravel(),gy.ravel(); far=~contains_xy(poly.buffer(2.2),gx,gy); inn=contains_xy(poly.buffer(-.8),gx,gy); k=far|inn; gx,gy,far=gx[k],gy[k],far[k]
        s.x=np.r_[x,lx,gx]; s.y=np.r_[y,ly,gy]; s.z=np.r_[z,lz,np.zeros(len(gx))]; c=q*q*dens; s.w=w; s.m=s.n+len(lx); s.lw=.8
        s.cov=np.where(far,.45*c,0); s.unc=np.where(far,0,.3*c).sum(); s.cov-=np.where(far,0,.3*c); s.each=max(5,24*dens**.5,30*dens); s.poly=poly; s.dens=dens; s.least=least; s.f={}; s.left=WORK[0]; s.rule=rules.Rules(poly,s.each); s.strict=0.
    def turned(s,a):
        if a not in s.f: c,t=math.cos(a),math.sin(a); s.f[a]=(s.x*c+s.y*t,s.y*c-s.x*t) if a else (s.x,s.y)
        return s.f[a]
    def row(s,b):
        u=s.turned(b.a); r=b.r; z=np.full(len(s.x),1e9)
        for ax,k,h in b.P: np.minimum(z,k*u[ax]+h,out=z)
        z[~((u[0]>=r[0])&(u[0]<=r[2])&(u[1]>=r[1])&(u[1]<=r[3]))]=-99; return z
    def cost(s,t):
        s.left-=1; n,m=s.n,s.m; e=(s.z[:n]-t[:n])**2; up=s.w*1.05*e/(e+.2); h=t[n:m]; low=(h>s.z[n:m]+2.5)&(h>0); g=t[m:]>-50; return float(up.sum()+s.lw*low.sum()+s.unc+(s.cov*g).sum())
    def costs(s,C,R):
        "cost of R with each block of C added. All of C has the same axes."
        u,v=s.turned(C[0].a)
        if fast.C: s.left-=len(C); return fast.costs(s,u,v,R,C)
        n,m=s.n,s.m; w=max(len(b.P) for b in C); K=np.full((w,3,len(C)),0.); K[:,2]=1e9
        for i,b in enumerate(C):
            for j,(ax,k,h) in enumerate(b.P): K[j,ax,i]=k; K[j,2,i]=h
        z=None
        for kx,ky,h in K: q=kx[:,None]*u+ky[:,None]*v+h[:,None]; z=q if z is None else np.minimum(z,q,out=z)
        r=np.array([b.r for b in C]).T[:,:,None]; z[~((u>=r[0])&(u<=r[2])&(v>=r[1])&(v<=r[3]))]=-99; np.maximum(z,R,out=z); s.left-=len(C)
        e=s.z[:n]-z[:,:n]; e*=e; e/=e+.2; h=z[:,n:m]; return 1.05*(e@s.w)+s.lw*((h>s.z[n:m]+2.5)&(h>0)).sum(1)+s.unc+(z[:,m:]>-50)@s.cov
    def each_cost(s,C,R):
        "costs, for blocks in any axes."
        out=np.empty(len(C)); A=np.array([b.a for b in C])
        for a in np.unique(A):
            for k in np.array_split(np.where(A==a)[0],1+(A==a).sum()//60): out[k]=s.costs([C[i] for i in k],R)
        return out
    def law(s,L,room=1e9): return s.strict*s.rule.cost(L,room/s.strict) if s.strict else 0.
    def law1(s,c,rest,known,room): return s.strict*s.rule.cost1(c,rest,known,room/s.strict) if s.strict else 0.
    def tax(s,L): return sum(s.each*(1+.22*max(0,len(b.P)-2)) for b in L)+sum(2*s.each for b in L if min(b.r[2]-b.r[0],b.r[3]-b.r[1])<4.6)
def rest(M,i): return np.delete(M,i,0).max(0) if len(M)>1 else np.full(M.shape[1],-99.)
def middle(e,k):
    "Median of e along its last axis, looking only where k is true."
    v=np.sort(np.where(k,e,np.inf),-1); n=np.maximum(k.sum(-1),1); return (np.take_along_axis(v,((n-1)//2)[...,None],-1)+np.take_along_axis(v,(n//2)[...,None],-1))[...,0]/2
def fits(S,a,r,hips=True,only=None):
    "The best gable each way, hip, lean-to and flat roof over one rectangle."
    u=S.turned(a); n=S.n; k=(u[0][:n]>r[0])&(u[0][:n]<r[2])&(u[1][:n]>r[1])&(u[1][:n]<r[3])&(S.w>.5); out=[]
    j=np.where(k)[0] if only is None else only
    if len(j)<7: return out
    j=j[::max(1,len(j)//260)]
    z=S.z[j]; rate=lambda e:(e*e/(e*e+.2)).sum(-1); U=(u[0][j],u[1][j]); sl=np.array([.12,.2,.28,.35,.42,.5,.58,.67,.75,.85,1.,1.2])
    for ax in(0,1):
        v=U[ax]; lo,hi=r[ax],r[ax+2]; w=hi-lo
        if w<6: continue
        mid=(lo+hi)/2+np.linspace(-.18,.18,7)*w; D=-sl[None,:,None]*abs(v-mid[:,None,None]); h=np.median(z-D,-1); E=rate(z-D-h[...,None])
        for _ in range(2):
            i=np.unravel_index(E.argmin(),E.shape); 
            s0,m0=sl[i[1]] if E.shape[1]==len(sl) else sl2[i[1]],mid[i[0]]; h0=h[i]; sl2=s0+np.linspace(-.05,.05,5); mid=m0+np.linspace(-.03,.03,5)*w; D=-sl2[None,:,None]*abs(v-mid[:,None,None]); e=z-D; near=abs(e-h0)<1.5; h=np.where(near.sum(-1)>3,middle(e,near),h0); E=rate(e-h[...,None])
        i=np.unravel_index(E.argmin(),E.shape); s0,m0,h0=sl2[i[1]],mid[i[0]],h[i]; P=[(ax,s0,h0-s0*m0),(ax,-s0,h0+s0*m0)]; out.append(Roof(a,r,P))
        if hips:
            o=1-ax; e0=h0-s0*w/2; A=(o,s0,e0-s0*r[o]); B=(o,-s0,e0+s0*r[o+2]); out+=[Roof(a,r,P+[A,B]),Roof(a,r,P+[A]),Roof(a,r,P+[B])]
        for sg in(1,-1):
            D=sg*sl[:,None]*v; h=np.median(z-D,-1); i=rate(z-D-h[:,None]).argmin()
            if sl[i]<.9: out.append(Roof(a,r,[(ax,sg*sl[i],h[i])]))
    out.append(Roof(a,r,[(0,0.,float(np.median(z)))])); return out
def rects(poly):
    "Every large rectangle that fits inside the outline."
    from shapely.geometry import box
    def snap(v):
        v=sorted(v); o=[[v[0]]]
        for q in v[1:]: (o[-1].append(q) if q-o[-1][-1]<2 else o.append([q]))
        return [sum(g)/len(g) for g in o]
    c=list(poly.simplify(1).exterior.coords); X,Y=snap([p[0] for p in c]),snap([p[1] for p in c])
    if len(X)>14 or len(Y)>14: return []
    out=[]; big=poly.buffer(.8)
    for i in range(len(X)):
        for j in range(i+1,len(X)):
            for k in range(len(Y)):
                for l in range(k+1,len(Y)):
                    w,h=X[j]-X[i],Y[l]-Y[k]
                    if min(w,h)<8 or w*h<110: continue
                    b=box(X[i],Y[k],X[j],Y[l])
                    if big.intersection(b).area>.95*b.area: out.append((w*h,(X[i]-OVER,Y[k]-OVER,X[j]+OVER,Y[l]+OVER)))
    out.sort(reverse=True); return [r for _,r in out[:36]]
def leftover(S,t,a,g0):
    "Touching groups of roof points that the blocks so far don't explain."
    from fit import comps,span
    n=S.n; e=S.z[:n]-t[:n]; on=t[:n]>-50; u=S.turned(a); out=[]; near=(S.w>.3)
    for m,least in((on&(e>.7),.6),(on&(e<-.7),.6),(~on,.6),(~on|(e>.7),1.)):
        k=np.where(m&near)[0]
        if len(k)<S.least*least: continue
        W=np.c_[u[0][k],u[1][k]]; C=comps(W,g0); q=np.bincount(C)
        for c in q.argsort()[::-1][:3]:
            if c==0 or q[c]<max(6,S.least*least): continue
            i=W[C==c]; lo,hi=np.percentile(i,3,0),np.percentile(i,97,0)
            if min(hi-lo)>2.6: out.append(((lo[0]-.8,lo[1]-.8,hi[0]+.8,hi[1]+.8),k[C==c]))
    return out
def moves(b,fine):
    st=(.4,1.) if fine else (1.,2.5,6.)
    for i in range(4):
        for d in st:
            for sg in(1,-1):
                c=b.copy(); c.r[i]+=sg*d
                if c.r[2]-c.r[0]>4 and c.r[3]-c.r[1]>4: yield c
    mid=((b.r[0]+b.r[2])/2,(b.r[1]+b.r[3])/2); two=[i for i,p in enumerate(b.P) if p[0]==b.P[0][0]]; pair=len(b.P)>1 and len(two)==2 and b.P[0][1]*b.P[1][1]<0
    for d in((.12,.35) if fine else (.3,.8,2.)): # up and down
        for sg in(d,-d): c=b.copy(); c.P=[(p[0],p[1],p[2]+sg) for p in b.P]; yield c
    if pair:
        ax,s1,c1=b.P[0]; _,s2,c2=b.P[1]; rd=(c2-c1)/(s1-s2); top=s1*rd+c1
        for d in((.3,.8) if fine else (1.,3.)): # slide the ridge
            for sg in(d,-d): c=b.copy(); c.P[0]=(ax,s1,c1-s1*sg); c.P[1]=(ax,s2,c2-s2*sg); yield c
        for d in((.015,.04) if fine else (.05,.14)): # pitch, about a line a third of the way down
            for sg in(d,-d):
                if min(abs(s1),abs(s2))+sg<.06: continue
                w=(b.r[ax+2]-b.r[ax])/6; c=b.copy(); k1=s1+math.copysign(sg,s1); k2=s2+math.copysign(sg,s2); t2=top+sg*w; c.P[0]=(ax,k1,t2-k1*rd); c.P[1]=(ax,k2,t2-k2*rd)
                for j in range(2,len(b.P)): p=b.P[j]; k=p[1]+math.copysign(sg,p[1]); e=b.r[p[0]] if p[1]>0 else b.r[p[0]+2]; c.P[j]=(p[0],k,p[1]*e+p[2]-k*e+(t2-top)-sg*(b.r[ax+2]-b.r[ax])/2)
                yield c
        o=1-ax; s=(abs(s1)+abs(s2))/2
        if s>.1:
            e0=top-s*(b.r[ax+2]-b.r[ax])/2
            for sg in(1,-1): # hip an end, or square it off
                h=[i for i,p in enumerate(b.P) if p[0]==o and p[1]*sg>0]; c=b.copy()
                if h: c.P=[p for i,p in enumerate(b.P) if i not in h]
                else: e=b.r[o] if sg>0 else b.r[o+2]; c.P.append((o,s*sg,e0-s*sg*e))
                yield c
        for i in range(2,len(b.P)): # slide a hip
            for d in((.4,1.) if fine else (2.,)):
                for sg in(d,-d): c=b.copy(); p=c.P[i]; c.P[i]=(p[0],p[1],p[2]+sg*abs(p[1])); yield c
    elif len(b.P)==1:
        ax,s,h=b.P[0]
        for d in((.02,) if fine else (.06,)):
            for sg in(d,-d):
                for a2 in((ax,) if abs(s)>.02 else (0,1)): c=b.copy(); m=mid[a2]; c.P=[(a2,(s if a2==ax else 0)+sg,h-sg*m)]; yield c
def refit(S,b,t,z):
    "Least squares on the points each slope already owns. Two slopes of nearly one pitch share it."
    n=S.n; on=(z[:n]>=t[:n])&(S.w>.5)&(abs(S.z[:n]-z[:n])<1.1); u=S.turned(b.a); V=np.array([k*u[ax][:n]+h for ax,k,h in b.P]); own=V.argmin(0); c=b.copy(); D=[]
    for j,(ax,k,h) in enumerate(b.P):
        i=on&(own==j); D.append((u[ax][:n][i],S.z[:n][i]))
        if i.sum()<8 or abs(k)<.01:
            if i.sum()>=8: c.P[j]=(ax,k,float(np.median(D[j][1]-k*D[j][0])))
            continue
        x,y=D[j]
        if x.std()<1: continue
        k2,h2=np.polyfit(x,y,1)
        if k2*k>0 and abs(k2-k)<.25: c.P[j]=(ax,float(k2),float(h2))
    if len(b.P)>1 and c.P[0][0]==c.P[1][0]:
        s1,s2=c.P[0][1],c.P[1][1]
        if s1*s2<0 and abs(s1+s2)<.13*abs(s1)+.03 and min(len(D[0][0]),len(D[1][0]))>7:
            a=np.r_[D[0][0]-D[0][0].mean(),-(D[1][0]-D[1][0].mean())]; q=np.r_[D[0][1]-D[0][1].mean(),D[1][1]-D[1][1].mean()]; s=float((a*q).sum()/(a*a).sum())
            if s*s1>0: c.P[0]=(c.P[0][0],s,float(D[0][1].mean()-s*D[0][0].mean())); c.P[1]=(c.P[1][0],-s,float(D[1][1].mean()+s*D[1][0].mean()))
    return c
def polish(S,L,rounds=6):
    M=np.array([S.row(b) for b in L]); now=S.cost(M.max(0))+S.tax(L)+S.law(L)
    for n in range(rounds):
        was=now; fine=n>0
        if S.left<0: break
        for i in range(len(L)):
            R=rest(M,i); others=S.tax(L[:i]+L[i+1:])
            others_odd=S.rule.pairs(L[:i]+L[i+1:]) if S.strict else 0.; near_by=L[:i]+L[i+1:]
            def go(c):
                nonlocal now
                z=S.row(c); v=S.cost(np.maximum(R,z))+S.tax([c])+others
                if v>=now-.02: return
                v+=S.law1(c,near_by,others_odd,now-v)
                if v<now-.02: now=v; L[i]=c; M[i]=z; return True
            go(refit(S,L[i],R,M[i]))
            for _ in range(2):
                hit=False
                C=list(moves(L[i],fine)); V=S.costs(C,R)+[S.tax([c]) for c in C]+others
                for k in V.argsort(kind='stable'): # best first, so the slower roof rules are asked about few of them
                    if V[k]>=now-.02: break
                    v=V[k]+S.law1(C[k],near_by,others_odd,now-V[k])
                    if v<now-.02: now=v; L[i]=C[k]; M[i]=S.row(C[k]); hit=True
                if not hit: break
            go(refit(S,L[i],R,M[i]))
            for f in(rules.even,rules.lineup,rules.buried) if S.strict else():
                for c in list(f(L[i],L)): go(c)
        i=0
        while len(L)>1 and i<len(L): # anything the roof does as well without
            v=S.cost(rest(M,i))+S.tax(L[:i]+L[i+1:])+S.law(L[:i]+L[i+1:])
            if v<now: now=v; L.pop(i); M=np.delete(M,i,0)
            else: i+=1
        if was-now<max(.3,.002*was) and fine: break
    return L,now
def grow(S,L,pool,g0,turns,most=10):
    "Keep adding whichever block lowers the cost most."
    L=[b.copy() for b in L]; now=1e18
    if L: L,now=polish(S,L,2)
    while len(L)<most and S.left>0:
        t=np.array([S.row(b) for b in L]).max(0) if L else np.full(len(S.x),-99.); now=S.cost(t)+S.tax(L)
        full=np.array([S.row(b) for b in L]) if L else None; C=[(v+S.tax([b]),n,[*L,b]) for n,(b,v) in enumerate(zip(pool,S.each_cost(pool,t)))]; tl=S.tax(L); C=[(v+tl,n,T) for v,n,T in C]
        for a in turns:
            for r,who in leftover(S,t,a,g0):
                new=fits(S,a,r)+fits(S,a,r,only=who); who_z=np.median(S.z[who]-t[who])
                if who_z<0 and L: # a lower roof hides under a block that runs too far: cut that block back to where this one starts
                    i=int(np.bincount(full[:,who].argmax(0)).argmax()); b=L[i]
                    if b.a==a:
                        R=rest(full,i)
                        for side in range(4):
                            c=b.copy(); c.r[side]=r[(side+2)%4]
                            if c.r[2]-c.r[0]<5 or c.r[3]-c.r[1]<5: continue
                            z=np.maximum(R,S.row(c)); q=list(r); q[side]=max(q[side],b.r[side]) if side>1 else min(q[side],b.r[side]); more=new+fits(S,a,q); more.append(Roof(a,q,b.P)); others=L[:i]+[c]+L[i+1:]; to=S.tax(others)
                            for d in(-.3,-.8,-1.5,-2.5): more.append(Roof(a,q,[(p[0],p[1],p[2]+d) for p in b.P]))
                            for j,(ax,k,h) in enumerate(b.P): # only one slope differs: the rest of the cross-section carries on
                                if ax==side%2: continue
                                g=S.turned(a)[ax][who]; P=list(b.P); P[j]=(ax,k,float(np.median(S.z[who]-k*g))); w=list(b.r); w[side]=q[side]; w[(side+2)%4]=q[(side+2)%4]; more.append(Roof(a,w,P))
                                if np.ptp(g)>5: k2,h2=np.polyfit(g,S.z[who],1); more.append(Roof(a,w,[(ax,float(k2),float(h2)) if n==j else p for n,p in enumerate(b.P)])) if k2*k>0 else 0
                            C+=[(v+S.tax([e])+to,1e6+len(C),[*others,e]) for e,v in zip(more,S.each_cost(more,z))]
                C+=[(v+S.tax([e])+tl,1e6+len(C),[*L,e]) for e,v in zip(new,S.each_cost(new,t))]
        if not C: break
        C.sort(key=lambda c:c[:2]); ok=False; seen=[]
        for v,_,T0 in C[:60]:
            if v>now+S.each*.6 or len(seen)>6: break
            m=[(p+q)/2 for p,q in zip(T0[-1].r[:2],T0[-1].r[2:])]
            if sum(abs(m[0]-o[0])+abs(m[1]-o[1])<4 for o in seen)>1: continue # two tries at one spot are enough
            seen.append(m); T,w=polish(S,[q.copy() for q in T0],2)
            if w<now-.5: L,now,ok=T,w,True; break
        if not ok: break
    return L,now
def merge(S,L,now):
    "Two roofs on one ridge line are usually one roof."
    again=True
    while again and len(L)>1 and S.left>0:
        again=False
        for i in range(len(L)):
            for j in range(len(L)):
                a,b=L[i],L[j]
                if i==j or a.a!=b.a or len(a.P)<2 or len(b.P)<2 or a.P[0][0]!=b.P[0][0]: continue
                ax=a.P[0][0]
                if min(a.r[ax+2],b.r[ax+2])-max(a.r[ax],b.r[ax])<4: continue
                c=Roof(a.a,[min(a.r[0],b.r[0]),min(a.r[1],b.r[1]),max(a.r[2],b.r[2]),max(a.r[3],b.r[3])],a.P[:2]); c.r[ax],c.r[ax+2]=a.r[ax],a.r[ax+2]
                for gone in((i,j),(i,)): # one roof instead of two, or this one carried on past the other
                    T,w=polish(S,[*(q.copy() for k,q in enumerate(L) if k not in gone),c.copy()],3)
                    if w<now-.2: L,now,again=T,w,True; break
                if again: break
            if again: break
    return L,now
def tidy(S,L):
    "Line up edges that nearly line up. Houses are built that way, and the scan can't tell a few inches."
    now=S.cost(np.array([S.row(b) for b in L]).max(0)); 
    for i,b in enumerate(L):
        for side in range(4):
            ax=side%2; own=b.r[side]; C=[o.r[q] for j,o in enumerate(L) if j!=i and o.a==b.a for q in(ax,ax+2) if .01<abs(o.r[q]-own)<1.8]
            for v in sorted(C,key=lambda v:abs(v-own)):
                c=b.copy(); c.r[side]=v
                if c.r[ax+2]-c.r[ax]<4: continue
                T=L[:i]+[c]+L[i+1:]; w=S.cost(np.array([S.row(q) for q in T]).max(0))
                if w<now+.3*S.each: L=T; b=c; now=w; break
    return L
def lift(F):
    "A slope carried on so far that it dives toward the ground stops at eave height. This only ever happens where another roof hides it."
    for b in F['blocks']:
        for side in range(4):
            ax=side%2; d=-1 if side<2 else 1
            while b.r[ax+2]-b.r[ax]>5:
                m=np.linspace(b.r[1-ax]+.5,b.r[3-ax]-.5,7); e=np.full(7,b.r[side]); z=b.z(*b.at(*((e,m) if ax==0 else (m,e))))
                if np.median(z)>6.5 or max(float(b.z(*b.at(*((e-d*1.,m) if ax==0 else (m,e-d*1.)))).max()),0)<=float(z.max())+.05: break
                b.r[side]-=d*.5
def eaves(F,keep):
    """Put every open edge where the scan changes from roof to ground: the line that leaves the fewest roof points outside and takes the fewest ground points in. Edges in one line, and the two eaves of one gable, move together. Only real ground counts: the laser also hits the walls under the eaves, and those hits would stop the roof at the wall."""
    from fit import top
    L=F['blocks']; x,y,z=F['x'][keep],F['y'][keep],F['z'][keep]; n=contains_xy(F['outline'].buffer(3),x,y); x,y,z=x[n],y[n],z[n]; lx,ly,lz,gr=F['low']; lx,ly,lz=lx[gr],ly[gr],lz[gr]; share=float(keep.mean()); S=np.arange(-3,4.01,.1)
    def other(b,x,y): rest=[o for o in L if o is not b]; return top(rest,x,y)[0] if rest else np.full(len(x),-99.)
    sides=[(i,s) for i in range(len(L)) for s in range(4)]; boss={t:t for t in sides}
    def root(t):
        while boss[t]!=t: t=boss[t]
        return t
    for a in sides:
        for b in sides:
            A,B=L[a[0]],L[b[0]]
            if a<b and A.a==B.a and a[1]==b[1] and abs(A.r[a[1]]-B.r[b[1]])<.05: boss[root(b)]=root(a)
    for i,b in enumerate(L):
        q=of(b)
        if rules.pair(q) and abs(rules.eaves(q)[0]-rules.eaves(q)[1])<.06: ax=q.P[0][0]; boss[root((i,ax+2))]=root((i,ax))
    groups={}
    for t in sides: groups.setdefault(root(t),[]).append(t)
    near=[(other(b,x,y),other(b,lx,ly),b.own(x,y),b.own(lx,ly)) for b in L]
    done=[]
    for G in groups.values():
        cost=np.zeros(len(S)); seen=0.
        for i,side in G:
            b=L[i]; t,tl,u,v=near[i]; ax=side%2; d=-1 if side<2 else 1; e=b.r[side]; lo,hi=b.r[1-ax]+.3,b.r[3-ax]-.3
            m=np.arange(lo,hi+.01,1.) if hi>lo else np.array([]) # leave alone the stretch where this edge runs into another block
            if not len(m): continue
            w=b.at(*((np.full(len(m),e+d*.6),m) if ax==0 else (m,np.full(len(m),e+d*.6)))); free=other(b,*w)<-50
            if free.mean()<.4: 
                continue
            fr=lambda o: free[np.clip(((o-lo)).astype(int),0,len(m)-1)]
            k=(u[1-ax]>lo)&(u[1-ax]<hi)&(abs(b.z(x,y)-z)<.6)&(t<z-.7); p=((u[ax]-e)*d)[k&fr(u[1-ax])]; k=(v[1-ax]>lo)&(v[1-ax]<hi)&(lz<b.z(lx,ly)-3)&(tl<-50); q=((v[ax]-e)*d)[k&fr(v[1-ax])]
            p,q=np.sort(p[abs(p)<5]),np.sort(q[abs(q)<5]); seen+=len(p)+share*len(q); cost+=len(p)-np.searchsorted(p,S,'right')+share*np.searchsorted(q,S)
        if seen<5: continue
        cost=cost+.1*abs(S); best=S[cost<=cost.min()+.25]; s=float(best[abs(best-np.median(best)).argmin()])
        if cost[abs(S).argmin()]-cost.min()<1: s=0.
        if any(L[i].r[q%2+2]-L[i].r[q%2]+2*min(0,s)<4 for i,q in G): continue
        for i,side in G: L[i].r[side]+=(-1 if side<2 else 1)*s
        done.append(G)
    F['spot']=w=spot(F)
    x,y,z=F['x'],F['y'],F['z']; k=~F['once']; x,y,z=x[k],y[k],z[k]; new=[]
    for G in done: # then each line by its own split pulses, as far as it has enough of them
        D=[]
        for i,side in G:
            b=L[i]; ax=side%2; d=-1 if side<2 else 1; u=b.own(x,y); e=(u[ax]-b.r[side])*d; k=(u[1-ax]>b.r[1-ax]+1.5)&(u[1-ax]<b.r[3-ax]-1.5)&(abs(e)<2.5)&(abs(b.z(x,y)-z)<.6)&(other(b,x,y)<z-.7); D.append(e[k])
        D=np.concatenate(D); c=-w
        for _ in range(4): D2=D[abs(D-c)<1.3]; c=(np.median(D2)*len(D2)-12*w)/(len(D2)+12) if len(D2) else -w
        new.append(float(np.clip(c,-1.2,.6)))
    for G,c in zip(done,new):
        for i,side in G:
            b=L[i]; ax=side%2
            if b.r[ax+2]-b.r[ax]>5: b.r[side]+=(-1 if side<2 else 1)*c
def spot(F):
    """How far past the true edge the roof seems to go, in feet. The laser's spot is a foot or more wide, so it still finds the roof when its middle is already over the yard. Pulses that hit the roof and then the ground are the ones split by the edge, so the true edge runs through the middle of them."""
    U=unary_union([b.poly() for b in F['blocks']]); x,y,z=F['x'],F['y'],F['z']; k=~F['once']&contains_xy(U.buffer(3),x,y)&~contains_xy(U.buffer(-3),x,y); x,y,z=x[k],y[k],z[k]; t=np.full(len(x),-99.)
    for b in F['blocks']: m=b.inside(x,y,3.); t[m]=np.maximum(t[m],b.z(x,y)[m])
    k=abs(z-t)<.6; d=shapely.distance(shapely.points(x[k],y[k]),U.boundary); d=np.where(contains_xy(U,x[k],y[k]),d,-d); n=len(d)
    return float(np.clip((np.median(d)*n+.55*25)/(n+25) if n else .55,0.,.9)) # few split pulses say little, so the usual size counts as 25 of them
def check(F,held):
    """Is this the roof that is really there? The points in `held` never took part in the fit, so the roof has to predict them.
    hit: share of held points within .8 ft. patch: the biggest area, in square feet, where the scan plainly shows something else. cover, over: outline missed and overrun."""
    from fit import top,comps
    x,y,z=F['x'],F['y'],F['z']; out=F['outline']; U=unary_union([b.poly() for b in F['blocks']]); inn=contains_xy(out.buffer(-1),x,y); t,_=top(F['blocks'],x,y); e=z-t; rim=~contains_xy(U.buffer(-3.2),x,y); good=(F['flat']|F['once']&(e<1.5))&~(rim&(e<-1.5)); k=inn&good; # under the eaves the laser also catches the wall, which says nothing against the roof
    h=k&held
    hit=float((abs(e[h])<.8).mean()) if h.sum()>5 else 0.; typ=float(np.median(abs(e[h]))) if h.any() else 9.; patch=0.
    for m in(e>1,e<-1):
        i=np.where(inn&good&m&(t>-50))[0]
        if len(i)>3: C=comps(np.c_[x[i],y[i]],F['g0']*.8); patch=max(patch,np.bincount(C).max()/max(F['dens'],.02))
    A=out.area; i=np.where(inn)[0]; q=5.; cell=lambda u,v:np.floor(u/q)*1000+np.floor(v/q); gx,gy=np.meshgrid(np.arange(*out.bounds[::2],2.5),np.arange(*out.bounds[1::2],2.5)); gg=contains_xy(out.buffer(-1),gx.ravel(),gy.ravel()); hid=float((~np.isin(cell(gx.ravel()[gg],gy.ravel()[gg]),cell(x[k],y[k]))).mean()) if gg.any() else 1.
    lx,ly,lz,gr=F['low']; beyond=U.difference(out.buffer(2)); near=contains_xy(beyond,x,y)&(abs(e)<.8); loose=beyond.difference(unary_union(shapely.buffer(shapely.points(x[near],y[near]),3/max(.4,min(1.,F['dens']**.5)))) if near.any() else beyond.buffer(-1e3)).area/A
    d=max(.02,(k&~rim).sum()/max(50,U.buffer(-3.2).area)); off=held&~contains_xy(U,x,y)&contains_xy(out.buffer(1),x,y)&F['flat']&(z>6); off=float(off.sum()/max(.05,held.mean())/d/A); bare=float((contains_xy(U,lx,ly)&gr&(top(F['blocks'],lx,ly)[0]>lz+4)).sum()/d/A)
    q=dict(hit=round(hit,2),typ=round(typ,2),patch=round(patch),cover=round(float(U.buffer(.5).intersection(out).area/A),2),over=round(float(U.difference(out.buffer(2)).area/A),2),n=int(h.sum()),hid=round(hid,2),off=round(off,2),bare=round(bare,2),loose=round(float(loose),2))
    q['pass']=bool(q['n']>=12 and hit>=.85 and patch<=max(70,.045*A) and q['cover']>=.86 and loose<=.08 and q['over']<=.25 and off<=.12 and bare<=.16 and hid<=.28); return q
def again(F,A):
    """A second flight over the same house, which the fit never saw. Gives the share of its roof points within a foot of this roof, or None when it can't say: too few points, or the house wasn't there yet."""
    from fit import top
    from scipy.spatial import cKDTree
    A=A[(A[:,3]!=7)&(A[:,3]!=18)]; x,y=F['rot'](A[:,0],A[:,1]); z=A[:,2]-F['base']; U=unary_union([b.poly() for b in F['blocks']]); g=(A[:,3]==2)&contains_xy(U.buffer(25),x,y)&~contains_xy(U.buffer(3),x,y); k=(A[:,3]!=2)&(A[:,5]<=1.5)&contains_xy(U.buffer(-3),x,y)
    if k.sum()<60 or g.sum()<20: return None
    z=z-np.median(z[g]-F['ground'](x[g],y[g])); x,y,z=x[k],y[k],z[k]; t=top(F['blocks'],x,y)[0] # old surveys can sit at another height altogether, so match the ground first
    if (z>6).mean()<.5: return None
    e=z-t; e=e-np.clip(np.median(e),-1,1); return float((abs(e)<1).mean())
def solve(F,poly,keep=None,log=None):
    "Improve F in place. keep: which of its points may be used (the others are held back to test the result)."
    x,y,z=F['x'],F['y'],F['z']; k=np.ones(len(x),bool) if keep is None else keep; once=F['once']; w=np.where(F['flat'],1.,np.where(once,.6,.08)); lx,ly,lz,ground=F['low']
    u,v=shift(F['outline'],x[k],y[k],w[k],lx[ground],ly[ground]); out=translate(F['outline'],u,v); near=contains_xy(out.buffer(7),x,y); k=k&near; w=np.where(contains_xy(out.buffer(2.6),x,y),w,w*.35); n2=contains_xy(out.buffer(4),lx,ly)
    seen=k; thin=min(1.,3500/max(1,k.sum()))
    if thin<1: rng=np.random.default_rng(4); k=k&(rng.random(len(k))<thin); n2=n2&(rng.random(len(n2))<thin)
    dens,least=F['dens']*thin,max(10,int(F['least']*thin)); S=Scene(x[k],y[k],z[k],w[k],lx[n2],ly[n2],lz[n2],out,dens,least); turns=sorted({b.a for b in F['blocks']}|{0.}); pool=[q for r in rects(out) for q in fits(S,0.,r)]; old=[of(b) for b in F['blocks']]
    for b in old: pool+=fits(S,b.a,b.r)
    runs=[]
    if old: runs.append(polish(S,[b.copy() for b in old])); runs.append(grow(S,runs[0][0],pool,F['g0'],turns))
    runs.append(grow(S,[],pool,F['g0'],turns)); runs.sort(key=lambda t:t[1]); L,end=merge(S,*polish(S,runs[0][0],8)); judge=lambda L: check(dict(F,blocks=[b.block() for b in L],outline=out),seen); free=judge(L); was=L; S.left=WORK[1]
    for S.strict in(1.,.5,.25): # now hold it to how roofs are built, and only loosen that if the scan plainly disagrees
        T=[]
        for start in(was,runs[1][0]) if len(runs)>1 and runs[1][1]<runs[0][1]+2*S.each else (was,): T.append(merge(S,*polish(S,[b.copy() for b in start],8)))
        L,end=min(T,key=lambda t:t[1])
        q=judge(L)
        if q['hit']>=free['hit']-.035 and q['patch']<=max(50,free['patch']+20): break
        S.left=WORK[2]
    if log is not None: log.update(costs=[round(r[1],1) for r in runs]+[round(end,1)],shift=(u,v))
    L.sort(key=lambda b:-b.area()); F['blocks']=[b.block() for b in L]; F['outline']=out; F['moved']=(u,v); F['cost']=end; F['scene']=S; lift(F); eaves(F,keep if keep is not None else np.ones(len(x),bool)); return F
