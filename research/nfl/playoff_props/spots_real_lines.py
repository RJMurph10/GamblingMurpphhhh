import pandas as pd,numpy as np
d=pd.read_pickle('/tmp/po/real.pkl');nm=lambda s:s.str.lower().str.replace(r'[^a-z ]','',regex=True).str.replace(r'\b(jr|sr|ii|iii|iv|v)\b','',regex=True).str.replace(' ','')
D=pd.read_pickle('/tmp/po/d.pkl');D['k']=nm(D.player_display_name);D=D.sort_values(['player_id','season','week']);g=D.groupby(['player_id','season']);n=g.cumcount().clip(lower=1)
for c in('receptions','carries','attempts','receiving_yards','rushing_yards'):D['a_'+c]=(g[c].cumsum()-D[c])/n
d['k']=nm(d.pl);q=d.merge(D[['season','week','k','position','spr','total_line','home','rest','game_type']+[c for c in D if c.startswith('a_')]],on=['season','week','k'],how='inner');q=q[q.act!=q.line]
pay=lambda p:p/100 if p>0 else 100/-p
def t(l,c,side):
    o=[]
    for nme,z in(('reg',q[~q.post&c]),('post24',q[q.post&(q.season==2024)&c]),('post25',q[q.post&(q.season==2025)&c])):
        pr=z[side].where(z[side].abs()>=100).fillna(-115);ok=pr.between(-220,220);z=z[ok];pr=pr[ok];w=(z.act>z.line) if side=='over' else (z.act<z.line)
        u=np.where(w,pr.map(pay),-1);o.append(f"{nme} {w.sum()}-{(~w).sum()} {u.sum():+.1f}u")
    print(f"{l:55s}",' | '.join(o))
W=q.position.eq('WR');R=q.position.eq('RB');Q=q.position.eq('QB')
for m in('Rec yds','Receptions','Longest rec'):
    t(f'WR 5+ catches avg, dog 6+, {m} over',W&(q.a_receptions>=5)&(q.spr<=-6)&(q.mkt==m),'over');t(f'WR 5+ catches avg, dog 3.5+, {m} over',W&(q.a_receptions>=5)&(q.spr<=-3.5)&(q.mkt==m),'over');t(f'WR 5+ avg, all, {m} over',W&(q.a_receptions>=5)&(q.mkt==m),'over')
    t(f'WR 3+ avg, dog 6+, {m} over',W&(q.a_receptions>=3)&(q.spr<=-6)&(q.mkt==m),'over')
for m in('Carries','Rush yds','Rush+Rec yds'):
    t(f'RB 10+ avg, road, {m} under',R&(q.a_carries>=10)&(q.home==0)&(q.mkt==m),'under');t(f'RB 10+ avg, dog, {m} under',R&(q.a_carries>=10)&(q.spr<0)&(q.mkt==m),'under')
t('QB pass TDs under, total 42 or less',Q&(q.total_line<=42)&(q.mkt=='Pass TDs'),'under');t('QB pass TDs under, total 44 or less',Q&(q.total_line<=44)&(q.mkt=='Pass TDs'),'under')
t('QB attempts over, conf/SB',Q&q.game_type.isin(['CON','SB'])&(q.mkt=='Pass att'),'over');t('QB attempts over, road',Q&(q.home==0)&(q.mkt=='Pass att'),'over');t('QB attempts over',Q&(q.mkt=='Pass att'),'over');t('QB completions under',Q&(q.mkt=='Completions'),'under')
print('HOW BOOKS SET PLAYOFF LINES: line / season average');
for l,c,a in(('RB rush yds',R&(q.mkt=='Rush yds')&(q.a_carries>=10),'a_rushing_yards'),('RB carries',R&(q.mkt=='Carries')&(q.a_carries>=10),'a_carries'),('QB carries',Q&(q.mkt=='Carries')&(q.a_carries>=4),'a_carries'),('QB rush yds',Q&(q.mkt=='Rush yds')&(q.a_carries>=4),'a_rushing_yards'),('QB attempts',Q&(q.mkt=='Pass att'),'a_attempts'),('WR yds',W&(q.mkt=='Rec yds')&(q.a_receptions>=3),'a_receiving_yards'),('WR catches',W&(q.mkt=='Receptions')&(q.a_receptions>=3),'a_receptions')):
    z=q[c&(q.week>=8)];r=z.line/z[a];print(f"{l:12s} late season {r[~z.post].median():.2f} (actual {(z.act.sum()/z[a].sum() if 0 else z[~z.post].act.sum()/z[~z.post][a].sum()):.2f})  playoffs {r[z.post].median():.2f} (actual {z[z.post].act.sum()/z[z.post][a].sum():.2f}) n {z.post.sum()}")
