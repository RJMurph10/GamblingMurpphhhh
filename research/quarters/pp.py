import json,pandas as pd,numpy as np,re,collections
n=lambda s:re.sub(r'(jr|sr|ii|iii|iv)$','',re.sub(r'[^a-z ]','',s.lower()).strip()).replace(' ','')
S=pd.read_pickle('/tmp/q/nfs.pkl');P=pd.read_parquet('/home/claude/nfv/players.parquet');nm=dict(zip(P.gsis_id,P.display_name))
G=pd.read_csv('/home/claude/nfv/games.csv');G=G[G.season==2026]
T={'Arizona Cardinals':'ARI','Atlanta Falcons':'ATL','Baltimore Ravens':'BAL','Buffalo Bills':'BUF','Carolina Panthers':'CAR','Chicago Bears':'CHI','Cincinnati Bengals':'CIN','Cleveland Browns':'CLE','Dallas Cowboys':'DAL','Denver Broncos':'DEN','Detroit Lions':'DET','Green Bay Packers':'GB','Houston Texans':'HOU','Indianapolis Colts':'IND','Jacksonville Jaguars':'JAX','Kansas City Chiefs':'KC','Las Vegas Raiders':'LV','Los Angeles Chargers':'LAC','Los Angeles Rams':'LA','Miami Dolphins':'MIA','Minnesota Vikings':'MIN','New England Patriots':'NE','New Orleans Saints':'NO','New York Giants':'NYG','New York Jets':'NYJ','Philadelphia Eagles':'PHI','Pittsburgh Steelers':'PIT','San Francisco 49ers':'SF','Seattle Seahawks':'SEA','Tampa Bay Buccaneers':'TB','Tennessee Titans':'TEN','Washington Commanders':'WAS'}
g2=collections.defaultdict(list)
for r in G.itertuples(): g2[(r.away_team,r.home_team)].append((r.gameday,r.game_id))
K={'Rush yds':'rush','Rec yds':'rec','Pass yds':'pass'}
R=pd.read_parquet('/home/claude/nfv/roster_weekly_2026.parquet');rid={}
for r in R.itertuples(): rid[(r.team,n(r.full_name))]=r.gsis_id
snap=pd.read_parquet('/home/claude/nfv/snap_counts_2026.parquet');p2g=dict(zip(P.pfr_id,P.gsis_id));act={(g,p2g.get(i)) for g,i,o in zip(snap.game_id,snap.pfr_player_id,snap.offense_snaps) if o>0}; done=set(snap.game_id)
ix={(r.game_id,r.id,r.k):r for r in S.itertuples()};O=[]
for f,w in(('pp26.json','cur'),('pp26f.json','op')):
    for a,h,day,at,full,pp in json.load(open('/tmp/q/'+f)):
        z=[x for d,x in g2[(T[a],T[h])] if abs((pd.Timestamp(d)-pd.Timestamp(day)).days)<=2]
        if not z or z[0] not in done: continue
        gid=z[0]
        for name,per,mk,bk in pp:
            if mk not in K or per not in('1q','1h','2q','3q','4q','2h'): continue
            i=rid.get((T[a],n(name))) or rid.get((T[h],n(name)))
            if i is None or (gid,i) not in act: continue
            s=ix.get((gid,i,K[mk]));q=lambda *q:0 if s is None else sum(getattr(s,f'y{x}') for x in q)
            v={'1q':q(1),'2q':q(2),'3q':q(3),'4q':q(4),'1h':q(1,2),'2h':q(3,4)}[per]
            for b,(ln,o,u) in bk.items():
                if ln is None: continue
                O.append((2026,gid,i,K[mk],{'1q':'q1','1h':'h1'}.get(per,per),w,b,ln,o,u,v,1))
O=pd.DataFrame(O,columns='season game id k per when book line o u act nl'.split());O.to_pickle('/tmp/q/nfr26.pkl');print(O.groupby(['when','per','k','book']).agg(n=('line','size'),both=('o',lambda s:(s.notna()&O.loc[s.index,'u'].notna()).sum()),line=('line','median')).to_string())
