import json,subprocess,collections,re,datetime as D,unicodedata,bisect
H='/home/claude/bk/psh'; S='origin/props-site'
def G(*a,inp=None): return subprocess.run(['git',*a],capture_output=True,text=True,cwd=H,input=inp).stdout
T=lambda s:D.datetime.fromisoformat(s.replace('Z','+00:00')) if s else None
def N(s): s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower(); return re.sub('[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',s))
J=lambda f:json.loads(G('show',f'{S}:{f}'))
pay=lambda p:p/100 if p>0 else 100/-p
# boards
FROM={'nba':'2026-12-25','nhl':'2026-12-25','cfb':'2026-12-20','nfl':'2026-11-05'}
B={}
for l,since in FROM.items():
    vs=[x.split() for x in G('log','--reverse','--format=%H %cI',f'--since={since}',S,'--',f'{l}/upcoming.json').splitlines()]
    oid=[G('rev-parse',f'{h}:{l}/upcoming.json').strip() for h,_ in vs]
    G('-c','fetch.negotiationAlgorithm=noop','fetch','origin','--no-tags','--no-write-fetch-head','--filter=blob:none','--stdin',inp='\n'.join(sorted(set(oid)))+'\n')
    k=collections.defaultdict(list)
    for (h,c),o in zip(vs,oid):
        try: d=json.loads(G('cat-file','blob',o))
        except Exception: continue
        c=T(c)
        for g in d:
            for r in g.get('props') or []:
                if len(r)>5: k[(str(g['id']),N(r[0]),r[2])].append((c,T(g.get('at')) or c,T(g['date']),r[3],r[4],r[5]))
    B[l]=k; print(l,'boards',len(vs),'prop series',len(k),flush=True)
P=[]
def add(l,rule,gid,date,pl,mk,side,line,price,act,at): P.append(dict(l=l,rule=rule,id=gid,date=T(date),pl=pl,mk=mk,side=side,line=line,price=price or -110,act=act,at=T(at)))
for p in J('nba/model-props.json')['picks']:
    if p.get('stars') and p.get('result') in('win','loss','push'): add('nba','NBA ★ rebounds+blocks (model)',p['id'],p['date'],p['player'],p['market'],p['side'],p['line'],p['price'],p['actual'],p['at'])
for p in J('nhl/model-props.json')['picks']:
    if p.get('result') in('win','loss','push') and p['market']=='Blocked shots': add('nhl','NHL ★ blocked shots',p['id'],p['date'],p['player'],p['market'],p['side'],p['line'],p['price'],p['actual'],p['at'])
for p in J('leads/props.json')['picks']:
    if p.get('result') in('win','loss','push'): add(p['league'],'Tracked leads '+p['league'].upper(),p['id'],p['date'],p['player'],p['market'],p['side'],p['line'],p['price'],p['actual'],p['at'])
for p in J('cfb/prop-unders-2026.json')['posted']:
    if p.get('result') in('win','loss','push'): add('cfb','CFB ★ prop unders',p['id'],p['date'],p['player'],p['market'],'under',p['first']['line'],p['first']['under'],p.get('actual'),p['first']['at'])
ids={}
for l in('nba','nfl'):
    for (gid,pl,mk),v in B[l].items(): ids.setdefault((l,pl,v[0][2].strftime('%Y-%m-%dT%H:%M')),gid)
def gid(l,pl,date): return ids.get((l,N(pl),T(date).strftime('%Y-%m-%dT%H:%M')))
reb=J('nba/reb-stars-2026-27.json')['picks']
for d,i,g,pl,t,ln,pr,pj,ac,rs in reb:
    if d>='2026-12-27T10:00Z' and rs in('win','loss','push'): add('nba','NBA ★ rebound unders',i,d,pl,'Rebounds','under',ln,pr,ac,None)
for d,g,pl,t,ln,pr,ac,rs,why in J('nfl/rush-unders-2026.json')['picks']:
    if d[:10]>='2026-11-08' and 'price' in(why or []) and rs in('win','loss','push'): add('nfl','NFL rushing unders (tracked)',gid('nfl',pl,d),d,pl,'Rush yds','under',ln,pr,ac,None)
