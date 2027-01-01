import pandas as pd,numpy as np
r=pd.read_pickle('/tmp/po/real.pkl');u=pd.read_pickle('/tmp/w18/u.pkl')
w=r[(r.season==2024)&(r.week==18)]
rest={'BUF':'NE','PHI':'NYG','HOU':'TEN','KC':'DEN','LAR':'SEA'}
mk=['Pass yds','Rush yds','Carries','Rec yds','Receptions','Rush+Rec yds','Completions','Pass att']
norm=lambda s:s.lower().replace('.','').replace("'",'').replace(' jr','').replace(' iii','').replace(' ii','').strip()
d=u[(u.season==2024)&u['last']].copy();d['nn']=d.player_display_name.fillna('').map(norm);role={(a,):f"{p}{k}" for a,p,k in zip(d.nn,d.position,d.role)}
avg={(n,m):v for m,c in(('Pass yds','a_passing_yards'),('Rush yds','a_rushing_yards'),('Carries','a_carries'),('Rec yds','a_receiving_yards'),('Receptions','a_receptions')) for n,v in zip(d.nn,d[c])}
def rec(x):return f"over {(x.act>x.line).sum()}-{(x.act<x.line).sum()}"
for nm,t in(('RESTING',list(rest)),('OPPONENTS',list(rest.values()))):
    x=w[w.tm.isin(t)&w.mkt.isin(mk)];print('\n==',nm,rec(x));print(x.groupby('mkt').apply(rec).to_string())
    print(x.groupby('tm').apply(rec).to_string())
    for y in x[x.mkt.isin(['Pass yds','Rush yds','Carries','Rec yds'])].sort_values(['tm','mkt']).itertuples():print(y.tm,role.get((norm(y.pl),),'?'),y.pl,y.mkt,'line',y.line,'avg',round(avg.get((norm(y.pl),y.mkt),np.nan),1),'got',y.act,y.over,y.under)
x=w[~w.tm.isin(list(rest)+list(rest.values()))&w.mkt.isin(mk)];print('others',rec(x))
