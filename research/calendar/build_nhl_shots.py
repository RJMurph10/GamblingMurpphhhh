"""NHL shot-model bets for the calendar (December 28, 2026): moneylines both models like, totals and saves unders, by today's live rules.

Past seasons go to /tmp/more.json for merge_more.py; 2026-27 up to the day the rules went live goes to
public/data/past-bets/this-season.json, which the calendar adds to the live picks. Workspace data: research/nhl/shot_quality
(engine_backtest.py, engine_saves.py and fit.py first).
"""
import json, os, subprocess, collections
import pandas as pd, numpy as np
exec(open('/home/claude/xg/prod/new.py').read().split("if __name__=='__main__'")[0])
R='/home/claude/nbaprops/'
BACK={v:k for k,v in {'TB':'TBL','LA':'LAK','SJ':'SJS','NJ':'NJD'}.items()}
def abbr(a,season): return BACK.get(a,('UTAH' if season>=2025 else 'ARI') if a=='ARI' else a)
rows=[]
def add(season,when,day,gid,away,home,rule,market,side,line,price,player,team,r): rows.append((season,['nhl',day,0 if r==0 else 1 if r>0 else -1,round(float(r),4),when,str(gid),away,home,rule,market,side,float(line),float(price),player,team,0]))
# past seasons at the archive's openers
A=P[(P.season<2027)|(P.ohm.notna()&~P.gid.isin(M.gid))].copy(); A['date']=A.date.astype(str).str[:10]
A=A.assign(oh=A.ohm,oa=A.oam,tl=np.where(A.season>=2024,A.ot,np.nan),to=np.where(A.season>=2024,A.oto,np.nan),tu=np.where(A.season>=2024,A.otu,np.nan))
old=[(ml(A[A.season>=2022]),'nhl-both'),(tot(A),'nhl-total')]
logged={p['id'].split('-')[0] for p in json.loads(subprocess.run(['git','show','origin/props-site:picks/nhl/season-2026-27.json'],cwd=R,capture_output=True,text=True).stdout)['picks'] if p['best'] and p['market']=='moneyline'}
now=[(lambda v:v[~v.eid.isin(logged)])(ml(M)),tot(M)]
for x,rule in old+[(now[0],'nhl-both'),(now[1],'nhl-total')]:
    for r in x.itertuples():
        this=hasattr(r,'when'); when=r.when if this else r.date+'T23:30Z'; h,a=(r.eh,r.ea) if this else (abbr(r.home,r.season),abbr(r.away,r.season))
        add(r.season,when,r.date,r.eid if this else r.gid,a,h,rule,'moneyline' if rule=='nhl-both' else 'total',r.side,0 if rule=='nhl-both' else r.tl,r.price,None,None,r.r)
S=pd.read_pickle('/home/claude/xg/prod/saves_bets.pkl'); S=S[(S.side=='under')&(S.e>.02)].drop_duplicates(['gid','pl'])
G=pd.read_pickle('/home/claude/nh/G.pkl')[['tm','day','k','op','home']].drop_duplicates(['tm','day','k'])
S=S.merge(G,on=['tm','day','k'],how='left',suffixes=('_b','')); assert S.op.notna().all()
for r in S.itertuples():
    s=int(r.s[-2:])+2000; t,o=(BACK.get(x,{'UTA':'UTAH'}.get(x,x)) for x in(r.tm,r.op)); h,a=(t,o) if r.home else (o,t)
    add(s,r.date,pd.Timestamp(r.date).tz_convert('America/New_York').strftime('%Y-%m-%d'),r.gid,a,h,'nhl-saves','Saves','under',r.line,r.u,r.pl,t,r.p)
T=pd.DataFrame([(s,x[8],x[3]) for s,x in rows],columns=['s','rule','r'])
for n,q in T.groupby('rule'): print(n,fm(q),{int(s)%100:fm(v) for s,v in q.groupby('s')})
print('all',fm(T)); F_=ml(A.assign(s=A.season) if 0 else P[P.season>=2015].assign(oh=lambda d:d.ohm,oa=lambda d:d.oam)); F_=pd.concat([F_[~F_.gid.isin(M.gid)],ml(M)]); print('moneyline since 2014-15',fm(F_),{int(k)%100:round(v,1) for k,v in F_.groupby('season').r.sum().items()})
json.dump(dict(rows=[x for s,x in rows if s<2027],teams={}),open('/tmp/more.json','w'))
now=[]
for s,x in rows:
    if s==2027:
        l,day,v,u,when,gid,aw,hm,rule,mk,sd,line,price,pl,tm,st=x; line=int(line) if line==int(line) else line
        now.append([l,pd.Timestamp(when).strftime('%Y-%m-%dT%H:%MZ'),gid,aw,hm,rule,mk,sd,line,int(price),pl,tm,v,u,st])
now.sort(key=lambda b:b[1])
open(R+'public/data/past-bets/this-season.json','w').write('{"logos":{},"bets":[\n'+',\n'.join(json.dumps(b,separators=(',',':'),ensure_ascii=False) for b in now)+'\n]}\n'); print('this season',len(now),now[0][1],now[-1][1])

# the same bets for finished game pages: rows to add to props-site backfill/nhl.json
act={(str(r.gid),r.pl):int(r.act) for r in S.itertuples()}
add_=collections.defaultdict(list)
for l,when,gid,aw,hm,rule,mk,sd,line,price,pl,tm,v,u,st in now:
    team=tm or (hm if sd=='home' else aw if sd=='away' else ''); add_[gid].append([rule,pl or '',team,mk,sd,line,price,act.get((gid,pl)) if pl else None,'win' if v>0 else 'loss' if v<0 else 'push',''])
json.dump(add_,open('/tmp/nhl_backfill_add.json','w')); print('finished games',len(add_))
