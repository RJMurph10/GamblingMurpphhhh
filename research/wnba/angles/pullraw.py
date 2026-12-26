import pandas as pd,json,sys,concurrent.futures as cf,requests,os
U='https://raw.githubusercontent.com/sportsdataverse/wehoop-wnba-raw/main/wnba/json/raw/'
S=requests.Session(); S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=24,max_retries=2)); out='raw/meta.jsonl'; done=set(json.loads(l)['id'] for l in open(out)) if os.path.exists(out) else set(); J=[]
for y in range(2008,2027):
    try: d=pd.read_parquet(f'sc{y}.parquet')
    except Exception: continue
    J+=[(y,str(g)) for g in d.game_id if str(g) not in done]
def one(a):
    y,g=a
    try:
        r=S.get(U+g+'.json',timeout=40)
        if r.status_code!=200: return dict(id=g,s=y,st=r.status_code)
        j=r.json(); h=j['header']['competitions'][0]; gi=j.get('gameInfo') or {}
        return dict(id=g,s=y,date=h.get('date'),type=(j['header'].get('season') or {}).get('type'),neutral=h.get('neutralSite'),teams=[(c['homeAway'],c['team'].get('abbreviation'),c['team'].get('id'),c.get('score')) for c in h['competitors']],pc=j.get('pickcenter') or [],odds=j.get('odds') or [],ats=[(t['team'].get('abbreviation'),t.get('records')) for t in (j.get('againstTheSpread') or [])],pred=j.get('predictor'),off=[o.get('displayName') for o in gi.get('officials') or []],att=gi.get('attendance'),wp0=(j.get('winprobability') or [{}])[0].get('homeWinPercentage'))
    except Exception as e: return dict(id=g,s=y,st=str(e)[:80])
with open(out,'a') as f, cf.ThreadPoolExecutor(20) as ex:
    n=0
    for r in ex.map(one,J):
        f.write(json.dumps(r)+'\n'); n+=1
print('pulled',n)
