import pandas as pd,numpy as np,json,collections,glob,re,warnings; warnings.filterwarnings('ignore')
B=[]  # league, day(ET), result(1/0/-1), units, rule, season
def et(t): return pd.Timestamp(t).tz_convert('America/New_York').strftime('%Y-%m-%d') if pd.Timestamp(t).tzinfo else pd.Timestamp(t).tz_localize('UTC').tz_convert('America/New_York').strftime('%Y-%m-%d')
def pay(o): o=float(o); return o/100 if o>0 else 100/-o
import sys; sys.path.insert(0,'/home/claude/hp'); from hoops import nm
OUT=[]; TEAMS=collections.defaultdict(dict)
def add(l,d,v,u,r,s,g=None):
    # g: [when, game id, away, home, rule id, market, side, line, price, player, team, stars (0 = the rule's)]
    B.append((l,d,int(np.sign(v)),round(float(u),4) if v>0 else -1. if v<0 else 0.,r,str(s))); OUT.append((B[-1],g))
flt_=lambda x: None if x is None or x!=x else float(x)
NB={'GSW':'GS','NYK':'NY','NOP':'NO','SAS':'SA','UTA':'UTAH','WAS':'WSH'}; NH={'LAK':'LA','SJS':'SJ','TBL':'TB','NJD':'NJ','UTA':'UTAH'}; NF={'LA':'LAR','WAS':'WSH'}
W=1/1.1
# --- CFB
g={x['id']:x for y in json.load(open('/tmp/cfbg.json')).values() for x in y}; G=collections.defaultdict(list)
for y,l in json.load(open('/tmp/cfbg.json')).items():
    for x in l: G[(y,x['w'],x['h'])].append(x)
miss=0
for p in json.load(open('/tmp/cfbp.json')):
    if not '2022'<=p['s']<='2025' or p['res'] not in('win','loss','push'): continue
    c=G.get((p['s'],p['w'],p['h']))
    if not c: miss+=1; continue
    c=min(c,key=lambda x:abs((x['to'] or 0)-(p['to'] or 0))); v={'win':1,'loss':-1,'push':0}[p['res']]; TEAMS['cfb'][c['hn']]=c['h'][4:]; TEAMS['cfb'][c['an']]=c['a'][4:]; add('cfb',et(c['k']),v,W,p['rule'],p['s'],[c['k'],c['id'],c['an'],c['hn'],'cfb-'+p['rule'],p['m'],p['side'],p['line'],None,None,None,0])
print('cfb no date',miss)
# --- NFL
d=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); n=d[(d.league=='nfl')&d.home_pts.notna()&d.season.between(2022,2025)]
for r in n.itertuples():
    day=et(r.kickoff); H_,A_=NF.get(r.home,r.home),NF.get(r.away,r.away); K=lambda rule,m,sd,ln:[str(r.kickoff),r.game_id,A_,H_,rule,m,sd,flt_(ln),None,None,None,0]
    und=r.spread_close>=7; bo=r.away_last_margin<=-28
    if r.wind>=10 and r.total_close==r.total_close: add('nfl',day,r.total_close-r.pts,W,'wind',r.season,K('nfl-wind-strong' if round(r.wind)>=15 and 9<=r.week<=18 else 'nfl-wind','total','under',r.total_close))
    if und and not bo: add('nfl',day,r.margin+r.spread_close,W,'underdog',r.season,K('nfl-underdog','spread','home',r.spread_close))
    if bo and not und: add('nfl',day,-(r.margin+r.spread_close),W,'bounce',r.season,K('nfl-bounce','spread','away',-r.spread_close))
