# five-on-five stints: who was on, seconds, home margin
import pandas as pd,sys
from collections import defaultdict
y=int(sys.argv[1]); G='/home/claude/gs/'
C=['game_id','season_type','period_number','text','athlete_id_1','athlete_id_2','is_substitution','sub_in_player_id','sub_out_player_id','home_team_id','away_team_id','start_game_seconds_remaining','order_index','home_score','away_score']
d=pd.read_parquet(G+f'pb{y}.parquet',columns=C); d=d[d.season_type.isin([2,3])]
b=pd.read_parquet(G+f'p{y}.parquet',columns=['game_id','athlete_id','team_id','starter']); tm={(g,a):t for g,a,t in b[['game_id','athlete_id','team_id']].itertuples(index=False)}; st=defaultdict(lambda:defaultdict(set))
for g,a,t in b[b.starter==True][['game_id','athlete_id','team_id']].itertuples(index=False): st[g][t].add(a)
rows=[]
for g,x in d.groupby('game_id',sort=False):
    R=x.sort_values('order_index').to_dict('records'); H,A=R[0]['home_team_id'],R[0]['away_team_id']; P=defaultdict(list); pm=0
    for r in R: P[r['period_number']].append(r)
    for per,E in P.items():
        on={H:set(),A:set()}; si={H:set(),A:set()}
        for r in E:
            if r['is_substitution']:
                i,o=r['sub_in_player_id'],r['sub_out_player_id']
                if not pd.isna(o):
                    t=tm.get((g,o))
                    if t in on and o not in si[t]: on[t].add(o)
                if not pd.isna(i):
                    t=tm.get((g,i))
                    if t in on: si[t].add(i)
            else:
                for a in(r['athlete_id_1'],r['athlete_id_2']):
                    if not pd.isna(a):
                        t=tm.get((g,a))
                        if t in on and a not in si[t]: on[t].add(a)
        if per==1:
            for t in on:
                if len(st[g][t])==5: on[t]=set(st[g][t])
        t0=E[0]['start_game_seconds_remaining']; m0=pm; cur=pm; last=t0
        def out(t1):
            if t0 is None or t1 is None or pd.isna(t0) or pd.isna(t1): return
            s=t0-t1
            if s>0 and len(on[H])==5 and len(on[A])==5: rows.append((g,s,cur-m0,*map(int,on[H]),*map(int,on[A])))
        for r in E:
            t=r['start_game_seconds_remaining']
            if r['is_substitution']:
                if t is not None and t0 is not None and t<t0: out(t); t0=t; m0=cur
                i,o=r['sub_in_player_id'],r['sub_out_player_id']; k=tm.get((g,i)) or tm.get((g,o))
                if k in on: on[k].discard(o); on[k].add(i)
                continue
            if not pd.isna(r['home_score']): cur=r['home_score']-r['away_score']
            last=t
        out(last); pm=cur
o=pd.DataFrame(rows,columns=['gid','sec','mar']+[f'h{i}' for i in range(5)]+[f'a{i}' for i in range(5)]); o.to_parquet(f'st{y}.parquet'); print(y,len(o),'minutes per game',round(o.groupby('gid').sec.sum().mean()/60,1))
