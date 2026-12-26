import re
s=open('/home/claude/gs/allbet.py').read(); a=open('all.py').read(); exec(a[:a.index("C={'Points'")]); from sklearn.ensemble import HistGradientBoostingRegressor as H
K=['Points','Rebounds','Assists','Steals','Blocks','3-pointers','Turnovers']; K=[k for k in K if 'r_'+k in pd.read_pickle('D.pkl')]
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); FP=pd.read_pickle('FP.pkl'); FP['gid']=FP.gid.astype(str); F=pd.read_pickle('F18.pkl'); F=F[F.s>=2021]
D=D.merge(FP[['gid','aid','ht','age','colm','opptall']],on=['gid','aid'],how='left').merge(F[['gid','h','type','hmi','ami','hrest','arest','hg4','ag4','htall','atall','ct','hout','aout','hcont','acont']],on='gid',how='left'); h=D.tm==D.h
D['tired']=(np.where(h,D.hrest,D.arest)<=1.4)|(np.where(h,D.hg4,D.ag4)>=3); D['tired']=D.tired.astype(float); D['trest']=np.where(h,D.hrest,D.arest); D['orest']=np.where(h,D.arest,D.hrest); D['po']=(D.type==3)*1.; D['htdiff']=D.ht-D.opptall; D['oout']=np.where(h,D.aout,D.hout); D['tot']=D.ct; D['agetired']=D.age*D.tired; D['mi']=np.where(h,D.hmi,D.ami)
F1=['em','ms','l1','l3','rest','n','outm','ishome','aspr','spr','posn']; N1=['age','agetired','po','trest','tired']; N2=['age','tired','po','ht','opptall','htdiff','trest','orest','oout','colm','tot']
kw=dict(max_depth=5,learning_rate=.06,max_iter=180,min_samples_leaf=80,l2_regularization=5); D['mh3']=np.nan
for k in K: D['z_'+k]=np.nan
for y in(2022,2023,2024,2025,2026):
    tr=D[(D.sea<y)&(D.em>=10)]; te=D.sea==y; f1=F1+N1; D.loc[te,'mh3']=H(**kw).fit(tr[f1],tr['min']).predict(D[te][f1]); gk=tr.gid.map(hash)%3; mt=pd.Series(np.nan,index=tr.index)
    for i in range(3): mt[gk==i]=H(**kw).fit(tr[gk!=i][f1],tr[gk!=i]['min']).predict(tr[gk==i][f1])
    for k in K:
        c=['r_'+k,'f_'+k,'o_'+k,'outm','outp','outr','outa','posn','spr','ishome','rest']+N2; fx=lambda d,m:d[c].assign(mh=m,b=d['r_'+k]*m)
        D.loc[te,'z_'+k]=H(loss='poisson',**{**kw,'max_depth':4,'min_samples_leaf':150}).fit(fx(tr,mt),tr['a_'+k]).predict(fx(D[te],D[te].mh3))
CM={'Pts+Ast':['Points','Assists'],'Pts+Reb':['Points','Rebounds'],'Pts+Reb+Ast':['Points','Rebounds','Assists'],'Reb+Ast':['Rebounds','Assists']}
for m,cs in CM.items(): D['z_'+m]=sum(D['z_'+c] for c in cs)
q=D[(D.em>=15)&D.mh.notna()]; print('minutes miss',((q.mh-q['min'])**2).mean()**.5,'->',((q.mh3-q['min'])**2).mean()**.5)
for k in('Points','Rebounds','Assists','3-pointers'): print(k,round(((q['q_'+k]-q['a_'+k])**2).mean()**.5,4),'->',round(((q['z_'+k]-q['a_'+k])**2).mean()**.5,4),{y:(round((((g['q_'+k]-g['a_'+k])**2).mean()**.5)-(((g['z_'+k]-g['a_'+k])**2).mean()**.5),3)) for y,g in q.groupby('sea')})
exec(s[s.index("def nbq"):s.index("for mk in sorted")]); D['k']=D.pl.map(nm); Z=pd.read_pickle('Z.pkl'); Z=Z[(Z.s!=2025)&(Z.beu+Z.beo).between(1.01,1.14)].reset_index(drop=True); AL={'Points':.05,'Rebounds':.05,'Assists':.1,'3-pointers':.1,'Pts+Reb':.03,'Pts+Ast':.03,'Pts+Reb+Ast':.03,'Reb+Ast':.05}; WT=dict(Rebounds=(.05,.76,.40),Points=(0.03,.74,.24),Assists=(.03,.62,.38)); o=[]
for mk,w in Z.groupby('mkt'):
    w=w.merge(D[['gid','k','z_'+mk,'mh3','age','ht','colm']].rename(columns={'z_'+mk:'z'}),on=['gid','k'],how='left'); w['q3']=nbq(w.z,w.line,AL[mk],.8*w.ms/w.em); c=WT.get(mk,(.04,.85,.33)); w['f3']=sig(c[0]+c[1]*lg(w.mk)+c[2]*lg(w.q3)); w['e3']=w.f3-w.beu; w['eo3']=1-w.f3-w.beo; o.append(w)
Z=pd.concat(o); Z=Z[Z.z.notna()]; print('prop log loss market',round(ll(Z.mk,Z.y),4),'old',round(ll(Z.fu,Z.y),4),'new',round(ll(Z.f3,Z.y),4))
for e in(.02,.04): rep(f'old under {e}',Z[Z.e>e],'under'); rep(f'NEW under {e}',Z[Z.e3>e],'under')
for m in('Rebounds','Points','Assists','3-pointers','Pts+Reb','Pts+Reb+Ast','Reb+Ast','Pts+Ast'): rep(f'  NEW {m} 2%+',Z[(Z.e3>.02)&(Z.mkt==m)],'under')
rep('NEW over .02',Z[Z.eo3>.02],'over'); b=Z[(Z.e>.02)&(Z.e3>.02)]; rep('both agree 2%+',b,'under'); rep('both, not 3 college mates',b[b.colm.fillna(0)<3],'under'); one=b.sort_values('e3',ascending=False).drop_duplicates(['gid','k']); rep('both, one per player',one,'under'); rep('only old',Z[(Z.e>.02)&(Z.e3<=.02)],'under'); rep('only new',Z[(Z.e<=.02)&(Z.e3>.02)],'under')
c3=Z[(Z.e>.02)&(Z.colm>=3)]; print('3-college-mates under losses come from',c3.tm.value_counts().to_dict(),c3.pl.value_counts().head(6).to_dict()); Z.to_pickle('Z3.pkl')
