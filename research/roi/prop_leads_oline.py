import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('lt2.py').read().split("for t in(-6,-3")[0])
OLp=['T','G','C','OL','OT','OG']; inj=pd.concat([pd.read_parquet(f'injuries_{y}.parquet') for y in Y]); outs=set(zip(inj[inj.report_status=='Out'].gsis_id,inj[inj.report_status=='Out'].season,inj[inj.report_status=='Out'].week))
pm=pd.read_parquet('players.parquet')[['pfr_id','gsis_id']].dropna().drop_duplicates('pfr_id'); s=pd.concat([pd.read_parquet(f'snap_counts_{y}.parquet') for y in Y]); s=s[s.position.isin(OLp)].merge(pm,left_on='pfr_player_id',right_on='pfr_id'); allw=pd.concat([pd.read_parquet(f'snap_counts_{y}.parquet',columns=['season','week','team']) for y in Y]).drop_duplicates()
W={k:sorted(g.week) for k,g in allw.groupby(['season','team'])}; SN={k:g for k,g in s.groupby(['season','team'])}
ro=pd.concat([pd.read_parquet(f'roster_weekly_{y}.parquet',columns=['season','week','gsis_id','status']) for y in Y]); res=set(zip(ro[ro.status=='RES'].gsis_id,ro[ro.status=='RES'].season,ro[ro.status=='RES'].week))
C={}
def n(t):
    k=(t.season,t.team,t.week)
    if k not in C:
        ws=[w for w in W.get((t.season,t.team),[]) if w<t.week][-4:]; g=SN.get((t.season,t.team))
        if len(ws)<2 or g is None: C[k]=(0,0)
        else:
            h=g[g.week.isin(ws)].groupby('gsis_id').offense_pct.sum()/len(ws); st_=h[h>=.7].index
            C[k]=(sum((i,t.season,t.week) in outs for i in st_),sum(((i,t.season,t.week) in outs) or ((i,t.season,t.week) in res) for i in st_))
    return C[k]
q=b[b.mkt.eq('Rush+Rec yds')&RB&U&b.p.notna()].drop_duplicates(['game_id','gsis_id']).copy(); v=[n(t) for t in q.itertuples()]; q['o1']=[a for a,_ in v]; q['o2']=[a for _,a in v]
for nm,m in(('listed Out',q.o1>0),('listed Out or on reserve',q.o2>0),('0 snaps (old grading)',q.ol_out>0),('0 snaps, not listed/reserve',(q.ol_out>0)&(q.o2==0))):
    a=q[m]
    for l,c in(('all',a.spr.notna()),('dog3+',a.spr<=-3),('not dog3+',a.spr>-3),('dog 0.5+',a.spr<0),('fav3+',a.spr>=3)): z=a[c]; print(f'{nm:28}{l:10}{(z.p>0).sum()}-{(z.p<0).sum()} {z.p.sum():+.1f}u {100*z.p.mean():+.1f}% z{zz(z.p):.1f} | {yr(z)}')
