import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
q=pd.read_pickle('/tmp/ri.pkl'); q=q[(q.mkt=='Rebounds')&(q.side=='under')&q.pr.between(-160,150)&(q.n>=8)&(q.gapu>=.1)&(q.s.astype(str)!='2021-22')].copy(); q['s']=q.s.astype(str)
def nba(q):
    return {'home':q.ishome.astype(bool),'road':~q.ishome.astype(bool),'b2b':q.rest<=1,'price -130 or worse':q.pr<=-130,'plus money':q.pr>=100,'line 3.5 or less':q.line<=3.5,'line 8.5+':q.line>=8.5,'favored 8+':q.spr<=-8,'dog 8+':q.spr>=8,'total 230+':q.tot>=230,'gap under 15%':q.gapu<.15,'gap 30%+':q.gapu>=.3,'teammate out':q.nout>=1,'big out':q.bigout>=1,'last over line':q.lastv>q.line,'line above avg':q.line>q.avg}
exec(open('/tmp/sc.py').read().split('def scan')[0])
def z2(a,b):
    if len(a)<2 or len(b)<2: return 0
    return (a.mean()-b.mean())/np.sqrt(a.var()/len(a)+b.var()/len(b))
def sim(q,F,label,step=60):
    out={t:[] for t in(1.5,2,2.6)}
    for s,g in q.groupby('s'):
        g=g.sort_values('date').reset_index(drop=True); f=F(g); n=len(g); done={t:set() for t in out}
        for c in range(120,n-50,step):
            for k,m in f.items():
                m=m.fillna(False).values; a=g.p[:c][m[:c]]; b=g.p[:c][~m[:c]]
                if len(a)<25 or len(b)<25 or a.sum()>=0: continue
                z=z2(a,b)
                for t in out:
                    if z<=-t and k not in done[t]:
                        nx=g.p[c:][m[c:]][:50]
                        if len(nx)>=30: done[t].add(k); nr=g.p[c:][~m[c:]][:150]; out[t].append((s,k,len(a),a.mean(),len(nx),nx.mean(),nr.mean()))
    for t,v in out.items():
        if v: print(label,f'gap z>={t}: flags {len(v)}, slice before {100*np.mean([x[3] for x in v]):+.1f}%, next 50 {100*np.mean([x[5] for x in v]):+.1f}% vs rest {100*np.mean([x[6] for x in v]):+.1f}%, still losing {np.mean([x[5]<0 for x in v]):.0%}')
        else: print(label,t,'no flags')
sim(q,nba,'NBA rebounds')
# NFL leads
import os; os.chdir('/home/claude/nfv')
import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('lt.py').read().split("if __name__")[0])
for k in L:
    w=b[L[k]&b.p.notna()].drop_duplicates(['game_id','gsis_id','mkt']).copy(); w['date']=w.gameday
    if len(w)>=300: sim(w.assign(s='all'),lambda g:{'home':g.ha=='home','road':g.ha=='road','fav':g.spr>=3,'dog':g.spr<=-3,'tot45':g.total_line>=45,'price -131':g.pr<=-131,'plus':g.pr>=100,'short':g.rest<=5,'div':g.div_game==1,'line<=avg':g.gap<=0},k,40)
# star drop: chance a good rule is dropped
rng=np.random.default_rng(1)
for win,name in((.58,'good 58%'),(.555,'fair 55.5%'),(.50,'dead 50%'),(.47,'bad 47%')):
    pay=.87; r=np.where(rng.random((20000,200))<win,pay,-1); back=.10
    c=r.cumsum(1); d=np.zeros(20000,bool); d1=None
    for n in range(50,201,10):
        m=c[:,n-1]/n; se=r[:,:n].std(1)/np.sqrt(n); d|=(m<0)&((m-back)/se<-1.64)
        if n in(50,100,200): print(name,n,f'dropped by then {d.mean():.0%}',end=' | ')
    print()
