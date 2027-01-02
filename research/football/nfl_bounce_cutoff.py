import pandas as pd,numpy as np
g=pd.read_csv('games.csv',low_memory=False);print(g.season.max(),g[g.season==g.season.max()].home_score.notna().sum())
g=g[g.home_score.notna()&g.spread_line.notna()].sort_values(['gameday','game_id'])
g['m']=g.home_score-g.away_score
L=[]
for h in(1,0):
    t=g[['game_id','season','week','game_type','gameday']].copy();t['team']=g.home_team if h else g.away_team;t['mar']=g.m if h else -g.m
    t['cov']=np.where(h,g.m-g.spread_line,-(g.m-g.spread_line));t['h']=h;t['rest_']=g.home_rest if h else g.away_rest;L.append(t)
t=pd.concat(L).sort_values(['team','season','gameday'])
k=t.groupby(['team','season'])
t['pm']=k.mar.shift();t['pc']=k['cov'].shift();t['ph']=k.h.shift();t['pw']=k.week.shift()
t['w']=(t.mar>0).astype(int);t['gp']=k.cumcount();t['wp']=(k.w.cumsum()-t.w)/t.gp.replace(0,np.nan)
a=t[t.h==0].set_index('game_id');o=t[t.h==1].set_index('game_id')
d=g.set_index('game_id').join(a[['pm','pc','ph','wp','gp','rest_']]).join(o[['pm','wp']].add_prefix('o_'))
d=d[d.game_type=='REG'];d['sp']=d.spread_line # + = away getting points
d['r']=np.sign(-(d.m-d.sp))
def s(x):
    w,l=(x.r>0).sum(),(x.r<0).sum();u=w/1.1-l;return f'{w}-{l} {u:+.1f}u {100*u/max(1,w+l):+.1f}%'
def row(n,x):
    l5=[x[x.season==y] for y in range(2022,2027)];up=sum(((q.r>0).sum()/1.1-(q.r<0).sum())>0 for q in l5)
    print(f"{n:34s} | 99-12 {s(x[x.season<=2012]):22s} | 13-21 {s(x[x.season.between(2013,2021)]):21s} | 22-26 {s(x[x.season>=2022]):20s} up {up}/5 | all {s(x)}")
b=d[d.pm<=-28];row('rule now: 28+',b)
for n,c in {'21-27':d[d.pm.between(-27,-21)],'24+':d[d.pm<=-24],'31+':d[d.pm<=-31],'35+':d[d.pm<=-35],
 'getting points':b[b.sp>0],'getting 3.5+':b[b.sp>=3.5],'getting 7+':b[b.sp>=7],'favored/pick':b[b.sp<=0],'getting .5-6.5':b[b.sp.between(.5,6.5)],
 'lost at home':b[b.ph==1],'lost on road':b[b.ph==0],'missed by 21+ vs line':b[b.pc<=-21],'record >=.500 before':b[b.wp>=.5],'record <.400':b[b.wp<.4],'weeks 2-9':b[b.week<=9],'weeks 10+':b[b.week>=10],
 'opp won last':b[b.o_pm>0],'opp lost last':b[b.o_pm<0],'division':b[b.div_game==1],'non-div':b[b.div_game==0],'short/normal rest':b[b.rest_<=7],'extra rest':b[b.rest_>7],'total<44':b[b.total_line<44],'total 44+':b[b.total_line>=44]}.items(): row(n,c)
print(b[b.season>=2022].groupby('season').apply(s))
row('2nd half era 2013+',b[b.season>=2013])
# blind: each season choose best slice from earlier seasons
print('\n== cutoffs')
for c in range(21,37): row(f'{c}+',d[d.pm<=-c])
for lo,hi in((21,23),(24,27),(28,30),(31,34),(35,60)):row(f'band {lo}-{hi}',d[d.pm.between(-hi,-lo)])
row('31+ getting points',d[(d.pm<=-31)&(d.sp>0)]);row('31+ favored',d[(d.pm<=-31)&(d.sp<=0)]);row('24+ getting points',d[(d.pm<=-24)&(d.sp>0)]);row('24+ favored',d[(d.pm<=-24)&(d.sp<=0)])
row('control: HOME team off 31+',d.assign(r=-d.r)[d.o_pm<=-31])
def u(x):return (x.r>0).sum()/1.1-(x.r<0).sum()
def n(x):return (x.r!=0).sum()
# blind: each season take the cutoff with the best earlier ROI, shrunk by 50 bets
B=[];F={28:[],24:[],31:[]};pick=[]
for y in range(2010,2027):
    p=d[d.season<y];best=max((24,26,28,31,35),key=lambda c:u(p[p.pm<=-c])/(n(p[p.pm<=-c])+50));pick.append(best)
    q=d[d.season==y];B.append(q[q.pm<=-best]);[F[c].append(q[q.pm<=-c]) for c in F]
print('blind picks',pick);print('blind',s(pd.concat(B)));[print('fixed',c,s(pd.concat(F[c]))) for c in F]
for c in(24,31):print(c,d[(d.pm<=-c)&(d.season>=2022)].groupby('season').apply(s).to_dict())
# overlap with home dog 7+ and how many a year
x=d[(d.pm<=-31)&(d.season>=2022)];print('a year',n(x)/5)
print('\n== 29')
row('29+',d[d.pm<=-29]);row('exactly 28',d[d.pm==-28])
print(d[(d.pm<=-29)&(d.season>=2022)].groupby('season').apply(s).to_dict())
print(d[(d.pm==-28)&(d.season>=2022)][['season','week','away_team','home_team','spread_line','m']].to_string())
