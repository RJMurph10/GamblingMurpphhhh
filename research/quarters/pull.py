import sys,json,gzip,time,os,datetime as D,urllib.request,urllib.error
lg=sys.argv[1]; P={'nba':'firsthalf,firstquarter,secondquarter,thirdquarter,fourthquarter','wnba':'firsthalf,firstquarter,secondquarter,thirdquarter,fourthquarter','nfl':'firsthalf,firstquarter,secondquarter,thirdquarter,fourthquarter','ncaaf':'firsthalf,firstquarter,secondquarter,thirdquarter,fourthquarter','ncaab':'firsthalf','ncaaw':'firsthalf','nhl':'firstperiod,secondperiod,thirdperiod','mlb':'firstfiveinnings,firstinning'}[lg]
keys=[]
if lg in('nfl','ncaaf'):
    for s in(2024,2025,2026):
        for w in range(1,19 if lg=='nfl' else 17): keys.append((f'{s}-w{w:02d}',f'season={s}&seasonType=reg&week={w}'+('&division=FBS' if lg=='ncaaf' else '')))
        if lg=='nfl' and s<2026:
            for w in range(1,6): keys.append((f'{s}-p{w}',f'season={s}&seasonType=post&week={w}'))
        if lg=='ncaaf' and s<2026: keys.append((f'{s}-p1',f'season={s}&seasonType=post&week=1&division=FBS'))
else:
    R={'nba':[('2024-10-22','2025-06-22'),('2025-10-21','2026-06-22'),('2026-10-20','2026-12-30')],'ncaab':[('2024-11-04','2025-04-07'),('2025-11-03','2026-04-06'),('2026-11-02','2026-12-30')],'ncaaw':[('2025-11-03','2026-04-05'),('2026-11-02','2026-12-30')],'nhl':[('2024-10-04','2025-06-20'),('2025-10-07','2026-06-20'),('2026-09-29','2026-12-30')],'mlb':[('2024-03-28','2024-10-30'),('2025-03-27','2025-11-01'),('2026-03-25','2026-11-01')],'wnba':[('2024-05-14','2024-10-20'),('2025-05-16','2025-10-12'),('2026-05-08','2026-10-20')]}[lg]
    for a,b in R:
        d=D.date.fromisoformat(a)
        while d<=D.date.fromisoformat(b): keys.append((str(d),f'date={d:%Y%m%d}'+('&division=D1' if lg=='ncaab' else '')));d+=D.timedelta(1)
os.makedirs(f'/tmp/q/an/{lg}',exist_ok=True);bad=0
for k,q in keys:
    f=f'/tmp/q/an/{lg}/{k}.json.gz'
    if os.path.exists(f): continue
    u=f'https://api.actionnetwork.com/web/v2/scoreboard/{lg}?bookIds=15,30,68,69,75,123&{q}&periods=event,{P}'
    try:
        r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=40));out=[]
        for g in r.get('games') or []:
            bx=g.get('boxscore') or {}
            out.append(dict(id=g['id'],st=g.get('status'),t=g.get('start_time'),season=g.get('season'),ty=g.get('type'),aw=g.get('away_team_id'),hm=g.get('home_team_id'),teams=[(t['id'],t['abbr'],t['full_name']) for t in g['teams']],ls=[(x.get('away_points'),x.get('home_points')) for x in bx.get('linescore') or []],fin=[bx.get('total_away_points'),bx.get('total_home_points')],
                m={bk:{pr:{ty:[(x['side'],x['value'],x['odds'],x.get('team_id')) for x in v if not x.get('is_live')] for ty,v in mm.items()} for pr,mm in m.items()} for bk,m in (g.get('markets') or {}).items()}))
        json.dump(out,gzip.open(f,'wt'));bad=0
    except urllib.error.HTTPError as e:
        if e.code==404: json.dump([],gzip.open(f,'wt'))
        else:
            bad+=1;print(k,e.code,flush=True);time.sleep(20*bad)
            if bad>=4: sys.exit('refused')
    except Exception as e:
        bad+=1;print(k,repr(e)[:120],flush=True);time.sleep(8)
        if bad>=5: sys.exit('stop')
    time.sleep(.5)
print(lg,'done',len(keys))
