"""Puts Action Network's 2026 exhibition lines into public/data/past-bets/preseason.json (December 29, 2026): MLB Arizona unders and NHL under 6.5 at real
lines, and Summer League games ESPN had no line for. Run once, after build_preseason.py. Workspace data: Action's scoreboard by day in
/home/claude/an/raw/<league>, ESPN's games from the preseason-history branch in /home/claude/an/ph (fetch that branch last, FETCH_HEAD is read)."""
import subprocess
import json,gzip,glob,collections,statistics as st,pandas as pd,numpy as np
pay=lambda o:o/100 if o>0 else 100/-o
AB={'GSW':'GS','NYK':'NY','SAS':'SA','NOP':'NO','UTA':'UTAH','PHO':'PHX','WAS':'WSH','BRK':'BKN','LAK':'LA','NJD':'NJ','SJS':'SJ','TBL':'TB','MON':'MTL','NAS':'NSH','CLB':'CBJ','VGS':'VGK'}; ab=lambda x:AB.get(x,x)
d=json.load(open('/home/claude/nbaprops/public/data/past-bets/preseason.json')); d=d if isinstance(d,list) else d.get('rows') or d.get('bets')
rec=lambda v:f"{sum(x>0 for x in v)}-{sum(x<0 for x in v)}-{sum(x==0 for x in v)} {sum(v):+.1f}u {100*sum(v)/max(1,len(v)):+.1f}%"
def G(l,ty):
    s=set()
    for f in sorted(glob.glob(f'/home/claude/an/raw/{l}/*.gz')):
        for g in json.load(gzip.open(f,'rt')):
            if g['type']!=ty or g['id'] in s: continue
            s.add(g['id']); t={x[0]:ab(x[1]) for x in g['teams']}; g['a'],g['h']=t.get(g['away_team_id']),t.get(g['home_team_id']); g['t']=pd.Timestamp(g['start_time']); yield g
