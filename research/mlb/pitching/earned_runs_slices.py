import pandas as pd,numpy as np
e=pd.read_pickle('/home/claude/mp/ER2.pkl'); B=e[(e.night==0)&(e.tot<=8.5)&(e.pen2<0)].copy(); t=pd.read_pickle('/home/claude/mp/tot.pkl').set_index('game_id'); 
for c in('evl','p2','n16'): B[c]=t[c].reindex(B.game_id).values; e[c]=t[c].reindex(e.game_id).values
F=pd.read_pickle('/home/claude/mp/F.pkl').set_index(['game_id','home']); ix=list(zip(B.game_id,B.home_))
B['cst']=F.cst.reindex(ix).values
def ln(q):
    c=q[q.pc.notna()]; return f'{(q.p>0).sum()}-{(q.p<0).sum()} {q.p.sum():+.1f}u {100*q.p.mean():+.1f}% ('+' '.join(f'{v.p.sum():+.0f}/{len(v)}' for y,v in q.groupby('s'))+f') cl {100*c.pc.mean():+.1f}%' if len(q)>15 else f'n{len(q)}'
print('BASE',ln(B)); med=B.p_k.median()
C={'April':B.mon<=4,'price worse than -150':B.pr<-150,'plus price':B.pr>=100,'line 1.5':B.line==1.5,'line 2.5':B.line==2.5,'line 3.5+':B.line>=3.5,'home':B.home_==1,'total under 7.5':B.tot<7.5,'total 8-8.5':B.tot>=8,'totals model likes under':B.evl>0,'totals model likes over':B.evl<-.08,'model under 2%+':B.evl>.02,'new starter (10-)':B.cst<=10,'20 or fewer':B.cst<=20,'low strikeouts':B.p_k<med,'favorite':B.mlwin>=.5,'day after night':B.dan==1,'bats strong (top third)':B.o_woba>=B.o_woba.quantile(.67),'pen much better (-.5)':B.pen2<-.5,'line moved up':B.lm>=1,'hot 80F+':B.temp*10+72>=80}
for k,m in C.items(): print(f'  {k:26s} in {ln(B[m]):78s} | out {ln(B[~m])}')
print('\nSame method, other starter props, good pen + day + total<=8.5 (complete data)')
U=pd.read_pickle('/home/claude/mp/U.pkl'); G=pd.read_pickle('/home/claude/mp/G2.pkl'); FF=pd.read_pickle('/home/claude/mp/F.pkl')[['game_id','home','tm']].rename(columns={'home':'home_','tm':'rt'}); U=U.merge(FF,on=['game_id','home_']).merge(G[['game_id','tm','pen2']],left_on=['game_id','rt'],right_on=['game_id','tm'],suffixes=('','_g'))
for m in U.mkt.unique(): q=U[(U.mkt==m)&(U.night==0)&(U.tot<=8.5)&(U.pen2<0)]; print('  ',m,ln(q))
