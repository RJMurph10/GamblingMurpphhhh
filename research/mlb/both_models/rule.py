import pandas as pd,numpy as np
d=pd.read_pickle('/home/claude/mp/tot.pkl'); day=~d.night.astype(bool); B=pd.read_pickle('/home/claude/mp/gamebets.pkl').set_index('game_id'); sp=d.game_id.isin(B.index)
def f(k): q=d[k]; return f'{(q.u>0).sum()}-{(q.u<0).sum()} {q.u.sum():+.1f}u {100*q.u.mean():+.1f}% ('+' '.join(f'{str(y)[2:]}:{v.u.sum():+.1f}/{len(v)}' for y,v in q.groupby('season'))+f') close {100*q.uc.mean():+.1f}%'
m=d.evl>.02; o=d.n16>=.56; print('final',f(m&(day|o))); print('dropped: night, old rule not in',f(m&~day&~o)); print('day',f(m&day)); print('night agree',f(m&~day&o)); print('minus the spot games',f(m&(day|o)&~sp)); print('spot games in it',f(m&(day|o)&sp),'spots all',f(sp),'spots where the model leans over',f(sp&(d.evl<-.05)))
for a in(.54,.56,.58): print('  old rule cut',a,f(m&(day|(d.n16>=a))))
for t in(0,.01,.03,.04): print('  EV',t,f((d.evl>t)&(day|o)))
q=d[m&(day|o)]; r=np.random.default_rng(0); print('95%',np.percentile([r.choice(q.u,len(q)).mean() for _ in range(4000)],[2.5,97.5]).round(3)); print('never moved',f(m&(day|o)&(d.dk_c_tot==d.L)),'toward',((d.dk_c_tot<d.L)[m&(day|o)]).mean().round(2),'away',((d.dk_c_tot>d.L)[m&(day|o)]).mean().round(2))
old=d.n16>=.58; print('retired rule',f(old),'| of it kept by the new rule',f(old&m&(day|o)),'| gone',f(old&~(m&(day|o))))
import pandas as pd
q=d[m&(day|o)].copy(); g=pd.read_pickle('/home/claude/mb/G3.pkl').set_index('game_id'); q['espn']=g.espn.reindex(q.game_id).values; q['start']=g.start.reindex(q.game_id).values; print('last five',f(m&(day|o)&(d.season>=2022))); q.to_pickle('/home/claude/mp/under.pkl')
