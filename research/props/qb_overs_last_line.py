import json,subprocess,gzip,io,re,collections,datetime as D,unicodedata
def N(s): s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower(); return re.sub('[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?','',s))
pay=lambda p:p/100 if p and p>0 else 100/-(p or -110)
rec=lambda v:f"{sum(x>0 for x in v)}-{sum(x<0 for x in v)} {sum(v):+.1f}u {100*sum(v)/max(1,len(v)):+.1f}%"
R='/home/claude/nbaprops'
def hist(y):
    raw=subprocess.run(['git','show',f'origin/props-history:nfl/{y}.jsonl.gz'],capture_output=True,cwd=R).stdout
    return [json.loads(l) for l in gzip.open(io.BytesIO(raw),'rt')]
h=hist(2025); print(json.dumps(h[5]['box'])[:300])
print([k for k in h[5]], {k:type(v).__name__ for k,v in h[5].items()})
import sys
res=collections.defaultdict(list); miss=0
for y in(2024,2025,2026):
    H={ (g['date'],g['name']):g for g in hist(y)}
    P=json.loads(subprocess.run(['git','show',f'origin/props-site:nfl/qb-stars-{y}.json'],capture_output=True,text=True,cwd='/home/claude/ps').stdout)['picks']
    for p in P:
        g=H.get((p[0],p[1]))
        if not g: miss+=1; continue
        nm={}; 
        for src in('players','box','athletes','names'):
            v=g.get(src)
            if isinstance(v,dict):
                for i,x in v.items(): nm[N(x if isinstance(x,str) else (x.get('name') or x.get('n') or '') if isinstance(x,dict) else x[0])]=str(i)
            if isinstance(v,list):
                for x in v:
                    if isinstance(x,dict): nm[N(x.get('name') or x.get('n') or '')]=str(x.get('id') or x.get('a'))
        a=nm.get(N(p[2])); cl=None
        if a:
            for b in g['books'].values():
                for r in b['rows']:
                    if r['a']==a and r['t'].startswith('Total Passing Yards') and r.get('op') and r['op'][0]==p[4] and (r['op'][1] or r['op'][2] or r.get('px')) and r.get('cur') and r['cur'][0]: cl=r['cur'][0]
        if cl is None: miss+=1; continue
        tier='★★★ 12%+' if p[6]/p[4]-1>=.12 else '8-12%'
        g_=lambda L:pay(p[5]) if p[7]>L else -1. if p[7]<L else 0.
        res[(tier,y)].append((g_(p[4]),g_(cl),p[6]/cl-1,cl-p[4]))
print('no closing line',miss)
for t in('★★★ 12%+','8-12%'):
    allv=[]
    for y in(2024,2025,2026):
        v=res[(t,y)]; allv+=v; c=.12 if '12%+' in t and t[0]=='★' else .08
        k=[x for x in v if x[2]>=c]
        print(t,y,len(v),'opener',rec([x[0] for x in v]),'| last line',rec([x[1] for x in v]),'| still that far off',rec([x[1] for x in k]),'avg move against',round(sum(x[3] for x in v)/max(1,len(v)),1))
    print(t,'ALL opener',rec([x[0] for x in allv]),'| last line',rec([x[1] for x in allv]),'| still off',rec([x[1] for x in allv if x[2]>=c]))
