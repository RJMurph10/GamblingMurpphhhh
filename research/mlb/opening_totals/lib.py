import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
from scipy.special import expit,logit
imp=lambda o:np.where(o<0,-o/(-o+100),100/(o+100)); pay=lambda o:np.where(o<0,100/-o,o/100)
def fitlogit(X,y,off,l2=1e-3,it=30):
    b=np.zeros(X.shape[1])
    for _ in range(it):
        p=expit(off+X@b); W=p*(1-p); H=(X*W[:,None]).T@X+l2*len(y)*np.diag(np.r_[1e-9,np.ones(X.shape[1]-1)])/100; b+=np.linalg.solve(H,X.T@(y-p)-l2*len(y)/100*np.r_[0,b[1:]])
    return b
def show(u,s,t,extra=''):
    u=np.asarray(u,float);s=np.asarray(s)
    if len(u)==0: print(f'{t:36s} none'); return
    se=u.std()/np.sqrt(len(u)); ys=sorted(set(s)); print(f'{t:36s} n={len(u):5d} {(u>0).sum()}-{(u<0).sum()} {u.sum():+7.1f}u {100*u.mean():+5.1f}% z{u.mean()/se if se else 0:4.1f} |',' '.join(f"{str(y)[2:]}:{(s==y).sum()},{u[s==y].sum():+.0f}" for y in ys),extra)
