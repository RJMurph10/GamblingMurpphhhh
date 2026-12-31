from m2 import *
from t3 import dec
import sys
ll=lambda p,y:-np.mean(np.where(y,np.log(np.clip(p,.02,.98)),np.log(np.clip(1-p,.02,.98))))
# 2026 prices, every market and part of the game (rebuild of pp.py for all stats)
nn=lambda s:re.sub(r'(jr|sr|ii|iii|iv)$','',re.sub(r'[^a-z ]','',s.lower()).strip()).replace(' ','')
TM={'Arizona Cardinals':'ARI','Atlanta Falcons':'ATL','Baltimore Ravens':'BAL','Buffalo Bills':'BUF','Carolina Panthers':'CAR','Chicago Bears':'CHI','Cincinnati Bengals':'CIN','Cleveland Browns':'CLE','Dallas Cowboys':'DAL','Denver Broncos':'DEN','Detroit Lions':'DET','Green Bay Packers':'GB','Houston Texans':'HOU','Indianapolis Colts':'IND','Jacksonville Jaguars':'JAX','Kansas City Chiefs':'KC','Las Vegas Raiders':'LV','Los Angeles Chargers':'LAC','Los Angeles Rams':'LA','Miami Dolphins':'MIA','Minnesota Vikings':'MIN','New England Patriots':'NE','New Orleans Saints':'NO','New York Giants':'NYG','New York Jets':'NYJ','Philadelphia Eagles':'PHI','Pittsburgh Steelers':'PIT','San Francisco 49ers':'SF','Seattle Seahawks':'SEA','Tampa Bay Buccaneers':'TB','Tennessee Titans':'TEN','Washington Commanders':'WAS'}
MK={'Pass yds':'py','Pass att':'pa','Completions':'pc','Pass TDs':'ptd','Interceptions':'pin','Rush yds':'ry','Carries':'ra','Rec yds':'cy','Receptions':'rc','Rush+Rec yds':'rr','Pass+Rush yds':'pr'}
PR={'1q':'1','2q':'2','3q':'3','4q':'4','1h':'h1','2h':'h2'}
def book26():
    G=pd.read_csv('/home/claude/nfv/games.csv');G=G[G.season==2026];g2=collections.defaultdict(list)
    for r in G.itertuples(): g2[(r.away_team,r.home_team)].append((r.gameday,r.game_id))
    P=pd.read_parquet('/home/claude/nfv/players.parquet');p2g=dict(zip(P.pfr_id,P.gsis_id));rid={(r.team,nn(r.full_name)):r.gsis_id for r in pd.read_parquet('/home/claude/nfv/roster_weekly_2026.parquet').itertuples()}
    sn=pd.read_parquet('/home/claude/nfv/snap_counts_2026.parquet');act={(g,p2g.get(i)) for g,i,o in zip(sn.game_id,sn.pfr_player_id,sn.offense_snaps) if o>0};done=set(sn.game_id)
    IX=W.set_index(['game_id','id']);have=set(IX.index);O=[]
    cols={(s,p):IX[f'{s}_{p}'].to_dict() for s in set(MK.values()) for p in PER}
    for f,w in(('pp26.json','cur'),('pp26f.json','op')):
        for a,h,day,at,full,pp in json.load(open(f)):
            z=[x for d,x in g2[(TM[a],TM[h])] if abs((pd.Timestamp(d)-pd.Timestamp(day)).days)<=2]
            if not z or z[0] not in done: continue
            for name,per,mk,bk in pp:
                if mk not in MK or per not in PR: continue
                i=rid.get((TM[a],nn(name))) or rid.get((TM[h],nn(name)))
                if i is None or (z[0],i) not in act: continue
                v=cols[(MK[mk],PR[per])].get((z[0],i),0.)
                for b,(ln,o,u) in bk.items():
                    if ln is not None and o and u and b in('draftkings','fanduel','espnbet','caesars','betmgm'): O.append((day,z[0],i,MK[mk],PR[per],w,b,float(ln),o,u,v))
    return pd.DataFrame(O,columns='day game id s per when book line o u act'.split())
if __name__=='__main__':
    B=book26();B.to_pickle('B26.pkl');print(B.groupby(['when','book']).size().to_dict());R=[]
    CUTS=[('2026-11-12','2026-12-03'),('2026-12-03','2027-01-01')]
    for a,b in CUTS:
        for s in sorted(B.s.unique()):
            z=B[(B.s==s)&(B.day>=a)&(B.day<b)]
            if not len(z): continue
            ps=[]
            for sd in(0,1,2): ps.append(predict(fit(s,a,True,sd),s,z))
            R.append(z.assign(p=np.mean(ps,axis=0)))
    R=pd.concat(R);R.to_pickle('R26.pkl')
    # the same for 2025
    A=pd.read_pickle('nfr.pkl');A=A[(A.season==2025)&(A.book=='ESPN BET')&A.o.notna()&A.u.notna()].copy();A['per']=A.per.map({'q1':'1','h1':'h1'});A['s']=A.k.map({'pass':'py','rush':'ry','rec':'cy'});Q=[]
    for s in('py','ry','cy'):
        z=A[A.s==s];Q.append(z.assign(p=np.mean([predict(fit(s,'2025-08-01',True,sd),s,z) for sd in(0,1,2)],axis=0)))
    pd.concat(Q).to_pickle('R25.pkl')
