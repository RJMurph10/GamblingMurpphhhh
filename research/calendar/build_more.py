"""December 28, 2026: fills the calendar's gaps, back to January 2018. Writes /tmp/more.json in write_bets.ts's row format; merge_more.py
adds the rows to public/data/past-bets and rebuilds calendar-past.json. Workspace data. Same `add` as build_bets.py."""
import re,sys,os,io,contextlib,json,glob,collections,pandas as pd,numpy as np
S=open('/home/claude/nbaprops/research/calendar/build_bets.py').read()
exec(S[:S.index("# --- CFB\n")])
CUT='2022-08-01'; START='2018-01-01'
# college football 2017-21 (openers / closes exactly as the rules bet them)
G=collections.defaultdict(list)
for y,l in json.load(open('/tmp/cfbg.json')).items():
    for x in l: G[(y,x['w'],x['h'])].append(x)
for p in json.load(open('/tmp/cfbp.json')):
    if not '2017'<=p['s']<='2021' or p['res'] not in('win','loss','push'): continue
    c=G.get((p['s'],p['w'],p['h']))
    if not c: continue
    c=min(c,key=lambda x:abs((x.get('to') or 0)-(p.get('to') or 0))); v={'win':1,'loss':-1,'push':0}[p['res']]; TEAMS['cfb'][c['hn']]=c['h'][4:]; TEAMS['cfb'][c['an']]=c['a'][4:]
    add('cfb',et(c['k']),v,W,p['rule'],p['s'],[c['k'],c['id'],c['an'],c['hn'],'cfb-'+p['rule'],p['m'],p['side'],p['line'],None,None,None,0])
# NFL 2017-21
d=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); n=d[(d.league=='nfl')&d.home_pts.notna()&d.season.between(2017,2021)]
s0=S.index("for r in n.itertuples():\n    day=et(r.kickoff)"); exec(S[s0:S.index("for y in(2024,2025):\n    for p in json.load(open(f'/home/claude/ps/nfl/qb-stars")])
# NBA totals: 2017-18 to 2021-22, then 2023-24 to 2025-26 from the site's own code (replay.csv); 2022-23 has no openers
x=pd.read_csv('/home/claude/roi/nbat/open.csv'); x=x[(x.to_edge>=8)&(x.to_edge<=30)&x.to_result.isin(['win','loss','push'])&(x.date>=START)&(x.date<CUT)]
for r in x.itertuples(): add('nba',r.date,{'win':1,'loss':-1,'push':0}[r.to_result],W,'total',r.season,[r.date+'T23:30:00Z',f'{r.date}{r.home}',NB.get(r.away,r.away),NB.get(r.home,r.home),'nba-total','total',r.to_pick,flt_(r.line_total),None,None,None,0])
x=pd.read_csv('/home/claude/bfl/nba/replay.csv'); x=x[x.season.isin(['2023-24','2024-25','2025-26'])&x.to.notna()&(x.to_best==1)&(x.to_edge<=30)&x.to_res.isin(['win','loss','push'])]
for r in x.itertuples(): add('nba',et(r.date),{'win':1,'loss':-1,'push':0}[r.to_res],W,'total',r.season,[r.date,str(r.id),r.away,r.home,'nba-total','total',r.to_pick,flt_(r.to_line),None,None,None,0])
# NBA blocks unders on a back-to-back
b=pd.read_pickle('/home/claude/multi/nba.pkl'); q=b[(b.mkt=='Blocks')&(b.side=='under')&(b.rest<=1)&((b.line>=1.5)|(b.pr>=100))&b.pr.between(-160,150)&b.p.notna()&(b.s!='2026-27')].drop_duplicates(['gid','pl'])
for r in q.itertuples():
    aw,hm=(r.opp,r.tm) if r.ishome else (r.tm,r.opp); add('nba',et(r.date),r.line-r.act,pay(r.pr),'b2b',r.s,[r.date,str(r.gid),aw,hm,'lead-b2b-blocks','Blocks','under',float(r.line),float(r.pr),r.pl,r.tm,0])
# WNBA streaks 2018 to July 2022
with contextlib.redirect_stdout(io.StringIO()): exec(open('/tmp/a3.py').read().split('# ---- MLB')[0].split("for t in(4,5,6,7)")[0].replace('W[','WW[').replace('W=pd','WW=pd').replace('W.','WW.').replace(' W.',' WW.'),globals())
W=1/1.1; wb=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet',columns=['team_id','team_abbreviation']) for y in(2024,2025)]); WT={str(a):b for a,b in zip(wb.team_id,wb.team_abbreviation)}
q=side(WW.hs<=-6,WW.as_<=-6); q=q[(q.s>='2018')&(q.d<CUT)]
for r in q.itertuples(): add('wnba',et(r.d),r.p,W,'streak',r.s,[r.d,r.d+str(r.h),WT.get(str(r.a),str(r.a)),WT.get(str(r.h),str(r.h)),'wnba-streak','spread',r.ha,float(r.line),None,None,None,0])
# MLB unders, the site's own code on DraftKings openers (mlb_prep.py, gradeMlbSeason), at the saved price
for y,when,gid,a,h,ln,un,res,u in json.load(open('/home/claude/bfl/mlb_out.json')):
    if '2021'<=y<='2025': add('mlb',et(when),{'win':1,'loss':-1,'push':0}[res],pay(un if un else -110),'under',y,[when,gid,a,h,'mlb-under','total','under',float(ln),un,None,None,0])
