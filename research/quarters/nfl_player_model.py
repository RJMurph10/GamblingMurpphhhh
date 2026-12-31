import pandas as pd,numpy as np,json,glob,re,collections
n=lambda s:re.sub(r'(jr|sr|ii|iii|iv)$','',re.sub(r'[^a-z ]','',s.lower()).strip()).replace(' ','')
S=pd.read_pickle('/tmp/q/nfs.pkl');P=pd.read_parquet('/home/claude/nfv/players.parquet');G=pd.read_csv('/home/claude/nfv/games.csv');esp={str(int(a)):b for a,b in zip(G.espn,G.game_id) if a==a}
K={'Rush yds':'rush','Rec yds':'rec','Pass yds':'pass'};rid={}
for y in(2023,2024,2025,2026):
    for r in pd.read_parquet(f'/home/claude/nfv/roster_weekly_{y}.parquet')[['team','full_name','gsis_id']].drop_duplicates().itertuples(): rid[(y,r.team,n(r.full_name))]=r.gsis_id
F={}
fix={'WSH':'WAS','LAR':'LA','JAC':'JAX'}
for y in(2023,2024,2025,2026):
    for f in glob.glob(f'/tmp/q/site/nfl/{y}/*.json'):
        for g in json.load(open(f)):
            gid=esp.get(str(g['id']))
            for p in g['props']:
                if p[2] in K and p[3] is not None:
                    i=rid.get((y,fix.get(p[1],p[1]),n(p[0])))
                    if i and gid: F[(gid,i,K[p[2]])]=p[3]
print(len(F),collections.Counter((k[0][:4],k[2]) for k in F))
ix=S.set_index(['game_id','id','k'])[['y1','y2','y3','y4']]
T=pd.DataFrame([(*k,v) for k,v in F.items()],columns=['game','id','k','full']);T=T.join(ix,on=['game','id','k']).fillna(0);T['season']=T.game.str[:4].astype(int);T['q1']=T.y1;T['h1']=T.y1+T.y2;T['2q']=T.y2;T['3q']=T.y3;T['4q']=T.y4
A=pd.read_pickle('/tmp/q/nfr.pkl');A=A[(A.season==2025)&(A.book=='ESPN BET')];B=pd.read_pickle('/tmp/q/nfr26.pkl');U=pd.read_pickle('/tmp/q/nfr.pkl');U=U[(U.season==2026)&(U.nl==1)].copy();U['o']=U.u=-115
def prob(tr,full,L,per):
    # past games with a similar full-game line: chance of over / under this number (shares, scaled to this line)
    w=np.exp(-.5*((np.log(tr.full+3)-np.log(full+3))/.18)**2);v=(tr[per]*(full+3)/(tr.full+3));v=v.where(tr[per]!=0,0)
    return (w*(v>L)).sum()/w.sum(),(w*(v<L)).sum()/w.sum()
dec=lambda p:1+(p/100 if p>0 else 100/-p)
def run(X,yr,name):
    X=X.merge(T[['game','id','k','full']],on=['game','id','k']);o=[]
    for r in X.itertuples():
        if r.o!=r.o or r.u!=r.u or r.o is None or r.u is None: continue
        tr=TR[(yr,r.k)];po,pu=prob(tr,r.full,r.line,r.per);pp=max(0,1-po-pu)
        eo=po*(dec(r.o)-1)-pu;eu=pu*(dec(r.u)-1)-po;s,e=('o',eo) if eo>eu else ('u',eu)
        win=r.act>r.line if s=='o' else r.act<r.line;push=r.act==r.line
        o.append((r.per,r.k,s,e,0 if push else (dec(getattr(r,s))-1 if win else -1),r.game,r.id,r.book))
    o=pd.DataFrame(o,columns='per k s e u game id book'.split())
    for c in(0,.05,.1):
        z=o[o.e>c].sort_values('e',ascending=False).drop_duplicates(['game','id','k','per'])
        print(name,f'edge>{c:.0%}',{k:(len(v),f'{v.u.mean():+.1%}') for k,v in z.groupby(['per','k'])},'ALL',len(z),f'{z.u.mean():+.1%}','overs',(z.s=='o').sum(),f"{z[z.s=='o'].u.mean():+.1%}",'unders',f"{z[z.s=='u'].u.mean():+.1%}")
    return o
TR={(y,k):T[(T.season<y)&(T.k==k)] for y in(2025,2026) for k in('rush','rec','pass')}
run(A[A.when=='cur'],2025,'2025 last');run(A[A.when=='op'],2025,'2025 open')
b=B[B.book.isin(['draftkings','fanduel','espnbet'])];run(b[b.when=='cur'],2026,'2026 best of books');run(b[b.when=='op'],2026,'2026 first seen')
run(U[U.when=='cur'],2026,'2026 all wks @-115')
# disagreeing books: over at the lowest number, under at the highest
c=b[(b.when=='cur')&b.o.notna()&b.u.notna()];q=[]
for k,g in c.groupby(['game','id','k','per']):
    if len(g)<2 or g.line.max()==g.line.min(): continue
    lo=g.loc[g.line.idxmin()];hi=g.loc[g.line.idxmax()];gap=(hi.line-lo.line)
    q.append((k[3],k[2],gap,0 if lo.act==lo.line else dec(lo.o)-1 if lo.act>lo.line else -1,0 if hi.act==hi.line else dec(hi.u)-1 if hi.act<hi.line else -1))
q=pd.DataFrame(q,columns='per k gap over under'.split());print(q.groupby(['per','k']).agg(n=('gap','size'),gap=('gap','median'),over=('over','mean'),under=('under','mean')).round(3).to_string());z=q[q.gap>=q.groupby(['per','k']).gap.transform('median')];print('bigger gaps',len(z),z.over.mean().round(3),z.under.mean().round(3))
print('######')
a=run(A[A.when=='cur'],2025,'x').assign(y=2025);bb=run(b[b.when=='cur'],2026,'x').assign(y=2026);ao=run(A[A.when=='op'],2025,'x').assign(y=2025);bo=run(b[b.when=='op'],2026,'x').assign(y=2026)
print('######2');rng=np.random.default_rng(1)
for nm,Z in(('last',pd.concat([a,bb])),('first',pd.concat([ao,bo]))):
    for per,k in(('q1','pass'),('h1','rec'),('h1','pass'),('q1','rush'),('q1','rec')):
        for c in(0,.05):
            z=Z[(Z.per==per)&(Z.k==k)&(Z.e>c)].sort_values('e',ascending=False).drop_duplicates(['game','id']);gp=z.groupby('game').u.sum();bs=[gp.sample(frac=1,replace=True,random_state=i).sum()/len(z) for i in range(600)]
            print(nm,per,k,f'edge>{c:.0%}',f'{(z.u>0).sum()}-{(z.u<0).sum()}',f'{z.u.sum():+.1f}u {z.u.mean():+.1%}',{y:f'{(v.u>0).sum()}-{(v.u<0).sum()} {v.u.mean():+.0%}' for y,v in z.groupby('y')},{s:f'{len(v)} {v.u.mean():+.0%}' for s,v in z.groupby('s')},f'95%: {np.quantile(bs,.025):+.0%} to {np.quantile(bs,.975):+.0%}')
