import pandas as pd,numpy as np,json
g=pd.read_pickle('/home/claude/mb/G.pkl'); g=g[g.season.between(2018,2026)].copy()
E={'NYA':'NYY','NYN':'NYM','CHA':'CHW','CHN':'CHC','LAN':'LAD','SFN':'SF','SDN':'SD','SLN':'STL','KCA':'KC','TBA':'TB','ANA':'LAA','WAS':'WSH','OAK':'ATH'}
import re; src=open('/home/claude/nbaprops/src/data/mlb/parks.ts').read(); az={k:float(a) for k,a in re.findall(r'  ([A-Z]{2,3}): \{.*?azimuth: ([\d.]+)',src,re.S)}
C=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"]
off={'tocf':180,'tolf':135,'torf':225,'fromcf':0,'fromlf':-45,'fromrf':45,'ltor':-90,'rtol':90}
ad=lambda t:E.get(t,t); out={}; wx={}
for r in g.itertuples():
    h,a=ad(r.home),ad(r.away); st=str(r.starttime); m=re.match(r'(\d+):(\d+)\s*([AP])M',st)
    hh,mi=(int(m[1])%12+(12 if m[3]=='P' else 0),int(m[2])) if m else ((19,5) if r.night else (13,5))
    tz={'ARI':'America/Phoenix','COL':'America/Denver'}.get(h) or ('America/Los_Angeles' if h in('LAD','LAA','SF','SD','SEA','ATH') else 'America/Chicago' if h in('CHC','CHW','MIL','MIN','STL','KC','TEX','HOU') else 'America/New_York')
    t=pd.Timestamp(r.date).replace(hour=hh,minute=mi).tz_localize(tz).tz_convert('UTC').strftime('%Y-%m-%dT%H:%MZ')
    f=lambda x:None if x!=x else float(x)
    out.setdefault(str(r.season),[]).append(dict(id=r.game_id,date=t,status='final',part='reg',away=dict(team=dict(id=a,abbr=a),score=int(r.ar)),home=dict(team=dict(id=h,abbr=h),score=int(r.hr)),odds=dict(spread=None,total=f(r.dk_c_tot),mlHome=None,mlAway=None,open=dict(total=f(r.dk_o_tot))),un=f(r.dk_o_un)))
    ws=float(r.windspeed) if r.windspeed>=0 else 0; w=None
    if r.winddir in off and ws>0: w=C[int(round(((az[h]+off[r.winddir])%360)/22.5))%16]
    wx[r.game_id]=dict(tempF=float(r.temp) if r.temp>0 else None,windMph=ws,windFrom=w)
json.dump(dict(games=out,wx=wx),open('mlb.json','w'))
