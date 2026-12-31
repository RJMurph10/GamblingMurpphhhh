import sys,json,gzip,numpy as np,pandas as pd
sys.path.insert(0,'/home/claude/nbaprops/scripts/nba/quarters');import quarters as Q
import urllib.request;urllib.request.urlretrieve=lambda *a:None
X,names,_,_=Q.history('ph','nc',2027);X.to_pickle('btX.pkl')
off=[]
for l in gzip.open('ph/nba/2025-26.jsonl.gz','rt'):
    d=json.loads(l)
    for b in d['books'].values():
        T={}
        for r in b['rows']:
            if r['t']=='1st Quarter Total' and r.get('a'):
                for w in('op','cur'):
                    v=r.get(w)
                    if v and v[0] is not None and (v[1] is not None or v[2] is not None):
                        e=T.setdefault((str(r['a']),w,v[0]),[None,None]);e[0]=v[1] if v[1] is not None else e[0];e[1]=v[2] if v[2] is not None else e[1]
        off+=[('A 25-26 OU',w,d['id'],a,'Points',L,e[0],e[1],'espnbet') for (a,w,L),e in T.items() if e[0] and e[1]]
for l in gzip.open('ph/nba/2026-27.jsonl.gz','rt'):
    d=json.loads(l)
    for b in d['books'].values():
        for r in b['rows']:
            if 'Milestones - 1st Quarter' in r['t'] and r.get('a') and r.get('px'):
                n=(r.get('cur') or r.get('op'))[0]
                for w,p in zip(('cur','op'),r['px']):
                    if p and abs(p)>=100: off.append(('B 26-27 X+',w,d['id'],str(r['a']),r['t'].split()[0],n-.5,p,None,'draftkings'))
h=pd.read_pickle('hp.pkl');h['m']=(pd.to_datetime(h.upd,utc=True,errors='coerce',format='ISO8601')-pd.to_datetime(h.ko,utc=True,format='ISO8601')).dt.total_seconds()/60;h=h[(h.lg=='nba')&(h.per=='1q')&(h.bt=='ou')];h=h.assign(price=h.price.str.replace('EVEN','100').astype(float),line=h.line.astype(float),a=h.pl.str.replace(r'_\d+_NBA$','',regex=True).str.replace('_',' ').map(Q.key).map(names),k=h.stat.str.title())
h=h[h.a.notna()&(h.m<13)];z=h.pivot_table(index=['g','a','k','line','book'],columns='side',values='price',aggfunc='first').reset_index()
off+=[('C 26-27 4 books at tip','cur',r.g,r.a,r.k,r.line,r.over if r.over==r.over else None,r.under if r.under==r.under else None,r.book) for r in z.itertuples()]
O=pd.DataFrame(off,columns='set w g a k line over under book'.split());O[['over','under']]=O[['over','under']].astype(float)
O=O.merge(X[['g','a','k','date','aq','am','q1']],on=['g','a','k']);O=O[O.aq.notna()&(O.am>10)];I=X.drop_duplicates(['g','a','k']).set_index(['g','a','k'])
out=[]
for (k,m),z in O.groupby(['k',O.date.str[:7]]):
    ask=I.loc[list(zip(z.g,z.a,z.k))].reset_index();out.append(z.assign(p=Q.chances(X,k,m+'-01',ask,np.ceil(z.line.values))))
O=pd.concat(out);O.to_pickle('btO.pkl')
for (s,w),z in O.groupby(['set','w']):
    P=Q.picks_from(z);won=np.where(P.side=='over',P.q1>P.line,P.q1<P.line);P['u']=np.where(won,Q.decimal(P.price)-1,-1)
    f=lambda x:f"{(x.u>0).sum()}-{(x.u<0).sum()} {x.u.sum():+.1f}u {x.u.mean():+.1%} ±{1.96*x.u.std()/len(x)**.5:.0%}"
    print(s,w,f(P),{('both' if a else 'one',k):f(v) for (a,k),v in P.groupby(['two','k'])},'| months',{m:f"{len(v)} {v.u.mean():+.0%}" for m,v in P.groupby(P.date.str[:7])},'| short/long',f(P[P.price<=150]),f(P[P.price>150]) if (P.price>150).any() else '')
