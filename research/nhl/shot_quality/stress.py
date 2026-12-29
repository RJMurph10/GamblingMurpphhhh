exec(open('bet.py').read().split("if __name__")[0])
p,_=walk('po_','p_open',0); x=bets(p,'ohm','oam'); z=x[x.e>.04].copy()
g=(z.po_-z.pc_).abs(); print('open and close far apart (possible typo) share',(g>.1).mean())
for c in(.15,.10,.07): rep(f'drop if open/close differ {c}+',z[~(g>c)])
rep('no close on file',z[z.pc_.isna()]); rep('last five seasons',z[z.s>=2022]); rep('last four with ESPN lines',z[z.s>=2024])
for w,f in(('a quarter of the way to the close',.25),('halfway to the close',.5)):
    q=z[z.pc_.notna()].copy(); d1=np.where(q.side=='H',1+pay(q.ohm),1+pay(q.oam)); d2=np.where(q.side=='H',1+pay(q.chm),1+pay(q.cam)); dd=1/((1-f)/d1+f/d2); q['r']=np.where(q.r>0,dd-1,-1); rep(w,q)
    pr=np.where(q.side=='H',q.f,1-q.f); rep('   and still 2%+ value there',q[pr*dd-1>.02]); rep('   and still 4%+ value there',q[pr*dd-1>.04])
print('blind',end=' '); rep('home at open',bets(p*0+.5,'ohm','oam').query("side=='H'")); rep('away at open',bets(p*0+.5,'ohm','oam').query("side=='A'")); rep('dogs at open',x[x.pr>0])
rng=np.random.default_rng(1); m=[]; # shuffled model: same method on a scrambled disagreement
for i in range(20):
    B['fake']=sg(lg(B.po_.fillna(.5))+rng.permutation((lg(B.p_open)-lg(B.po_)).dropna().values)[:len(B)] if 0 else lg(B.po_.fillna(.5))+pd.Series(rng.permutation((lg(B.p_open)-lg(B.po_)).fillna(0).values),B.index)); q,_=walk('po_','fake',0); y=bets(q,'ohm','oam'); y=y[y.e>.04]; m.append((len(y),y.r.sum()))
print('20 scrambled models, 4%+: bets/units',[(a,round(b)) for a,b in m][:20])
for e in(.04,.06):
    y=x[(x.e>e)&(x.s>=2022)]; print(e,y.groupby('s').r.agg(['size','sum','mean']).round(3).T.to_string())
# rules by month and price
z['mon']=z.date.dt.month
for k,q in z.groupby('mon'): rep(f'  month {k}',q)
for a,b in((-1000,-200),(-200,-150),(-150,-110),(-110,110),(110,150),(150,1000)): rep(f'  price {a}..{b}',z[(z.pr>=a)&(z.pr<b)])
z.to_pickle('ml_bets.pkl')
