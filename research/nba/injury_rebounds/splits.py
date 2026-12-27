import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
exec(open('/tmp/sc.py').read())
q=pd.read_pickle('/tmp/ri.pkl'); q['s']=q.s.astype(str); q=q[q.s!='2021-22']; new=['2025-26','2026-27']
def L(n,z): 
    if len(z)<20: print(f'{n:50}{len(z)} bets'); return
    y=z.groupby('s').p.mean(); print(line(n,z,new),'|',' '.join(f'{100*v:+.0f}' for v in y))
for mk in('Rebounds','Reb+Ast'):
    w=q[(q.mkt==mk)&q.pr.between(-160,150)]; print('\n#####',mk)
    for sd in('under','over'):
        z=w[w.side==sd]; print('==',sd); L('all',z)
        for lo,hi in((1,2),(3,5),(6,10),(11,40),(1,40),(3,40)): L(f'first game back, missed {lo}-{hi}',z[z.gap.between(lo,hi)])
        for g in(2,3,4): L(f'game {g} back after missing 3+',z[(z.since==g-1)&(z.miss>=3)])
        L('games 1-3 back after 5+',z[(z.gap>=5)|((z.since<=2)&(z.miss>=5))])
        for v in('out still','out new','back'): L(f'team top rebounder {v}',z[z.top==v])
        for v in('out still','out new','back'): L(f'opp top rebounder {v}',z[z.otop==v])
        for v in('out still','out new','back'): L(f'team top passer {v}',z[z.pg==v])
        L('own big out (known)',z[z.bigout>=1]); L('2+ own regulars out (known)',z[z.nout>=2]); L('opp big out (known)',z[z.obigout>=1]); L('8+ missing rebounds (known)',z[z.rk>=8]); L('8+ missing rebounds back tonight',z[z.rb>=8])
u=q[(q.mkt=='Rebounds')&(q.side=='under')&q.pr.between(-160,150)].copy(); st=u[(u.n>=8)&((u.gapu>=.1))]; print('\n#### inside our rebound rule (10%+ below)'); L('rule',st)
strong=st[st.line.isin([4.5,5.5])|(st.gapu>=.3)]; L('strong tier',strong)
for nm_,z in(('rule',st),('strong',strong)):
    for lo,hi in((1,2),(3,40),(1,40)): L(f'{nm_}: first back {lo}-{hi}',z[z.gap.between(lo,hi)])
    L(f'{nm_}: games 2-3 back after 3+',z[z.since.isin([1,2])&(z.miss>=3)])
    for c in('top','otop','pg'):
        for v in('in','out still','out new','back'): L(f'{nm_}: {c} {v}',z[z[c]==v])
    L(f'{nm_}: own big out known',z[z.bigout>=1]); L(f'{nm_}: no regular out known',z[z.nout==0]); L(f'{nm_}: opp big out known',z[z.obigout>=1])
