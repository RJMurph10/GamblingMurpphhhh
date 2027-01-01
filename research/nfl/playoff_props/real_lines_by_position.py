import pandas as pd,numpy as np,re
d=pd.read_pickle('real.pkl');nm=lambda s:s.str.lower().str.replace(r'[^a-z ]','',regex=True).str.replace(r'\b(jr|sr|ii|iii|iv|v)\b','',regex=True).str.replace(' ','')
w=pd.concat([pd.read_parquet(f'/home/claude/nfv/stats_player_week_{y}.parquet',columns=['season','player_display_name','position','player_id']) for y in(2024,2025)]);w['k']=nm(w.player_display_name);w=w.drop_duplicates(['season','k'])
d['k']=nm(d.pl);d=d.merge(w[['season','k','position']],on=['season','k'],how='left')
pay=lambda p:p/100 if p>0 else 100/-p
for pos,mk,lo in(('RB','Rush yds',0),('RB','Rush yds',45),('RB','Carries',0),('RB','Carries',12),('RB','Rush+Rec yds',0),('RB','Rush+Rec yds',60),('QB','Rush yds',0),('QB','Rush yds',25),('QB','Carries',0),('QB','Carries',4),('WR','Receptions',0),('TE','Receptions',0),('RB','Receptions',0),('WR','Rec yds',0),('TE','Rec yds',0)):
    q=d[(d.position==pos)&(d.mkt==mk)&(d.line>=lo)&(d.act!=d.line)]
    o=[]
    for n,z in(('reg',q[~q.post]),('post24',q[q.post&(q.season==2024)]),('post25',q[q.post&(q.season==2025)])):
        u=z[z.under.notna()&z.under.between(-200,200)];u=u[u.under.abs()>=100];W=u.act<u.line
        o.append(f"{n} under {(z.act<z.line).sum()}-{(z.act>z.line).sum()} ({100*(z.act<z.line).mean():.0f}%), avg act-line {(z.act-z.line).mean():+.1f}, roi {100*np.where(W,u.under.map(pay),-1).mean() if len(u) else np.nan:+.0f}%")
    print(pos,mk,f'{lo}+','|',' | '.join(o))
print('=== QB carries over, and leads, real playoff lines')
q=d[(d.position=='QB')&(d.mkt=='Carries')&d.post&(d.act!=d.line)].copy();q['pr']=q.over.where(q.over.abs()>=100).fillna(-115);q['w']=q.act>q.line
print(q.groupby('season').agg(w=('w','sum'),n=('w','size')),'units',np.where(q.w,q.pr.map(pay),-1).sum().round(2));print(q[['season','week','pl','line','over','act']].to_string())
q=d[(d.position=='QB')&(d.mkt=='Carries')&~d.post&(d.act!=d.line)&d.over.between(-200,200)];w=q.act>q.line;print('reg over',w.sum(),(~w).sum(),np.where(w,q.over.map(pay),-1).mean())
