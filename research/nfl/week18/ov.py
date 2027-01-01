import pandas as pd
b=pd.read_pickle('/tmp/w18/b.pkl');G=pd.read_csv('/tmp/w18/games.csv',low_memory=False);G=G[(G.game_type=='REG')&G.result.notna()]
fx={'OAK':'LV','SD':'LAC','STL':'LA'}
for c in('home_team','away_team'):G[c]=G[c].replace(fx)
def pa(s,t,w):
    x=G[(G.season==s)&(G.week<w)];return pd.concat([x[x.home_team==t].away_score,x[x.away_team==t].home_score]).mean()
b['oa']=[pa(r.season,r.opp,r.sec) for r in b.itertuples()]
b['k']=b.clinched&b.free
def rec(x,l):
    o=(x.tot>x.tl).sum();u=(x.tot<x.tl).sum();a=((-x.m+x.sp)>0).sum();c=((-x.m+x.sp)<0).sum();print(f'{l:52s} overs {o}-{u}  against the team {a}-{c}')
for nm,sel in(('math only',b.k),('math + line 4+ worse',b.k&(b.move<=-4)),('math, line not showing it',b.k&(b.move>-4)),('line 4+ worse, math no, in',b.clinched&~b.free&(b.move<=-4))):
    x=b[sel];cnt=x.groupby(['season',x[['team','opp']].apply(lambda r:'-'.join(sorted(r)),axis=1)]).team.transform('count');x=x[cnt==1]
    rec(x,nm);h=x[(x.h==1)|(x.oa>=23)];rec(h,'   home or opp allows 23+');rec(h[h.season>=2018],'   ... 2018+');rec(h[h.season<2018],'   ... before')
    rec(x[~x.index.isin(h.index)],'   the rest')
print('=====')
def small(r):
    s=set(r.seeds);bye={1} if r.season>=2020 else {1,2}
    return r.clinched and not r.free and not (s&bye) and (s<={2,3,4} or min(s)>=5)
b['small']=[small(r) for r in b.itertuples()]
b['cand']=(b.k|b.small)&~b.hurt
def go(sel,n):
    x=b[sel];k=x.season.astype(str)+x[['team','opp']].apply(lambda r:'-'.join(sorted(r)),axis=1);x=x[k.map(k.value_counts())==1]
    h=x[(x.h==1)|(x.oa>=23)]
    print(n,'| qb sat',int(x.sat.sum()),'of',len(x));rec(h,'  all');rec(h[h.season>=2018],'  2018+');rec(h[h.season<2018],'  before')
go(b.cand&(b.move<=-4),'math + line 4+ worse');go(b.cand&b.sat,'math + qb sat');go(b.cand&b.sat&(b.move<=-4),'math + line + qb sat');go(b.cand&~b.sat,'math, qb played');go(b.clinched&b.rest&~b.cand,'rested but math says it mattered')
y=b[b.cand&(b.season>=2018)];print('2018+ line 4+ worse: sat',y[y.move<=-4].sat.sum(),'of',(y.move<=-4).sum(),'| line normal: sat',y[y.move>-4].sat.sum(),'of',(y.move>-4).sum())
for c in(-3,-4,-5,-6):print(c,y[y.move<=c].sat.sum(),(y.move<=c).sum(),'|',y[y.move>c].sat.sum(),(y.move>c).sum())
# hand list check
hand={2022:['TB','NYG'],2023:['KC'],2024:['BUF','PHI','HOU','KC','LA'],2025:['GB','BUF','LAC','PHI']}
for s,ts in hand.items():
    for t in ts:
        r=b[(b.season==s)&(b.team==t)].iloc[0];print(s,t,r.seeds,'cand',r.cand,'hurt',r.hurt,round(r.move,1),'sat',r.sat)
    z=b[(b.season==s)&b.cand&b.sat&~b.team.isin(ts)];print('  math adds',list(z.team),list(z['name']))
