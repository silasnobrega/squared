"""How roofs are really built, as one number the fit has to keep low. The scan sets sizes, heights and pitches; these rules decide between shapes that fit it almost equally well.
A gable is the same on both sides. Parts that nearly line up do line up. A wing runs into the roof it meets until it is buried. Two roofs meet in a valley, or one stands clearly above the other: a one foot ledge in the middle of a roof is a mistake."""
import numpy as np, math
import fast
Q=1.3 # feet between looks
class Rules:
    def __init__(s,poly,each):
        b=poly.bounds; x,y=np.arange(b[0]-5,b[2]+5,Q),np.arange(b[1]-5,b[3]+5,Q); gx,gy=np.meshgrid(x,y); s.shape=gx.shape; s.x,s.y=gx.ravel(),gy.ravel(); s.each=each; s.f={}; s.seen={}
    def turned(s,a):
        if a not in s.f: c,t=math.cos(a),math.sin(a); s.f[a]=(s.x*c+s.y*t,s.y*c-s.x*t) if a else (s.x,s.y)
        return s.f[a]
    def row(s,b):
        "A block's surface carried on past its edges, and where the block really is."
        k=(b.a,*b.r,*b.P)
        if k in s.seen: return s.seen[k]
        u=s.turned(b.a); z=np.min([k2*u[ax]+h for ax,k2,h in b.P],axis=0); r=b.r; i=(u[0]>=r[0])&(u[0]<=r[2])&(u[1]>=r[1])&(u[1]<=r[3])
        if len(s.seen)>4000: s.seen.clear()
        s.seen[k]=z,i; return z,i
    def joints(s,L):
        "Feet of ledge, each counted by how unlikely its height is; feet of any joint; and slots left open between two parts."
        if len(L)<2: return 0.,0.,0.
        if fast.C: return fast.joints(s.shape,[s.turned(b.a) for b in L],L)
        R=[s.row(b) for b in L]; Z=np.array([r[0] for r in R]); I=np.array([r[1] for r in R]); T=np.where(I,Z,-99.); own=T.argmax(0); on=I.any(0); n=np.arange(len(on)); W=s.shape[1]; bad=joint=0.
        ok=n%W<W-1
        for a,d in((n[ok],1),(n[:-W],W)):
            b=a+d; k=on[a]&on[b]&(own[a]!=own[b]); a,b=a[k],b[k]
            if not len(a): continue
            i,j=own[a],own[b]; p=Z[i,a]-Z[j,a]; q=Z[i,b]-Z[j,b]; h=np.where(p*q<=0,0,np.minimum(abs(p),abs(q))); bad+=np.interp(h,[.12,.4,1.8,3.5,8],[0,1,1,.15,.05]).sum(); joint+=len(a)
        G=on.reshape(s.shape); slot=0
        for A in(G,G.T): gap=~A[2:-2]; slot+=(gap&(A[1:-3]|A[:-4])&(A[3:-1]|A[4:])).sum()
        return float(bad),float(joint),float(slot)
    def pairs(s,L): return sum(odd(b) for b in L)+misses(L)
    def cost(s,L,room=1e9): return s.whole(s.pairs(L),L,room)
    def cost1(s,c,rest,known,room): "cost of c with the rest, when pairs(rest) is known."; return s.whole(known+odd(c)+sum(miss(c,o) for o in rest),[*rest,c],room)
    def whole(s,v,L,room):
        if s.each*v>=room: return s.each*v # already worse than what we have
        bad,joint,slot=s.joints(L); return s.each*(v+.07*Q*bad+.006*Q*joint+.06*Q*Q*slot)
def pair(b): return len(b.P)>1 and b.P[0][0]==b.P[1][0] and b.P[0][1]*b.P[1][1]<0
def ridge(b): (ax,s1,c1),(_,s2,c2)=b.P[:2]; x=(c2-c1)/(s1-s2); return ax,x,s1*x+c1
def eaves(b): ax,s1,c1=b.P[0]; _,s2,c2=b.P[1]; lo,hi=b.r[ax],b.r[ax+2]; return (s1*lo+c1,s2*hi+c2) if s1>0 else (s2*lo+c2,s1*hi+c1)
def odd(b):
    "A gable whose two sides differ: real (a saltbox), but not common."
    if not pair(b): return 0.
    e=eaves(b); v=.3*min(1,max(0,abs(e[0]-e[1])-.05)/.5)+.3*min(1,max(0,abs(abs(b.P[0][1])-abs(b.P[1][1]))-.004)/.04)
    s=(abs(b.P[0][1])+abs(b.P[1][1]))/2
    for p in b.P[2:]: v+=.15*min(1,max(0,abs(abs(p[1])-s)-.004)/.04)
    return v
