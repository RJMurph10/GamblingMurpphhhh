import pandas as pd,numpy as np,json,collections,glob,re,warnings; warnings.filterwarnings('ignore')
B=[]  # league, day(ET), result(1/0/-1), units, rule, season
def et(t): return pd.Timestamp(t).tz_convert('America/New_York').strftime('%Y-%m-%d') if pd.Timestamp(t).tzinfo else pd.Timestamp(t).tz_localize('UTC').tz_convert('America/New_York').strftime('%Y-%m-%d')
def pay(o): o=float(o); return o/100 if o>0 else 100/-o
def add(l,d,v,u,r,s): B.append((l,d,int(np.sign(v)),round(float(u),4) if v>0 else -1. if v<0 else 0.,r,str(s)))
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
    c=min(c,key=lambda x:abs((x['to'] or 0)-(p['to'] or 0))); v={'win':1,'loss':-1,'push':0}[p['res']]; add('cfb',et(c['k']),v,W,p['rule'],p['s'])
print('cfb no date',miss)
# --- NFL
d=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); n=d[(d.league=='nfl')&d.home_pts.notna()&d.season.between(2022,2025)]
for r in n.itertuples():
    day=et(r.kickoff)
    und=r.spread_close>=7; bo=r.away_last_margin<=-28
    if r.wind>=10 and r.total_close==r.total_close: add('nfl',day,r.total_close-r.pts,W,'wind',r.season)
    if und and not bo: add('nfl',day,r.margin+r.spread_close,W,'underdog',r.season)
    if bo and not und: add('nfl',day,-(r.margin+r.spread_close),W,'bounce',r.season)
for y in(2024,2025):
    for p in json.load(open(f'/home/claude/ps/nfl/qb-stars-{y}.json'))['picks']: v={'win':1,'loss':-1}.get(p[8],0); add('nfl',et(p[0]),v,pay(p[5]),'qb',y)
# --- NBA
x=pd.read_csv('/home/claude/roi/nbat/open.csv'); x=x[(x.to_edge>=8)&x.to_result.isin(['win','loss','push'])&(x.date>='2022-07-01')]
for r in x.itertuples(): add('nba',r.date,{'win':1,'loss':-1,'push':0}[r.to_result],W,'total',r.season)
bx=pd.concat([pd.read_parquet(f'/home/claude/hp/p{y}.parquet',columns=['game_id','game_date_time']).drop_duplicates() for y in(2024,2025,2026)]); day={str(a):et(b) for a,b in zip(bx.game_id,bx.game_date_time)}
q=pd.read_pickle('/home/claude/hp/PRODBETS.pkl'); q=q[(q.s!='2026-27')&(q.e>.01)&q.mkt.isin(['Rebounds','Blocks'])&q.u.between(-180,160)].sort_values('e',ascending=False).drop_duplicates(['gid','aid','mkt']); seen=set(); nd=0
for r in q.itertuples():
    D=day.get(str(r.gid)); 
    if not D: nd+=1; continue
    v=r.line-r.act; add('nba',D,v,pay(r.u),'model '+r.mkt,r.s); seen.add((str(r.gid),r.k,r.mkt))
m=pd.read_pickle('/home/claude/roi/REB.pkl'); m=m[(m.s!='2026-27')&(m.agree!='against')&m.res.isin(['win','loss','push'])]; dup=0
for r in m.itertuples():
    if (str(r.gid),r.k,'Rebounds') in seen: dup+=1; continue
    seen.add((str(r.gid),r.k,'Rebounds')); add('nba',et(r.date),{'win':1,'loss':-1,'push':0}[r.res],pay(r.u),'reb',r.s)
