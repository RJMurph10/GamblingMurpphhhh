import pandas as pd,numpy as np
g=pd.read_csv('/tmp/games.csv'); g=g[g.home_score.notna()&g.spread_line.notna()&g.total_line.notna()].copy()
g['hm']=g.home_score-g.away_score; g['tot']=g.home_score+g.away_score; g['hl']=-g.spread_line # home number
g=g.sort_values(['gameday','gametime'])
last={}; pr=[]
for r in g.itertuples():
    k=lambda t:last.get((r.season,t)); pr.append((k(r.home_team),k(r.away_team))); last[(r.season,r.home_team)]=r.hm; last[(r.season,r.away_team)]=-r.hm
g['hp'],g['ap']=zip(*pr); P=g.game_type!='REG'; out=~g.roof.isin(['dome','closed'])
R=lambda x:f"{(x>0).sum()}-{(x<0).sum()}-{(x==0).sum()} {(x>0).sum()/1.1-(x<0).sum():+.1f}u"
rules={'wind 10+ under':(out&(g.wind>=10),g.total_line-g.tot),'wind 10-14 under':(out&(g.wind>=10)&(g.wind<15),g.total_line-g.tot),'wind 15+ under':(out&(g.wind>=15),g.total_line-g.tot),'home dog 7+':(g.hl>=7,g.hm+g.hl),'home dog any':(g.hl>0,g.hm+g.hl),'road off 28+ loss':((g.ap<=-28)&(g.location=='Home'),-(g.hm+g.hl)),'all unders':(g.tot==g.tot,g.total_line-g.tot),'outdoor, wind<10 under':(out&(g.wind<10),g.total_line-g.tot),'all dogs':(g.hl!=0,np.sign(g.hl)*(g.hm+g.hl)),'dogs 7+':(g.hl.abs()>=7,np.sign(g.hl)*(g.hm+g.hl))}
print('playoff games',P.sum(),'since 2010',(P&(g.season>=2010)).sum(),'wind known',(P&out&g.wind.notna()).sum(),'of',(P&out).sum())
for n,(m,v) in rules.items(): print(f'{n:24s} reg {R(v[m&~P]):22s} | PLAYOFFS {R(v[m&P]):18s} | 2010+ {R(v[m&P&(g.season>=2010)]):18s} | 2018+ {R(v[m&P&(g.season>=2018)])}')
print(g[P].groupby('season').size().tail(3)); q=g[P&out&(g.wind>=10)&(g.season>=2018)][['season','week','away_team','home_team','wind','total_line','tot']]; print(q.to_string())
