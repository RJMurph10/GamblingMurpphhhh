from mod import *; import sys
G0=pd.read_pickle('G.pkl'); P=pd.read_pickle('/home/claude/xg/prod/N.pkl'); P['g']=P.gid.astype(int); G=G0.drop(columns='n_Saves').merge(P[['g','id','n_Saves']].rename(columns={'id':'pid'}),on=['g','pid']); print(len(G0),len(G))
def go2(G,l):
    w=b[b.mkt=='Saves'].merge(G[['tm','day','k','n_Saves','a_Saves','n','g']],on=['tm','day','k'],suffixes=('_b','')); w=w[((w.act-w['a_Saves']).abs()<.6)&(w.act!=w.line)&w.o.between(-200,180)&w.u.between(-200,180)].copy(); w['proj']=w.n_Saves; w['beo'],w['beu']=imp(w.o),imp(w.u); w=w[(w.beo+w.beu)>1]; w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.08; w['mkt']='Saves'; out=[]
    for s in ORD:
        tr=w[w.s!=s]; te=w[w.s==s]; al,t=weights(tr); f=chance(te,al,t); print('  ',s,al,np.round(t,2),'book',round(ll(te.q,te.y),4),'ours',round(ll(f,te.y),4)); out.append(bets(te,f))
    z=pd.concat(out); 
    for e in(.01,.02,.03,.05): rep(f'{l} under {e}+',z[(z.side=='under')&(z.e>e)])
    rep(f'{l} over .02+',z[(z.side=='over')&(z.e>.02)]); al,t=weights(w); print('weights on all seasons',al,t); return z
Z=go2(G,'engine'); Z.to_pickle('/home/claude/xg/prod/saves_bets.pkl')
