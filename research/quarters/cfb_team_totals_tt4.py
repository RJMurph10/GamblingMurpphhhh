import pandas as pd,numpy as np,json,re,collections
from t3 import dec
from sklearn.linear_model import Ridge
m=pd.read_parquet('/tmp/cf/m.parquet',columns=['home_id','home_display_name','away_id','away_display_name']);nm={};
for a,b in(('home_id','home_display_name'),('away_id','away_display_name')): nm.update({int(i):n for i,n in zip(m[a],m[b]) if i==i})
k=lambda s:re.sub('[^a-z]','',s.lower().replace('state','st'));rev={k(n):i for i,n in nm.items()}
G=[]
for y in range(2013,2024):
    for r in json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json')): G.append((y,r[2],int(r[3]),int(r[4]),r[5],r[6],r[7],r[8],r[9],r[0]))
d=pd.read_pickle('cfbtt.pkl');miss=collections.Counter()
def tid(n):
    i=rev.get(k(n))
    if i is None: miss[n]+=1;return -abs(hash(n))%10**7*-1+10**7
    return i
for r in d.itertuples(): 
    s=next((getattr(r,b+'_s') for b in('dk','co','fd','op') if getattr(r,b+'_s')==getattr(r,b+'_s') and getattr(r,b+'_s') is not None),None);t=next((getattr(r,b+'_t') for b in('dk','co','fd','op') if getattr(r,b+'_t')==getattr(r,b+'_t') and getattr(r,b+'_t') is not None),None)
    G.append((r.season,r.t,None,None,r.fa,r.fh,0,s,t,r.id,r.an,r.hn))
g=pd.DataFrame(G,columns='y t a h pa ph neu sp tot id an hn'.split())
# which id is away/home in the season files: position 3,4 -> check with names
e=g[g.y<2024].head(3);print([(nm.get(int(x.a)),nm.get(int(x.h)),x.pa,x.ph,x.sp) for x in e.itertuples()])
g.loc[g.y>=2024,'a']=[tid(n) for n in g[g.y>=2024].an];g.loc[g.y>=2024,'h']=[tid(n) for n in g[g.y>=2024].hn];print('unmatched',miss.most_common(12),len(miss))
g['t']=pd.to_datetime(g.t,utc=True,format='ISO8601');g=g.sort_values('t').reset_index(drop=True);g[['pa','ph','sp','tot']]=g[['pa','ph','sp','tot']].astype(float);g=g.dropna(subset=['pa','ph'])
# sequential offence / defence ratings; carry 60% over
def run(lr=.09,carry=.6):
    O=collections.defaultdict(float);D=collections.defaultdict(float);n=collections.Counter();R=collections.defaultdict(list);RD=collections.defaultdict(list);yr=None;mu=28.;out=[]
    for r in g.itertuples():
        if r.y!=yr:
            for z in(O,D):
                for i in z: z[i]*=carry
            yr=r.y;n.clear();R.clear();RD.clear()
        hf=0 if r.neu else 1.4
        eh=mu+O[r.h]+D[r.a]+hf;ea=mu+O[r.a]+D[r.h]-hf
        w=lambda v:(np.average(v,weights=[.85**i for i in range(len(v))][::-1])*len(v)/(len(v)+4)) if v else 0.
        for i,j,e,p,home,sp in((r.h,r.a,eh,r.ph,1,r.sp),(r.a,r.h,ea,r.pa,0,-r.sp if r.sp==r.sp else np.nan)):
            out.append((r.y,r.id,home,i,j,p,e,n[i],n[j],w(R[i]),w(RD[j]),sp,r.tot))
        if r.tot==r.tot and r.sp==r.sp:
            ih,ia=(r.tot-r.sp)/2,(r.tot+r.sp)/2;R[r.h].append(r.ph-ih);RD[r.a].append(r.ph-ih);R[r.a].append(r.pa-ia);RD[r.h].append(r.pa-ia)
        for i,j,e,p in((r.h,r.a,eh,r.ph),(r.a,r.h,ea,r.pa)):
            q=lr*(1.7 if n[i]<4 else 1);x=np.clip(p-e,-28,28);O[i]+=q*x;D[j]+=q*x
        n[r.h]+=1;n[r.a]+=1;mu+=.002*(r.ph+r.pa-eh-ea)
    return pd.DataFrame(out,columns='y id home team opp pts e n no form dform sp tot'.split())
S=run();S['imp']=(S.tot-S.sp)/2;S['res']=S.pts-S.imp;S['d']=S.e-S.imp;S.to_pickle('cfbS.pkl')
z=S[S.imp.notna()&(S.n>=2)&(S.no>=2)];o=z[z.y<2024]
print('fit miss',(z.pts-z.e).abs().mean().round(2),'line miss',z.res.abs().mean().round(2))
for c in('d','form','dform'): print(c,'corr with points beyond the line: 2013-23',o[c].corr(o.res).round(4),'2024-26',z[z.y>=2024][c].corr(z[z.y>=2024].res).round(4),{int(y):round(v[c].corr(v.res),3) for y,v in z.groupby('y')})
X=['d','form','dform'];M=Ridge(1).fit(o[X],o.res);print('weights',dict(zip(X,M.coef_.round(3))));S['ad']=M.predict(S[X].fillna(0))
L=pd.read_pickle('cfbttP.pkl');L['home']=L.home.astype(int);L=L.merge(S[['id','home','e','d','form','dform','ad','n','no']],on=['id','home'],how='left');print('joined',L.ad.notna().mean())
L['g']=L.imp+L.ad-L.line
def rep(z,c): return f"{(z[c]>0).sum()}-{(z[c]<0).sum()} {z[c].mean():+.1%} "+' '.join(f"{int(s)%100}:{q[c].mean():+.0%}({len(q)})" for s,q in z.groupby('season'))
L['raw']=L.e-L.line
for b in('dk','op','fd'):
    z=L[(L.bk==b)&(L.n>=2)&(L.no>=2)]
    for c,T in(('raw',(3,5,7,10)),('g',(.5,1,1.5,2)),('form',(2,4,6)),('dform',(2,4,6))):
        for t in T: print(b,c,t,'over',rep(z[z[c]>t],'ro'),'| under',rep(z[z[c]<-t],'ru'))
