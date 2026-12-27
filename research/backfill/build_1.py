import json,collections,os,io,contextlib,sys,subprocess
import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
import unicodedata,re
OUT=collections.defaultdict(lambda:collections.defaultdict(list)); num=lambda v:None if v is None or (isinstance(v,float) and np.isnan(v)) else (int(v) if float(v).is_integer() else round(float(v),2))
def add(lg,gid,rule,player,team,mkt,side,line,price,act,note=''):
    act,line=float(act),float(line); r='push' if act==line else 'win' if (act<line)==(side=='under') else 'loss'
    OUT[lg][str(gid)].append([rule,player,team,mkt,side,num(line),num(price),num(act),r,note])
# leads
for p in json.load(open('/tmp/leads-replay.json')):
    if p.get('result') in('win','loss','push'): add(p['league'],p['id'],'lead-'+p['lead'],p['player'],p['team'],p['market'],p['side'],p['line'],p['price'],p['actual'],p.get('note',''))
# NFL game rules
for p in json.load(open('/tmp/nfl-games.json')):
    if p.get('reason') not in('wind','underdog','bounce','linc','rest') or p['result'] not in('win','loss','push'): continue
    wind=p.get('wind'); rule='nfl-wind-strong' if p['reason']=='wind' and (wind or 0)>=15 and p['week']>=9 else 'nfl-'+p['reason']
    OUT['nfl'][p['id'].split('-')[-1]].append([rule,'',p['a'] if p['side']=='away' else p['h'] if p['side']=='home' else '',p['market'],p['side'],p['line'],-110,None,p['result'],f"{round(wind)} mph" if wind else ''])
# NBA model props
x=pd.read_pickle('/home/claude/hp/PRODBETS.pkl'); x=x[(x.s=='2026-27')&(x.e>.01)&x.mkt.isin(['Rebounds','Blocks'])&x.u.between(-180,160)]
b=pd.concat([pd.read_parquet('/home/claude/hp/p2027.parquet',columns=['game_id','athlete_id','athlete_display_name','team_abbreviation'])]); b['gid']=b.game_id.astype(str); b['aid']=pd.to_numeric(b.athlete_id); nm={(g,a):(n,t) for g,a,n,t in zip(b.gid,b.aid,b.athlete_display_name,b.team_abbreviation)}
print('nba model dup',x.duplicated(['gid','aid','mkt']).sum())
for r in x.sort_values('e',ascending=False).drop_duplicates(['gid','aid','mkt']).itertuples():
    n=nm.get((str(r.gid),r.aid)); 
    if n: add('nba',r.gid,'nba-prop-strong' if r.e>.03 else 'nba-prop',n[0],n[1],r.mkt,'under',r.line,r.u,r.act,f'Projected {r.proj:.1f}')
q=pd.read_pickle('/tmp/ri.pkl'); q=q[(q.mkt=='Rebounds')&(q.side=='under')&q.pr.between(-160,150)&(q.s.astype(str)=='2026-27')&(q.gap>=6)]
for r in q.itertuples(): add('nba',r.gid,'lead-long-absence' if not r.ishome else 'lead-long-absence-other',r.pl,r.tm,'Rebounds','under',r.line,r.pr,r.act,f'Missed {int(r.gap)} games')
# NHL
for f,rule,mn in(('Blocked','nhl-blocks',.01),('Shots','nhl-shots',.03)):
    z=pd.read_pickle(f'/home/claude/roi/nhl_{f}.pkl'); z=z[(z.s=='2026-27')&(z.side=='under')&(z.e>mn)].drop_duplicates(['gid','pl'])
    for r in z.itertuples(): add('nhl',r.gid,rule,r.pl,r.tm,r.mkt,'under',r.line,r.u,r.act,f'Projected {r.proj:.1f}')
# WNBA
w=pd.read_pickle('/home/claude/hp/WN_known.pkl'); w=w[(w.side=='under')&(w.e>.01)&w.mkt.isin(['Rebounds','Reb+Ast'])].sort_values('e',ascending=False).drop_duplicates(['gid','aid']); print('wnba',len(w))
import glob
wb=[]
for f in glob.glob('/home/claude/wn/*box*')+glob.glob('/home/claude/**/w20*.parquet',recursive=True)+glob.glob('/home/claude/wn/p20*.parquet'): wb.append(f)
print(wb[:10]); w.to_pickle('/tmp/wn_unders.pkl')
with contextlib.redirect_stdout(io.StringIO()): exec(open('/tmp/a3.py').read().split('# ---- MLB')[0])
s=side(W.hs<=-6,W.as_<=-6); s=s[s.s>='2025']; print(s[['d','s','h','a','line','ha','hp','ap','p']].tail(3)); s.to_pickle('/tmp/wn_streak.pkl')
# MLB
exec(open('/tmp/a3m.py').read().split("exec(open('/tmp/sc.py')")[1].split('\n',1)[1] if False else '')
src=open('/tmp/a3m.py').read(); src=src[:src.index("scan('MLB")]
with contextlib.redirect_stdout(io.StringIO()): exec(src)
m=w[(w.ishome==False)&(w.s=='2026')]; print('mlb',len(m),list(m.columns)[:60]); m.to_pickle('/tmp/mlb_hits.pkl')
json.dump(OUT,open('/tmp/bf1.json','w'))
for l,g in OUT.items():
    c=collections.defaultdict(lambda:[0,0,0.])
    for v in g.values():
        for p in v:
            e=c[p[0]]; pr=p[6]; e[0]+=p[8]=='win'; e[1]+=p[8]=='loss'; e[2]+=(100/-pr if pr<0 else pr/100) if p[8]=='win' else -1 if p[8]=='loss' else 0
    print(l,len(g),{k:(v[0],v[1],round(v[2],1)) for k,v in c.items()})
