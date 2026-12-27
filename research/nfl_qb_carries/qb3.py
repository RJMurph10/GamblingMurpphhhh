import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
S=[]
for y in range(2013,2027):
    s=pd.read_parquet(f"{'hist/' if y<2023 else ''}snap_counts_{y}.parquet"); S.append(s[s.position.isin(['T','G','C','OL','OT','OG'])][['game_id','season','week','team','player','pfr_player_id','offense_pct']])
s=pd.concat(S); s['on']=s.offense_pct>=.6
out=[]
for (se,t),g in s.groupby(['season','team']):
    wk=sorted(g.week.unique()); by={w:(set(h.pfr_player_id),set(h[h.on].pfr_player_id),h.game_id.iloc[0]) for w,h in g.groupby('week')}
    for k,w in enumerate(wk):
        prev=wk[max(0,k-4):k]
        if len(prev)<3: continue
        need=2 if len(prev)==3 else 3
        reg=[p for p in set().union(*[by[v][1] for v in prev]) if sum(p in by[v][1] for v in prev)>=need]
        lastp=by[prev[-1]][1]
        out.append((by[w][2],t,sum(p not in by[w][0] for p in reg),sum(p not in by[w][0] and p in lastp for p in reg)))
o=pd.DataFrame(out,columns=['game_id','posteam','olout','olnew']); o.to_pickle('ol.pkl')
g=pd.read_csv('games.csv'); g=g[g.season>=2013]
rest=pd.concat([g[['game_id','home_team','home_rest']].set_axis(['game_id','posteam','rest'],axis=1),g[['game_id','away_team','away_rest']].set_axis(['game_id','posteam','rest'],axis=1)])
fix={'OAK':'LV','SD':'LAC','STL':'LA'}; rest['posteam']=rest.posteam.replace(fix); o['posteam']=o.posteam.replace(fix)
q=pd.read_pickle('qb.pkl'); q=q.merge(o,on=['game_id','posteam'],how='left').merge(rest.drop_duplicates(),on=['game_id','posteam'],how='left'); print('coverage',q.olout.notna().mean().round(2),q.rest.notna().mean().round(2))
q.to_pickle('qb_all.pkl')
z=q[(q.n>=3)&(q.a_car>=4)&(q.db>=10)&(q.st=='REG')].copy(); z['d']=z.car-z.a_car
def L(n,m,base=None):
    for lab,w in(('2013-23',z.season<=2023),('2024-26',z.season>=2024)):
        b=w if base is None else w&base; u=z[m&b]; v=z[~m&b]; se=np.sqrt(u.d.var()/len(u)+v.d.var()/len(v)); print(f'{n:30}{lab} n={len(u):4} {u.d.mean():+.2f} others {v.d.mean():+.2f} diff {u.d.mean()-v.d.mean():+.2f} t{(u.d.mean()-v.d.mean())/se:+.1f} | below own avg {100*(u.car<u.a_car).mean():.0f}% vs {100*(v.car<v.a_car).mean():.0f}%')
L('OL starter out',z.olout>=1,z.olout.notna()); L('OL 2+ out',z.olout>=2,z.olout.notna()); L('OL newly out',z.olnew>=1,z.olnew.notna()); L('short rest',z.rest<=5); L('short rest road',(z.rest<=5)&~z.ishome); L('road, last 8+',(z['last']>=8)&~z.ishome); L('home, last 8+',(z['last']>=8)&z.ishome); L('road vs home, avg 6+',~z.ishome,z.a_car>=6)
exec(open('qb2.py').read().split("if __name__")[0])
c=c.merge(o.rename(columns={'posteam':'tm2'}),left_on=['game_id','team'],right_on=['game_id','tm2'],how='left')
R=c[~c.ishome]
for n,m in(('OL out (snaps def)',c.olout>=1),('none out',c.olout==0),('x.ol_out>0',c.ol_out>0),('x.ol_out==0',c.ol_out==0),('short rest',c.rest<=5),('normal rest',c.rest>5)): print(n,'ALL',st(c[m]),'\n    ROAD',st(c[m&~c.ishome]))
for m,n in((R.line>=0,'road'),):
    rng=np.random.default_rng(1); ids=R.gsis_id.unique(); by={i:g.p.values for i,g in R.groupby('gsis_id')}; B=[np.concatenate([by[i] for i in rng.choice(list(by),len(by))]).mean() for _ in range(4000)]; print('road, resampling QBs 95%',np.percentile(B,[2.5,97.5]).round(3))
    by={i:g.p.values for i,g in c.groupby('gsis_id')}; B=[np.concatenate([by[i] for i in rng.choice(list(by),len(by))]).mean() for _ in range(4000)]; print('all, resampling QBs 95%',np.percentile(B,[2.5,97.5]).round(3))
    se=np.sqrt(R.p.var()/len(R)+c[c.ishome].p.var()/c.ishome.sum()); print('road-home gap t',(R.p.mean()-c[c.ishome].p.mean())/se)