for y in(2024,2025):
    for p in json.load(open(f'/home/claude/ps/nfl/qb-stars-{y}.json'))['picks']: v={'win':1,'loss':-1}.get(p[8],0); a_,h_=re.split(r' (?:@|vs\.?) ',p[1],flags=re.I); add('nfl',et(p[0]),v,pay(p[5]),'qb',y,[p[0],p[1]+p[0][:10],a_,h_,'nfl-qb-over' if p[6]/p[4]-1>=.12 else '=QB passing yards over, old 8% rule (dropped)','Pass yds','over',p[4],p[5],p[2],p[3],0 if p[6]/p[4]-1>=.12 else 1])
# --- NBA
x=pd.read_csv('/home/claude/roi/nbat/open.csv'); x=x[(x.to_edge>=8)&x.to_result.isin(['win','loss','push'])&(x.date>='2022-07-01')]
for r in x.itertuples(): add('nba',r.date,{'win':1,'loss':-1,'push':0}[r.to_result],W,'total',r.season,[r.date+'T23:30:00Z',f'{r.date}{r.home}',NB.get(r.away,r.away),NB.get(r.home,r.home),'nba-total','total',r.to_pick,flt_(r.line_total),None,None,None,0])
bx=pd.concat([pd.read_parquet(f'/home/claude/hp/p{y}.parquet',columns=['game_id','game_date_time','athlete_display_name','athlete_id','team_abbreviation','opponent_team_abbreviation','home_away']) for y in(2023,2024,2025,2026)]); day={str(a):et(b) for a,b in zip(bx.game_id,bx.game_date_time)}
PL={}
for a in bx.itertuples():
    v_=(str(pd.Timestamp(a.game_date_time).tz_convert('UTC')),a.athlete_display_name,a.team_abbreviation,a.opponent_team_abbreviation if a.home_away=='home' else a.team_abbreviation,a.team_abbreviation if a.home_away=='home' else a.opponent_team_abbreviation)
    PL[(str(a.game_id),nm(a.athlete_display_name).replace(' ',''))]=v_
    PL[(str(a.game_id),str(a.athlete_id).split('.')[0])]=v_
nop=collections.Counter()
def pp(gid,key,rule,mk_,line,price,lg='nba'):
    x_=PL.get((str(gid),key)); nop[(lg,x_ is None)]+=1
    return x_ and [x_[0],str(gid),x_[3],x_[4],rule,mk_,'under',float(line),float(price),x_[1],x_[2],0]
q=pd.read_pickle('/home/claude/hp/PRODBETS.pkl'); q=q[(q.s!='2026-27')&(q.e>.01)&q.mkt.isin(['Rebounds','Blocks'])&q.u.between(-180,160)].sort_values('e',ascending=False).drop_duplicates(['gid','aid','mkt']); seen=set(); nd=0
for r in q.itertuples():
    D=day.get(str(r.gid)); 
    if not D: nd+=1; continue
    v=r.line-r.act; add('nba',D,v,pay(r.u),'model '+r.mkt,r.s,pp(r.gid,str(r.aid).split('.')[0],'nba-prop-strong' if r.e>.03 else 'nba-prop',r.mkt,r.line,r.u)); seen.add((str(r.gid),r.k,r.mkt))
m=pd.read_pickle('/home/claude/roi/REB.pkl'); m=m[(m.s!='2026-27')&(m.agree!='against')&m.res.isin(['win','loss','push'])]; dup=0
for r in m.itertuples():
    if (str(r.gid),r.k,'Rebounds') in seen: dup+=1; continue
    seen.add((str(r.gid),r.k,'Rebounds')); add('nba',et(r.date),{'win':1,'loss':-1,'push':0}[r.res],pay(r.u),'reb',r.s,pp(r.gid,str(r.k).replace(' ',''),'nba-reb-strong' if r.line in(4.5,5.5) or (r.line-r.rproj)/max(1,r.line)>=.3 else 'nba-reb','Rebounds',r.line,r.u))
