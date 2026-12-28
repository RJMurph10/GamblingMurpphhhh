import json,pandas as pd,gzip,sys
M={'GS':'GSW','NY':'NYK','NO':'NOP','SA':'SAS','UTAH':'UTA','WSH':'WAS'}
G=pd.read_csv('/home/claude/nbaprops/research/nba/data/games.csv'); nba={f'{r.date}{r.home}':float(r.home_pts+r.away_pts) for r in G.itertuples() if r.home_pts==r.home_pts}
nba|={f'{r.date}{next((k for k,v in M.items() if v==r.home),r.home)}':float(r.home_pts+r.away_pts) for r in G.itertuples() if r.home_pts==r.home_pts}
for y in(2023,2024,2025,2026):
    E=pd.read_csv(f'/home/claude/bk/nb/o{y}.csv')
    for r in E.itertuples():
        if r.home_pts==r.home_pts: nba[str(r.id)]=float(r.home_pts+r.away_pts)
X=pd.read_pickle('/home/claude/cb2/XS.pkl'); X=X[X.lg=='m']; cbb={str(i):float(t) for i,t in zip(X.id,X.tt) if t==t}
src=open('/home/claude/bk/qbh.py').read(); i=src.index("h=hist(2025)"); exec(src[:i])
qb={}
for y in(2024,2025):
    H={(g['date'],g['name']):g for g in hist(y)}
    P=json.loads(subprocess.run(['git','show',f'origin/props-site:nfl/qb-stars-{y}.json'],capture_output=True,text=True,cwd='/home/claude/ps').stdout)['picks']
    for p in P:
        g=H.get((p[0],p[1])); 
        if not g: continue
        a=next((i for i,x in g['box'].items() if N(x['n'])==N(p[2])),None)
        for b in g['books'].values():
            for r in b['rows']:
                if r['a']==a and r['t'].startswith('Total Passing Yards') and r.get('op') and r['op'][0]==p[4] and (r['op'][1] or r['op'][2] or r.get('px')) and r.get('cur') and r['cur'][0]: qb[f'{p[0][:10]}|{p[2]}']=[r['cur'][0],p[7]]
json.dump(dict(nba=nba,cbb=cbb,qb=qb),open('/tmp/scores.json','w')); print(len(nba),len(cbb),len(qb))
