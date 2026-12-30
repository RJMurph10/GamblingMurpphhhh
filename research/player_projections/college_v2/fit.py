import os; os.environ['OMP_NUM_THREADS']='1'
import pandas as pd,numpy as np,pickle
from multiprocessing import Pool
from sklearn.ensemble import HistGradientBoostingRegressor as H
OUT,FC,CTX,NEW=pickle.load(open('/tmp/feat.pkl','rb'))
VAR={'A':[x for x in FC+CTX if x not in NEW+['tkp','tfg','txp']],'B':list(dict.fromkeys(FC+CTX+NEW))}
def job(a):
    m,y,vn=a; q,d=OUT[m]; te=d[d.yr==y]
    if len(te)<20: return None
    X=VAR[vn]; lo=te.avg.quantile(.03); tr=q[(q.yr<y)&(q.avg>=lo)]
    if m in('Pass yds','Pass att','Completions','Pass TDs','Interceptions','Pass+Rush yds'): tr=tr[tr.V_>=8]
    if len(tr)>22000: tr=tr.sample(22000,random_state=1)
    cnt=m in('Pass att','Completions','Pass TDs','Interceptions','Carries','Receptions','FGs made','XPs made','Kicking pts')
    kw=dict(loss='poisson' if cnt else 'squared_error',max_iter=150,learning_rate=.05,max_leaf_nodes=12,min_samples_leaf=60,l2_regularization=5,max_features=.6)
    Yt=tr.Y.clip(lower=0) if cnt else tr.Y; fit=lambda A,b,C,n:sum(H(**kw,random_state=s).fit(A,b).predict(C) for s in range(n))/n
    oof=np.zeros(len(tr));g=tr.yr.values%3
    for f in range(3):
        i=g==f
        if i.any() and (~i).any(): oof[i]=fit(tr[X][~i],Yt[~i],tr[X][i],1)
    mu=fit(tr[X],Yt,te[X],3); od=np.argsort(oof);os_=oof[od];oy=tr.Y.values[od];pu=[]; add=cnt and m not in('Pass att','Completions','Carries')
    for a_,l in zip(mu,te.line):
        j=np.searchsorted(os_,a_);K=min(500,len(os_)//6);s=slice(max(0,j-K),j+K);z=oy[s] if add else oy[s]*a_/np.maximum(os_[s],.1);n1=(z<l).sum();n2=(z>l).sum();pu.append((n1+1)/(n1+n2+2))
    pu=np.array(pu)
    if m in('Rush yds','Carries','Longest rush','Rec yds','Receptions','Longest rec','Rush+Rec yds'):
        z=d[(d.yr!=y)] if (d.yr!=y).sum()>200 else d[d.index.isin([])]
        if len(z):
            b=pd.qcut(pd.concat([z.avg,te.avg]),5,labels=False,duplicates='drop').values;zr={i:(z.act.values[b[:len(z)]==i]==0).mean() for i in range(5)};pz=np.nan_to_num(np.array([zr[int(i)] for i in b[len(z):]]));mu=mu*(1-pz);pu=pz+(1-pz)*pu
    t=te[['yr','d','t','n','k','m','pos','line','o','u','act','avg','l3','ng','sl','marg','game_id','ms_rec','ms_car']].copy();t['mu']=mu;t['pu']=pu;t['var']=vn;return t
if __name__=='__main__':
    J=[(m,y,v) for m in OUT for y in(2024,2025,2026) for v in VAR]
    with Pool(2) as p: R=[x for x in p.imap_unordered(job,J) if x is not None]
    pd.concat(R).to_pickle('/tmp/fit.pkl')
