import sys; sys.path.insert(0,'/home/claude/hp'); from grade import *; import grade,json,glob,unicodedata,re; from hoops import nm; from sklearn.ensemble import HistGradientBoostingRegressor as H; import warnings; warnings.filterwarnings('ignore')
ORD=['2023-24','2024-25','2025-26','2026-27']; E2N={'LA':'LAK','NJ':'NJD','SJ':'SJS','TB':'TBL','UTAH':'UTA'}
def key(n):   # "First Last" or "F. Last" -> f|last
    n=unicodedata.normalize('NFD',str(n)); n=''.join(c for c in n if not unicodedata.combining(c)).lower().replace('.',' ').replace("'",'').replace('-',' ').split(); n=[w for w in n if w not in('jr','sr','ii','iii')]; return n[0][0]+'|'+''.join(n[1:]) if len(n)>1 else n[0]
R=pd.read_pickle('R.pkl'); Q=pd.read_pickle('Q.pkl'); b=pd.read_pickle('/home/claude/parlay/legs.pkl'); b=b[(b.lg=='nhl')&b.o.notna()&b.u.notna()&~((b.mkt=='Blocked shots')&(b.s=='2024-25'))].drop(columns=['proj','n']).copy(); b['tm']=b.tm.replace(E2N); b['day']=(pd.to_datetime(b.date,utc=True)-pd.Timedelta(hours=5)).dt.tz_localize(None).dt.normalize(); b['k']=b.pl.map(key); b['gid']=b.gid.astype(str)
mg=pd.read_pickle('/home/claude/multi/nhl.pkl').drop_duplicates(['gid','tm'])[['gid','tm','spr','tot','wp']]; mg['gid']=mg.gid.astype(str); mg['tm']=mg.tm.replace(E2N); b=b.merge(mg,on=['gid','tm'],how='left')
for X in(R,Q): X['k']=X.name.map(key); X['home']=X.home.astype(float); X['day']=X.dt
R['backup_o']=R.obk.astype(float); R['posn']=(R.pos=='D')*1.; gl=b.drop_duplicates(['tm','day'])[['tm','day','spr','tot','wp']]; R=R.merge(gl,on=['tm','day'],how='left'); Q=Q.merge(gl,on=['tm','day'],how='left')
R=R.drop_duplicates(['tm','day','k'],keep=False); Q=Q.drop_duplicates(['tm','day','k'],keep=False)
R['mis']=R[['mp','ms']].fillna(0).sum(axis=1)
FM=['em','l1','l3','n','posn','prest','gap','rest','orest','n3','tg','mp','ms','home','v_ppg','v_sog','v_g']
BA=['mh','posn','home','rest','orest','n3','gap','tg', 'mp','ms','n']
KM=dict(max_depth=5,learning_rate=.06,max_iter=180,min_samples_leaf=200,l2_regularization=5,early_stopping=False); KS=dict(loss='poisson',max_depth=4,learning_rate=.05,max_iter=220,min_samples_leaf=400,l2_regularization=10,early_stopping=False)
SK={'Shots on goal':['v_sog','r_sog','sh1','sh3','ssd','oa_sog','tf_sog','of_sog','v_g'],'Points':['v_g','v_a','r_g','r_a','pt1','pt5','v_sog','v_ppg','oa_g','oa_a','tf_g','tf_a','oa_sog'],'Assists':['v_a','r_a','v_g','pt5','v_ppg','oa_a','tf_g','tf_a','oa_sog'],'Goals':['v_g','r_g','v_sog','r_sog','v_ppg','oa_g','oa_sog','tf_g'],'Hits':['v_hit','r_hit','of_hit','oa_hit','tf_hit'],'Blocked shots':['v_blk','r_blk','of_sog','oa_blk','oa_sog','tf_blk']}
FG=['svp','s10','s3','s1','toi1','sa10','prest','rest','orest','of','ta','ofg','tf','oms','backup','home','n']
ex={'Shots on goal':'v_sog','Points':None,'Assists':'v_a','Goals':'v_g','Hits':'v_hit','Blocked shots':'v_blk'}; op={'Shots on goal':'oa_sog','Points':'oa_g','Assists':'oa_a','Goals':'oa_g','Hits':'oa_hit','Blocked shots':'of_sog'}
def der(d): 
    d=d.copy()
    for k in SK: d['x_'+k]=(d[ex[k]] if ex[k] else d.v_g+d.v_a)*d[op[k]]*d.mh/60
    return d
