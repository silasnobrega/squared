# Overture Maps on S3, read with plain HTTPS range requests: an index of row groups once per release, then only the row groups near a point.
import requests, io, re, struct, sys, json, time, os
import pyarrow.parquet as pq, pyarrow as pa
from concurrent.futures import ThreadPoolExecutor
B='https://overturemaps-us-west-2.s3.amazonaws.com/'
class Again(requests.Session): # a dropped connection is worth two more tries
    def get(s,*a,**k):
        for n in range(3):
            try: return super().get(*a,**k)
            except requests.exceptions.RequestException:
                if n==2: raise
S=Again(); S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=40,max_retries=4))
def rng(key,a,b): r=S.get(B+key,headers={'Range':f'bytes={a}-{b}'},timeout=60); r.raise_for_status(); return r.content
def ls(prefix):
    out=[];tok=None
    while 1:
        r=S.get(B,params={'list-type':2,'prefix':prefix,**({'continuation-token':tok} if tok else {})},timeout=60).text
        out+=[(k,int(z)) for k,z in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',r)]
        m=re.search(r'<NextContinuationToken>([^<]+)',r)
        if not m: return out
        tok=m[1]
def releases(): return sorted(re.findall(r'<Prefix>release/([^<]+)/</Prefix>',S.get(B,params={'list-type':2,'delimiter':'/','prefix':'release/'},timeout=60).text))
class F(io.RawIOBase):
    def __init__(s,key,size): s.k,s.n,s.p=key,size,0
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s): return s.p
    def readinto(s,b):
        if s.p>=s.n: return 0
        d=rng(s.k,s.p,min(s.n,s.p+len(b))-1); b[:len(d)]=d; s.p+=len(d); return len(d)
def footer(x):
    k,n=x; t=rng(k,n-8,n-1); L=struct.unpack('<I',t[:4])[0]; return k,n,rng(k,n-8-L,n-1)