def con(g,ty,side,books=None):
    v=[(x[1],x[2]) for b,m in g['m'].items() if (b!='30' if books is None else b==books) for x in m.get(ty) or [] if x[0]==side and not x[3] and x[1] is not None and x[2]]
    if not v: return None
    c=collections.Counter(a for a,_ in v).most_common(); top=[a for a,n in c if n==c[0][1]]; l=sorted(top)[len(top)//2]; return l,st.median(pay(o) for a,o in v if a==l),len(v)
NW=[]
for y in(2024,2025,2026):
    E=[json.loads(x) for x in open(f'/home/claude/an/ph/summer{y}.jsonl')]
    for g in G('nba','pre'):
        if g['t'].month!=7 or g['t'].year!=y or g['status']!='complete' or None in g['fin']: continue
        A,Hh=g['fin']; m=[]
        for e in E:
            t={q['homeAway']:q for q in e['teams']}
            if {int(t['home']['score'] or 0),int(t['away']['score'] or 0)}=={A,Hh} and {ab(t['home']['abbr']),ab(t['away']['abbr'])}&{g['a'],g['h']} and abs((pd.to_datetime(e['date'],utc=True)-g['t']).total_seconds())<30*3600: m.append(e)
        if len(m)!=1: print('no match',y,g['t'],g['a'],g['h'],g['fin'],len(m)); continue
        if m[0]['lines']: continue
        for side,mar in(('away',A-Hh),('home',Hh-A)):
            c=con(g,'spread',side)
            if c and 3<=c[0]<=6.5: k=mar+c[0]; NW.append((y,m[0]['id'],m[0]['date'],g['a'],g['h'],side,c[0],0 if k==0 else c[1] if k>0 else -1,c[1]))
R='/home/claude/nbaprops'; H=subprocess.run(['git','-C',R,'rev-parse','origin/preseason-history'],capture_output=True,text=True).stdout.strip() or 'FETCH_HEAD'
am=lambda p:int(round(p*100)) if p>=1 else int(round(-100/p)); it=lambda x:int(x) if x==int(x) else x
F=R+'/public/data/past-bets/preseason.json'; P=json.load(open(F)); B=P['bets']
def row(lg,e,a,h,rule,mk,sd,ln,p,v): 
    q=am(p); return [lg,e['date'],str(e['id']),a,h,rule,mk,sd,it(ln),q,None,None,v,round(pay(q),4) if v>0 else v,0]
# spring 2026
S={(g['a'],g['h']):0 for g in []}; AZG=[json.loads(x) for x in gzip.open('/home/claude/an/ph/mlb/2026.jsonl.gz','rt')]
M={'CWS':'CHW','OAK':'ATH','AZ':'ARI','SDP':'SD','SFG':'SF','KCR':'KC'}
seen=set(); ML=[]
for f in sorted(glob.glob('/home/claude/an/raw/mlb/2026*.gz')):
    for g in json.load(gzip.open(f,'rt')):
        if g['id'] in seen: continue
        seen.add(g['id']); t={x[0]:M.get(x[1],x[1]) for x in g['teams']}; g['a'],g['h']=t[g['away_team_id']],t[g['home_team_id']]; ML.append(g)
new=[]
for e in AZG:
    t={q['homeAway']:q for q in e['teams']}; w=pd.to_datetime(e['date'],utc=True)
    if e['state'] not in('Arizona','AZ') or w<pd.Timestamp('2026-03-01T07:00Z') or t['home']['score'] is None: continue
    a,h=t['away']['abbr'],t['home']['abbr']; c=[g for g in ML if (g['a'],g['h'])==(a,h) and abs((pd.Timestamp(g['start_time'])-w).total_seconds())<5*3600]
    if len(c)!=1: continue
    x=con(c[0],'total','under'); s=int(t['home']['score'])+int(t['away']['score'])
    if x: new.append(row('mlb',e,a,h,'mlb-spring-under','total','under',x[0],x[1],0 if s==x[0] else 1 if s<x[0] else -1))
old=[b for b in B if b[5]=='mlb-spring-under' and b[1][:4]=='2026']; ids={b[2] for b in new}; print('mlb old',len(old),'new',len(new),'dropped',[b for b in old if b[2] not in ids])
B=[b for b in B if not(b[5]=='mlb-spring-under' and b[1][:4]=='2026')]+new
# summer league: only games with no line before
for y,i,dt,a,h,sd,ln,u,p in NW: B.append(row('nba',dict(date=dt,id=i),a,h,'nba-summer-dog','spread',sd,ln,p,0 if u==0 else 1 if u>0 else -1))
# nhl 2026
E=[json.loads(x) for x in gzip.decompress(subprocess.run(['git','-C',R,'show','FETCH_HEAD:nhl/2026.jsonl.gz'],capture_output=True).stdout).decode().splitlines()]; k=[]
for g in G('nhl','pre'):
    if g['t'].year!=2026 or g['status']!='complete' or None in g['fin']: continue
    x=con(g,'total','under')
    if not x or x[0]!=6.5: continue
    m=[e for e in E if {ab(q['abbr']) for q in e['teams']}=={g['a'],g['h']} and abs((pd.to_datetime(e['date'],utc=True)-g['t']).total_seconds())<30*3600]
    if len(m)!=1: print('nhl no match',g['a'],g['h'],g['t'],len(m)); continue
    t={q['homeAway']:q for q in m[0]['teams']}; s=int(t['home']['score'])+int(t['away']['score']); k.append(row('nhl',m[0],t['away']['abbr'],t['home']['abbr'],'nhl-preseason-under','total','under',6.5,x[1],1 if s<6.5 else -1))
B=[b for b in B if not(b[5]=='nhl-preseason-under' and b[1][:4]=='2026')]+k
B.sort(key=lambda r:(r[1],r[2])); open(F,'w').write('{"logos":{},"bets":[\n'+',\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in B)+'\n]}\n')
for r in ('mlb-spring-under','nba-summer-dog','nhl-preseason-under','nfl-preseason-dog'):
    q=[b for b in B if b[5]==r]; print(r,rec([b[13] for b in q]),{y:rec([b[13] for b in q if b[1][:4]==y]) for y in sorted({b[1][:4] for b in q})})
print(len(B),sorted({t for b in B for t in b[3:5] if b[0]=='nba'}))
