# bullpen lead rebuilt from ESPN box scores only (what the site can compute live)
import json,pandas as pd,numpy as np,sys; from collections import defaultdict
sys.path.insert(0,'/home/claude/hp'); from hoops import nm
exec(open('t6.py').read().split("E_=X[")[0]); E_=X[(X.mkt=='Earned runs allowed')&(X.side=='under')].copy()
o3=lambda x:(lambda a:int(a[0] or 0)*3+int((a[2] or 0)))(str(x).partition('.')); f=lambda s,k:float(s.get(k) or 0)
G=[json.loads(l) for y in(2024,2025,2026) for l in open(f'/home/claude/ml/h{y}.jsonl')]; G.sort(key=lambda z:z['date']); T=defaultdict(lambda:np.zeros(7)); LGp=np.zeros(7); seen={}; R=[]; sph=defaultdict(list)
for j in G:
    y=int(j['date'][:4]); teams=(j['home']['abbr'],j['away']['abbr'])
    for t in teams:
        v=T[t]; 
        if seen.get(t)!=y: v*=.5 if t in seen else 1; seen[t]=y
        if v[6]>=5 and LGp[0]>3000:
            L=LGp/LGp[0]; n=v[0]+300; r=(v+300*L)/n; lw=(.89*(L[1]-L[3])+2.1*L[3]+.7*L[2]); w=(.89*(r[1]-r[3])+2.1*r[3]+.7*r[2])/lw; fip=(13*r[3]+3*r[2]-2*r[4])-(13*L[3]+3*L[2]-2*L[4]); era=r[5]/L[5]; R.append((str(j['id']),t,w,fip,era))
    for i,v in j['box'].items():
        s=v['s']
        if 'IP' in s and v['tm'] in teams and v['pos']!='SP': b=o3(s['IP'])+f(s,'H')+f(s,'BB'); z=np.array([b,f(s,'H'),f(s,'BB'),f(s,'HR'),f(s,'K'),f(s,'ER'),0]); T[v['tm']]+=z; LGp+=z
    for t in teams: T[t][:]*=.98; T[t][6]+=1/.98
R=pd.DataFrame(R,columns='gid tm bw bf bera'.split()).drop_duplicates(['gid','tm']); E2=E_.merge(R,on=['gid','tm'],how='left'); print('matched',E2.bw.notna().mean().round(3),E2[['pen_woba','bw','bf','bera']].corr().round(2).pen_woba.to_dict()); a=E2.s<2026
for c,l in(('pen_woba','Retrosheet wOBA'),('bw','box score H/BB/HR'),('bf','box score FIP'),('bera','bullpen ERA')):
    q=np.nanquantile(E2[c][a],[.2,.25,.33,.75]); print(l,q.round(3)); show(E2[E2[c]<=q[1]],'  best 25%'); show(E2[(E2[c]<=q[1])&(E2.night==0)],'  best 25% day'); show(E2[(E2[c]<=q[1])&(E2.night==1)],'  best 25% night'); show(E2[(E2[c]<=q[2])],'  best 33%'); show(E2[E2[c]>=q[3]],'  worst 25%')
both=(E2.bw<=np.nanquantile(E2.bw[a],.33))&(E2.pen_woba<=np.nanquantile(E2.pen_woba[a],.33)); show(E2[both],'both measures, best third')
# luck checks: shuffle bullpens between team-seasons
B=E2[E2.pen_woba<=np.nanquantile(E2.pen_woba[a],.25)]; print('teams',B.groupby(['s','tm']).p.agg(['size','sum']).round(1).sort_values('sum').pipe(lambda z:pd.concat([z.head(4),z.tail(6)])).to_string()); t=B.groupby('pl').p.sum().sort_values(ascending=False); print('pitchers',B.pl.nunique(),'without best 5',round(100*B[~B.pl.isin(t.index[:5])].p.mean(),1)); rng=np.random.default_rng(0); gg=B.groupby(['s','tm']).p.agg(['sum','size']).values; bs=[(lambda k:k[:,0].sum()/k[:,1].sum())(gg[rng.integers(0,len(gg),len(gg))]) for _ in range(5000)]; print('95% range, resampling whole team-seasons',np.percentile(bs,[2.5,97.5]).round(3)); print('by month',B.groupby('mon').p.agg(['size','sum']).round(1).T.to_string())
B2=B[B.pl.notna()]; w=B[(B.ps_inefficient)]; show(w,'also wasteful starter')
h=X[(X.mkt=='Hits allowed')&(X.side=='under')]; hh=h[(h.ps_inefficient)&(h.pr>=-200)]; show(hh,'wasteful, hits allowed under'); show(hh[hh.lefty==1],'   lefty'); show(hh[hh.p_k>=np.nanquantile(h.p_k[h.s<2026],.5)],'   above-median strikeouts'); show(hh[hh.p_k<np.nanquantile(h.p_k[h.s<2026],.5)],'   below-median strikeouts'); show(hh[hh.home_==0],'   road'); show(hh[hh.mlwin<.5],'   underdog'); show(hh[hh.pen_woba<=np.nanquantile(h.pen_woba[h.s<2026],.5)],'   better bullpen'); show(hh[hh.pen_woba>np.nanquantile(h.pen_woba[h.s<2026],.5)],'   worse bullpen')
