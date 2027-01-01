"""Where the driveway is. Asphalt, concrete and grass send back different amounts of the scanner's light, so a driveway shows as an even strip of ground that runs from the street to the house.
What it runs up to is the best evidence there is from the air for a garage door."""
import math,numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely import contains_xy
CELL=2.
class Yard:
    def __init__(s,x,y,A,roof,road,mid,R=100):
        "x,y: the scan's points in the drawing's feet. road: the street's middle line there."
        s.ok=False
        if A.shape[1]<7: return
        g=(A[:,3]==2)&(A[:,5]==1)&(np.hypot(x-mid[0],y-mid[1])<R*1.45)
        if g.sum()<1500 or A[g,6].std()<1e-6: return
        s.x0,s.y0=mid[0]-R,mid[1]-R; s.n=n=int(2*R/CELL); c=(np.arange(n)+.5)*CELL; X,Y=np.meshgrid(s.x0+c,s.y0+c); d,i=cKDTree(np.c_[x[g],y[g]]).query(np.c_[X.ravel(),Y.ravel()],k=5,workers=1)
        v=np.median(A[g,6][i],1); v[d[:,2]>4.5]=np.nan; v=v.reshape(n,n); v[contains_xy(roof.buffer(-.5),X,Y)]=np.nan
        if np.isfinite(v).mean()<.35: return
        lo,hi=np.nanpercentile(v,(4,96))
        if hi-lo<1e-6: return
        v=np.clip((v-lo)/(hi-lo),0,1); hole=np.isnan(v); s.v=nd.median_filter(np.where(hole,9,v),3); s.v[s.v>5]=np.nan; s.v[hole]=np.nan
        from shapely import distance,points
        s.street=distance(road,points(X,Y))<21 if road is not None else np.zeros((n,n),bool); s.ok=bool(s.street.any())
    def at(s,x,y):
        i,j=((np.asarray(x)-s.x0)/CELL).astype(int),((np.asarray(y)-s.y0)/CELL).astype(int); k=(i>=0)&(j>=0)&(i<s.n)&(j<s.n); return i,j,k
    def leads(s,a,n,w):
        """Does a drive run from the street up to this stretch of wall? a: its middle, n: the way it faces, w: its width. Gives how clearly it stands out from the yard (0 for no), and its width."""
        t=(-n[1],n[0]); P,Q=np.meshgrid(np.arange(-w/2+1,w/2-.9,1.5),np.arange(3,22,1.5)); x,y=a[0]+t[0]*P+n[0]*Q,a[1]+t[1]*P+n[1]*Q; i,j,k=s.at(x,y)
        if not k.all(): return 0,0
        v=s.v[j,i]; f=np.isfinite(v)
        if f.mean()<.7: return 0,0
        m=np.median(v[f]); even=(abs(v-m)<.15)|~f
        if even.mean()<.85 or even[:4].mean()<.7: return 0,0
        patch=lambda M:nd.label(nd.binary_opening(M&np.isfinite(s.v),np.ones((2,2))))[0]; L=patch(abs(s.v-m)<.15); l=L[j,i]; l=l[l>0]
        if not len(l): return 0,0
        c=np.bincount(l).argmax(); D=L==c
        if (l==c).mean()<.6: return 0,0
        if not (D&s.street).any(): return 0,0
        yard=np.isfinite(s.v)&~s.street; share=(D&yard).sum()/max(1,yard.sum())
        if share>.3: return 0,0
        # a drive is darker than the grass beside it, on every side that can be seen
        edge=[]; wide=w
        for side in(-1,1):
            for far in np.arange(w/2+1,w/2+25,2):
                q=np.arange(8,24,2.); i,j,k=s.at(a[0]+side*t[0]*far+n[0]*q,a[1]+side*t[1]*far+n[1]*q); i,j=i[k],j[k]; o=~s.street[j,i]; i,j=i[o],j[o]
                if len(i)<3: break
                if D[j,i].mean()<.35:
                    z=s.v[j,i]
                    if np.isfinite(z).sum()>2: edge.append(np.nanmedian(z)-m)
                    break
                wide+=2
            else: return 0,0 # too wide to be a drive
        return (float(min(edge)),wide) if edge and min(edge)>.13 else (0,0)
    def plain(s,a,n,w):
        "Is the ground before this stretch of wall clearly the same as the ground on both sides of it, so that no drive comes up to it?"
        t=(-n[1],n[0]); q=np.arange(5,22,2.); M=[]
        for c in(0,-w/2-7,w/2+7):
            i,j,k=s.at(*(a[h]+t[h]*(c+np.arange(-3,4,2.)[:,None])+n[h]*q for h in(0,1))); z=s.v[j[k],i[k]]
            if len(z)<20 or np.isfinite(z).mean()<.6: return False
            M.append((np.nanmedian(z),np.nanpercentile(z,75)-np.nanpercentile(z,25)))
        return all(abs(m[0]-M[0][0])<.1 and m[1]<.2 for m in M)
