import pandas as pd,numpy as np,json
from t3 import dec
from sklearn.ensemble import HistGradientBoostingClassifier as H
rows=[]
for y in range(2013,2024):
    for r in json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json')): rows.append([y]+r[:12])
o=pd.DataFrame(rows);print(o.head(3).to_string());print(o.groupby(0).size().to_dict())
o=o[o[9].notna()&o[10].notna()]
A=[]
for h in(1,0): A.append(pd.DataFrame(dict(y=o[0],id=o[1],home=h,sp=o[9]*(1 if h else -1),tot=o[10],pts=o[7] if h else o[6],neu=o[8])))
A=pd.concat(A);A['sp']=A.sp.astype(float);A['tot']=A.tot.astype(float);A['imp']=(A.tot-A.sp)/2;A['pts']=A.pts.astype(float);A=A[A.tot.between(30,95)];A.to_pickle('cfbold.pkl')
print('check: mean pts',A.pts.mean(),'imp',A.imp.mean(),'corr',A.pts.corr(A.imp))
print('2013-23 points against implied number, by spread')
for a,z in((-70,-45),(-45,-35),(-35,-28),(-28,-21),(-21,-14),(-14,-7),(-7,0),(0,7),(7,14),(14,21),(21,28),(28,70)):
    v=A[(A.sp>=a)&(A.sp<z)];L=np.floor(v.imp)+.5;print(a,z,len(v),'pts-imp',(v.pts-v.imp).mean().round(2),'over',f'{(v.pts>v.imp).sum()}-{(v.pts<v.imp).sum()} {(v.pts>v.imp).sum()/(v.pts!=v.imp).sum():.1%}')
v=A[A.sp<=-28];print('fav 28+ by year',{y:f'{(q.pts>q.imp).sum()}-{(q.pts<q.imp).sum()}' for y,q in v.groupby('y')})
v=A[A.imp>=38];print('implied 38+ by year',{y:f'{(q.pts>q.imp).sum()}-{(q.pts<q.imp).sum()}' for y,q in v.groupby('y')})
print('by half-point line 10-45 : chance over, all teams with implied within .75');
F=['line','lr','imp','sp','tot','home']
def model(tr,seeds=4):
    M=[]
    for s in range(seeds):
        g=np.random.default_rng(s);Z=[];Y=[]
        for j in range(8):
            L=np.maximum(np.floor(tr.imp.values+g.normal(0,2.5,len(tr)))+.5,2.5);Z.append(pd.DataFrame(dict(line=L,lr=L-tr.imp.values,imp=tr.imp.values,sp=tr.sp.values,tot=tr.tot.values,home=tr.home.values)));Y.append(tr.pts.values>L)
        M.append(H(max_iter=200,learning_rate=.05,max_leaf_nodes=16,min_samples_leaf=400,l2_regularization=5,monotonic_cst=[0,-1,1,0,0,0],random_state=s).fit(pd.concat(Z)[F],np.concatenate(Y)))
    return M
L=pd.read_pickle('cfbttL.pkl');M=model(A)
def P(x,l): return np.mean([m.predict_proba(pd.DataFrame(dict(line=l,lr=l-x.imp,imp=x.imp,sp=x.sp,tot=x.tot,home=x.home.astype(int)))[F])[:,1] for m in M],axis=0)
# whole-number lines: push possible
L['pu']=np.where(L.line%1==0,0,0.);hi=P(L,L.line+np.where(L.line%1==0,.5,0));lo=P(L,L.line-np.where(L.line%1==0,.5,0));L['po']=hi;L['pun']=1-lo;L['p']=hi/(hi+1-lo)
l=lambda p:np.log(p/(1-p));L['mix']=1/(1+np.exp(-(l(L.p)+l(L.b))/2));L.to_pickle('cfbttP.pkl')
def rep(z,c): return f"{(z[c]>0).sum()}-{(z[c]<0).sum()} {z[c].mean():+.1%} "+' '.join(f"{int(s)%100}:{q[c].mean():+.0%}({len(q)})" for s,q in z.groupby('season'))
for b in('dk','op','fd'):
    z=L[L.bk==b];k=z.pts!=z.line;y=z.pts>z.line;LL=lambda p:-np.mean(np.where(y[k],np.log(p[k]),np.log(1-p[k])));print('##',b,len(z),'log loss ours',LL(z.p).round(5),'book',LL(z.b).round(5),'mix',LL(z.mix).round(5),'over real',y[k].mean().round(3),'ours',z.p.mean().round(3),'book',z.b.mean().round(3))
    for m in('p','mix'):
        eo,eu=z[m]*dec(z.o)-1,(1-z[m])*dec(z.u)-1;q=z.assign(e=np.maximum(eo,eu),r=np.where(eo>eu,z.ro,z.ru),s=np.where(eo>eu,'o','u'))
        for t in(0,.02,.04,.06,.1):
            x=q[q.e>t]
            if len(x)>30: print('  ',m,t,rep(x,'r'),{a:f'{len(v)} {v.r.mean():+.0%}' for a,v in x.groupby('s')})
