import json,subprocess,re,collections,datetime as D,bisect,sys
G=lambda *a:subprocess.run(['git',*a],capture_output=True,text=True,cwd='/home/claude/bk/lh').stdout
import unicodedata
N=lambda s:re.sub('[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()))
T=lambda s:D.datetime.fromisoformat(s.replace('Z','+00:00'))
files=G('ls-tree','-r','--name-only','HEAD','data/injuries/nba','data/nba/2026-27').split()
snaps=[]
for f in files:
    if 'injuries' in f:
        for s in json.loads(G('show','HEAD:'+f))['snapshots']: snaps.append((T(s['at']),{N(v[0])+'|'+v[1]:v for v in s['players'].values()}))
snaps.sort(key=lambda x:x[0]); print(len(snaps),'reports',snaps[0][0],snaps[-1][0])
gaps=sorted((b[0]-a[0]).total_seconds()/3600 for a,b in zip(snaps,snaps[1:])); print('median gap h',gaps[len(gaps)//2],'90%',gaps[int(len(gaps)*.9)])
box=json.loads(subprocess.run(['git','show','HEAD:nba/box-2026-27.json'],capture_output=True,text=True,cwd='/home/claude/ps').stdout)['games']
team=collections.defaultdict(list)
for g in box.values():
    for t,p in g['teams'].items(): team[t].append((T(g['date']),p))
for t in team: team[t].sort(key=lambda x:x[0])
def stars(t,at):
    r=[p for d,p in team[t] if d<at-D.timedelta(hours=3)][-15:]; a={}
    for g in r:
        for i,n,m,pt in g: q=a.setdefault(i,[n,0,0,0]); q[1]+=1;q[2]+=m;q[3]+=pt
    return {N(q[0])+'|'+t:(q[0],q[3]/q[1],1-q[1]/len(r)) for i,q in a.items() if q[1]>=3 and q[2]/q[1]>=20 and q[3]/q[1]>=20}
games=[]
for f in files:
    m=re.search(r'2026-27/(\d{4}-\d\d-\d\d)-(\d+)\.json',f)
    if m: games.append((m[1],m[2],f))
meta={}
def info(f):
    if f not in meta: meta[f]=json.loads(G('show','HEAD:'+f))
    return meta[f]
sched=[]
for d,i,f in games:
    if d>='2026-11-05':
        g=info(f); sched.append((T(g['date']),g['away']['abbr'],g['home']['abbr'],i,f,g))
sched.sort(key=lambda x:x[0])
out=lambda v:bool(v) and bool(re.match(r"out|suspen",v[3],re.I))
def line(b):
    for x in b.get('scoreboard') or []:
        if x and 'Live' not in x['provider']['name']: return x.get('spread'),x.get('overUnder')
    for x in b.get('books') or []:
        if x and 'Live' not in x['provider']['name']: return x.get('spread'),x.get('overUnder')
    return None,None
picks=[];ev=0;seen=set();miss=0
for (ta,a),(tb,b) in zip(snaps,snaps[1:]):
    if (tb-ta).total_seconds()>86400: continue
    fresh=[]
    for i,v in b.items():
        if out(v) and not out(a.get(i)):
            s=stars(v[1],tb).get(i)
            if s and s[2]<=.4: fresh.append((s[1],i,v[1],s[0],s[2],(a.get(i) or [0,0,0,'Active'])[3]))
    for ppg,i,t,n,ms,was in sorted(fresh,reverse=True):
        ev+=1
        g=next((x for x in sched if t in x[1:3] and tb<x[0]<=tb+D.timedelta(hours=36)),None)
        if not g or g[3] in seen: continue
        # first commit at or after the report that has this game's file, before tip
        L=[l.split() for l in G('log','--reverse','--format=%H %cI',f'--since={(tb-D.timedelta(minutes=5)).isoformat()}',f'--until={g[0].isoformat()}','--',g[4]).splitlines()]
        got=None
        for h,c in L:
            j=json.loads(G('show',f'{h}:{g[4]}') or '{}').get('lines') or {}
            B=[x for x in(j.get('open'),j.get('close'),j.get('latest')) if x and x.get('at') and T(x['at'])>=tb-D.timedelta(minutes=10) and T(x['at'])<g[0]]
            for x in sorted(B,key=lambda x:x['at']):
                sp,to=line(x)
                if sp is not None or to is not None: got=(T(x['at']),sp,to); break
            if got: break
        if not got: miss+=1; continue
        seen.add(g[3]); G0=g[5]; fin=line((G0.get('lines') or {}).get('close') or {}); op=line((G0.get('lines') or {}).get('open') or {})
        A,H=G0['away'].get('score'),G0['home'].get('score')
        if G0.get('state')!='post' or A is None: continue
        home=t==g[2]; picks.append(dict(day=str(g[0])[:10],game=f'{g[1]} @ {g[2]}',star=n,ppg=round(ppg,1),was=was,lead=round((g[0]-got[0]).total_seconds()/3600,1),lag=round((got[0]-tb).total_seconds()/3600,1),sp=got[1],to=got[2],op=op,cl=fin,s=(A,H),home=home))
print('star newly out',ev,'graded games',len(picks),'no line in time',miss)
def rec(v): w=sum(x>0 for x in v);l=sum(x<0 for x in v);return f'{w}-{l}-{len(v)-w-l} {w/1.1-l:+.1f}u'
def side(p,L): m=p['s'][1]-p['s'][0]+L; return -m if p['home'] else m
for nm,k in(('at the news',lambda p:(p['sp'],p['to'])),('opener',lambda p:p['op']),('close',lambda p:p['cl'])):
    print(nm,'other side',rec([side(p,k(p)[0]) for p in picks if k(p)[0] is not None]),'| under',rec([k(p)[1]-sum(p['s']) for p in picks if k(p)[1] is not None]))
mv=[(p['cl'][0]-p['sp'])*(1 if p['home'] else -1) for p in picks if p['sp'] is not None and p['cl'][0] is not None]; mt=[p['to']-p['cl'][1] for p in picks if p['to'] is not None and p['cl'][1] is not None]
print('spread toward us',sum(x>0 for x in mv),'against',sum(x<0 for x in mv),'avg',round(sum(mv)/max(1,len(mv)),2),'| total toward',sum(x>0 for x in mt),'against',sum(x<0 for x in mt),'avg',round(sum(mt)/max(1,len(mt)),2))
o=[(p['sp']-p['op'][0])*(1 if p['home'] else -1) for p in picks if p['sp'] is not None and p['op'][0] is not None]; print('already moved from opener before we saw it, avg pts',round(sum(o)/max(1,len(o)),2)); L=sorted(p['lead'] for p in picks); print('hours to tip median',L[len(L)//2] if L else None)
json.dump(picks,open('/home/claude/bk/news.json','w'))
for p in picks[:6]: print(p)