def near(d,lo,hi): d=abs(d); return 0. if d<lo or d>hi else 1.
def misses(L): return sum(miss(a,b) for i,a in enumerate(L) for b in L[:i])
def miss(a,b):
    "Edges, ridges, eaves and pitches of two blocks that almost match."
    if a.a!=b.a: return 0.
    v=0.
    for p in(0,1):
        for q in(a.r[p],a.r[p+2]):
            for w in(b.r[p],b.r[p+2]): v+=.07*(.02<=abs(q-w)<=1.6)
    if pair(a) and pair(b):
        f,g=ridge(a),ridge(b); v+=.08*near(f[2]-g[2],.02,.9)+.08*near(min(eaves(a))-min(eaves(b)),.02,1.)+.08*near(abs(a.P[0][1])-abs(b.P[0][1]),.003,.07)
        if f[0]==g[0]: v+=.12*near(f[1]-g[1],.02,1.8)
    return v
def even(b,w=None):
    "The same gable with both sides alike: ridge in the middle, one pitch. Keep the walls, or keep the ridge and move one wall."
    if not pair(b): return
    ax,x,z=ridge(b); s=(abs(b.P[0][1])+abs(b.P[1][1]))/2; lo,hi=b.r[ax],b.r[ax+2]; e=b.r[1-ax],b.r[3-ax]; z0=sum(eaves(b))/2
    for lo2,hi2,top in((lo,hi,z),(lo,hi,z0+s*(hi-lo)/2),(lo,2*x-lo,z),(2*x-hi,hi,z)):
        if hi2-lo2<4: continue
        yield gable(b,lo2,hi2,s,top)
def gable(b,lo,hi,s,top):
    "b with its two long sides at lo and hi, one pitch s and the ridge at height top. Hipped ends stay hipped."
    c=b.copy(); ax=b.P[0][0]; m=(lo+hi)/2; c.r[ax],c.r[ax+2]=lo,hi; c.P=[(ax,s,top-s*m),(ax,-s,top+s*m)]; low=top-s*(hi-lo)/2
    for p in b.P[2:]: o=p[0]; c.P.append((o,s,low-s*c.r[o]) if p[1]>0 else (o,-s,low+s*c.r[o+2]))
    return c
def lineup(b,L):
    "b moved so that one thing about it matches another block: a wall, the ridge line, or the ridge height, eave height or pitch."
    f=pair(b); me=ridge(b) if f else None; es=eaves(b) if f else None; s=abs(b.P[0][1]); out=set()
    for o in L:
        if o is b or o.a!=b.a: continue
        g=pair(o); it=ridge(o) if g else None
        for side in range(4):
            ax=side%2; V=[(o.r[ax],1.9),(o.r[ax+2],1.9)]
            if g and it[0]==ax: V.append((it[1],9.))
            for v,far in V:
                if .01<abs(v-b.r[side])<far and (side,round(v,2)) not in out:
                    out.add((side,round(v,2))); c=b.copy(); c.r[side]=v
                    if c.r[ax+2]-c.r[ax]>4:
                        yield c
                        if f and ax==me[0]: yield from list(even(c))[:2]
        if not(f and g): continue
        ax,x,z=me; lo,hi=b.r[ax],b.r[ax+2]; eo=min(eaves(o)); so=abs(o.P[0][1])
        if it[0]==ax and .01<abs(it[1]-x)<2.5: d=it[1]-x; yield gable(b,lo+d,hi+d,s,z); yield gable(b,lo,2*it[1]-lo,s,z); yield gable(b,2*it[1]-hi,hi,s,z)
        if .01<abs(it[2]-z)<1.6: yield gable(b,lo,hi,s,it[2])
        if .01<abs(eo-min(es))<1.6: yield gable(b,lo,hi,s,eo+s*(hi-lo)/2)
        if .002<abs(so-s)<.12: yield gable(b,lo,hi,so,z); yield gable(b,lo,hi,so,min(es)+so*(hi-lo)/2)
def buried(b,L):
    "An end that stops inside another block carries on to that block's ridge or far wall, where it can't be seen."
    for side in range(4):
        ax=side%2; d=-1 if side<2 else 1
        for o in L:
            if o is b or o.a!=b.a or min(b.r[3-ax],o.r[3-ax])-max(b.r[1-ax],o.r[1-ax])<3: continue
            if o.r[ax]-2.5<=b.r[side]<=o.r[ax+2]+2.5:
                V=[o.r[ax+2]if d>0 else o.r[ax]]
                if pair(o) and ridge(o)[0]==ax: V.append(ridge(o)[1])
                V.append(o.r[ax] if d>0 else o.r[ax+2])
                for v in V:
                    if abs(v-b.r[side])>.02:
                        c=b.copy(); c.r[side]=v
                        if c.r[ax+2]-c.r[ax]>4: yield c
