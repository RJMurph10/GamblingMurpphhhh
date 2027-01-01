import pandas as pd,numpy as np,json,warnings;warnings.filterwarnings('ignore')
G=pd.read_csv('/tmp/w18/games.csv',low_memory=False);fx={'OAK':'LV','SD':'LAC','STL':'LA'}
for c in('home_team','away_team'):G[c]=G[c].replace(fx)
S=pd.DataFrame(json.load(open('/tmp/w18/hist.json')))
d=pd.read_pickle('/tmp/po/d.pkl');q=d[d.position=='QB'][['season','week','team','player_id','attempts','sacks_suffered','carries']];q['team']=q.team.replace(fx)
g=G[G.result.notna()&(G.season>=2002)&(G.season<=2025)]
L=pd.concat([g.assign(t=g.home_team,o=g.away_team,qb=g.home_qb_id,qn=g.home_qb_name,sp=g.spread_line,m=g.result,h=1),g.assign(t=g.away_team,o=g.home_team,qb=g.away_qb_id,qn=g.away_qb_name,sp=-g.spread_line,m=-g.result,h=0)])
rows=[]
for x in S.itertuples():
    me=L[(L.season==x.season)&(L.t==x.team)].sort_values('week');reg=me[me.week<x.week];fin=me[me.week==x.week].iloc[0];po=me[me.week>x.week]
    last=reg.iloc[-1].qb;usual=reg.tail(8).qb.value_counts().index[0]
    a=q[(q.season==x.season)&(q.week==x.week)&(q.team==x.team)];tot=a.attempts.sum();mine=a[a.player_id==usual].attempts.sum()
    # market rating: ridge on spreads so far, recent weeks heavier
    rows.append(dict(season=x.season,team=x.team,opp=fin.o,h=fin.h,clinched=x.clinched,out=x.out,free=x.free,locked=x.locked,matters=x.matters,seeds=x.seeds,sp=fin.sp,tl=fin.total_line,tot=fin.total,m=fin.m,usual=usual,lastqb=last,started=fin.qb,name=fin.qn,share=mine/max(tot,1),poqb=po.iloc[0].qb if len(po) else None,sec=x.week))
b=pd.DataFrame(rows)
R={}
for s in range(2002,2026):
    r=g[(g.season==s)&(g.game_type=='REG')];lw=r.week.max();r=r[(r.week<lw)&r.spread_line.notna()];T=sorted(set(r.home_team));ix={t:i for i,t in enumerate(T)}
    A=np.zeros((len(r),33));
    for k,z in enumerate(r.itertuples()):A[k,ix[z.home_team]]=1;A[k,ix[z.away_team]]=-1;A[k,32]=0 if z.location=='Neutral' else 1
    w=.5**((lw-1-r.week.values)/4);y=r.spread_line.values;M=A.T@(A*w[:,None])+np.diag([.3]*32+[.01]);c=np.linalg.solve(M,A.T@(y*w))
    for t in T:R[(s,t)]=c[ix[t]]
    R[(s,'hf')]=c[32]
b['exp']=[R[(r.season,r.team)]-R[(r.season,r.opp)]+(1 if r.h else -1)*R[(r.season,'hf')] for r in b.itertuples()]
b['move']=b.sp-b.exp   # minus = the line is worse for the team than its season says
b['sat']=b.started!=b.usual
b['rest']=b.sat&((b.poqb==b.usual)|b.poqb.isna())&(b.lastqb==b.usual)
b['hurt']=(b.lastqb!=b.usual)
b['part']=~b.sat&(b.share<.65)
b.to_pickle('/tmp/w18/b.pkl')
e=b[~b.hurt]
def t(l,m):
    x=e[m];print(f"{l:46s} n {len(x):3d}  sat {x.sat.sum():3d} ({100*x.sat.mean():.0f}%)  pulled early {x.part.sum():3d}  sat or pulled {100*(x.sat|x.part).mean():.0f}%  | 2018+: n {len(x[x.season>=2018])} sat {100*x[x.season>=2018].sat.mean():.0f}% sat/pulled {100*(x.sat|x.part)[x.season>=2018].mean():.0f}% | avg move {x.move.mean():+.1f}")
C=e.clinched
t('In, nothing to play for',C&e.free);t('  locked into one seed',C&e.locked);t('In, result matters in <10% of outcomes',C&~e.free&(e.matters<.1));t('In, 10-50%',C&e.matters.between(.1,.5));t('In, 50%+',C&(e.matters>.5));t('Alive, not in',~C&~e.out);t('Eliminated',e.out)
print('no.1 seed locked',);t('  locked 1',C&e.free&e.seeds.map(lambda s:s==[1]));t('  locked 2-3',C&e.free&e.seeds.map(lambda s:s in([2],[3])));t('  locked 4+',C&e.free&e.seeds.map(lambda s:min(s)>=4))
print('with the line: nothing to play for')
for a,z in((-40,-7),(-7,-4),(-4,-2),(-2,0),(0,40)):t(f'  line {a} to {z} vs expected',C&e.free&(e.move>=a)&(e.move<z))
print('result matters, line says',);t('  line -4 or worse',C&~e.free&(e.move<-4))
x=e[C&e.free&(e.season>=2018)];print(x[['season','team','opp','h','seeds','sp','exp','move','name','sat','share','tl','tot']].round(1).to_string())
