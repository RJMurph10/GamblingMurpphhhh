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
# games those clubs played outside Arizona (Texas, California, Nevada, Wisconsin) don't count
OUTSIDE={str(g['id']) for y in range(2020,2027) for g in L('mlb',y) if g['state'] not in('Arizona','AZ','')}
add('mlb','mlb-spring-under',z,az&~feb&~z.id.astype(str).isin(OUTSIDE),'total','under',z.tot.values,z.un2.values,np.asarray(u,float))
def spread(lg,rule,d,m):
    home=(d.sp>0).values; add(lg,rule,d,m,'spread',np.where(home,'home','away'),np.where(home,d.sp,-d.sp),np.where(home,d.sph,d.spa),side(d,d.sp>0))
d=fr('nfl',range(2018,2027)); a=d.sp.abs(); last=np.where(d.s<=2019,4,3); spread('nfl','nfl-preseason-dog',d,(a>=.5)&(a<=3)&(np.maximum(d.hn,d.an)<last))
d=fr('nba-summer',range(2022,2027)); a=d.sp.abs(); spread('nba','nba-summer-dog',d,(a>=3)&(a<=6.5))
d=fr('nhl',range(2021,2026)); add('nhl','nhl-preseason-under',d,d.tot==6.5,'total','under',d.tot.values,d.un.values,bet(d,'under'))
# MLB spring 2026, March 1 to 22: totals from mlb_2026_totals.json. No prices there: -110, the middle price of 2020-25 (action_fill.py then replaces these with real lines)
T26={(d,a,x,h,y):t for d,a,x,h,y,t in json.load(open('mlb_2026_totals.json'))['games']}; hit=0
for g in L('mlb',2026):
    t={q['homeAway']:q for q in g['teams']}
    if t['home']['score'] is None or str(g['id']) in OUTSIDE: continue
    w=pd.Timestamp(g['date']); x,y=int(t['away']['score']),int(t['home']['score']); ln=T26.get((w.tz_convert('America/New_York').strftime('%m-%d'),t['away']['abbr'],x,t['home']['abbr'],y))
    if ln is None: continue
    hit+=1; v=int(np.sign(ln-x-y)); OUT.append(['mlb',w.strftime('%Y-%m-%dT%H:%MZ'),str(g['id']),t['away']['abbr'],t['home']['abbr'],'mlb-spring-under','total','under',int(ln) if ln==int(ln) else ln,-110,None,None,v,.9091 if v>0 else v,0])
print('MLB 2026 matched',hit)
# NHL 2026: ESPN has no lines, so the totals come from nhl_2026_totals.json. No prices there: -125, the middle price of 2021-25
ab=lambda t:{'UTA':'UTAH'}.get(t,t); T26={(d,frozenset((a,h)),x+y):t for d,a,x,h,y,t in json.load(open('nhl_2026_totals.json'))['games']}; hit=0
for g in L('nhl',2026):
    t={q['homeAway']:q for q in g['teams']}; w=pd.Timestamp(g['date']); s=t['home']['score']+t['away']['score']; k=(w.tz_convert('America/New_York').strftime('%m-%d'),frozenset((ab(t['home']['abbr']),ab(t['away']['abbr']))),s)
    if k not in T26: print('no total for',k); continue
    hit+=1
    if T26[k]!=6.5: continue
    OUT.append(['nhl',w.strftime('%Y-%m-%dT%H:%MZ'),str(g['id']),t['away']['abbr'],t['home']['abbr'],'nhl-preseason-under','total','under',6.5,-125,None,None,1 if s<6.5 else -1,.8 if s<6.5 else -1,0])
print('NHL 2026 matched',hit)
for r in OUT:
    if r[0]=='nfl': r[3],r[4]=[{'OAK':'LV'}.get(t,t) for t in r[3:5]]
OUT.sort(key=lambda r:(r[1],r[2]))
open(sys.argv[1],'w').write('{"logos":{},"bets":[\n'+',\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in OUT)+'\n]}\n')
q=pd.DataFrame(OUT); q['y']=q[1].str[:4]; print(q.groupby([5,'y'])[13].agg(['size','sum']).round(1)); print(len(q),q[13].sum().round(1)); print(sorted(set(q[3])|set(q[4]))); print(q.groupby(0).head(1).values.tolist())
