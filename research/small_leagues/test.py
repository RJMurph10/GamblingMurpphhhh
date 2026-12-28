import pandas as pd,numpy as np,re,gzip,json,glob,warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
lg_=lambda p:np.log(p/(1-p))
def dec(a):
    try:a=float(str(a).replace('+','').replace('EVEN','100'))
    except:return np.nan
    return np.nan if abs(a)<100 else 1+(a/100 if a>0 else 100/-a)
# ---------- load
D={}
b='/home/claude/ext/Interesting_Sport_Stats/data/'
s=pd.read_csv(b+'basketball_games.csv').drop_duplicates('URL').set_index('URL')
L=[]
for f in sorted(glob.glob(b+'EURO_*.csv')):
    e=pd.read_csv(f); e['season']=int(f[-13:-9]); L.append(e)
e=pd.concat(L); e=e[e.URL.isin(s.index)]; e=e.join(s[['Home_score','Away_score','Home_p','Away_p']],on='URL')
num=lambda z:pd.to_numeric(z.astype(str).str.extract(r'([+-]?\d+\.?\d*)\s*$')[0],errors='coerce')
D['EuroLeague']=pd.DataFrame(dict(dt=pd.to_datetime(e.Date.str.replace(r'\s+',' ',regex=True),format='mixed',errors='coerce'),season=e.season,h=e.Home_name,a=e.Away_name,hs=e.Home_score,as_=e.Away_score,sp=num(e.AH.str.strip()),sph=e.AH_Home,spa=e.AH_Away,tot=num(e.OU.str.strip()),ov=e.Over,un=e.Under,mlh=e.Home_p,mla=e.Away_p))
g=pd.read_csv('/home/claude/ext/proto-odds-research/data/processed/games.csv.tmp',low_memory=False)
for l in('KBL','KBO','NPB'):
    x=g[(g.league==l)&(~g.is_void.astype(str).eq('True'))].copy()
    x['hn']=x.home.str.replace(r'\s*-?[\d.]+$','',regex=True).str.strip(); x['an']=x.away.str.replace(r'^-?[\d.]+\s*','',regex=True).str.strip()
    x['mth']=x.date_text.str[:2].astype(int); x['yr2']=x.year; x.loc[(x.mth>=11)&(x['round']<20),'yr2']-=1; x.loc[(x.mth<=1)&(x['round']>100),'yr2']+=1
    x['dt']=pd.to_datetime(x.yr2.astype(str)+'.'+x.date_text.str.replace(r'\(.\)','',regex=True),format='%Y.%m.%d %H:%M',errors='coerce')
    R={}
    for r in x.itertuples():
        k=(r.dt,r.hn,r.an); q=R.setdefault(k,dict(dt=r.dt,h=r.hn,a=r.an)); 
        try: o=[float(v) for v in r.odds.split(',')]
        except: continue
        if len(o)!=2: continue
        if r.market_family=='승패': 
            q['mlh'],q['mla']=o; q['hs']=float(re.search(r'(-?[\d.]+)$',r.home).group(1)) if re.search(r'(-?[\d.]+)$',r.home) else np.nan; q['as_']=float(re.match(r'([\d.]+)',r.away).group(1)) if re.match(r'([\d.]+)',r.away) else np.nan
        if r.market_family=='핸디캡': q['sp']=float(str(r.market_label).split()[-1]); q['sph'],q['spa']=o
        if r.market_family=='언더오버': q['tot']=float(str(r.market_label).split()[-1]); q['un'],q['ov']=o; q['res']=r.result
    y=pd.DataFrame(R.values()); 
    y['season']=y.dt.dt.year-(y.dt.dt.month<8) if l=='KBL' else y.dt.dt.year
    c=y.dropna(subset=['hs','tot','res']); T=c.hs+c.as_; ok=(np.where(T>c.tot,'오버','언더')==c.res).mean(); print(l,len(y),'total grading matches source',round(ok,3),'dupe teams',y.h.nunique()); D[l]=y
