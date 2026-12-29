exec(open('bet.py').read().split("if __name__")[0]); V,V2=pd.read_pickle('V.pkl'); B=pd.read_pickle('B2.pkl')
v=V2['base + market memory']; x=bets(v,'ohm','oam')
for t in(.02,.03,.04,.05,.06,.08): rep(f'new ML {t:.0%}+',x[x.e>t])
z=x[x.e>.04]; rep(' 4%+ since 2022',z[z.s>=2022]); rep(' 4%+ since 2024',z[z.s>=2024]); rep(' dogs',z[z.pr>0]); rep(' favs',z[z.pr<0]); rep(' 20+ games',z[z.gn>=20]); rep(' no typo lines',z[~((z.po_-z.pc_).abs()>.1)])
c=z[z.chm.notna()].copy(); c['r']=np.where(c.side=='H',np.where(c.y==1,pay(c.chm),-1.),np.where(c.y==0,pay(c.cam),-1.)); rep(' same bets at close',c); q=np.where(c.side=='H',c.pc_-c.po_,c.po_-c.pc_); print(' moved our way',(q>.002).mean().round(2),'against',(q<-.002).mean().round(2))
# today's live rule: model alone 6+ points above the no-vig opener
for nm,p in(('old model, 6+ points (live rule today)',B.p_old),('new model, 6+ points',V['base'])):
    k=p.notna()&B.po_.notna(); o=B[k&(B.s>=2015)]; d=p[o.index]-o.po_; r=np.where(d>0,np.where(o.y==1,pay(o.ohm),-1.),np.where(o.y==0,pay(o.oam),-1.)); w=o.assign(r=r)[d.abs()>.06]; rep(nm,w); rep('   since 2022',w[w.s>=2022])
T=pd.read_pickle('tot_bets.pkl'); A=pd.read_pickle('/home/claude/nh/x/A_x_N.pkl'); S=A['Saves']; S=S[(S.side=='under')&(S.e>.01)]; S['s']=S.s.str[-2:].astype(int)+2000
sv=S.groupby('s').p.sum(); print('\nby season'); print(pd.DataFrame(dict(ML=z[z.s>=2024].groupby('s').r.agg('sum'),MLn=z[z.s>=2024].groupby('s').size(),tot=T.groupby('s').r.sum(),totn=T.groupby('s').size(),saves=sv,savesn=S.groupby('s').size())).round(1).to_string())
print('saves',(S.p>0).sum(),(S.p<0).sum(),S.p.sum().round(1),(100*S.p.mean()).round(1),'range',np.round(100*(S.p.mean()+np.array([-1.96,1.96])*S.p.std()/len(S)**.5),1)); print('totals range',np.round(100*(T.r.mean()+np.array([-1.96,1.96])*T.r.std()/len(T)**.5),1))
d=pd.read_parquet('p2027.parquet',columns=['game_date']); print('newest game on file',d.game_date.max())
