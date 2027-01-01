"The fit's inner loops in C (inner.c), or None where the built file can't be loaded, and then numpy does the same sums."
import ctypes, os, numpy as np
D=ctypes.POINTER(ctypes.c_double); p=lambda a:a.ctypes.data_as(D); C=None
try:
    if not os.environ.get('SLOW'): C=ctypes.CDLL(os.path.dirname(os.path.abspath(__file__))+'/inner.so'); C.costs.restype=C.joints.restype=None
except OSError: pass
d,i=ctypes.c_double,ctypes.c_int
def pack(L):
    "Planes and rectangles of some blocks as arrays."
    w=max(len(b.P) for b in L); P=np.zeros((len(L),w,3)); P[:,:,2]=1e9
    for n,b in enumerate(L):
        for j,(ax,k,h) in enumerate(b.P): P[n,j,ax]=k; P[n,j,2]=h
    return w,P,np.array([b.r for b in L],float)
def costs(S,u,v,R,L):
    w,P,r=pack(L); out=np.empty(len(L)); C.costs(i(len(u)),i(S.n),i(S.m),p(u),p(v),p(S.z),p(S.w),p(S.cov),d(S.lw),d(S.unc),p(R),i(len(L)),i(w),p(P),p(r),p(out)); return out
def joints(shape,UV,L):
    w,P,r=pack(L); n=len(L); out=np.empty(3); own=np.empty(shape,np.int32); A=D*n
    C.joints(i(shape[0]),i(shape[1]),i(n),i(w),A(*[p(u) for u,_ in UV]),A(*[p(v) for _,v in UV]),p(P),p(r),own.ctypes.data_as(ctypes.POINTER(i)),p(out)); return tuple(map(float,out))
