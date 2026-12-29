"""December 28, 2026: takes past seasons' NBA totals from the first ten days off the calendar (the rule sits them out from 2027-28).
2026-27 stays as it was shown."""
import json,datetime as D,collections
R='/home/claude/nbaprops/'; O=['2017-10-17','2018-10-16','2019-10-22','2020-12-22','2021-10-19','2022-10-18','2023-10-24','2024-10-22','2025-10-21']
import pandas as pd; et=lambda t:pd.Timestamp(t).tz_convert('America/New_York').strftime('%Y-%m-%d'); d=D.date.fromisoformat
early=lambda x:any(0<=(d(x)-d(o)).days<10 for o in O); n=[0,0,0.]; day=collections.defaultdict(lambda:[0,0,0,0.])
for y in range(2018,2027):
    p=f'{R}public/data/past-bets/{y}.json'; t=open(p).read().split('\n'); k=[]
    for l in t[1:-2]:
        l=l.rstrip(','); b=json.loads(l)
        if b[0]=='nba' and b[5]=='nba-total' and early(et(b[1])): n[0]+=b[12]>0; n[1]+=b[12]<0; n[2]+=b[13]; continue
        k.append(l)
        if b[0]=='nba': r=day[et(b[1])]; r[0 if b[12]>0 else 1 if b[12]<0 else 2]+=1; r[3]+=b[13]
    open(p,'w').write(t[0]+'\n'+',\n'.join(k)+'\n'+t[-2]+'\n')
F=R+'src/data/shared/calendar-past.json'; P=json.load(open(F)); old=sum(v[3] for v in P['leagues']['nba'].values()); P['leagues']['nba']={k:[*r[:3],round(r[3],2)] for k,r in sorted(day.items())}; json.dump(P,open(F,'w'),separators=(',',':')); print('dropped',n,'NBA total',round(old,1),'->',round(sum(v[3] for v in P['leagues']['nba'].values()),1))
