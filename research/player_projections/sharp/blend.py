import pandas as pd,numpy as np,sys
from scipy.optimize import minimize
from scipy.special import expit,logit
pay=lambda o:np.where(np.asarray(o,float)<0,100/-np.asarray(o,float),np.asarray(o,float)/100)
def fit(X,y,off,l2):
    f=lambda b:(-(y*np.log(expit(off+X@b)+1e-12)+(1-y)*np.log(1-expit(off+X@b)+1e-12)).sum()+l2@(b*b),-(X.T@(y-expit(off+X@b)))+2*l2*b)
    return minimize(f,np.zeros(X.shape[1]),jac=True,method='L-BFGS-B').x
def rec(q,g='gid'):
    if len(q)<10:return f'{len(q)} bets'
    b=q.groupby(g).r.agg(['sum','count']);se=196*np.sqrt(((b['sum']-q.r.mean()*b['count'])**2).sum())/len(q)
    return f'{(q.r>0).sum()}-{(q.r<0).sum()} {q.r.sum():+.1f}u {100*q.r.mean():+.1f}% (±{se:.0f})'
