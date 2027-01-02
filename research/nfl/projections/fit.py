import pandas as pd,numpy as np,sys,warnings;warnings.filterwarnings('ignore')
from sklearn.ensemble import HistGradientBoostingRegressor as H
from joblib import Parallel,delayed
OUT=sys.argv[1];d,F=pd.read_pickle(f'/tmp/sharp/f_{OUT}.pkl');d=d[d.n>0].copy();d['spos']=d.position
pos=['isWR','isTE','isRB'];al=F['pf']+F['rf']+F['of']+F['tf']+F['df']+F['gf']+pos
rc=[c for c in al if not any(k in c for k in('carries','rushing','attempts_','completions_','passing_yards_','ypc','csh','lcs','ypa','cmp','passing_epa_','sacks_suffered_'))or c in F['tf']+F['df']]+F['qf']
ru=[c for c in al if not any(k in c for k in('dA_','air','adot','first_downs'))]
qb=[c for c in al if not any(k in c for k in('receiv','tsh','ash','targets_','receptions_','uts','ucs','mts','mcs','mtx','mcx','nts','ncs','ntg','nca','adot','cr','ypt','lts','is'))or c in F['df']]
K=dict(max_iter=300,learning_rate=.04,max_leaf_nodes=12,min_samples_leaf=60,l2_regularization=10)
JOBS={ # market: (column, rows to learn from, features, role column, rate column)
 'Receptions':('receptions',lambda d:d.targets_3.ge(1.5)&d.spos.ne('QB'),rc,'targets','cr'),
 'Rec yds':('receiving_yards',lambda d:d.targets_3.ge(1.5)&d.spos.ne('QB'),rc,'targets','ypt'),
 'Carries':('carries',lambda d:(d.carries_3.ge(3)|d.ncs.ge(.12))&d.spos.eq('RB'),ru,'carries',None),
 'Rush yds':('rushing_yards',lambda d:(d.carries_3.ge(3)|d.ncs.ge(.12))&d.spos.eq('RB'),ru,'carries','ypc'),
 'Pass att':('attempts',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),qb,'attempts',None),
 'Completions':('completions',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),qb,'attempts','cmp'),
 'Pass yds':('passing_yards',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),qb,'attempts','ypa'),
 'Pass TDs':('passing_tds',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),qb,'attempts',None),
 'QB Rush yds':('rushing_yards',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),ru,'carries','ypc'),
 'QB Carries':('carries',lambda d:d.attempts.ge(1)&(d.qb==d.gsis_id),ru,'carries',None)}
def ft(tr,te,X,y,loss='absolute_error',S=4,k=K):return sum(H(**k,loss=loss,random_state=s,max_features=.5).fit(tr[X],tr[y]).predict(te[X]) for s in range(S))/S
def one(m,y):
    c,sel,X,role,rate=JOBS[m];q=d[sel(d)];tr,te=q[q.season<y].copy(),q[q.season==y].copy();k=dict(K,max_iter=140,max_leaf_nodes=6,min_samples_leaf=40) if m in('Pass att','Completions','Pass yds','Pass TDs') or m[:2]=='QB' else K
    te['direct']=ft(tr,te,X,c,k=k)
    # role first: expected chances (held-out seasons for training rows), then the stat given the chances
    oof=pd.Series(index=tr.index,dtype=float);ys=np.array(sorted(tr.season.unique()))
    for b in np.array_split(ys,4):
        h=tr.season.isin(b);oof[h]=ft(tr[~h],tr[h],X,role,'squared_error',1,k)
    tr['er']=oof;te['er']=ft(tr,te,X,role,'squared_error',2,k);X2=X+['er']
    if rate:tr['ex']=tr.er*tr[rate];te['ex']=te.er*te[rate];X2=X2+['ex']
    te['role']=ft(tr,te,X2,c,k=k);te['both']=(te.direct+te.role)/2;te['m']=m;te['act_']=te[c]
    return te[['game_id','gsis_id','season','week','team','nm','m','direct','role','both','er','act_','o_rbc','ov','wd','q_n','spos']]
R=pd.concat(Parallel(4)(delayed(one)(m,y) for m in JOBS for y in(2023,2024,2025,2026)));R.to_pickle(f'/tmp/sharp/p_{OUT}.pkl')
for (m,y),q in R.groupby(['m','season']):print(m,y,len(q),{k:round((q.act_-q[k]).abs().mean(),3) for k in('direct','role','both')})
