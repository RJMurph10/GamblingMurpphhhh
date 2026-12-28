import gzip,json,glob,math,numpy as np,pandas as pd
from scipy.stats import poisson
LG=['eng.1','esp.1','ita.1','ger.1','fra.1','mex.1','uefa.champions','uefa.europa']
def dec(a):
    if a is None: return np.nan
    try: a=float(str(a).replace('EVEN','100').replace('+',''))
    except: return np.nan
    if abs(a)<100: return np.nan
    return 1+(a/100 if a>0 else 100/-a)
def nd(o):  # nested price
    if not o: return np.nan
    v=o.get('alternateDisplayValue') or o.get('american')
    d=dec(v)
    return d if d==d else (o.get('decimal') or np.nan)
def pt(o):
    if not o: return np.nan
    v=str(o.get('alternateDisplayValue') or o.get('american') or '').lower().replace('o','').replace('u','').replace('+','')
    try: return float(v)
    except: return np.nan
R=[]
for lg in LG:
    for f in sorted(glob.glob(f'/home/claude/lines/{lg}/*.gz')):
        for l in gzip.open(f,'rt'):
            g=json.loads(l)
            t={x['homeAway']:x for x in g['teams']}
            if 'home' not in t or t['home']['score'] is None: continue
            r=dict(lg=lg,id=g['id'],date=g['date'],season=g['season'],status=g['status'],type=g['type'],home=t['home']['abbr']+t['home']['id'],away=t['away']['abbr']+t['away']['id'],hn=t['home']['name'],an=t['away']['name'],hs=int(t['home']['score']),as_=int(t['away']['score']))
            C=[]
            for b in g['books']:
                h=b.get('homeTeamOdds') or {};a=b.get('awayTeamOdds') or {}
                d=dec((b.get('drawOdds') or {}).get('moneyLine'))
                x=(dec(h.get('moneyLine')),d,dec(a.get('moneyLine')))
                y=(b.get('overUnder') or np.nan,dec(b.get('overOdds')),dec(b.get('underOdds')))
                C.append((str(b['id']),x,y))
                if str(b['id']) in('58','100') and h.get('open'):
                    o=b.get('open') or {}; c=b.get('close') or {}
                    p='o_' if str(b['id'])=='58' else 'd_'
                    for side,s in(('h',h),('a',a)):
                        for w,q in(('o',s.get('open') or {}),('c',s.get('close') or {})):
                            r[p+w+'ml'+side]=nd(q.get('moneyLine')); r[p+w+'sp'+side]=nd(q.get('spread')); r[p+w+'pt'+side]=pt(q.get('pointSpread'))
                    for w,q in(('o',o),('c',c)):
                        r[p+w+'d']=nd(q.get('draw')); r[p+w+'tot']=pt(q.get('total')); r[p+w+'ov']=nd(q.get('over')); r[p+w+'un']=nd(q.get('under'))
                    r[p+'cd2']=d
            def mg(x): return sum(1/v for v in x)
            ok=[x for _,x,_ in C if all(v==v for v in x) and 1.0<mg(x)<1.2]
            if ok:
                P=np.array([[1/v/mg(x) for v in x] for x in ok]); r['ph'],r['pd'],r['pa']=np.median(P,0); r['nb']=len(ok); r['psd']=P[:,0].std()
            to=[(y[0],1/y[1]/(1/y[1]+1/y[2])) for _,_,y in C if all(v==v for v in y) and 1<1/y[1]+1/y[2]<1.15]
            if to:
                ln=pd.Series([a for a,_ in to]).mode()[0]; r['ct']=ln; r['cpo']=np.median([p for a,p in to if a==ln])
            for i,x,y in C:
                if i in('2000','1001'): r['b_h'],r['b_d'],r['b_a']=x; r['b_t'],r['b_ov'],r['b_un']=y
            R.append(r)
d=pd.DataFrame(R); d['dt']=pd.to_datetime(d.date); d=d.sort_values('dt').reset_index(drop=True); d.to_pickle('/home/claude/rs/soc.pkl')
print(d.groupby(['lg','season']).agg(n=('id','size'),ph=('ph','count'),ct=('ct','count'),oo=('o_omlh','count'),ot=('o_otot','count'),od=('o_od','count'),dd=('d_omlh','count'),ds=('d_ospd' if 'd_ospd' in d else 'd_osph','count')).to_string())
print(d.status.value_counts())
def ll(P,y): return -np.mean(np.log(np.clip(np.where(y>0,P[:,0],np.where(y==0,P[:,1],P[:,2])),1e-6,1)))
y=(d.hs-d.as_).values
for p in('o_','d_'):
  for w in('o','c'):
    c=[p+w+'mlh',p+w+'d',p+w+'mla']; m=d[[p+'omlh',p+'od',p+'omla',p+'cmlh',p+'cd2',p+'cmla','ph']].notna().all(axis=1)
    if w=='c': c[1]=p+'cd2'
    I=1/d.loc[m,c].values; s=I.sum(1); print(p,w,m.sum(),'margin',s.mean(),'ll',ll(I/s[:,None],y[m]),'consensus',ll(d.loc[m,['ph','pd','pa']].values,y[m]))
m=d.ph.notna(); print(d[m].groupby('season').apply(lambda g:ll(g[['ph','pd','pa']].values,(g.hs-g.as_).values)))
print(d[['o_otot','o_oov','o_oun','o_opth','o_osph','o_ospa','d_otot','d_opth','d_osph','d_ospa','d_omlh','d_od','d_omla']].describe().to_string())
