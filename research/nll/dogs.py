import json,subprocess,datetime,collections,math
R='/home/claude/nbaprops'; sh=lambda p:subprocess.check_output(['git','-C',R,'show',p])
G=json.load(open('/tmp/nllm/games.json')); B=[]
for g in G:
    if 'spread' in g and g['hs'] is not None and g['season'] in('2023-24','2024-25'): B.append((g['season'],g['spread'],g.get('hsp'),g.get('asp'),g['hs'],g['as_'],g['phase']))
for w,ph,a,h,A,H,asp,pa,phs,*_ in json.load(open('rows.json')): B.append(('2025-26',-asp,phs,pa,H,A,ph))
f={g['id']:g for g in json.loads(sh('origin/nll-history:seasons/2026-27.json'))['games']}
FULL={'Buffalo Bandits':'BUF','Calgary Roughnecks':'CGY','Colorado Mammoth':'COL','Georgia Swarm':'GA','Halifax Thunderbirds':'HFX','Las Vegas Desert Dogs':'LV','Philadelphia Wings':'PHI','Rochester Knighthawks':'ROC','San Diego Seals':'SD','Saskatchewan Rush':'SSK','Toronto Rock':'TOR','Vancouver Warriors':'VAN','Ottawa Black Bears':'OTT','Oshawa FireWolves':'OSH'}
d=json.loads(sh('origin/props-site:nll/lines-2026-27.json')); by={}
P=lambda s:datetime.datetime.fromisoformat(s.replace('Z','+00:00'))
for s in d['snapshots']:
    if s.get('live') or not s.get('spread'): continue
    k=(s['game'],s['start']); pr=(s['book']=='draftkings',s.get('captured') or '')
    if k not in by or pr>by[k][0]: by[k]=(pr,s)
ng=0
for (gm,st),(pr,s) in by.items():
    a,h=[FULL[x] for x in gm.split(' @ ')]
    c=[g for g in f.values() if g['home']['code']==h and g['away']['code']==a and abs((P(g['date'])-P(st)).total_seconds())<9e4]
    if not c or c[0]['status']!='Complete': ng+=1; continue
    g=c[0]; B.append(('2026-27',s['spread']['home'][0],s['spread']['home'][1],s['spread']['away'][1],g['home']['score'],g['away']['score'],g['phase']))
print('2026-27 without result',ng)
real=[]
for b in B:
    if b[1]: 
        p=b[2] if b[1]>0 else b[3]
        if p and abs(p)>=100: real.append((abs(b[1]),p))
imp=lambda p:-p/(100-p) if p<0 else 100/(100+p)
for z in(1.5,2.5):
    v=[imp(p) for q,p in real if q==z]; m=sum(v)/len(v); print('real dog price',z,len(v),'avg implied',round(m,3),'=',round(-100*m/(1-m)))
D=-135
for nm,fl in(('dog',lambda b:b[1]!=0),('road dog',lambda b:b[1]<0),('home dog',lambda b:b[1]>0)):
  for D in(-125,-150):
    T=collections.OrderedDict(); X=[]
    for b in sorted(B,key=lambda b:b[0]):
        if not fl(b): continue
        m=b[4]-b[5]+b[1]
        if not m: continue
        ok=(m>0)==(b[1]>0); p=b[2] if b[1]>0 else b[3]
        if not p or abs(p)<100: p=D
        u=(100/-p if p<0 else p/100) if ok else -1; e=T.setdefault(b[0],[0,0,0.]); e[0]+=ok;e[1]+=not ok;e[2]+=u; X.append(u)
    n=len(X); mu=sum(X)/n; se=math.sqrt(sum((x-mu)**2 for x in X)/n/n)
    print(nm,D,' '.join(f'{k}:{v[0]}-{v[1]} {v[2]:+.1f}' for k,v in T.items()),f'| {sum(v[0] for v in T.values())}-{sum(v[1] for v in T.values())} {sum(X):+.1f}u {100*mu:+.1f}% [{100*(mu-1.96*se):+.1f},{100*(mu+1.96*se):+.1f}]')