for d,g,pl,t,_,_,ln,pr,ac,rs in J('nfl/next-man-up-2026.json')['picks']:
    if d[:10]>='2026-11-07' and rs in('win','loss','push'): add('nfl','NFL next man up (tracked)',gid('nfl',pl,d),d,pl,'Rec yds','under',ln,pr,ac,None)
for p in J('nfl/weather-unders-2026.json')['picks']:
    d,g,pl,t,k,ln,pr,ac,rs=p[:9]
    if d[:10]>='2026-11-27' and rs in('win','loss','push'): add('nfl','NFL ★ weather receivers' if k=='wr' else 'NFL weather QB (tracked)',gid('nfl',pl,d),d,pl,'Rec yds' if k=='wr' else 'Pass yds','under',ln,pr,ac,None)
def gr(p,line,price):
    v=(p['act']-line)*(1 if p['side']=='over' else -1); return pay(price) if v>0 else -1. if v<0 else 0.
R=collections.defaultdict(list)
for p in P:
    if p['act'] is None: continue
    s=B[p['l']].get((str(p['id']),N(p['pl']),p['mk']),[]); i=4 if p['side']=='over' else 5
    pre=[x for x in s if x[0]<x[2] and x[1]<x[2]]
    after=[x for x in pre if p['at'] and x[1]>p['at']]; src=[x for x in pre if p['at'] and x[1]<=p['at']]
    r=dict(p=p,log=gr(p,p['line'],p['price']))
    if after and after[0][i]: r['next']=gr(p,after[0][3],after[0][i]); r['nl']=(after[0][3]-p['line'])*(1 if p['side']=='under' else -1); r['np']=after[0][i]; r['wait']=(after[0][1]-p['at']).total_seconds()/3600
    if src: r['stale']=(p['at']-src[-1][1]).total_seconds()/3600; r['srcsame']=(src[-1][3]==p['line'] and src[-1][i]==p['price'])
    if pre and pre[-1][i]: r['last']=gr(p,pre[-1][3],pre[-1][i]); r['ll']=(pre[-1][3]-p['line'])*(1 if p['side']=='under' else -1); r['lb']=(pre[-1][2]-pre[-1][1]).total_seconds()/3600
    if pre: r['seen']=any(x[3]==p['line'] and x[i]==p['price'] for x in pre)
    R[p['rule']].append(r)
def f(v): w=sum(x>0 for x in v);l=sum(x<0 for x in v);return f'{w}-{l} {sum(v):+.1f}u'
med=lambda v:round(sorted(v)[len(v)//2],1) if v else None
A=[x for v in R.values() for x in v]
for n,v in [*R.items(),('ALL',A)]:
    a=[x for x in v if 'next' in x]; b=[x for x in v if 'last' in x]
    print(f"\n{n}: logged {f([x['log'] for x in v])} (n {len(v)})"); 
    if a: print(f"   next board after posting, {len(a)}: logged {f([x['log'] for x in a])} → {f([x['next'] for x in a])} | line worse {sum(x['nl']<0 for x in a)} better {sum(x['nl']>0 for x in a)} | hrs later {med([x['wait'] for x in a])}")
    if b: print(f"   last board before start, {len(b)}: logged {f([x['log'] for x in b])} → {f([x['last'] for x in b])} | line worse {sum(x['ll']<0 for x in b)} better {sum(x['ll']>0 for x in b)} | hrs before {med([x['lb'] for x in b])}")
    c=[x for x in v if 'stale' in x]
    if c: print(f"   board age when posted: median {med([x['stale'] for x in c])}h, over 3h {sum(x['stale']>3 for x in c)} of {len(c)}; same line+price as that board {sum(x['srcsame'] for x in c)}")
    print(f"   logged line+price was on some saved board: {sum(bool(x.get('seen')) for x in v)} of {len(v)}")
import pickle; pickle.dump(A,open('/home/claude/bk/props.pkl','wb'))