# NFL bad-weather receiver unders at the real opening line
for y in(2024,2025):
    for p in json.load(open(f'/home/claude/bfl/site/nfl/weather-unders-{y}.json'))['picks']:
        if p[4]!='wr' or p[8] not in('win','loss','push'): continue
        a_,h_=p[1].split(' @ '); add('nfl',et(p[0]),{'win':1,'loss':-1}.get(p[8],0),pay(p[6] or -115),'weather',y,[p[0],p[1]+p[0][:10],a_,h_,'nfl-weather-wr','Rec yds','under',float(p[5]),float(p[6] or -115),p[2],p[3],0])
# college football prop unders 2024-25: no prices saved, so a harsh -150
c={}
for y,l in json.load(open('/tmp/cfbg.json')).items():
    for g_ in l: c[g_['id'].split('-')[-1]]=g_
f=pd.read_pickle('/home/claude/col/feat.pkl'); f=f[f.y<2026].copy(); f['a']=[np.mean(v) if len(v) else np.nan for v in f.vals]; PS=['Pass yds','Pass att','Completions','Pass TDs']; f=f[f.k.isin(PS+['Rec yds','Receptions'])&(f.vals.map(len)>=4)&((f.a-f.line)/f.line.clip(lower=1)<=-.2)]; mg=0
import gzip; IDN={}
for l in json.load(open('/tmp/cfbg.json')).values():
    for g_ in l: IDN[g_['h'][4:]]=g_['hn']; IDN[g_['a'][4:]]=g_['an']
PG={}
for y in(2024,2025):
    for l in gzip.open(f'/tmp/cfbh{y}.gz','rt'): g_=json.loads(l); PG[str(g_['id'])]=g_
for r in f.drop_duplicates(['gid','pl','k']).itertuples():
    g_=PG.get(str(r.gid))
    if not g_: mg+=1; continue
    nmof=lambda s:IDN.get(str(g_[s]['id']),g_[s]['name']); an,hn=nmof('away'),nmof('home'); TEAMS['cfb'][hn]=str(g_['home']['id']); TEAMS['cfb'][an]=str(g_['away']['id'])
    tm=next((x['tm'] for x in g_['box'].values() if nm(x['n'])==nm(r.pl)),''); tm=an if tm==g_['away']['abbr'] else hn if tm==g_['home']['abbr'] else ''
    add('cfb',et(r.date),r.line-r.act,100/150,'prop',r.y,[r.date,'cfb-'+str(r.gid),an,hn,'cfb-prop-pass' if r.k in PS else 'cfb-prop-rec',r.k,'under',float(r.line),-150.,r.pl,tm,0])
print('college props without a game',mg)
# women's college before 2022-23: short-handed spreads and conference tournament unders
os.chdir('/home/claude/cb2'); sys.path.insert(0,'/home/claude/cb2'); src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")],globals()); W=1/1.1
print(X[X.lg=='w'].groupby('s')[['ct','cs','d','ot']].count())
OK=('2019-20','2020-21','2021-22'); NM={}
for f_ in glob.glob('wcbb-history/*-teams.json'):
    for t_ in json.load(open(f_)): NM[('w',str(t_['id']))]=t_['short']
s1=S.index("def put(l,q,m,rule,only=None):"); exec(S[s1:S.index("z=X[(X.lg=='m')&X.ot.notna()")])
t=X[(X.lg=='w')&X.neu&X.conf&(pd.to_datetime(X.day).dt.month==3)&X.ct.notna()]; q=mk(t,pd.Series(-1.,t.index),t.tt-t.ct,'cpo','cpu'); put('wcbb',q,q.id.notna(),'tourney')
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=mk(w,w.d,w.mar+w.cs,'cph','cpa'); ag=np.sign(q.e)*(q.em+q.cs); put('wcbb',q,(q.e.abs()>=35)&(q.cs.abs()<=14)&(ag>-4),'short')
rows=[[x[0][0],x[0][1],x[0][2],x[0][3]]+x[1] for x in OUT if x[1] and x[0][1]>=START]
json.dump(dict(rows=rows,teams=TEAMS),open('/tmp/more.json','w'),default=float)
z=pd.DataFrame([r[:4]+[r[8]] for r in rows],columns='l d v u r'.split()); z['y']=z.d.str[:4]; print(z.groupby(['l','r','y']).agg(w=('v',lambda x:(x>0).sum()),L=('v',lambda x:(x<0).sum()),u=('u','sum')).round(1).to_string())