print('nba no day',nd,'same bet twice',dup)
# --- NHL
z=pd.read_pickle('/home/claude/roi/nhl_Blocked.pkl'); z=z[(z.s!='2026-27')&(z.side=='under')&(z.e>.01)].drop_duplicates(['gid','pl']); tms=pd.read_pickle('/home/claude/roi/nhl_Blocked.pkl').groupby('gid').tm.agg(lambda x:sorted(set(x))).to_dict()
for r in z.itertuples():
    aw=next((t for t in tms.get(r.gid,[]) if t!=r.home_b),''); hf=lambda t:NH.get(t,t)
    add('nhl',et(r.date),r.line-r.act,pay(r.u),'blocks',r.s,[r.date,str(r.gid),hf(aw),hf(r.home_b),'nhl-blocks','Blocked shots','under',float(r.line),float(r.u),r.pl,hf(r.tm),0])
# --- WNBA
wb=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet',columns=['game_id','game_date_time','athlete_display_name','athlete_id','team_abbreviation','opponent_team_abbreviation','home_away','team_id']) for y in(2024,2025)]); WT={str(a):b for a,b in zip(wb.team_id,wb.team_abbreviation)}; wd={str(a):et(b) for a,b in zip(wb.game_id,wb.game_date_time)}
for a in wb.itertuples(): PL[(str(a.game_id),str(a.athlete_id).split('.')[0])]=(str(pd.Timestamp(a.game_date_time).tz_convert('UTC')),a.athlete_display_name,a.team_abbreviation,a.opponent_team_abbreviation if a.home_away=='home' else a.team_abbreviation,a.team_abbreviation if a.home_away=='home' else a.opponent_team_abbreviation)
w=pd.read_pickle('/home/claude/hp/WN_known.pkl'); w=w[(w.s.astype(str)<'2026')&(w.side=='under')&(w.e>.01)&w.mkt.isin(['Rebounds','Reb+Ast'])].sort_values('e',ascending=False).drop_duplicates(['gid','aid']); nd=0
for r in w.itertuples():
    if str(r.gid) in wd: add('wnba',wd[str(r.gid)],r.line-r.act,pay(r.u),'reb',r.s,pp(r.gid,str(r.aid).split('.')[0],'wnba-reb',r.mkt,r.line,r.u,'wnba'))
    else: nd+=1
print('wnba no day',nd)

import io,contextlib,subprocess,os,sys,importlib.util
R='/home/claude/nbaprops'
with contextlib.redirect_stdout(io.StringIO()): exec(open('/tmp/a3.py').read().split('# ---- MLB')[0].split("for t in(4,5,6,7)")[0].replace('W[','WW[').replace('W=pd','WW=pd').replace('W.','WW.').replace(' W.',' WW.'),globals())
W=1/1.1
q=side(WW.hs<=-6,WW.as_<=-6); q=q[(q.s>='2022')&(q.s<'2026')]
for r in q.itertuples(): add('wnba',et(r.d),r.p,W,'streak',r.s,[r.d,r.d+str(r.h),WT.get(str(r.a),str(r.a)),WT.get(str(r.h),str(r.h)),'wnba-streak','spread',r.ha,float(r.line),None,None,None,0])
os.makedirs('/tmp/wm/research/wnba/data',exist_ok=True)
for y in range(2018,2027): open(f'/tmp/wm/research/wnba/data/{y}.jsonl.gz','wb').write(subprocess.run(['git','-C',R,'show',f'origin/wnba-history:{y}.jsonl.gz'],capture_output=True).stdout)
os.chdir('/tmp/wm'); sp=importlib.util.spec_from_file_location('wmod',R+'/research/wnba/model.py'); M=importlib.util.module_from_spec(sp); sp.loader.exec_module(M)
o=M.run(dict(M.BASE,blend=.5))
for y in(2023,2024,2025):
    for r,m,t,ok in o[y]:
        L=r.get('open')
        if not ok or not L or L[1] is None or abs(t-L[1])<3: continue
        v=(r['h'][1]+r['a'][1]-L[1])*(1 if t>L[1] else -1); add('wnba',et(r['date']),v,W,'total',y,[r['date'],r['date']+str(r['h'][0]),WT.get(str(r['a'][0]),str(r['a'][0])),WT.get(str(r['h'][0]),str(r['h'][0])),'wnba-total','total','over' if t>L[1] else 'under',float(L[1]),None,None,None,0])
