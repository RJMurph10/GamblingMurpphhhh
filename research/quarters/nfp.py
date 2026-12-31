import pandas as pd,numpy as np,json,gzip,collections
P=pd.read_parquet('/home/claude/nfv/players.parquet');e2g={str(int(float(a))):b for a,b in zip(P.espn_id,P.gsis_id) if a==a and a is not None and str(a) not in('','nan','None')}
nm=dict(zip(P.gsis_id,P.display_name)); pos=dict(zip(P.gsis_id,P.position))
S=[]
for y in(2023,2024,2025,2026):
    p=pd.read_parquet(f'/home/claude/nfv/play_by_play_{y}.parquet',columns=['game_id','old_game_id','season','week','season_type','qtr','posteam','defteam','home_team','away_team','rusher_player_id','receiver_player_id','passer_player_id','rushing_yards','receiving_yards','passing_yards','rush_attempt','complete_pass','pass_attempt','sack','two_point_attempt','lateral_rushing_yards'])
    p=p[p.two_point_attempt!=1]
    for c,y_,k in(('rusher_player_id','rushing_yards','rush'),('receiver_player_id','receiving_yards','rec'),('passer_player_id','passing_yards','pass')):
        q=p[p[c].notna()].copy(); q['n']=(q.complete_pass if k=='rec' else 1); q['at']=1
        g=q.groupby(['game_id','season','week','season_type','posteam','defteam',c,'qtr']).agg(y=(y_,'sum'),n=('n','sum'),at=('at','sum')).reset_index().rename(columns={c:'id'});g['k']=k;S.append(g)
S=pd.concat(S);S=S.pivot_table(index=['season','week','season_type','game_id','posteam','defteam','id','k'],columns='qtr',values=['y','n','at'],aggfunc='sum',fill_value=0);S.columns=[f'{a}{int(b)}' for a,b in S.columns];S=S.reset_index()
S.to_pickle('nfs.pkl')
G=pd.read_csv('/home/claude/nfv/games.csv');G=G[G.season>=2023];esp={str(int(a)):b for a,b in zip(G.espn,G.game_id) if a==a}
M={'1st Quarter Total Rushing Yards':('rush','q1'),'1st Half Total Rushing Yards':('rush','h1'),'1st Quarter Total Receiving Yards':('rec','q1'),'1st Half Total Receiving Yards':('rec','h1'),'1st Quarter Total Passing Yards':('pass','q1'),'1st Half Total Passing Yards':('pass','h1')}
ix={(r.game_id,r.id,r.k):r for r in S.itertuples()}; playing=set(zip(S.game_id,S.id))
snap=pd.concat([pd.read_parquet(f'/home/claude/nfv/snap_counts_{y}.parquet') for y in(2025,2026)]);p2g=dict(zip(P.pfr_id,P.gsis_id));act={(g,p2g.get(i)) for g,i,o in zip(snap.game_id,snap.pfr_player_id,snap.offense_snaps) if o>0}
R=[];un=collections.Counter()
for y in(2025,2026):
    for l in gzip.open(f'ph/nfl/{y}.jsonl.gz','rt'):
        d=json.loads(l);gid=esp.get(d['id'])
        for b in d['books'].values():
            T=collections.defaultdict(lambda:{'op':{},'cur':{}})
            for r in b['rows']:
                if r['t'] in M and r.get('a'):
                    for w in('op','cur'):
                        v=r.get(w)
                        if v and v[0] is not None:
                            e=T[(r['a'],r['t'])][w].setdefault(v[0],[None,None]); 
                            if v[1] is not None:e[0]=v[1]
                            if v[2] is not None:e[1]=v[2]
            for (a,t),z in T.items():
                k,per=M[t];i=e2g.get(a)
                if gid is None or i is None or (gid,i) not in act: un[(y,gid is None,i is None)]+=1;continue
                s=ix.get((gid,i,k));v=0 if s is None else (s.y1 if per=='q1' else s.y1+s.y2)
                for w in('op','cur'):
                    L=z[w]
                    if not L: continue
                    pr={x:p for x,p in L.items() if p[0] and p[1]}
                    if pr: x=min(pr,key=lambda x:abs(abs(pr[x][0]+0)-110)+abs(abs(pr[x][1])-110));o,u=pr[x]
                    elif len(L)==1: x=next(iter(L));o,u=L[x]
                    else: x=sorted(L)[len(L)//2];o=u=None
                    R.append((y,gid,i,k,per,w,b['name'],x,o,u,v,len(L)))
R=pd.DataFrame(R,columns='season game id k per when book line o u act nl'.split());R.to_pickle('nfr.pkl');print(un);print(R.groupby(['season','book','when','per','k']).agg(n=('line','size'),line=('line','median'),act=('act','median'),over=('act',lambda s:0),nl=('nl','mean'),priced=('o',lambda s:s.notna().mean())).to_string())
pay=lambda p:p/100 if p>0 else 100/-p
R['ov']=R.act>R.line;R['un']=R.act<R.line
print(R[R.nl==1].groupby(['season','when','per','k']).agg(n=('ov','size'),over=('ov','mean'),under=('un','mean')).round(3).to_string())
