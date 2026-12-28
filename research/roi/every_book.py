import gzip,json,numpy as np,pandas as pd,collections
D=pd.read_pickle('nb/D.pkl'); D=D[D.season==2023].copy(); M={'GS':'GSW','NY':'NYK','NO':'NOP','SA':'SAS','UTAH':'UTA','WSH':'WAS'}
def f(x):
    try: return float(str(x).lstrip('ou+'))
    except Exception: return None
MINE={'40':'DraftKings','47':'BetMGM','58':'theScore','52':'Caesars','45':'Caesars','57':'Caesars','48':'Fanatics','37':'FanDuel'}
def load(fn):
    B={}
    for l in gzip.open(fn,'rt'):
        g=json.loads(l); T={t['homeAway']:M.get(t['abbr'],t['abbr']) for t in g['teams']}; day=(pd.Timestamp(g['date'])-pd.Timedelta(hours=5)).strftime('%Y-%m-%d'); o={}
        for b in g.get('books') or []:
            if b['id'] not in MINE: continue
            v=f((((b.get('open') or {}).get('total')) or {}).get('american'))
            if v and 180<v<280: o.setdefault(MINE[b['id']],v)
        B[(day,T.get('home'))]=o
    return B
B=load('n24.gz'); D['k']=[(d.strftime('%Y-%m-%d'),h) for d,h in zip(D.date,D.home)]; D['b']=[B.get(k,{}) for k in D.k]; D=D[D.b.map(len)>=2]; print('games with 2+ books',len(D),collections.Counter(x for b in D.b for x in b))
rec=lambda v:f"{sum(x>0 for x in v)}-{sum(x<0 for x in v)} {100*(sum(x>0 for x in v)/1.1-sum(x<0 for x in v))/max(1,sum(x!=0 for x in v)):+.1f}%"
g0=[];g1=[];only=[];onlyc=[];gap=[];bk=collections.Counter()
for r in D.itertuples():
    med=np.median(list(r.b.values())); b={k:v for k,v in r.b.items() if abs(v-med)<=6}; 
    if len(b)<2: continue
    ref=b.get('DraftKings',r.total_open); e=r.p-ref; s=np.sign(e)
    best=min(b.values()) if e>0 else max(b.values())
    if abs(e)>=8: g0.append(s*(r.t-ref)); g1.append(s*(r.t-best)); gap.append(abs(best-ref))
    else:
        k,v=max(b.items(),key=lambda kv:abs(r.p-kv[1])); e2=r.p-v
        if abs(e2)>=8: s=np.sign(e2); only.append(s*(r.t-v)); onlyc.append(s*(r.t-r.total_close)); bk[k]+=1
print('★ by DraftKings opener: at DK',rec(g0),'| at the best book opener',rec(g1),'avg better',np.mean(gap).round(2)); print('only another book 8+ off:',rec(only),'| those at the close',rec(onlyc),bk)
for lo,hi in((5,8),(6,8)):
    q=[]
    for r in D.itertuples():
        b=r.b; k,v=max(b.items(),key=lambda kv:abs(r.p-kv[1])); e=r.p-v
        if lo<=abs(e)<hi: q.append(np.sign(e)*(r.t-v))
    print(lo,hi,'widest book',rec(q))
