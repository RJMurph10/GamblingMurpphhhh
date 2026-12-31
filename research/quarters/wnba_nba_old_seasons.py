import json,gzip,subprocess,pandas as pd,numpy as np,glob
def sched(f):
    import pyarrow.parquet as pq
    c=pq.ParquetFile(f).schema.names;p=[x for x in('period_number','period','qtr') if x in c][0]
    d=pd.read_parquet(f,columns=['game_id',p,'home_score','away_score']);g=d.groupby(['game_id',p]).max().unstack();o={}
    for i,r in g.iterrows():
        h=r['home_score'].values;a=r['away_score'].values
        if len(h)>=2: o[str(int(i))]=([h[0],h[1]-h[0]],[a[0],a[1]-a[0]])
    return o
R=[]
for y in range(2018,2024):
    S=sched(f'sc/wp{y}.parquet');n=0
    raw=subprocess.run(['git','-C','/home/claude/nbaprops','show',f'origin/wnba-history:{y}.jsonl.gz'],capture_output=True).stdout
    for l in gzip.decompress(raw).decode().splitlines():
        g=json.loads(l);s=S.get(g['id']);c=g.get('close') or [None]
        if s and c[0] is not None and g['type']!=1: R.append((y,c[0],c[1],s[0][0]-s[1][0],sum(s[0][:2])-sum(s[1][:2]),s[0][0]+s[1][0],sum(s[0][:2])+sum(s[1][:2])));n+=1
    print(y,len(S),n)
W=pd.DataFrame(R,columns='y fs ft m1 mh t1 th'.split())
def rep(nm,k,m,need): 
    x=W[k];v=x[m];print(nm,len(x),f'win {np.mean(v>0):.1%} tie {np.mean(v==0):.1%} of decided {np.mean(v[v!=0]>0):.1%} (needs {need:.1%})',{y:f'{np.mean(g[g!=0]>0):.0%}/{len(g)}' for y,g in v.groupby(x.y)})
imp=lambda p:100/(p+100) if p>0 else -p/(-p+100)
rep('1H ML home dogs 0.5-2.5',(W.fs>0)&(W.fs<=2.5),'mh',imp(105));rep('1H ML home dogs 2.5-4.5',(W.fs>2.5)&(W.fs<=4.5),'mh',imp(136));rep('home dogs 4.5-8.5',(W.fs>4.5)&(W.fs<=8.5),'mh',imp(180));rep('8.5+',(W.fs>8.5),'mh',imp(285))
W['m1a']=-W.m1;rep('1Q ML road dogs 8.5+',W.fs<=-8.5,'m1a',imp(220))
for a,b,ln in((.5,2.5,.5),(2.5,4.5,2),(4.5,8.5,3.5)):
    x=W[(W.fs>a)&(W.fs<=b)];v=x.mh+ln;print('1H spread home dog',a,b,f'+{ln}',(v>0).sum(),(v<0).sum(),f'{np.mean(v[v!=0]>0):.1%}')

N=[]
for y in('2022-23','2023-24'):
    L={}
    for l in json.load(open(f'ph/nba-lines/nba-lines-{y}.json')): L[l['id']]=l['close']
    for l in gzip.open(f'ph/nba/{y}.jsonl.gz','rt'):
        d=json.loads(l);c=L.get(d['id']);s=d.get('ls')
        if c and s and c[0] is not None and len(s['home'])>3: h,a=s['home'],s['away'];N.append((y,c[0],c[1],h[0]-a[0],h[0]+h[1]-a[0]-a[1],h[0]+a[0],0))
W=pd.DataFrame(N,columns='y fs ft m1 mh t1 th'.split());print('NBA',len(W));W['m1a']=-W.m1;W['mha']=-W.mh
import t3;d=t3.load('nba');q=d[(d.per=='firstquarter')&(d.fs<-4.5)&(d.fs>=-8.5)];print('nba price',q.dk_ma.median(),'24-26 decided',(q.a>q.h).sum(),(q.a<q.h).sum())
rep('NBA 1Q ML road dogs 4.5-8.5',(W.fs<-4.5)&(W.fs>=-8.5),'m1a',imp(q.dk_ma.median()));q=d[(d.per=='firstquarter')&(d.fs<-8.5)];rep('NBA 1Q ML home favs 8.5+',(W.fs<-8.5),'m1',imp(q.dk_mh.median()))
q=d[(d.per=='firsthalf')&(d.fs<-4.5)&(d.fs>=-8.5)];rep('NBA 1H ML road dogs 4.5-8.5',(W.fs<-4.5)&(W.fs>=-8.5),'mha',imp(q.dk_ma.median()))
