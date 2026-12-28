import numpy as np,pandas as pd,math
from scipy.stats import poisson
d=pd.read_pickle('/home/claude/rs/soc.pkl'); d=d[d.status=='STATUS_FULL_TIME'].reset_index(drop=True)
G=np.arange(13)
gr=np.arange(.15,5.01,.05); PM=np.array([poisson.pmf(G,l) for l in gr])
DI=1.08
def mat(lh,la):
    m=np.outer(poisson.pmf(G,lh),poisson.pmf(G,la)); m[np.diag_indices(13)]*=DI; return m/m.sum()
T=np.add.outer(G,G); S=np.subtract.outer(G,G)
# lookup table: all (lh,la)
n=len(gr); M=np.einsum('ik,jl->ijkl',PM,PM); M[:,:,G,G]*=DI; M/=M.sum((2,3),keepdims=True)
PH=(M*(S>0)).sum((2,3)); PA=(M*(S<0)).sum((2,3))
TOT=np.stack([(M*(T==t)).sum((2,3)) for t in range(25)],-1); SUP=np.stack([(M*(S==s)).sum((2,3)) for s in range(-12,13)],-1)
def ou(line):  # fair no-push over prob for each grid cell
    parts=[line] if (line*2)%1==0 else [line-.25,line+.25]
    w=sum(TOT[...,np.arange(25)>p].sum(-1) for p in parts); l=sum(TOT[...,np.arange(25)<p].sum(-1) for p in parts); return w/(w+l)
OU={}
def implied(ph,pa,line,po):
    k=round(line*4)/4
    if k not in OU: OU[k]=ou(k)
    e=(PH-ph)**2+(PA-pa)**2+(OU[k]-po)**2; i,j=np.unravel_index(e.argmin(),e.shape); return gr[i],gr[j],e[i,j]
r=np.full((len(d),3),np.nan)
for i,(ph,pa,l,po) in enumerate(d[['ph','pa','ct','cpo']].values):
    if ph==ph and l==l and 1<=l<=6: r[i]=implied(ph,pa,l,po)
d['mh'],d['ma'],d['me']=r.T; d.loc[d.me>.004,['mh','ma']]=np.nan
# opener implied
for p in('o_','d_'):
    for c in('h','a'): d[p+'opml'+c]=d[p+'oml'+c]
O=np.full((len(d),2),np.nan)
for i,g in enumerate(d.to_dict('records')):
    for p in('d_','o_'):
        x=(g[p+'omlh'],g[p+'od'],g[p+'omla']); u=(g[p+'otot'],g[p+'oov'],g[p+'oun'])
        if all(v==v for v in x+u):
            mg=sum(1/v for v in x); mu=1/u[1]+1/u[2]
            if 1.01<mg<1.16 and 1.01<mu<1.16 and 1<=u[0]<=6:
                a,b,e=implied(1/x[0]/mg,1/x[2]/mg,u[0],1/u[1]/mu)
                if e<.004: O[i]=a,b; d.loc[i,'bk']=p
                break
d['oh'],d['oa']=O.T
d['day']=(d.dt-d.dt.min()).dt.total_seconds()/86400
print('me ok',d.mh.notna().sum(),'openers',d.oh.notna().sum())
def rate(y1,y2,hl,lam,carry_teams=None):
    out=np.full((len(d),2),np.nan); cnt=np.zeros((len(d),2))
    for lg,g in d.groupby('lg'):
        ix=g.index.values; ts=sorted(set(g.home)|set(g.away)); K={t:i for i,t in enumerate(ts)}; N=len(ts)
        h=g.home.map(K).values;a=g.away.map(K).values;Y1=y1[ix];Y2=y2[ix];dy=g.day.values; sea=g.season.values
        wk=(dy//3.5).astype(int)
        for w in np.unique(wk):
            q=np.where(wk==w)[0]; t0=dy[q].min(); tr=np.where((dy<t0-.15)&(dy>t0-800)&~np.isnan(Y1))[0]
            if len(tr)<60: continue
            W=.5**((t0-dy[tr])/hl); m=len(tr)
            # params: mu, home, att N, def N ; home goals = mu+home+att_h+def_a ; away = mu+att_a+def_h
            P=2+2*N; A=np.zeros((P,P)); B=np.zeros(P)
            X=np.zeros((2*m,P)); X[:,0]=1; X[:m,1]=1; r_=np.arange(m)
            X[r_,2+h[tr]]=1; X[r_,2+N+a[tr]]=1; X[m+r_,2+a[tr]]=1; X[m+r_,2+N+h[tr]]=1
            WW=np.r_[W,W]; XW=X*WW[:,None]; A=XW.T@X; A[np.arange(2,P),np.arange(2,P)]+=lam; A[1,1]+=1e-6
            b=np.linalg.solve(A,XW.T@np.r_[Y1[tr],Y2[tr]])
            out[ix[q],0]=b[0]+b[1]+b[2+h[q]]+b[2+N+a[q]]; out[ix[q],1]=b[0]+b[2+a[q]]+b[2+N+h[q]]
            nn=np.bincount(np.r_[h[tr],a[tr]],W.repeat(1).tolist()*2,N); cnt[ix[q],0]=nn[h[q]]; cnt[ix[q],1]=nn[a[q]]
    return out,cnt.min(1)
g1,_=rate(d.hs.values.astype(float),d.as_.values.astype(float),240,6.); d['gh'],d['ga']=g1.T
g2,c=rate(d.mh.values,d.ma.values,45,.35); d['kh'],d['ka']=g2.T; d['cnt']=c
d.to_pickle('/home/claude/rs/soc2.pkl')
np.savez('/home/claude/rs/grid.npz',gr=gr,TOT=TOT,SUP=SUP,PH=PH,PA=PA)
m=d.oh.notna()&d.kh.notna()&d.mh.notna(); x=d[m]
for a,b in(('g','goals'),('k','market')):
    for n1,f in(('total',lambda p:x[p+'h']+x[p+'a']),('sup',lambda p:x[p+'h']-x[p+'a'])):
        t=(x.hs+x.as_) if n1=='total' else x.hs-x.as_
        X=np.c_[np.ones(len(x)),f('o'),f(a)-f('o')]; co,res,_,_=np.linalg.lstsq(X,t,rcond=None); s=np.sqrt(((t-X@co)**2).sum()/(len(x)-3)*np.linalg.inv(X.T@X)[2,2])
        mv=f('m')-f('o'); print(b,n1,'coef on (model-open) for result %.3f (t=%.1f)'%(co[2],co[2]/s),'corr with line move %.3f'%np.corrcoef(f(a)-f('o'),mv)[0,1],len(x))
