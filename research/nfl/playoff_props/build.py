import pandas as pd,numpy as np,glob,warnings;warnings.filterwarnings('ignore')
from numpy.linalg import lstsq
C='player_id player_display_name position season week season_type game_id team opponent_team completions attempts passing_yards passing_tds passing_interceptions sacks_suffered carries rushing_yards rushing_tds receptions targets receiving_yards receiving_tds target_share def_tackles_solo def_tackles_with_assist def_tackle_assists def_sacks fg_made fg_att'.split()
fs=sorted(glob.glob('/tmp/po/h/*.parquet')+glob.glob('/home/claude/nfv/hist/stats_player_week_*.parquet')+glob.glob('/home/claude/nfv/stats_player_week_*.parquet'))
d=pd.concat([pd.read_parquet(f,columns=C) for f in fs],ignore_index=True);d=d[d.season<=2025]
G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False);G=G[(G.season<=2025)&G.result.notna()]
h=G[['game_id','season','week','game_type','home_team','away_team','spread_line','total_line','roof','temp','wind','gametime','location','home_rest','away_rest','result','total','gameday']]
d=d.drop(columns=['game_id']);a=pd.concat([h.assign(team=h.home_team,opp=h.away_team,home=1,spr=h.spread_line,rest=h.home_rest,marg=h.result),h.assign(team=h.away_team,opp=h.home_team,home=0,spr=-h.spread_line,rest=h.away_rest,marg=-h.result)])
a['home']=a.home.astype(float)
a.loc[a.location=='Neutral','home']=.5
fix={'OAK':'LV','SD':'LAC','STL':'LA'}
for c in('team','opp'):a[c]=a[c].replace(fix)
d['team']=d.team.replace(fix)
d=d.merge(a[['game_id','season','week','game_type','team','opp','home','spr','total_line','roof','wind','gametime','rest','marg']],on=['season','week','team'],how='left')
print('unmatched',d.game_id.isna().groupby(d.season).mean().max(), 'post rows',(d.game_type!='REG').sum())
d=d[d.game_id.notna()];d['imp']=d.total_line/2+d.spr/2;d['post']=d.game_type!='REG'
d['tack']=d.def_tackles_solo.fillna(0)+d.def_tackles_with_assist.fillna(0)+d.def_tackle_assists.fillna(0)
for c in d.columns:
    if d[c].dtype.kind=='f' and c not in('spr','total_line','wind','imp','home','rest','marg'):d[c]=d[c].fillna(0)
d['rr']=d.rushing_yards+d.receiving_yards
d=d.sort_values(['player_id','season','week']);d['last']=d.groupby('season').week.transform('max')
fin=d[~d.post].groupby('season').week.max();d['finweek']=d.week==d.season.map(fin)
d.to_pickle('/tmp/po/d.pkl')
