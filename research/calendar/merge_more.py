"""Adds /tmp/more.json (build_more.py) to public/data/past-bets/<year>.json and rebuilds src/data/shared/calendar-past.json's days for the leagues
it touches. A bet already in a year's file (same day, league, player or game, market and side) stays as it is. Safe to run twice."""
import json,os,re,collections,pandas as pd
R='/home/claude/nbaprops/'; m=json.load(open('/tmp/more.json')); F=R+'src/data/shared/calendar-past.json'
et=lambda t:pd.Timestamp(t).tz_convert('America/New_York').strftime('%Y-%m-%d')
esp=lambda i:f'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/{i}.png'
who=lambda s:re.sub('[^a-z]','',s.lower())
def key(b,d): return (b[0],d,who(b[10]),b[6],b[7]) if b[10] else (b[0],d,b[4],b[3],b[6],b[7],b[5] if b[0]=='cfb' else b[2] if b[0]=='mlb' else '')
Y={}; dup=collections.Counter(); added=collections.Counter(); touched=set()
def load(y):
    if y not in Y:
        p=f'{R}public/data/past-bets/{y}.json'; f=json.load(open(p)) if os.path.exists(p) else dict(logos={},bets=[]); Y[y]=[f,{key(b,et(b[1])) for b in f['bets']}]
    return Y[y]
for l,day,v,u,when,gid,aw,hm,rule,mk,sd,line,price,pl,tm,st in m['rows']:
    t=pd.Timestamp(when); t=t.tz_localize('UTC') if t.tzinfo is None else t.tz_convert('UTC'); s=t.strftime('%Y-%m-%dT%H:%MZ')
    if et(s)!=day: s=day+'T23:00Z'
    line=int(line) if line==int(line) else line; price=None if price is None else int(round(price))
    b=[l,s,str(gid),aw,hm,rule,mk,sd,line,price,pl,tm or (None if not pl else ''),v,round(u,4),st]; f,k=load(day[:4]); kk=key(b,day)
    if kk in k: dup[(l,rule)]+=1; continue
    k.add(kk); f['bets'].append(b); added[(l,rule)]+=1; touched.add(l)
    for n in(aw,hm):
        i=m['teams'].get(l,{}).get(n)
        if i: f['logos'].setdefault(l,{}).setdefault(n,esp(i))
for y,(f,_) in sorted(Y.items()):
    f['bets'].sort(key=lambda b:b[1]); t='{"logos":'+json.dumps(f['logos'],separators=(',',':'),ensure_ascii=False)+',"bets":[\n'+',\n'.join(json.dumps(b,separators=(',',':'),ensure_ascii=False) for b in f['bets'])+'\n]}\n'; open(f'{R}public/data/past-bets/{y}.json','w').write(t); print(y,len(f['bets']),round(len(t)/1024),'KB')
P=json.load(open(F)); D={l:{} for l in touched}
for y in range(2018,2027):
    p=f'{R}public/data/past-bets/{y}.json'
    if not os.path.exists(p): continue
    for b in json.load(open(p))['bets']:
        if b[0] in touched: r=D[b[0]].setdefault(et(b[1]),[0,0,0,0.]); r[0 if b[12]>0 else 1 if b[12]<0 else 2]+=1; r[3]+=b[13]
for l in touched: P['leagues'][l]={d:[*r[:3],round(r[3],2)] for d,r in sorted(D[l].items())}
P['updated']='2026-12-28'; json.dump(P,open(F,'w'),separators=(',',':')); print('added',dict(added)); print('already there',dict(dup)); print(os.path.getsize(F))
