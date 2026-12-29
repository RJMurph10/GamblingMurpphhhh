import pandas as pd,numpy as np,re
o=[]
for y in range(2021,2027):
    d=pd.read_parquet(f'/home/claude/wn/pb{y}.parquet'); 
    if y==2021: print(list(d.columns)[:60])
    d=d[d.shooting_play.fillna(False).astype(bool)].copy(); t=d.type_text.astype(str)+' '+d.text.astype(str); ft=t.str.contains('Free Throw',case=False)
    three=t.str.contains(r'three point|3-pt|3 point|three-point|3pt',case=False)|(pd.to_numeric(d.score_value,errors='coerce')==3); dist=pd.to_numeric(t.str.extract(r'(\d+)-foot')[0],errors='coerce'); x,yy=pd.to_numeric(d.coordinate_x,errors='coerce'),pd.to_numeric(d.coordinate_y,errors='coerce')
    lay=t.str.contains('layup|dunk|tip|alley',case=False)
    o.append(pd.DataFrame(dict(s=y,gid=d.game_id.astype(str),tid=pd.to_numeric(d.team_id,errors='coerce'),pid=pd.to_numeric(d.athlete_id_1,errors='coerce'),ft=ft,three=three,dist=dist,x=x,y=yy,lay=lay,made=d.scoring_play.fillna(False).astype(bool)*1,q=pd.to_numeric(d.period_number,errors='coerce'),jump=t.str.contains('pull|step back|fade|turnaround|driving|running|float',case=False))))
S=pd.concat(o); print(S.groupby('s').agg(n=('ft','size'),ft=('ft','mean'),three=('three','mean'),dist=('dist',lambda v:v.notna().mean()),lay=('lay','mean'),x=('x',lambda v:v.notna().mean())).round(2)); print(S[~S.ft].groupby('three')[['x','y','dist']].describe().round(1).T.to_string()[:1800]); S.to_pickle('S.pkl')
P=pd.read_parquet('/home/claude/wn/p2026.parquet'); print(P[['team_id','team_abbreviation']].drop_duplicates().head(16).to_string())
