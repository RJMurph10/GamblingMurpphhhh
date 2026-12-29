"""All of MLB's past bets by today's rules (they replace the league's rows on file: run --strip first): the starters' earned runs unders and, one under a
game, the new-starter, Wrigley and totals-model (research/mlb/both_models/rule.py) unders. The past bets for the calendar (/tmp/more.json, then research/calendar/merge_more.py) and 2026's for the finished game
pages (props-site backfill/mlb.json, replacing the retired mlb-hits rows). Workspace data: box.py, pen2.py and game.py first."""
import json,sys,collections,pandas as pd,numpy as np
X={'ANA':'LAA','CHA':'CHW','CHN':'CHC','KCA':'KC','LAN':'LAD','NYA':'NYY','NYN':'NYM','SDN':'SD','SFN':'SF','SLN':'STL','TBA':'TB','WAS':'WSH','OAK':'OAK'}
ab=lambda t:X.get(t,t); pay=lambda p:p/100 if p>0 else 100/-p; W='/home/claude/mp/'; rows=[]; back=collections.defaultdict(list); rec=collections.defaultdict(lambda:[0,0,0.])
et=lambda t:pd.Timestamp(t).tz_convert('America/New_York').strftime('%Y-%m-%d')
def add(when,day,gid,a,h,rule,mk,line,price,pl,tm,act,season,note=''):
    v=int(np.sign(line-act)); u=pay(price) if v>0 else float(v); rows.append(['mlb',day,v,u,when,gid,a,h,rule,mk,'under',float(line),float(price),pl,tm,0]); r=rec[rule,season]; r[0]+=v>0; r[1]+=v<0; r[2]+=u
    if season==2026: back[gid].append([rule,pl or '',tm or '',mk,'under',float(line),int(price),int(act) if pl else None,'win' if v>0 else 'loss' if v<0 else 'push',note])
D=pd.read_pickle(W+'penbets.pkl'); D=D[D.pen2<0]
F=pd.read_pickle(W+'F.pkl').set_index(['game_id','home']); D['cst']=F.cst.reindex(list(zip(D.game_id,D.home_))).values; D=D[(D.pr>=-150)&(D.cst>10)]
for r in D.itertuples():
    a,h=(r.opp,r.tm) if r.home_==1 else (r.tm,r.opp); add(r.date,et(r.date),str(r.gid),a,h,'lead-good-pen','Earned runs allowed',r.line,r.pr,r.pl,r.tm,r.act,int(r.s),f'Game total {r.tot:.1f}')
G=pd.read_pickle(W+'gamebets.pkl')
for r in G.itertuples():
    day=r.date.strftime('%Y-%m-%d'); when=r.start if isinstance(r.start,str) else day+'T18:00Z'; oak=lambda t:'OAK' if t in('OAK','ATH') and r.season<2025 else ab(t)
    add(when,day,str(r.espn) if isinstance(r.espn,str) else r.game_id,oak(r.away),oak(r.home),'mlb-wrigley' if r.wr else 'mlb-new-starter','total',r.L,r.un,None,None,r.T,int(r.season))
U=pd.read_pickle(W+'under.pkl'); had=set(G.game_id)
for r in U[~U.game_id.isin(had)].itertuples():
    day=r.date.strftime('%Y-%m-%d'); when=r.start if isinstance(r.start,str) else day+('T23:30Z' if r.night else 'T18:00Z'); oak=lambda t:'OAK' if t in('OAK','ATH') and r.season<2025 else ab(t)
    add(when,day,str(r.espn) if isinstance(r.espn,str) and r.season==2026 else r.game_id,oak(r.away),oak(r.home),'mlb-under','total',r.L,r.un,None,None,r.T,int(r.season),'both models agree' if r.night else 'day game')
if '--strip' in sys.argv:
    for y in range(2021,2027):
        p=f'/home/claude/nbaprops/public/data/past-bets/{y}.json'; t=open(p).read().split('\n'); keep=[l.rstrip(',') for l in t[1:-2] if not l.startswith('["mlb"')]; open(p,'w').write(t[0]+'\n'+',\n'.join(keep)+'\n'+t[-2]+'\n')
for k,v in sorted(rec.items()): print(*k,f'{v[0]}-{v[1]} {v[2]:+.1f}u')
json.dump(dict(rows=rows,teams={}),open('/tmp/more.json','w')); json.dump(back,open('/tmp/mlb_backfill_add.json','w')); print(len(rows),'bets',len(back),'2026 games')
