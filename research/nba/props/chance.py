import pandas as pd,numpy as np,sys
from collections import defaultdict
y=int(sys.argv[1]); C=['game_id','season_type','period_number','type_text','text','team_id','athlete_id_1','athlete_id_2','is_missed_shot','is_made_shot','is_free_throw','is_rebound','is_offensive_rebound','is_substitution','sub_in_player_id','sub_out_player_id','points_attempted','shot_distance','coordinate_x','coordinate_y','home_team_id','away_team_id','ft_number','ft_attempts','start_game_seconds_remaining','order_index','is_deadball_rebound']
d=pd.read_parquet(f'pb{y}.parquet',columns=C); d=d[d.season_type.isin([2,3])]
b=pd.read_parquet(f'p{y}.parquet',columns=['game_id','athlete_id','team_id','minutes','starter']); tm={(g,a):t for g,a,t in b[['game_id','athlete_id','team_id']].itertuples(index=False)}; st=defaultdict(lambda:defaultdict(set))
for g,a,t,s in b[b.starter==True][['game_id','athlete_id','team_id','starter']].itertuples(index=False): st[g][t].add(a)
def zone(r):
    dist,x,yy=r['shot_distance'],r['coordinate_x'],r['coordinate_y']
    p=3 if r['points_attempted']==3 or 'three point' in str(r['text']).lower() or (r['points_attempted']!=2 and dist>=24) else 2
    if p==3: return 3 if abs(yy)>=21.5 and abs(x)>=27 else 4   # corner / above the break
    if pd.isna(dist): return 1
    return 0 if dist<=4 else 1 if dist<=14 else 2
Z=6 # 0 rim 1 short 2 long mid 3 corner3 4 above3 5 ft
rows=[];ok=0;tot=0
for g,x in d.groupby('game_id',sort=False):
    R=x.sort_values('order_index').to_dict('records'); H,A=R[0]['home_team_id'],R[0]['away_team_id']; ch=defaultdict(lambda:np.zeros(4*Z))
    P=defaultdict(list)
    for r in R: P[r['period_number']].append(r)
    for per,E in P.items():
        on={H:set(),A:set()}; seen_in={H:set(),A:set()}
        for r in E:   # who started the period
            ids=[r['sub_in_player_id'],r['sub_out_player_id']] if r['is_substitution'] else [r['athlete_id_1'],r['athlete_id_2']]
            if r['is_substitution']:
                i,o=ids
                if not pd.isna(o):
                    t=tm.get((g,o)); 
                    if t in on and o not in seen_in[t] : on[t].add(o)
                if not pd.isna(i):
                    t=tm.get((g,i)); 
                    if t in on: seen_in[t].add(i)
            else:
                for a in ids:
                    if not pd.isna(a):
                        t=tm.get((g,a))
                        if t in on and a not in seen_in[t]: on[t].add(a)
        if per==1:
            for t in on:
                if len(st[g][t])==5: on[t]=set(st[g][t])
        miss=None
        for r in E:
            if r['is_substitution']:
                i,o=r['sub_in_player_id'],r['sub_out_player_id']; t=tm.get((g,i)) or tm.get((g,o))
                if t in on: on[t].discard(o); on[t].add(i)
                continue
            if r['is_free_throw']:
                miss=(r['team_id'],5) if 'misses' in str(r['text']).lower() and r['ft_number']==r['ft_attempts'] and 'technical' not in str(r['type_text']).lower() else None; continue
            if r['is_missed_shot']: miss=(r['team_id'],zone(r)); continue
            if r['is_rebound'] and miss is not None:
                sh,z=miss; miss=None
                if sh not in on: continue
                df=A if sh==H else H; tot+=1; ok+=len(on[df])==5 and len(on[sh])==5
                for a in on[df]: ch[a][z]+=1         # def chance
                for a in on[sh]: ch[a][Z+z]+=1       # off chance
                a=r['athlete_id_1']
                if not pd.isna(a):
                    t=tm.get((g,a))
                    if t==df: ch[a][2*Z+z]+=1
                    elif t==sh: ch[a][3*Z+z]+=1
    for a,v in ch.items(): rows.append((g,a,*v))
o=pd.DataFrame(rows,columns=['game_id','athlete_id']+[f'{k}{z}' for k in('dc','oc','dr','or') for z in range(Z)]); o.to_parquet(f'ch{y}.parquet'); print(y,'both lineups exactly five on',round(ok/tot,3),'of misses',tot)