L=[]
for f in sorted(glob.glob('/home/claude/lines/ufl/*.gz')):
    for l in gzip.open(f,'rt'):
        q=json.loads(l); t={z['homeAway']:z for z in q['teams']}
        if t['home']['score'] is None or q['status']!='STATUS_FINAL': continue
        r=dict(dt=pd.Timestamp(q['date']).tz_localize(None),season=q['season'],h=t['home']['name'],a=t['away']['name'],hs=int(t['home']['score']),as_=int(t['away']['score']))
        bk={str(z['id']):z for z in q['books']}; z=bk.get('58') or bk.get('100') or next(iter(q['books']),None)
        if z:
            h,a=z.get('homeTeamOdds') or {},z.get('awayTeamOdds') or {}; r.update(sp=z.get('spread'),sph=dec(h.get('spreadOdds')),spa=dec(a.get('spreadOdds')),tot=z.get('overUnder'),ov=dec(z.get('overOdds')),un=dec(z.get('underOdds')),mlh=dec(h.get('moneyLine')),mla=dec(a.get('moneyLine')))
            try: r['otot']=float(z['open']['total']['alternateDisplayValue'])
            except Exception: pass
            try: r['osp']=float(h['open']['pointSpread']['alternateDisplayValue'])
            except Exception: pass
        L.append(r)
D['UFL']=pd.DataFrame(L)
# ---------- ratings
def rate(d,y1,y2,hl,lam):
    out=np.full((len(d),2),np.nan); K={t:i for i,t in enumerate(sorted(set(d.h)|set(d.a)))}; N=len(K); h=d.h.map(K).values;a=d.a.map(K).values;dy=(d.dt-d.dt.min()).dt.total_seconds().values/86400
    for t0 in np.unique(np.floor(dy)):
        q=np.where(np.floor(dy)==t0)[0]; tr=np.where((dy<t0)&(dy>t0-500)&~np.isnan(y1)&~np.isnan(y2))[0]
        if len(tr)<30: continue
        W=.5**((t0-dy[tr])/hl); m=len(tr); X=np.zeros((2*m,2+2*N)); i=np.arange(m); X[:,0]=1;X[:m,1]=1; X[i,2+h[tr]]=1;X[i,2+N+a[tr]]=1;X[m+i,2+a[tr]]=1;X[m+i,2+N+h[tr]]=1
        w=np.r_[W,W]; A=(X*w[:,None]).T@X; A[np.arange(2,2+2*N),np.arange(2,2+2*N)]+=lam; A[1,1]+=1e-6;A[0,0]+=1e-6; b_=np.linalg.solve(A,(X*w[:,None]).T@np.r_[y1[tr],y2[tr]])
        out[q,0]=b_[0]+b_[1]+b_[2+h[q]]+b_[2+N+a[q]];out[q,1]=b_[0]+b_[2+a[q]]+b_[2+N+h[q]]
    return out
def show(u,ss,t):
    u=np.asarray(u,float); ss=np.asarray(ss)
    if len(u)<10: return
    print(f'   {t:34s} {(u>0).sum()}-{(u<0).sum()} {u.sum():+6.1f}u {100*u.mean():+5.1f}% |',' '.join(f'{k}:{(ss==k).sum()},{u[ss==k].sum():+.1f}' for k in sorted(set(ss))))