# --- college basketball
os.chdir('/home/claude/cb2'); sys.path.insert(0,'/home/claude/cb2'); src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")],globals()); W=1/1.1; OK=('2022-23','2023-24','2024-25','2025-26')
NM={}
for lg_,dr in(('m','cbb-history'),('w','wcbb-history')):
    for f_ in glob.glob(f'{dr}/*-teams.json'):
        for t_ in json.load(open(f_)): NM[(lg_,str(t_['id']))]=t_['short']
def put(l,q,m,rule,only=None):
    lg_='m' if l=='cbb' else 'w'
    for r in q[m&q.s.isin(OK)].itertuples():
        hn,an=NM.get((lg_,str(r.h)),'?'),NM.get((lg_,str(r.a)),'?'); TEAMS[l][hn]=str(r.h); TEAMS[l][an]=str(r.a); pr=None; st=0; up=r.e>0
        if rule=='total':
            mk_,sd,ln='total','over' if up else 'under',r.ot
            if l=='wcbb': ru='wcbb-total'
            elif abs(r.e)>=10 or abs(r.os)>10 or r.conf: ru='cbb-total-strong'
            else: ru,st='cbb-total-strong',1
        elif rule=='spread': mk_,sd,ln='spread','home' if up else 'away',r.os if up else -r.os; ru='cbb-spread-strong' if abs(r.os)<=20 and abs(r.e)>=6 else 'cbb-spread'
        elif rule=='maac': mk_,sd,ln,ru,st='total','under',r.ct,'=MAAC conference unders',1
        elif rule=='tourney': mk_,sd,ln,pr='total','under',r.ct,flt_(r.cpu); ru='wcbb-tourney-strong' if r.bt<r.ct else 'wcbb-tourney'
        else: mk_,sd,ln,pr='spread','home' if up else 'away',r.cs if up else -r.cs,flt_(r.cph if up else r.cpa); ru='wcbb-short-strong' if np.sign(r.e)*(r.em+r.cs)>0 else 'wcbb-short'
        add(l,et(r.date),r.v,r.u if r.v>0 else 1,rule,r.s,[r.date,str(r.id),an,hn,ru,mk_,sd,float(ln),pr,None,None,st])
z=X[(X.lg=='m')&X.ot.notna()&~X.neu&(X.s>='2023-24')].copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values; z=z[z.bt.notna()]; q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); m=(q.e.abs()>=6)&(q.os.abs()<=20); put('cbb',q,m,'total'); done=set(q[m].id)
z=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu&(X.s>='2023-24')]; q=mk(z,z.bm+z.os,z.mar+z.os,None,None); a=q.e.abs(); put('cbb',q,((a>=5)&(q.os.abs()<=20))|(a>=6),'spread')
conf={}
for s in OK:
    try: t=json.load(open(f'cbb-history/{s}-teams.json'))
    except Exception: continue
    for k,v in (t.items() if isinstance(t,dict) else [(str(x.get('id')),x) for x in t]): conf[(s,str(k))]=str((v.get('conf') or v.get('confId') or v.get('group') or '') if isinstance(v,dict) else v[-1])
