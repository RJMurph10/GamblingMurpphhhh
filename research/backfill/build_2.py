exec(open('/tmp/bf.py').read().split('# leads\n')[0])
OUT=json.load(open('/tmp/bf1.json')); OUT=collections.defaultdict(lambda:collections.defaultdict(list),{l:collections.defaultdict(list,g) for l,g in OUT.items()})
late={str(p['id']) for p in json.load(open('/tmp/leads-replay.json')) if p['date']>='2026-12-26T12:00Z'}
for l in('nfl','nba'):
    for g in late: OUT[l].pop(g,None)
NICK=dict(cardinals='ARI',falcons='ATL',ravens='BAL',bills='BUF',panthers='CAR',bears='CHI',bengals='CIN',browns='CLE',cowboys='DAL',broncos='DEN',lions='DET',packers='GB',texans='HOU',colts='IND',jaguars='JAX',chiefs='KC',raiders='LV',chargers='LAC',rams='LAR',dolphins='MIA',vikings='MIN',patriots='NE',saints='NO',giants='NYG',jets='NYJ',eagles='PHI',steelers='PIT',fortyniners='SF',niners='SF',seahawks='SEA',buccaneers='TB',titans='TEN',commanders='WSH'); NICK['49ers']='SF'
for g in OUT['nfl'].values():
    for p in g:
        if not p[1] and p[2]: p[2]=NICK[p[2]]
w=pd.read_pickle('/tmp/wn_unders.pkl'); B=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet') for y in(2024,2025,2026)]); B['gid']=B.game_id.astype(str); B['aid']=pd.to_numeric(B.athlete_id); nm={(g,a):(n,t) for g,a,n,t in zip(B.gid,B.aid,B.athlete_display_name,B.team_abbreviation)}; miss=0
for r in w[w.s.astype(str)>='2025'].itertuples():
    n=nm.get((str(r.gid),r.aid))
    if n: add('wnba',r.gid,'wnba-reb',n[0],n[1],r.mkt,'under',r.line,r.u,r.act,f'Projected {r.proj:.1f}')
    else: miss+=1
print('wnba no name',miss)
ab=dict(zip(B.team_id.astype(str),B.team_abbreviation)); gm={}
for g,t,o,d in zip(B.gid,B.team_id.astype(str),B.opponent_team_id.astype(str),B.game_date.astype(str)): gm.setdefault((t,o),{})[g]=d
s=pd.read_pickle('/tmp/wn_streak.pkl'); lost=0
for r in s.itertuples():
    c=[(abs((pd.Timestamp(d)-pd.Timestamp(r.d[:10])).days),g) for g,d in gm.get((str(r.h),str(r.a)),{}).items()]; c=[x for x in c if x[0]<=1 and B.loc[B.gid==x[1],'home_away'].size]
    c=[x for x in c if (B[(B.gid==x[1])&(B.team_id.astype(str)==str(r.h))].home_away=='home').any()]
    if not c: lost+=1; continue
    t=str(r.h) if r.ha=='home' else str(r.a); OUT['wnba'][min(c)[1]].append(['wnba-streak','',ab[t],'spread',r.ha,num(r.line),-110,None,'win' if r.p>0 else 'loss' if r.p<0 else 'push',f'Lost {-(r.hs if r.ha=="home" else r.as_)} straight'])
print('streak games',len(s),'unmatched',lost)
m=pd.read_pickle('/tmp/mlb_hits.pkl')
for r in m.itertuples(): add('mlb',r.gid,'mlb-hits',r.pl,r.tm,r.mkt,'under',r.line,r.pr,r.act)
print(m.mkt.unique(),m.duplicated(['gid','pl']).sum())
os.makedirs('/tmp/backfill',exist_ok=True)
for l,g in OUT.items():
    c=collections.defaultdict(lambda:[0,0,0.])
    for v in g.values():
        for p in v: e=c[p[0]]; pr=p[6]; e[0]+=p[8]=='win'; e[1]+=p[8]=='loss'; e[2]+=(100/-pr if pr<0 else pr/100) if p[8]=='win' else -1 if p[8]=='loss' else 0
    json.dump(dict(league=l,updated='2026-12-27',note="What the rules of December 26, 2026 would have picked at the saved line and price. Not posted before the games. Built by research/backfill.",games={k:v for k,v in g.items() if v}),open(f'/tmp/backfill/{l}.json','w'),separators=(',',':'),ensure_ascii=False)
    print(l,sum(1 for v in g.values() if v),os.path.getsize(f'/tmp/backfill/{l}.json'),{k:(v[0],v[1],round(v[2],1)) for k,v in c.items() if l in('wnba','mlb')})
