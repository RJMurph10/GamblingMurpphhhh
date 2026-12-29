s=open('/tmp/s27.py').read().split("x=walk(")[0]; exec(s)
D=CL[CL.mkt=='Rebounds'].copy()
OPN=pd.read_pickle('/home/claude/hp/LN.pkl'); OPN=OPN[(OPN.mkt=='Rebounds')&(OPN.when=='open')&OPN.s.isin(C)]; OPN['r']=[C[a].index(b) if b in C[a] else 99 for a,b in zip(OPN.s,OPN.book)]; OPN=OPN[OPN.r<99].sort_values('r').drop_duplicates(['gid','aid']); OPN['gid']=OPN.gid.astype(N.gid.dtype)
def edges(LN):
    w=table(LN,N,'Rebounds'); out=[]
    for i,s_ in enumerate(ORD):
        tr=w[w.s.isin(ORD[:i])] if i else w[w.s=='2023-24']   # 2022-23: 3 blend weights borrowed from the next season
        al,t=weights(tr); te=w[w.s==s_].copy(); te['e']=chance(te,al,t)-te.beu; out.append(te)
    return pd.concat(out)
ids=N[['gid','aid','k']].drop_duplicates(['gid','k'])
R=pd.read_pickle('roi/REB.pkl'); R['gid']=R.gid.astype(N.gid.dtype); R=R.merge(ids,on=['gid','k'])[['gid','aid','rproj']].drop_duplicates(['gid','aid'])
F=N[['gid','aid','l1','l3','rest','n','stp','rsd','orshare','drshare','home','v_orb','v_drb','r_orb','r_drb','aspr','tot','outr','minutes','ot2','team_id','n_Rebounds']].drop_duplicates(['gid','aid'])
def full(LN):
    w=edges(LN).merge(F,on=['gid','aid']).merge(R,on=['gid','aid'],how='left'); w['p']=np.where(w.y==1,pay(w.u.values),-1.); w['win']=w.y; w['be']=w.beu; w['gap']=((w.line-w.rproj)/w.line.clip(lower=1)).fillna(-9)
    w['rule']=(w.gap>=.1); w['strong']=w.rule&(w.line.isin([4.5,5.5])|(w.gap>=.3)); return w
W=full(D); O=full(OPN); pd.to_pickle((W,O),'bk/rebW.pkl')
if __name__=='__main__':
    for nmz,X in(('CLOSE',W),('OPEN',O)):
        print('#####',nmz); rep('every under',X)
        for a,b,l in((-1,0,'model against'),(0,.01,'0-1'),(.01,.03,'1-3'),(.03,.05,'3-5'),(.05,1,'5+')):
            for g,m in(('strong',X.strong),('other rule',X.rule&~X.strong),('no rule',~X.rule)): rep(f'{l} / {g}',X[(X.e>a)&(X.e<=b)&m])