z=X[(X.lg=='m')&X.ct.notna()&X.s.isin(OK)]; c=np.array([conf.get((s,h)) in('13','MAAC','Metro Atlantic Athletic Conference') and conf.get((s,a_)) in('13','MAAC','Metro Atlantic Athletic Conference') for s,h,a_ in zip(z.s,z.h,z.a)]); q=mk(z,pd.Series(-1.,z.index),z.tt-z.ct,None,None); put('cbb',q,pd.Series(c,q.index)&~q.id.isin(done),'maac'); print('conf sample',list(conf.items())[:2])
z=X[(X.lg=='w')&X.bt.notna()&X.ot.notna()&(X.s>='2023-24')]; q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); m=q.e.abs()>=4; put('wcbb',q,m,'total'); done=set(q[m].id)
t=X[(X.lg=='w')&X.neu&X.conf&(pd.to_datetime(X.day).dt.month==3)&X.ct.notna()]; q=mk(t,pd.Series(-1.,t.index),t.tt-t.ct,'cpo','cpu'); put('wcbb',q,~q.id.isin(done),'tourney')
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=mk(w,w.d,w.mar+w.cs,'cph','cpa'); ag=np.sign(q.e)*(q.em+q.cs); put('wcbb',q,(q.e.abs()>=35)&(q.cs.abs()<=14)&(ag>-4),'short')
# --- lacrosse (the site's own model files)
sh=lambda p:json.loads(subprocess.run(['git','-C',R,'show','origin/props-site:'+p],capture_output=True).stdout or 'null')
def lp(p): p=-115 if p is None or abs(p)<100 or abs(p)>300 else p; return p/100 if p>0 else 100/-p
cm=sh('clax/model-v2.json'); pm=sh('pll/model.json')
for y in(2023,2024,2025,2026):
    nc=sh(f'clax/ncaa-{y}.json'); rows=nc if isinstance(nc,list) else (nc or {}).get('games',[]); D={str(r[0]):str(r[1])[:10] for r in rows}; GN={str(r[0]):(nc['teams'].get(r[6],[r[6]])[0],nc['teams'].get(r[3],[r[3]])[0],r[6],r[3]) for r in rows}
    P={}
    for wk in json.load(open(f'{R}/src/data/pll-{y}-schedule.json')).get('weeks',[]):
        for gg in wk['games']: 
            if gg.get('espnId'): P[str(gg['espnId'])]=gg['date'][:10]; GN[str(gg['espnId'])]=(gg['away'],gg['home'],None,None)
    print(y,'clax games',len(D),'pll',len(P))
    for l,mm,DD in(('clax',cm,D),('pll',pm,P)):
        for i,row in mm['games'].items():
            if i not in DD: continue
            for p in row[2] or []:
                if p[5]=='lean' or p[4] is None: continue
                add(l,DD[i],{1:1,0:-1}.get(p[4],0),lp(p[3]),p[0],y,[DD[i]+'T23:00:00Z',i,GN[i][0],GN[i][1],f'{l}-{p[0]}','total' if p[1] in('over','under') else 'moneyline' if l=='pll' else 'spread',p[1],p[2],p[3],None,None,2 if p[5]=='★★' else 1]); l=='clax' and TEAMS['clax'].update({GN[i][0]:GN[i][2],GN[i][1]:GN[i][3]})
b=pd.DataFrame(B,columns='l d v u r s'.split()); b.to_pickle('/home/claude/rs/past2.pkl'); print('no player match',dict(nop),'no detail',collections.Counter((x[0][0],x[0][4]) for x in OUT if not x[1])); json.dump(dict(rows=[[x[0][0],x[0][1],x[0][2],x[0][3]]+x[1] for x in OUT if x[1] and x[0][1]>='2022-08-01'],teams=TEAMS),open('/tmp/raw_bets.json','w'),default=float)
T=b.groupby(['l','r','s']).agg(w=('v',lambda x:(x>0).sum()),L=('v',lambda x:(x<0).sum()),u=('u','sum')).round(1); print(T.to_string())
print(b.groupby(['l','s']).u.sum().round(1).unstack(0).to_string()); print(b.groupby(b.d.str[:4]).agg(n=('u','size'),u=('u','sum'))); print(b.d.min(),b.d.max(),b.d.isna().sum())
