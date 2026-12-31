import pandas as pd,numpy as np
from t3 import dec
from sklearn.ensemble import HistGradientBoostingClassifier as H
X=pd.read_pickle('nbaX.pkl');B=pd.read_pickle('nbaB.pkl')
F=['need','line','aq','aq20','af','am','sp','tot','home','hit','lr']
def fe(Z,need,fl):
    r=pd.DataFrame(dict(need=need,line=fl,aq=Z.aq,aq20=Z.aq20,af=Z.af,am=Z.am,sp=Z.sp.astype(float),tot=Z.tot.astype(float),home=Z.home.astype(float)));T=np.array([1,2,3,4,5,6,8,10]);j=np.abs(T[None,:]-np.asarray(need)[:,None]).argmin(1);r['hit']=Z[[f'h{t}' for t in T]].values[np.arange(len(Z)),j];r['lr']=np.log((np.asarray(need)+.5)/(np.where(np.isnan(r.line),r.af,r.line)*.26+.5));return r[F]
P=B.merge(X[X.k=='Points'].drop(columns='date'),on=['g','a']);P['need']=np.ceil(P.need_l);P['y']=P.q1>P.need_l;print('graded',P.groupby('w').size().to_dict(),P.g.nunique(),'full-game line present',P.line.notna().mean())
OUT=[]
M=['2025-10-01','2025-11-01','2025-11-15','2026-01-01']
for a,b in zip(M,M[1:]):
    te=P[(P.date>=a)&(P.date<b)];tr=X[(X.k=='Points')&(X.date<a)&X.aq.notna()&(X.am>14)];S=pd.concat([fe(tr,np.full(len(tr),t),tr.line) for t in range(1,13)]);Y=np.concatenate([tr.q1.values>=t for t in range(1,13)])
    OUT.append(te.assign(p=np.mean([H(max_iter=300,learning_rate=.05,max_leaf_nodes=20,min_samples_leaf=300,l2_regularization=5,monotonic_cst=[-1,1,0,0,0,0,0,0,0,0,-1],random_state=i).fit(S,Y).predict_proba(fe(te,te.need,te.line))[:,1] for i in range(1)],axis=0)))
O=pd.concat(OUT);io,iu=1/dec(O.o),1/dec(O.u);O['b']=io/(io+iu);l=lambda p:np.log(p/(1-p));O['mix']=1/(1+np.exp(-(l(O.p.clip(.02,.98))+l(O.b))/2));O.to_pickle('nbaP.pkl')
for w in('op','cur'):
    z=O[O.w==w].copy();uo=np.where(z.y,dec(z.o)-1,-1);uu=np.where(~z.y,dec(z.u)-1,-1);LL=lambda p:-np.mean(np.where(z.y,np.log(p),np.log(1-p)))
    print(w,len(z),'over hit',round(z.y.mean(),3),'ours',round(z.p.mean(),3),'book',round(z.b.mean(),3),'blind over',f'{uo.mean():+.1%}','under',f'{uu.mean():+.1%}','| log loss ours',LL(z.p).round(4),'book',LL(z.b).round(4),'mix',LL(z.mix).round(4),'hold',round((1/dec(z.o)+1/dec(z.u)).mean()-1,3))
    for m in('p','mix'):
        eo,eu=z[m]*dec(z.o)-1,(1-z[m])*dec(z.u)-1;e=np.maximum(eo,eu);r=np.where(eo>eu,uo,uu);s=eo>eu
        for t in(0,.02,.05,.08):
            k=e>t;x=r[k];d=z.date[k]
            if len(x)>9: print('  ',m,f'{t:.0%}',f'{(x>0).sum()}-{(x<0).sum()} {x.mean():+.1%} ±{1.96*x.std()/len(x)**.5:.0%}','over',f'{s[k].sum()} {x[s[k]].mean():+.0%}','under',f'{(~s[k]).sum()} {x[~s[k]].mean():+.0%}','thirds',[f'{v.mean():+.0%}' for v in np.array_split(x[np.argsort(d.values)],3)])
