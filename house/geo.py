# address -> point -> building outline -> nearest street, all from Overture Maps (read straight from its public bucket; the address itself is never sent anywhere)
import ov,io,re,json,math,os
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
from shapely import wkb
from shapely.geometry import Point
ABB={'street':'st','avenue':'ave','road':'rd','lane':'ln','drive':'dr','court':'ct','circle':'cir','boulevard':'blvd','place':'pl','terrace':'ter','highway':'hwy','parkway':'pkwy','trail':'trl','way':'way','square':'sq','north':'n','south':'s','east':'e','west':'w','northeast':'ne','northwest':'nw','southeast':'se','southwest':'sw','mount':'mt','saint':'st','extension':'ext','crossing':'xing','point':'pt','ridge':'rdg','hill':'hl','hollow':'holw','valley':'vly','heights':'hts','av':'ave','turnpike':'tpke'}
STATES='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()
def norm(s): return ' '.join(ABB.get(w,w) for w in re.sub(r'[^a-z0-9 ]',' ',s.lower()).split())
FULL=dict(zip('alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,district of columbia,florida,georgia,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,new hampshire,new jersey,new mexico,new york,north carolina,north dakota,ohio,oklahoma,oregon,pennsylvania,rhode island,south carolina,south dakota,tennessee,texas,utah,vermont,virginia,washington,west virginia,wisconsin,wyoming'.split(','),'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()))
FULL={norm(k):v for k,v in FULL.items()}
def parse(a):
    "Number, then every word after it. Commas are optional: 'rest' is street and town together, and the maps decide where one ends."
    a=re.sub(r',?\s*\b(?:USA|US|United States)\.?$','',re.sub(r'\s+',' ',a.strip()),flags=re.I); z=re.search(r'\b(\d{5})(?:-\d{4})?$',a)
    b=a[:z.start()].strip(' ,') if z and z.start() else a; m=re.match(r'(\d+[A-Za-z]?(?:-\d+)?)\s+(.+)',b)
    if not m: return None
    t=re.sub(r'(?:#|\b(?:apt|unit|suite|ste)\b\.?)\s*[\w-]+','',m[2],flags=re.I); w=norm(t).split(); st=None
    for n in (3,2,1):
        if len(w)>n and ' '.join(w[-n:]) in FULL: st=FULL[' '.join(w[-n:])]; w=w[:-n]; break
    else:
        if len(w)>1 and w[-1].upper() in STATES: st=w.pop().upper()
    return dict(num=m[1].lower(),rest=w,street=' '.join(w),state=st,zip=z[1] if z and z.start() else None)
def table(f,g,cols): # one row group, a few columns
    F=ov.F(f['key'],f['size']); p=pq.ParquetFile(pa.PythonFile(io.BufferedReader(F,1<<16),mode='r'),pre_buffer=False); return p.read_row_group(g,columns=cols)
def near(I,k,x,y,r=0.0): return [(f,g) for f in I[k] for g in f['rg'] if g[1]-r<=x<=g[3]+r and g[2]-r<=y<=g[4]+r]
PL=ZP=None
def zips():
    global ZP
    if ZP is None: ZP=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/zips.json'))
    return ZP
def towns(q):
    "Every town the end of the address could name, longest name first: [(words in the street, x, y)]"
    global PL
    if PL is None: PL=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/places.json'))
    w=q['rest']; out=[]
    for i in range(1,len(w)):
        out+=[(i,p[1],p[2]) for p in PL.get(' '.join(w[i:]),[]) if not q['state'] or p[0]==q['state']][:25]
    return list(dict.fromkeys(out))
def best(q,hits):
    "hits: (street, point). The street that starts the typed words wins, the longest one first; then a street typed without its St or Ave."
    w=q['rest']; e=[h for h in hits if h[0] and w[:len(h[0].split())]==h[0].split()]
    if e: n=max(len(h[0]) for h in e); return [h for h in e if len(h[0])==n]
    core=lambda s:[x for x in s.split() if x not in TYPES] ; return [h for h in hits if len(core(h[0]))and w[:len(core(h[0]))]==core(h[0])]
TYPES=set('st ave rd ln dr ct cir blvd pl ter hwy pkwy trl way sq'.split())
def find(I,addr):
    q=parse(addr)
    if not q: return None,'That address has no house number.'
    def read(t,f): 
        T=table(t[0],t[1][0],['number','street','postcode','geometry','postal_city','address_levels']); return [(norm(r['street'] or ''),wkb.loads(r['geometry']),{norm(r['postal_city'] or '')}|{norm(v.get('value') or '') for v in r['address_levels'] or []}) for r in T.filter(f(T)).to_pylist()]
    num=lambda T:pc.equal(pc.utf8_lower(T['number']),q['num'])
    c=zips().get(q['zip']); read0=[]
    if c: # start with the map squares around the middle of the ZIP. Some counties leave the ZIP off, so a blank one counts when it is close by
        def read2(t):
            T=table(t[0],t[1][0],['number','street','postcode','geometry']); T=T.filter(num(T)); return [(norm(r['street'] or ''),wkb.loads(r['geometry']),(r['postcode'] or '')[:5]) for r in T.to_pylist()]
        L=near(I,'a',c[0],c[1],.06); L.sort(key=lambda t:(t[1][1]+t[1][3]-2*c[0])**2+(t[1][2]+t[1][4]-2*c[1])**2)
        read0=[(g,f) for f,g in L[:60]]
        with ThreadPoolExecutor(12) as P: hits=[h for H in P.map(read2,L[:60]) for h in H if h[2]==q['zip'] or not h[2] and math.hypot(h[1].x-c[0],h[1].y-c[1])<.1]
        hits.sort(key=lambda h:(h[2]!=q['zip'],math.hypot(h[1].x-c[0],h[1].y-c[1]))); e=[h for h in best(q,hits) if set(h[0].split())&TYPES]
        if e: return (e[0][1].x,e[0][1].y),None
    if q['zip']: # the rest of the ZIP: near its middle if that is known, otherwise everywhere its number could be
        L=[(f,g) for f in I['a'] for g in f['rg'] if g[7]=='US' and g[5] and g[5][:5]<=q['zip']<=g[6][:5]+'~' and (not c or (g,f) not in read0 and g[1]-.3<=c[0]<=g[3]+.3 and g[2]-.3<=c[1]<=g[4]+.3)][:24 if c else None]; L.sort(key=lambda t:(t[1][3]-t[1][1])*(t[1][4]-t[1][2])); hits=[]
        with ThreadPoolExecutor(8) as P:
            for i in range(0,len(L),8):
                for h in P.map(lambda t:read(t,lambda T:pc.and_(num(T),pc.starts_with(pc.fill_null(T['postcode'],''),q['zip']))),L[i:i+8]): hits+=h
                e=[h for h in best(q,hits) if set(h[0].split())&TYPES]
                if e: return (e[0][1].x,e[0][1].y),None
        e=best(q,hits)
        if e: return (e[0][1].x,e[0][1].y),None
    C=towns(q)
    if not C: return None,'No such address was found. Check the number, street and ZIP.' if q['zip'] else 'Add the town and state to the address.'
    R=.16; G={}; most=40 if c else 160
    for c in C:
        for t in near(I,'a',c[1],c[2],.1): G[(t[0]['key'],t[1][0])]=t
    G=sorted(G.values(),key=lambda t:min((t[1][1]+t[1][3]-2*c[1])**2+(t[1][2]+t[1][4]-2*c[2])**2 for c in C))[:most]
    with ThreadPoolExecutor(12) as P: hits=[h for L in P.map(lambda t:read(t,num),G) for h in L]
    got=[]
    far=lambda h,x,y:math.hypot((h[1].x-x)*math.cos(math.radians(y)),h[1].y-y)
    for i,x,y in C: # the town's own addresses first, then ones close to its center that the map files under a neighbor
        t=' '.join(q['rest'][i:]); own=[h for h in hits if t in h[2] and far(h,x,y)<R]
        for pool in (own,[h for h in hits if far(h,x,y)<.08]):
            e=best(dict(q,rest=q['rest'][:i]),pool)
            if e: got+=[(abs(len(h[0].split())-i),0 if pool is own else 1,far(h,x,y),h[1].x,h[1].y) for h in e]; break
    if not got: return None,'No such address was found. Check the number, street and town.'
    k=min(g[:2] for g in got); got=sorted(g for g in got if g[:2]==k)
    if not q['state'] and any(math.hypot(g[3]-got[0][3],g[4]-got[0][4])>.5 for g in got): return None,'More than one town has that address. Add the state.'
    return (got[0][3],got[0][4]),None
def buildings(I,x,y,r=.0012):
    out=[]
    for f,g in near(I,'b',x,y,r):
        T=table(f,g[0],['geometry','height','num_floors','class','roof_shape','bbox']); b=T['bbox'].combine_chunks(); 
        m=pc.and_(pc.and_(pc.greater(b.field('xmax'),x-r),pc.less(b.field('xmin'),x+r)),pc.and_(pc.greater(b.field('ymax'),y-r),pc.less(b.field('ymin'),y+r)))
        out+=[{**r0,'geometry':wkb.loads(r0['geometry'])} for r0 in T.filter(m).to_pylist()]
    return out
def roads(I,x,y,r=.002):
    out=[]
    for f,g in near(I,'r',x,y,r):
        T=table(f,g[0],['geometry','names','class','subtype','bbox']); b=T['bbox'].combine_chunks()
        m=pc.and_(pc.and_(pc.greater(b.field('xmax'),x-r),pc.less(b.field('xmin'),x+r)),pc.and_(pc.greater(b.field('ymax'),y-r),pc.less(b.field('ymin'),y+r)))
        out+=[dict(name=norm((t['names'] or {}).get('primary') or ''),cls=t['class'],line=wkb.loads(t['geometry'])) for t in T.filter(m).to_pylist() if t['subtype']=='road']
    return out
