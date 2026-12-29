import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a)); pay=lambda a:np.where(a<0,100/-a,a/100); lg=lambda p:np.log(p/(1-p)); sg=lambda z:1/(1+np.exp(-z))
ll=lambda p,y:-np.mean(y*np.log(p)+(1-y)*np.log(1-p))
Z=pd.read_pickle('Z.pkl').rename_axis('gid').reset_index(); O=pd.read_pickle('sbr.pkl'); E=pd.read_pickle('espn.pkl')
# modern: the middle book with two-way prices
def mid(e,p):
    q=e[e[p+'hm'].abs().ge(100)&e[p+'am'].abs().ge(100)].copy(); q['I']=imp(q[p+'hm'])+imp(q[p+'am']); q=q[q.I.between(1.005,1.10)]; q['w']=imp(q[p+'hm'])/q.I; m=q.groupby(['date','h','a']).w.transform('median'); q['d']=(q.w-m).abs(); return q.sort_values('d').drop_duplicates(['date','h','a'])[['date','h','a',p+'hm',p+'am']]
e=E.copy(); i=e.y==2023; e.loc[i,'chm']=e.loc[i,'nhm']; e.loc[i,'cam']=e.loc[i,'nam']
M=mid(e,'o').merge(mid(e,'c'),on=['date','h','a'],how='outer')
def midt(e,p):
    q=e[e[p+'to'].abs().ge(100)&e[p+'tu'].abs().ge(100)&e[p+'t'].between(4.5,8.5)].copy(); q['I']=imp(q[p+'to'])+imp(q[p+'tu']); q=q[q.I.between(1.005,1.10)]
    q['mode']=q.groupby(['date','h','a'])[p+'t'].transform(lambda s:s.mode().iloc[0]); q=q[q[p+'t']==q['mode']]; q['w']=imp(q[p+'to'])/q.I; m=q.groupby(['date','h','a']).w.transform('median'); q['d']=(q.w-m).abs(); return q.sort_values('d').drop_duplicates(['date','h','a'])[['date','h','a',p+'t',p+'to',p+'tu']]
M=M.merge(midt(e,'o'),on=['date','h','a'],how='outer').merge(midt(e,'c'),on=['date','h','a'],how='outer')
q=O.copy(); 
for p in 'oc': v=imp(q[p+'hm'])+imp(q[p+'am']); bad=~((v>=1)&(v<=1.1)); q.loc[bad,[p+'hm',p+'am']]=np.nan
A=pd.concat([q[['date','h','a','ohm','oam','chm','cam','ot','oto','ct','cto']],M]).drop_duplicates(['date','h','a'])
D=Z.merge(A,on=['date','h','a'],how='left'); W=pd.concat([O[['date','h','a','mg']],E[['date','h','a','mg']]]).drop_duplicates(['date','h','a']); D=D.merge(W,on=['date','h','a'],how='left'); d0=D.hg-D.ag; D['y']=np.where(d0>0,1.,np.where(d0<0,0.,np.where(D.mg>0,1.,np.where(D.mg<0,0.,np.nan)))); print('final score disagrees',((d0!=0)&D.mg.notna()&(np.sign(d0)!=np.sign(D.mg))).mean())
D['po_']=imp(D.ohm)/(imp(D.ohm)+imp(D.oam)); D['pc_']=imp(D.chm)/(imp(D.chm)+imp(D.cam))
