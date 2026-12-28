import re
s=open('/home/claude/bk/props.py').read(); i=s.index('P=[]'); 
exec(s[:i].replace("'nba':'2026-12-25','nhl':'2026-12-25','cfb':'2026-12-20',",""))
pg={}
for (gid,pl,mk),v in B['nfl'].items(): pg[(pl,mk,v[0][2].strftime('%Y-%m-%dT%H:%M'))]=v
def at(pl,mk,date,t):
    v=pg.get((N(pl),mk,T(date).strftime('%Y-%m-%dT%H:%M')),[]); v=[x for x in v if x[0]<=t+D.timedelta(minutes=20)]; return v[-1] if v else None
def first(file,keyf,rows):
    seen={}
    for l in G('log','--reverse','--format=%H %cI','--since=2026-11-20',S,'--',file).splitlines():
        h,c=l.split()
        try: d=json.loads(G('show',f'{h}:{file}'))
        except Exception: continue
        for k in keyf(d): seen.setdefault(k,T(c))
    return seen
rec=lambda v:f"{sum(x>0 for x in v)}-{sum(x<0 for x in v)} {sum(v):+.1f}u"
wf='nfl/weather-unders-2026.json'; seen=first(wf,lambda d:d.get('locked',{}).keys(),None); W=J(wf)
out={}
for p in W['picks']:
    d,g,pl,t,k,ln,pr,ac,rs=p[:9]
    if not p[11] or ac is None: continue
    mk='Rec yds' if k=='wr' else 'Pass yds'; q=at(pl,mk,d,seen.get(f'{d}|{g}|{pl}|{k}') or T(d)); f=lambda L,p_,ac=ac:pay(p_ or -110) if ac<L else -1. if ac>L else 0.
    out.setdefault(k,[]).append((f(ln,pr),f(q[3],q[5] or -110) if q else None,ln,q and q[3],q and q[6] if q and len(q)>6 else None))
for k,v in out.items(): print('weather',k,'saved',rec([x[0] for x in v]),'| line really there',rec([x[1] for x in v if x[1] is not None]),'n',sum(x[1] is not None for x in v),'missing',rec([x[0] for x in v if x[1] is None]),'avg worse',round(sum(x[2]-x[3] for x in v if x[1] is not None)/max(1,sum(x[1] is not None for x in v)),1))
qf='nfl/qb-stars-2026.json'; Q=J(qf); print(Q['rule'],Q['record'])
ps=first(qf,lambda d:[(r[0],r[2]) for r in (d.get('posted') or {}).values()]+[('u',r[0],r[2]) for r in d.get('upcoming',[]) if r[7]>=.12],None)
res={(r[0],r[2]):r for r in Q['picks']}
for r in Q['posted'].values():
    t=ps.get((r[0],r[2])); q=at(r[2],'Pass yds',r[0],t) if t else None; print('QB posted',r[0][:16],r[2],'saved',r[4],r[5],'proj',r[6],round(r[6]/r[4]-1,3),'| board then',q and q[3:],'| result',res.get((r[0],r[2])))
late=[r for r in Q['picks'] if r[0]>='2026-12-01']; print(late[-12:])
