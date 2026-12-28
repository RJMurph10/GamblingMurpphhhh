"""Writes public/data/past-bets/preseason.json: the starred exhibition-game rules' past bets, from August 2018 (the
first saved lines). Same row format as research/calendar/write_bets.ts. Run next to new.py and t9.py with the preseason-history files in ph/."""
import io,contextlib,sys
s=open('t9.py').read()
with contextlib.redirect_stdout(io.StringIO()): exec(s[:s.index("two(az,u,z.s,'BASE")])
OUT=[]
def add(lg,rule,d,m,market,side,line,price,u):
    for i in np.where(np.asarray(m)&~np.isnan(np.asarray(u,float)))[0]:
        r=d.iloc[i]; x=float(u[i])
        if str(r.day)<'2018-01-01': continue
        sd=side[i] if not isinstance(side,str) else side; ln=float(line[i]); p=float(price[i])
        OUT.append([lg,r['dt'].strftime('%Y-%m-%dT%H:%MZ'),str(r.id),r.a,r.h,rule,market,sd,int(ln) if ln==int(ln) else ln,int(round(p)) if p==p else None,None,None,int(np.sign(x)),round(x,4) if x>0 else (-1 if x<0 else 0),0])
add('mlb','mlb-spring-under',z,az&~feb,'total','under',z.tot.values,z.un2.values,np.asarray(u,float))
def spread(lg,rule,d,m):
    home=(d.sp>0).values; add(lg,rule,d,m,'spread',np.where(home,'home','away'),np.where(home,d.sp,-d.sp),np.where(home,d.sph,d.spa),side(d,d.sp>0))
d=fr('nfl',range(2018,2027)); a=d.sp.abs(); last=np.where(d.s<=2019,4,3); spread('nfl','nfl-preseason-dog',d,(a>=.5)&(a<=3)&(np.maximum(d.hn,d.an)<last))
d=fr('nba-summer',range(2022,2027)); a=d.sp.abs(); spread('nba','nba-summer-dog',d,(a>=3)&(a<=6.5))
d=fr('nhl',range(2021,2026)); add('nhl','nhl-preseason-under',d,d.tot==6.5,'total','under',d.tot.values,d.un.values,bet(d,'under'))
for r in OUT:
    if r[0]=='nfl': r[3],r[4]=[{'OAK':'LV'}.get(t,t) for t in r[3:5]]
OUT.sort(key=lambda r:(r[1],r[2]))
open(sys.argv[1],'w').write('{"logos":{},"bets":[\n'+',\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in OUT)+'\n]}\n')
q=pd.DataFrame(OUT); q['y']=q[1].str[:4]; print(q.groupby([5,'y'])[13].agg(['size','sum']).round(1)); print(len(q),q[13].sum().round(1)); print(sorted(set(q[3])|set(q[4]))); print(q.groupby(0).head(1).values.tolist())
