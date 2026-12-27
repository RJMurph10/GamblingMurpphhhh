src=open('/tmp/ri2.py').read().split("for mk in(")[0]; exec(src)
u=q[(q.mkt=='Rebounds')&(q.side=='under')&q.pr.between(-160,150)].copy()
r=u[(u.n>=8)&(u.gapu>=.1)].copy(); S=r.line.isin([4.5,5.5])|(r.gapu>=.3); T=r.top=='out still'
for n,m in(('strong',S),('strong & top out',S&T),('strong, not',S&~T),('weak',~S),('weak & top out',~S&T),('weak, not',~S&~T),('weak & 8+ reb missing',~S&(r.rk>=8)),('weak & 10+ reb missing',~S&(r.rk>=10)),('weak & 5+ missing',~S&(r.rk>=5)),('weak & 0 missing',~S&(r.rk==0)),('strong & 8+',S&(r.rk>=8)),('strong & 0',S&(r.rk==0))): L(n,r[m])
M=json=None
# where top out: how good is he
print('\n## first game back 6+, by month / position / how long he plays'); z=u[u.gap>=6]
L('6+',z); L('6+ 2 games',u[(u.gap>=6)|((u.since==1)&(u.miss>=6))]); L('6+ & avg 15+ min',z[z.avm>=15]); L('6+ & avm 20+',z[z.avm>=20]); L('6+ price -150+',z[z.pr>=-150]); L('6+ line<=5.5',z[z.line<=5.5]); L('6+ line>5.5',z[z.line>5.5]); L('6+ road',z[~z.ishome.astype(bool)]); L('6+ home',z[z.ishome.astype(bool)]); L('6+ line below season avg',z[z.line<z.avr]); L('6+ line at/above',z[z.line>=z.avr])
t=z.groupby('pl').p.sum().sort_values().index[-5:]; print(z.pl.nunique(),'players'); L('w/o best5',z[~z.pl.isin(t)]); import numpy as np; rng=np.random.default_rng(1); print('95%',np.percentile([rng.choice(z.p.values,len(z)).mean() for _ in range(5000)],[2.5,97.5]).round(3))
print(z[z.s.isin(new)][['date','pl','line','pr','act','gap']].tail(36).to_string())
b=pd.read_pickle('/home/claude/multi/nba.pkl'); b['gid']=b.gid.astype(str); b=b[b.s.astype(str)!='2021-22']; k=u.drop_duplicates(['gid','k'])
import sys; sys.path.insert(0,'/home/claude/hp'); from hoops import nm
b['k']=b.pl.map(nm); g=pd.read_pickle('/tmp/ri.pkl').drop_duplicates(['gid','k'])[['gid','k','gap','since','miss']]; b=b.merge(g,on=['gid','k']); b['s']=b.s.astype(str); b=b[b.pr.between(-160,150)&b.p.notna()]
print('\n## first game back 6+, other props')
for mk in b.mkt.unique():
    for sd in('under','over'): L(f'{mk} {sd}',b[(b.mkt==mk)&(b.side==sd)&(b.gap>=6)])