def go():
    out=[];og=[]; Q['backup']=Q.backup.astype(float)
    folds=[(2024,'o'),(2025,'n'),(2026,'n'),(2027,'n')]
    for y,_ in folds:
        tr=R[(R.s<y)&(R.n>=8)].reset_index(drop=True); te=R[R.s==y].copy(); g=(tr.g.astype(int)%3).to_numpy(); mh=np.zeros(len(tr))
        for i in range(3): mh[g==i]=H(**KM).fit(tr.loc[g!=i,FM],tr.toi[g!=i]).predict(tr.loc[g==i,FM])
        te['mh']=H(**KM).fit(tr[FM],tr.toi).predict(te[FM]); tr=der(tr.assign(mh=mh)); te=der(te)
        for k,f in SK.items(): te['n_'+k]=H(**KS).fit(tr[BA+f+['x_'+k]],tr['a_'+k]).predict(te[BA+f+['x_'+k]])
        out.append(te); t=Q[Q.s<y]; e=Q[Q.s==y].copy(); full=t[t.toi>=50]; e['n_Saves']=H(loss='poisson',max_depth=3,learning_rate=.04,max_iter=120,min_samples_leaf=150,l2_regularization=10).fit(t[FG],t.a_Saves).predict(e[FG]); og.append(e)
    return pd.concat(out),pd.concat(og)
if __name__=='__main__':
    N,G=go(); N.to_pickle('N.pkl'); G.to_pickle('G.pkl'); print('ice time miss',round(((N.mh-N.toi)**2).mean()**.5,2),'plain average',round(((N.em-N.toi)**2).mean()**.5,2))
    for k in SK: 
        q=N[N.em>=14]; base=(q[ex[k]] if ex[k] else q.v_g+q.v_a)*q.em/60; print(k,'miss',round(((q['n_'+k]-q['a_'+k])**2).mean()**.5,3),'plain',round(((base-q['a_'+k])**2).mean()**.5,3))
    print('saves',round(((G.n_Saves-G.a_Saves)**2).mean()**.5,2),'plain',round(((G.s10-G.a_Saves)**2).mean()**.5,2)); res=[]
    for mk in list(SK)+['Saves']:
        X=(G if mk=='Saves' else N); w=b[b.mkt==mk].merge(X[['tm','day','k','n_'+mk,'a_'+mk]+(['em'] if mk!='Saves' else [])],on=['tm','day','k']); n0=(b.mkt==mk).sum(); w=w[((w.act-w['a_'+mk]).abs()<.6)&(w.act!=w.line)&w.o.between(-250,200)&w.u.between(-250,200)].copy(); w['proj']=w['n_'+mk]; w['beo'],w['beu']=imp(w.o),imp(w.u); w=w[(w.beo+w.beu)>1]; w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.08; w['mkt']=mk; print(f'== {mk}: {n0} props, {len(w)} graded',w.groupby('s').size().to_dict())
        for i,s in enumerate(ORD[1:],1):
            tr=w[w.s.isin(ORD[:i])]; te=w[w.s==s]
            if len(tr)<400 or len(te)<60: continue
            al,t=weights(tr); f=chance(te,al,t); print('  ',s,'weights',np.round(t,2),'log loss book',round(ll(te.q,te.y),4),'ours',round(ll(f,te.y),4)); res.append(bets(te,f))
    Z=pd.concat(res); Z.to_pickle('Z.pkl')
    for (m,s),q in Z.groupby(['mkt','side']):
        for e in(.01,.03): rep(f'{m} {s} {e}+',q[q.e>e])
