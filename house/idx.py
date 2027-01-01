import ov,io,time,json,sys
import pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
def build(rel,th,extra=()):
    L=ov.ls(f'release/{rel}/theme={th}/'); rows=[]
    def one(x):
        k,n,f=ov.footer(x); m=pq.read_metadata(io.BytesIO(b'PAR1'+f)); o=[]
        for g in range(m.num_row_groups):
            rg=m.row_group(g); c={rg.column(i).path_in_schema:rg.column(i) for i in range(rg.num_columns)}; s=lambda n:c[n].statistics
            o.append([g,s('bbox.xmin').min,s('bbox.ymin').min,s('bbox.xmax').max,s('bbox.ymax').max]+[v for e in extra for v in ((s(e).min,s(e).max) if s(e) and s(e).has_min_max else (None,None))])
        return dict(key=k,size=n,foot=len(f),rg=o)
    def us(g): return g[1]<-64 and g[3]>-180 and g[4]>18 and g[2]<72 and (len(g)<9 or g[7] is None or g[7]<='US'<=g[8])
    with ThreadPoolExecutor(24) as P: out=[{**f,'rg':[g for g in f['rg'] if us(g)]} for f in P.map(one,L)]
    return [f for f in out if f['rg']]
def all_(r=None):
    r=r or ov.releases()[-1]; return dict(release=r,b=build(r,'buildings/type=building'),a=build(r,'addresses/type=address',('postcode','country')),r=build(r,'transportation/type=segment'))
if __name__=='__main__':
    import os; t=time.time(); json.dump(all_(),open(os.path.dirname(os.path.abspath(__file__))+'/index.json','w'),separators=(',',':')); print(round(time.time()-t),'seconds')