print('nba no day',nd,'same bet twice',dup)
# --- NHL
z=pd.read_pickle('/home/claude/roi/nhl_Blocked.pkl'); z=z[(z.s!='2026-27')&(z.side=='under')&(z.e>.01)].drop_duplicates(['gid','pl'])
for r in z.itertuples(): add('nhl',et(r.date),r.line-r.act,pay(r.u),'blocks',r.s)
# --- WNBA
wb=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet',columns=['game_id','game_date_time']).drop_duplicates() for y in(2024,2025)]); wd={str(a):et(b) for a,b in zip(wb.game_id,wb.game_date_time)}
w=pd.read_pickle('/home/claude/hp/WN_known.pkl'); w=w[(w.s.astype(str)<'2026')&(w.side=='under')&(w.e>.01)&w.mkt.isin(['Rebounds','Reb+Ast'])].sort_values('e',ascending=False).drop_duplicates(['gid','aid']); nd=0
for r in w.itertuples():
    if str(r.gid) in wd: add('wnba',wd[str(r.gid)],r.line-r.act,pay(r.u),'reb',r.s)
    else: nd+=1
print('wnba no day',nd)

import io,contextlib,subprocess,os,sys,importlib.util
R='/home/claude/nbaprops'
with contextlib.redirect_stdout(io.StringIO()): exec(open('/tmp/a3.py').read().split('# ---- MLB')[0].split("for t in(4,5,6,7)")[0].replace('W[','WW[').replace('W=pd','WW=pd').replace('W.','WW.').replace(' W.',' WW.'),globals())
W=1/1.1
q=side(WW.hs<=-6,WW.as_<=-6); q=q[(q.s>='2022')&(q.s<'2026')]
for r in q.itertuples(): add('wnba',et(r.d),r.p,W,'streak',r.s)
os.makedirs('/tmp/wm/research/wnba/data',exist_ok=True)
for y in range(2018,2027): open(f'/tmp/wm/research/wnba/data/{y}.jsonl.gz','wb').write(subprocess.run(['git','-C',R,'show',f'origin/wnba-history:{y}.jsonl.gz'],capture_output=True).stdout)
os.chdir('/tmp/wm'); sp=importlib.util.spec_from_file_location('wmod',R+'/research/wnba/model.py'); M=importlib.util.module_from_spec(sp); sp.loader.exec_module(M)
o=M.run(dict(M.BASE,blend=.5))
for y in(2023,2024,2025):
    for r,m,t,ok in o[y]:
        L=r.get('open')
        if not ok or not L or L[1] is None or abs(t-L[1])<3: continue
        v=(r['h'][1]+r['a'][1]-L[1])*(1 if t>L[1] else -1); add('wnba',et(r['date']),v,W,'total',y)
# --- college basketball
os.chdir('/home/claude/cb2'); sys.path.insert(0,'/home/claude/cb2'); src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")],globals()); W=1/1.1; OK=('2022-23','2023-24','2024-25','2025-26')
def put(l,q,m,rule,only=None):
    for r in q[m&q.s.isin(OK)].itertuples(): add(l,et(r.date),r.v,r.u if r.v>0 else 1,rule,r.s)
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
for y in(2023,2024,2025):
    nc=sh(f'clax/ncaa-{y}.json'); rows=nc if isinstance(nc,list) else (nc or {}).get('games',[]); D={str(r[0]):str(r[1])[:10] for r in rows}
    P={}
    for wk in json.load(open(f'{R}/src/data/pll-{y}-schedule.json')).get('weeks',[]):
        for gg in wk['games']: 
            if gg.get('espnId'): P[str(gg['espnId'])]=gg['date'][:10]
    print(y,'clax games',len(D),'pll',len(P))
    for l,mm,DD in(('clax',cm,D),('pll',pm,P)):
        for i,row in mm['games'].items():
            if i not in DD: continue
            for p in row[2] or []:
                if p[5]=='lean' or p[4] is None: continue
                add(l,DD[i],{1:1,0:-1}.get(p[4],0),lp(p[3]),p[0],y)
b=pd.DataFrame(B,columns='l d v u r s'.split()); b.to_pickle('/home/claude/rs/past.pkl')
T=b.groupby(['l','r','s']).agg(w=('v',lambda x:(x>0).sum()),L=('v',lambda x:(x<0).sum()),u=('u','sum')).round(1); print(T.to_string())
print(b.groupby(['l','s']).u.sum().round(1).unstack(0).to_string()); print(b.groupby(b.d.str[:4]).agg(n=('u','size'),u=('u','sum'))); print(b.d.min(),b.d.max(),b.d.isna().sum())
