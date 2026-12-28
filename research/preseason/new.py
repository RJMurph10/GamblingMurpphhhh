import frame as F, gzip,json,glob
from frame import *
F.RNG.update({'nba-summer':(140,215)})
F.LIVE|={'1001','1004'}
AZ={'ARI','ATH','OAK','CHC','CHW','CIN','CLE','COL','KC','LAA','LAD','MIL','SD','SF','SEA','TEX'}
def L(l,y):
    try: return [json.loads(x) for x in gzip.open(f'ph/{l}/{y}.jsonl.gz','rt')]
    except FileNotFoundError: return []
def fr(l,ys):
    sp='nba' if l=='nba-summer' else l; keep=F.RNG['nba']
    if l=='nba-summer': F.RNG['nba']=F.RNG[l]
    R=[]
    for y in ys:
        for g in L(l,y):
            if g['teams'][0]['score'] is None: continue
            g=dict(g,season=y,status='STATUS_FINAL',books=g['lines']); r=F.row(g,sp)
            if r:
                t={x['homeAway']:x for x in g['teams']}; r.update(lg=g['league'],note=g['note'],lh=t['home']['ls'],la=t['away']['ls'],nm=g['name']); R.append(r)
    F.RNG['nba']=keep
    d=pd.DataFrame(R); d['T']=d.hs+d.as_; d['M']=d.hs-d.as_; d['dt']=pd.to_datetime(d.date,utc=True); d['et']=d['dt'].dt.tz_convert('America/New_York'); d['day']=d.et.dt.date; d=d.sort_values('dt').reset_index(drop=True)
    N={};a=[];b=[];hm=[];am_=[];hd=[];ad=[];last={}
    for r in d.itertuples():
        for t,n,mm,dd in((r.h,a,hm,hd),(r.a,b,am_,ad)):
            k=(t,r.s); n.append(N.get(k,0)+1); mm.append(last.get(k,(np.nan,None))[0]); p=last.get(k,(0,None))[1]; dd.append((r.day-p).days if p else np.nan)
        for t,m in((r.h,r.M),(r.a,-r.M)): N[(t,r.s)]=N.get((t,r.s),0)+1; last[(t,r.s)]=(m,r.day)
    d['hn'],d['an'],d['hlm'],d['alm'],d['hoff'],d['aoff']=a,b,hm,am_,hd,ad; return d
def side(d,home,w=''): return np.where(home,bet(d,'home',w),bet(d,'away',w))
def ml(d,home,w=''): return np.where(home,bet(d,'mlh',w),bet(d,'mla',w))
def ci(u):
    u=np.asarray(u,float);u=u[~np.isnan(u)]; r=np.random.default_rng(0); return (100*np.percentile([r.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5])).round(1)
