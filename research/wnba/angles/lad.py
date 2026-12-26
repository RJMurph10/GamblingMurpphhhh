src=open('fix25.py').read(); exec(src[:src.index("g=C.groupby")]); imp1=lambda p:float(imp(np.array(float(p))))
Q=C[C.s==2025]; lad=Q[(Q.cur%1==0)&(Q.o==Q.u)]; print('ladder rows',len(lad),'per prop',round(lad.groupby(['gid','k','mkt']).size().mean(),1)); R=[]
halves={k:v for k,v in Q[Q.cur%1==.5].groupby(['gid','k','mkt'])}
for key,v in lad.groupby(['gid','k','mkt']):
    v=v.drop_duplicates('cur').sort_values('cur')
    if len(v)<4: continue
    p=np.array([imp1(z) for z in v.o]); x=v.cur.values; mono=np.all(np.diff(p)<=.02)
    if not mono or p.max()<.52 or p.min()>.52: R.append((*key,np.nan,np.nan,mono)); continue
    i=np.where(p>=.52)[0].max(); j=min(i+1,len(p)-1); med=x[i]+(p[i]-.52)/(p[i]-p[j]+1e-9)*(x[j]-x[i]) if j>i else x[i]; h=halves.get(key); line=np.floor(med)-.5+ (1 if med%1>=.5 else 0); R.append((*key,med,line,mono))
R=pd.DataFrame(R,columns='gid k mkt med line mono'.split()); print('props',len(R),'monotone ladder',round(R.mono.mean(),3),'usable',R.line.notna().sum())
R=R[R.line.notna()]; H_=[]
for r in R.itertuples():
    h=halves.get((r.gid,r.k,r.mkt)); 
    if h is None: H_.append((np.nan,np.nan,np.nan)); continue
    z=h.assign(d=(h.cur-r.line).abs(),b=[(abs(imp1(a)+imp1(b)-1.075)) if a and b and a==a and b==b and abs(a)>=100 and abs(b)>=100 else 9 for a,b in zip(h.o,h.u)]); z=z[(z.d<=1)&(z.b<.05)]
    if not len(z): H_.append((np.nan,np.nan,np.nan)); continue
    z=z.sort_values(['d','b']).iloc[0]; H_.append((z.cur,z.o,z.u))
R[['hl','o','u']]=H_; print('matched to a priced over/under',R.hl.notna().mean().round(2))
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); D=D[D.mh.notna()]; D['k']=D.pl.map(nm); AL={'Points':.05,'Rebounds':.05,'Assists':.1,'3-pointers':.1,'Pts+Reb':.03,'Pts+Ast':.03,'Pts+Reb+Ast':.03,'Reb+Ast':.05}; WT=dict(Rebounds=(.05,.76,.40),Points=(0.03,.74,.24),Assists=(.03,.62,.38)); o=[]
for mk,w in R[R.hl.notna()].groupby('mkt'):
    w=w.merge(D[['gid','k','em','ms','min','q_'+mk,'a_'+mk]].rename(columns={'q_'+mk:'proj','a_'+mk:'act'}),on=['gid','k']); w=w[w.act!=w.hl]; po,pu=imp(w.o),imp(w.u); w['beu'],w['beo']=pu,po; w['mk']=pu/(po+pu); w['q']=nbq(w.proj,w.hl,AL[mk],.8*w.ms/w.em); c=WT.get(mk,(.04,.85,.33)); w['f']=sig(c[0]+c[1]*lg(w.mk)+c[2]*lg(w.q)); w['e']=w.f-pu; w['eo']=1-w.f-po; w['w_under']=(w.act<w.hl)*1.; w['w_over']=1-w.w_under; pay=lambda p:np.where(p<0,100/-p,p/100); w['p_under']=np.where(w.w_under==1,pay(w.u),-1.); w['p_over']=np.where(w.w_over==1,pay(w.o),-1.); w['s']=2025; o.append(w)
X=pd.concat(o); y=X.w_under; print('n',len(X),'under rate',round(y.mean()*100,1),'market log loss',round(ll(X.mk,y),4),'model blend',round(ll(X.f,y),4)); P=X[X.mkt=='Points']; print('points: line miss',round((P.hl-P.act).abs().mean(),2),'our miss',round((P.proj-P.act).abs().mean(),2),'line vs ours',round((P.hl-P.proj).abs().mean(),2))
P=R[R.mkt=='Points'].merge(D[['gid','k','a_Points','q_Points']],on=['gid','k']); print('ladder median miss',round((P.med-P.a_Points).abs().mean(),2),'ours',round((P.q_Points-P.a_Points).abs().mean(),2),'corr of (ladder-ours) with (actual-ours)',round(np.corrcoef(P.med-P.q_Points,P.a_Points-P.q_Points)[0,1],2))
for t in(.02,.04): rep(f'under {t}',X[X.e>t],'under'); rep(f'over {t} (clean lines should be near flat)',X[X.eo>t],'over')
rep('rebounds under .02',X[(X.e>.02)&(X.mkt=='Rebounds')],'under')
# same check on a clean season: how strongly do real lines predict the miss of our projection
Z=pd.read_pickle('Z.pkl')
for s_ in(2024,2026): z=Z[(Z.s==s_)&(Z.mkt=='Points')]; print(s_,'corr (line-ours) with (actual-ours)',round(np.corrcoef(z.line-z.proj,z.act-z.proj)[0,1],2),'line miss',round((z.line-z.act).abs().mean(),2))
