import pickle,json,gzip,numpy as np,math,sys
from scipy.optimize import minimize
from scipy.stats import norm
R=pickle.load(open('R2.pkl','rb'));T=json.load(gzip.open('/home/claude/nbaprops/scripts/bracket/tournaments.json.gz','rt'))
FE=['cap25','cap15','log','win','r60','off','dfn','elo','net','eo','ed','nolk','efg_o','efg_d','to_o','to_d','or_o','or_d','ft_o','ft_d','out','star','tempo','r3','ftp','cur','prev','prev2','seed','home']
def table(lg):
    X=[];Y=[];M=[]
    for y in range(2003,2027):
        t=T.get(f'{lg}{y}')
        if not t: continue
        r=R[(lg,y)];pr=R.get((lg,y-1),{});p2=R.get((lg,y-2),{})
        def vec(i):
            id_=t['teams'][i][0];o=[]
            for f in FE[:-5]: o.append(r[f].get(id_,np.nan) if f in r else np.nan)
            return np.array(o+[t['teams'][i][3],t['teams'][i][4],p2.get('cap25',{}).get(id_,-8.),-math.log(t['teams'][i][2])])
        V=[vec(i) for i in range(64)]
        for a,b,m,h in t['games']: X.append(np.r_[V[a]-V[b],h]);Y.append(y);M.append(m)
    return np.array(X,float),np.array(Y),np.array(M,float)
D={lg:table(lg) for lg in'mw'}
def logit(X,m,l2=1.,w=None):
    y=(m>0)*1.;X=np.r_[X,-X];y=np.r_[y,1-y];s=X.std(0)+1e-9;Z=X/s;g=2*y-1;ww=np.ones(len(y)) if w is None else np.r_[w,w]
    f=lambda b:(ww*np.logaddexp(0,-g*(Z@b))).sum()+l2*(b@b);d=lambda b:-(Z.T@(ww*g/(1+np.exp(g*(Z@b)))))+2*l2*b
    b=minimize(f,np.zeros(X.shape[1]),jac=d,method='BFGS').x/s;return lambda Q:1/(1+np.exp(-Q@b)),b
def marg(X,m,l2=20.,cap=30):
    s=X.std(0)+1e-9;Z=np.r_[X,-X]/s;y=np.clip(np.r_[m,-m],-cap,cap);b=np.linalg.solve(Z.T@Z+2*l2*np.eye(X.shape[1]),Z.T@y)/s
    e=np.r_[X,-X]@b;k=minimize(lambda q:-np.log(np.clip(norm.cdf(e*np.exp(q[0])*np.sign(np.r_[m,-m])),1e-9,1)).sum(),[-2.3],method='Nelder-Mead').x[0];return lambda Q:norm.cdf(Q@b*np.exp(k)),b
def run(lg,c,fit,lo=2010,start=2003,**kw):
    X,Y,M=D[lg];j=[FE.index(q) for q in c];out={}
    ok=~np.isnan(X[:,j]).any(1)
    for t in range(lo,2027):
        a,b=(Y<t)&(Y>=start)&ok,(Y==t)
        if not b.any(): continue
        p,_=fit(X[a][:,j],M[a],**kw);q=np.clip(p(np.nan_to_num(X[b][:,j])),.005,.995);out[t]=(q,M[b]>0)
    return out
def ll(o,yrs=None): 
    z=[-np.log(np.where(w,q,1-q)) for t,(q,w) in o.items() if not yrs or t in yrs];return np.concatenate(z)
if __name__=='__main__':
    B=['cur','prev','seed','home'];S={'now':B,'cap15':['cap15','prev','seed','home'],'log':['log','prev','seed','home'],'elo':['elo','seed','home'],'cur+elo':['cur','elo','seed','home'],'cur+win':['cur','win','prev','seed','home'],'cur+prev2':['cur','prev','prev2','seed','home'],'off/def pts':['off','dfn','prev','seed','home'],'r60+':['cur','r60','prev','seed','home']}
    BX={'net':['net','prev','seed','home'],'net+cur':['net','cur','prev','seed','home'],'eo,ed':['eo','ed','prev','seed','home'],'nolk':['nolk','prev','seed','home'],'nolk+net':['nolk','net','prev','seed','home'],'net+out':['net','out','prev','seed','home'],'cur+out':['cur','out','prev','seed','home'],'net+star':['net','star','prev','seed','home'],'8 factors':['efg_o','efg_d','to_o','to_d','or_o','or_d','ft_o','ft_d','prev','seed','home'],'net+8':['net','efg_o','efg_d','to_o','to_d','or_o','or_d','ft_o','ft_d','prev','seed','home'],'net+style':['net','tempo','r3','ftp','prev','seed','home'],'net+def':['net','ed','prev','seed','home']}
    for lg in'mw':
        lo=2010
        base=run(lg,B,logit);bl=ll(base);print(f'== {lg} scores only, tested 2010-26, games {len(bl)}, now {bl.mean():.4f}')
        for n,c in S.items():
            for fn,f in(('logit',logit),('margin',marg)):
                z=ll(run(lg,c,f));d=z-bl;print(f'  {n:14}{fn:7}{z.mean():.4f}  diff {d.mean():+.4f} (se {d.std()/len(d)**.5:.4f})')
        lo,st=(2010,2005) if lg=='m' else (2021,2017)
        base=run(lg,B,logit,lo);bl=ll(base);print(f'== {lg} box scores, tested {lo}-26, games {len(bl)}, now {bl.mean():.4f}')
        for n,c in {'now, short':B,**BX}.items():
            for fn,f in(('logit',logit),('margin',marg)):
                z=ll(run(lg,c,f,lo,st));d=z-bl;print(f'  {n:14}{fn:7}{z.mean():.4f}  diff {d.mean():+.4f} (se {d.std()/len(d)**.5:.4f})')