US=1.0476
for name,d in D.items():
    d=d.dropna(subset=['dt','hs','as_']).sort_values('dt').reset_index(drop=True)
    for c in('sph','spa','ov','un','mlh','mla','sp','tot'): d[c]=pd.to_numeric(d[c],errors='coerce')
    d['M']=d.hs-d.as_;d['T']=d.hs+d.as_
    pt=(1/d.ov)/(1/d.ov+1/d.un); ps=(1/d.sph)/(1/d.sph+1/d.spa); pm=(1/d.mlh)/(1/d.mlh+1/d.mla)
    sdT=(d['T']-d.tot).std(); sdM=(d.M+d.sp).std()
    from scipy.stats import norm
    d['mt']=d.tot+norm.ppf(pt.clip(.05,.95))*sdT     # market's fair total / margin
    bb=name in('KBO','NPB')
    d['mm']=norm.ppf(pm.clip(.03,.97))*sdM if bb else -d.sp+norm.ppf(ps.clip(.05,.95))*sdM
    y1=((d.mt+d.mm)/2).values;y2=((d.mt-d.mm)/2).values
    k=rate(d,y1,y2,30 if not bb else 40,.5); s_=rate(d,d.hs.values.astype(float),d.as_.values.astype(float),120,8 if not bb else 25)
    d['dt_m']=k.sum(1)-d.mt; d['dt_s']=s_.sum(1)-d.mt; d['dm_m']=(k[:,0]-k[:,1])-d.mm; d['dm_s']=(s_[:,0]-s_[:,1])-d.mm
    v=d.dropna(subset=['dt_m','dt_s','mt','mm','dm_m']); print(f'\n== {name}: {len(d)} games {d.dt.min().date()} to {d.dt.max().date()}, usable {len(v)}; overs {(v["T"]>v.tot).mean():.3f}, home cover {(v.M+v.sp>0).mean():.3f}; margin tot {(1/v.ov+1/v.un).mean():.3f} sd {sdT:.1f}/{sdM:.1f}')
    if len(v)<60: continue
    for lab,yy,c1,c2 in(('total',v['T']-v.mt,v.dt_m,v.dt_s),('margin',v.M-v.mm,v.dm_m,v.dm_s)):
        r=sm.OLS(yy,sm.add_constant(np.c_[c1,c2])).fit(); print(f'   {lab}: line err const {r.params.iloc[0]:+.2f}(t{r.tvalues.iloc[0]:.1f}) market-rating {r.params.iloc[1]:+.2f}(t{r.tvalues.iloc[1]:.1f}) score-rating {r.params.iloc[2]:+.2f}(t{r.tvalues.iloc[2]:.1f})')
    # bets, priced at the no-vig price with a normal US cut
    PT=pt[v.index];PS=ps[v.index];PM=pm[v.index]
    def bet(sig,th,kind):
        q=np.abs(sig)>th; o=[];ss=[]
        for i in v.index[q]:
            up=sig[i]>0
            if kind=='tot': p=PT[i] if up else 1-PT[i]; r=(v['T'][i]-v.tot[i])*(1 if up else -1)
            elif kind=='sp': p=PS[i] if up else 1-PS[i]; r=(v.M[i]+v.sp[i])*(1 if up else -1)
            else: p=PM[i] if up else 1-PM[i]; r=v.M[i]*(1 if up else -1)
            if p!=p: continue
            o.append(1/(p*US)-1 if r>0 else -1 if r<0 else 0); ss.append(v.season[i])
        return o,ss
    bl=(v.dt_m+v.dt_s)/2; bm=(v.dm_m+v.dm_s)/2
    for z in(.15,.25,.4): show(*bet(bl,z*sdT,'tot'),f'blend total {z*sdT:.1f}+ off')
    for z in(.15,.25,.4): show(*bet(bm,z*sdM,'ml' if bb else 'sp'),f'blend {"ML" if bb else "spread"} {z*sdM:.1f}+ off')
    one=pd.Series(1.,index=v.index)
    show(*bet(one,0,'tot'),'every over'); show(*bet(-one,0,'tot'),'every under')
    show(*bet(one,0,'sp'),'every home spread'); show(*bet(-one,0,'sp'),'every road spread')
    fav=pd.Series(np.where(v.mm>0,1.,-1.),index=v.index); show(*bet(fav,0,'ml'),'every favorite ML'); show(*bet(-fav,0,'ml'),'every underdog ML')
    if not bb:
        hd=v.mm<0; show(*bet(one.where(hd,0),0.5,'sp'),'home dogs spread'); show(*bet((-one).where(~hd,0),0.5,'sp'),'road dogs spread')
    # rest
    last={};rh=[];ra=[]
    for t,h,a in zip(d.dt,d.h,d.a): rh.append((t-last.get(h,pd.NaT)).days if h in last else np.nan); ra.append((t-last.get(a,pd.NaT)).days if a in last else np.nan); last[h]=t;last[a]=t
    df=(pd.Series(rh)-pd.Series(ra)).reindex(v.index)
    if not bb: show(*bet(np.sign(df.where(df.abs()>=2,0)).fillna(0),.5,'sp'),'2+ more days rest')
    d.to_pickle(f'/home/claude/rs/sm_{name}.pkl')
