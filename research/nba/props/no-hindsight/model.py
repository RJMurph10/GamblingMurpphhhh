import numpy as np,pandas as pd,sys
from sklearn.ensemble import HistGradientBoostingRegressor as H
from scipy.stats import nbinom; from scipy.optimize import minimize
MINF=['em','ms','l1','l3','rest','n','stp','ret','posn','v_pf','r_pf','outm','outpos','back','home','aspr','spr','tot']
MK=['Points','Rebounds','Assists','Steals','Blocks','3-pointers','Turnovers']
CM={'Pts+Ast':['Points','Assists'],'Pts+Reb':['Points','Rebounds'],'Pts+Reb+Ast':['Points','Rebounds','Assists'],'Reb+Ast':['Rebounds','Assists'],'Stl+Blk':['Steals','Blocks']}
def derive(D):
    D=D.copy(); mh=D.mh; D['xpt']=(2*D.v_m2a*D.f2*D.o_m2a+3*D.v_m3a*D.f3*D.o_m3a+D.v_fta*D.ff*D.o_fta)*mh; D['x3']=D.v_m3a*D.f3*D.o_m3a*mh; D['x3r']=D.r_m3a*D.f3*mh
    D['xreb']=(D.v_orb*D.o_orb+D.v_drb*D.o_drb)*mh; D['xrr']=(D.r_orb+D.r_drb)*mh; D['xast']=D.v_ast*D.o_ast*mh; D['xas2']=D.ashare*D.tfga*D.tfgp*mh/48; D['xar']=D.r_ast*mh
    D['xstl']=D.v_stl*D.otov*mh; D['xblk']=D.v_blk*D.ot2*mh; D['xtov']=D.v_tov*D.o_tov*mh; D['xsr']=D.r_stl*mh; D['xbr']=D.r_blk*mh; D['xtr']=D.r_tov*mh; D['xpr']=(2*D.r_m2a*D.f2+3*D.r_m3a*D.f3+D.r_fta*D.ff)*mh; return D
CTX=['mh','outm','outp','outr','outa','outpos','posn','rest','home','spr','tot','imp','stp','ret']
SF={'Points':['xpt','xpr','v_m2a','v_m3a','v_fta','r_m2a','r_m3a','r_fta','f2','f3','ff','luck','luck3','psd','p3g','o_m2a','o_m2m','o_m3a','o_m3m','o_fta','v_tov','tfga'],
 '3-pointers':['x3','x3r','v_m3a','r_m3a','f3','luck3','r_m3m','o_m3a','o_m3m','v_m2a','tfga'],
 'Rebounds':['xreb','xrr','v_orb','v_drb','r_orb','r_drb','orshare','drshare','rsd','o_orb','o_drb','o_m2a','o_m2m','o_m3a','o_m3m','ot3','t_m3a','t_m2m','r_m3a','r_blk'],
 'Assists':['xast','xas2','xar','ashare','v_ast','r_ast','asd','gone','topout','back','tfga','tfgp','o_ast','o_m2m','o_m3m','v_tov','r_tov','t_ast','v_m2a','v_m3a'],
 'Steals':['xstl','xsr','v_stl','r_stl','otov','o_stl','v_pf'],'Blocks':['xblk','xbr','v_blk','r_blk','ot2','ot3','o_blk','v_drb','v_pf'],'Turnovers':['xtov','xtr','v_tov','r_tov','o_tov','o_stl','v_ast','ashare','v_m2a','v_fta']}
KM=dict(max_depth=5,learning_rate=.06,max_iter=180,min_samples_leaf=150,l2_regularization=5,early_stopping=False); KS=dict(loss='poisson',max_depth=4,learning_rate=.05,max_iter=200,min_samples_leaf=300,l2_regularization=10,early_stopping=False)
def fit_all(tr):
    """Minutes model, then each stat on out-of-fold minutes."""
    tr=tr.reset_index(drop=True); g=tr.gid.map(lambda z:int(z)%3).to_numpy(); mh=np.zeros(len(tr))
    for i in range(3): mh[g==i]=H(**KM).fit(tr.loc[g!=i,MINF],tr['min'][g!=i]).predict(tr.loc[g==i,MINF])
    M={'min':H(**KM).fit(tr[MINF],tr['min'])}; t=derive(tr.assign(mh=mh))
    for k in MK: M[k]=H(**KS).fit(t[CTX+SF[k]],t['a_'+k])
    return M
def predict(M,D):
    D=derive(D.assign(mh=M['min'].predict(D[MINF])))
    for k in MK: D['n_'+k]=M[k].predict(D[CTX+SF[k]])
    for c,p in CM.items():
        D['n_'+c]=sum(D['n_'+x] for x in p)
        if 'a_Points' in D: D['a_'+c]=sum(D['a_'+x] for x in p)
    return D
def walk(D,tests={}):
    """Out-of-fold for 2022-23 and 2023-24, then each season from earlier seasons only. `tests` adds other
    feature sets for a season, predicted by that season's model."""
    D=D[D.em>=8]; out=[]; ex={}; a=D[(D.sea<2025)]; g=a.gid.map(lambda z:int(z)%4)
    for i in range(4): out.append(predict(fit_all(a[(g!=i)&(a.em>=12)]),a[g==i]))
    for y in(2025,2026,2027):
        M=fit_all(D[(D.sea<y)&(D.em>=12)]); out.append(predict(M,D[D.sea==y]))
        for k,x in tests.items():
            z=x[(x.sea==y)&(x.em>=8)]
            if len(z): ex[k]=predict(M,z)
    return pd.concat(out),ex
if __name__=='__main__':
    A=pd.read_pickle('F_actual.pkl'); K=pd.read_pickle('F_known.pkl'); ex={k:pd.read_pickle(f'F_rep_{k}.pkl') for k in('open','close')}
    a,e=walk(A,ex); a.to_pickle('N_actual.pkl'); [v.to_pickle(f'N_rep_{k}.pkl') for k,v in e.items()]; k,_=walk(K); k.to_pickle('N_known.pkl')
    O=pd.read_pickle('../gs/DA.pkl')[['gid','aid','n_Points','n_3-pointers','n_Assists','q_Rebounds','q_Steals','q_Blocks','q_Turnovers','mh']].rename(columns={'mh':'omh','n_Points':'o1_Points','n_3-pointers':'o1_3-pointers','n_Assists':'o1_Assists','q_Rebounds':'o1_Rebounds','q_Steals':'o1_Steals','q_Blocks':'o1_Blocks','q_Turnovers':'o1_Turnovers'}); O['gid']=O.gid.astype(str)
    x=a.merge(O,on=['gid','aid']).merge(k[['gid','aid','mh']+['n_'+c for c in MK]],on=['gid','aid'],suffixes=('','_k')); x=x[(x.sea>=2025)&(x.em>=15)]; r=lambda p,q:round(((p-q)**2).mean()**.5,4)
    print('minutes old',r(x.omh,x['min']),'new',r(x.mh,x['min']),'no hindsight',r(x.mh_k,x['min']))
    for c in MK: print(c,'old',r(x['o1_'+c],x['a_'+c]),'new',r(x['n_'+c],x['a_'+c]),'no hindsight',r(x['n_'+c+'_k'],x['a_'+c]))
