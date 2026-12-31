import pandas as pd,numpy as np,json,re,collections,gzip,pickle
from sklearn.ensemble import HistGradientBoostingClassifier as H
PER=['1','2','3','4','h1','h2']
SH={'py':'pass','pa':'pass','pc':'pass','ptd':'pass','pin':'pass','pr':'pass','ry':'rush','ra':'rush','cy':'rec','rc':'rec','rr':'rush'}
W=pd.read_pickle('m_w.pkl').sort_values(['day','game_id']).reset_index(drop=True)
T=pd.read_pickle('m_t.pkl')
def ew(g,c,hl=6): return g[c].transform(lambda s:s.shift().ewm(halflife=hl,min_periods=3).mean())
g=W.groupby('id',sort=False)
N=g.cumcount()
def feats(s):
    """one row per player-game for one stat: what was known before kickoff"""
    X=pd.DataFrame(index=W.index);X['avg']=ew(g,s+'_g');
    for p in PER: X['r'+p]=ew(g,f'{s}_{p}',10)
    X['line']=W['l_'+s];pr=W['p_'+s].fillna(.5)
    # the line as an expectation: lines sit at the middle, and yardage averages run a bit above it
    M=X.line+(pr-.5)*(X.line.clip(lower=1)*1.3)
    X['m']=M;return X
D={}   # league averages by role: what defenses allow per quarter
def opp(s):
    k={'pass':['QB'],'rush':['RB','FB'],'rec':['WR','TE','RB']}[SH[s]];z=W[W.pos.isin(k)]
    a=z.groupby(['defteam','day','game_id'])[[f'{s}_{p}' for p in PER]].sum().sort_index(level=1);o=a.groupby(level=0).transform(lambda x:x.shift().ewm(halflife=8,min_periods=3).mean());lg=a.groupby(level=1).mean().shift().rolling(60,min_periods=10).mean()
    o=o.reset_index().drop(columns='day').set_index(['game_id','defteam']);o.columns=['o'+p for p in PER];return o
def table(s,older):
    X=feats(s);X=pd.concat([X,W[['season','day','game_id','id','posteam','defteam','home','sp','tot','pos','name']+[f'{s}_{p}' for p in PER]+[s+'_g']]],axis=1);X['n']=N;X=X.join(opp(s),on=['game_id','defteam'])
    has=X.m.notna()
    if older:
        # older seasons have no lines: stand in the player's own recent average
        z=X[has&X.avg.notna()];lo=X[~has&X.avg.notna()&(X.n>=6)&(X.season<2024)].copy();q=z.avg.quantile(.03);lo=lo[lo.avg>=max(q,.3)];lo['m']=lo.avg*(z.m.sum()/z.avg.sum());lo['old']=1;X=pd.concat([lo,X[has].assign(old=0)])
    else: X=X[has].assign(old=0)
    X['team']=(X.tot+X.sp)/2;X['rb']=(X.pos=='RB')*1.;X['te']=(X.pos=='TE')*1.;X['qb']=(X.pos=='QB')*1.;return X
SHR={}
FE=['lr','m','L','psh','own','ownn','oppr','sp','tot','team','home','rb','te','qb','old']
def stack(X,s,rng,k=6,real=None):
    """rows of (player-game, part of the game, number) -> did he go over"""
    out=[]
    for i,p in enumerate(PER):
        sh=X[f'{s}_{p}'].sum()/X[s+'_g'].sum() if real is None else real[p]
        SHR.setdefault(s,{})[p]=sh
        e=X.m.values*sh
        if real is None:
            f=np.exp(rng.normal(-.12,.55,(len(X),k)));L=np.floor(e[:,None]*f)+.5
            if s in('ptd','pin','rc','ra','pc','pa'): L=np.maximum(.5,np.floor(e[:,None]+rng.normal(0,np.sqrt(np.maximum(e,.3)),(len(X),k)).T.reshape(len(X),k)*1.)+.5)
        for j in range(k):
            l=L[:,j];y=X[f'{s}_{p}'].values;out.append(mk(X,s,p,i,sh,l).assign(y=(y>l)*1,day=X.day.values))
    return pd.concat(out,ignore_index=True)
def mk(X,s,p,i,sh,l):
    e=np.maximum(X.m.values*sh,.05);tot=sum(np.nan_to_num(X['r'+q].values) for q in '1234')
    r=np.nan_to_num(X['r'+p].values);n=np.minimum(X.n.values,20)
    own=(r+e*0+ .0)/np.maximum(tot,.3);own=(own*n+sh*12)/(n+12)/sh
    lgp=np.nanmean(X['o'+p].values)
    return pd.DataFrame(dict(lr=np.log((l+.5)/(e+.5)),m=X.m.values,L=l,psh=sh,per=i,own=own,ownn=n,oppr=X['o'+p].values/lgp,sp=X.sp.values,tot=X.tot.values,team=X.team.values,home=X.home.astype(float).values,rb=X.rb.values,te=X.te.values,qb=X.qb.values,old=X.old.values))
FE=FE+['per']
MONO=[-1 if f in('lr','L') else 0 for f in FE]
def fit(s,before,older=True,seed=0,FEAT=None):
    X=table(s,older);X=X[X.day<pd.Timestamp(before)];Z=stack(X,s,np.random.default_rng(seed));fe=FEAT or FE
    m=H(max_iter=260,learning_rate=.05,max_leaf_nodes=16,min_samples_leaf=400,l2_regularization=5,monotonic_cst=[-1 if f in('lr','L') else 0 for f in fe],random_state=seed);w=np.where(Z.old==1,.35,1.)
    m.fit(Z[fe],Z.y,sample_weight=w);return m,dict(SHR[s]),fe
_t={}
def predict(M,s,rows):
    """rows: game,id,per,line -> chance over"""
    m,sh,fe=M
    if s not in _t: _t[s]=table(s,False).set_index(['game_id','id'])
    X=_t[s];k=list(zip(rows.game,rows.id));ok=np.array([x in X.index for x in k]);p=np.full(len(rows),np.nan)
    if ok.any():
        r=rows[ok];x=X.loc[list(zip(r.game,r.id))].reset_index()
        for i,q in enumerate(PER):
            j=(r.per.values==q)
            if j.any(): z=mk(x[j],s,q,i,sh[q],r.line.values[j].astype(float));idx=np.where(ok)[0][j];p[idx]=m.predict_proba(z[fe])[:,1]
    return p
