import pandas as pd,numpy as np,json,re
exec(open('l2.py').read().split("print('corr realised")[0]); exec(open('q.py').read().split("print('== QB CARRIES')")[0].split("[0])\n",1)[1])
N=pd.read_pickle('/home/claude/nfm/NFL.pkl'); N=N[N.side=='under'][['espn','k','mkt','line','e','f','proj']]; N['espn']=N.espn.astype(int)
import sys; sys.path.insert(0,'/home/claude/hp'); from hoops import nm
print([c for c in b.columns][:70]); G=pd.read_csv('games.csv',low_memory=False)[['game_id','espn']]; 
z=b[U].copy(); z['k']=z.pl.map(nm)
if 'espn' not in z: z=z.merge(G,on='game_id',how='left')
z['espn']=pd.to_numeric(z.espn).fillna(0).astype(int); z['i']=range(len(z))
R={'Road QB carries 4+':C&U&~b.ishome&(b.line>=4),'QB rush yds 30+':Y&U&(b.line>=30)&(b.pr<100),'Big back':RB&ry&U&(b.weight>=225)&(b.pf7<=b.pf7.quantile(.33))&(b.pdl<=b.pdl.quantile(.33)),'First game back':b.mkt.eq('Receptions')&U&b.missed.between(1,2)&(b.ts<.2),'100+ last game':b.mkt.eq('Receptions')&U&(WR|TE)&(b.lastyd>=100)&~(b.spr<=-3)}
if 'west' in b: R['West early']=RB&ry&U&b.west
rec=lambda q:f'{(q.p>0).sum()}-{(q.p<0).sum()} {q.p.sum():+.1f}u {100*q.p.mean() if len(q) else 0:+.1f}%'
tot=[]
for n,m in R.items():
    q=b[m].copy(); q['k']=q.pl.map(nm); q=q if 'espn' in q else q.merge(G,on='game_id',how='left'); q['espn']=pd.to_numeric(q.espn).fillna(0).astype(int); q=q.merge(N,on=['espn','k','mkt','line'],how='left').drop_duplicates(['espn','k','mkt','line']); q['rule']=n; tot.append(q)
T=pd.concat(tot)
def show(l,T):
    print(f'\n{l}: rated {T.e.notna().sum()} of {len(T)} (2024 has no model)')
    for a,k in(('model agrees (edge>0)',T.e>0),('model against',T.e<=0),('against by 3+',T.e<=-.03)): print(f'   {a:24s}',' | '.join(f'{y} {rec(T[k&(T.season==y)])}' for y in(2025,2026)),'|| all',rec(T[k]))
for n in R: show(n,T[T.rule==n])
show('ALL LEADS',T.drop_duplicates(['espn','k','mkt','line']))
