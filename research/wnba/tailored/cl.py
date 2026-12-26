s=open('all.py').read(); exec(s[:s.index("C={'Points'")])
L=pd.read_pickle('L.pkl').set_index('gid'); Z=pd.read_pickle('Z.pkl').reset_index(drop=True); Z=Z[(Z.s!=2025)&(Z.beu+Z.beo).between(1.01,1.14)].copy(); Z['mon']=Z.gid.map(L.date.str[5:7].to_dict()).astype(int); print(Z.groupby('s').size().to_dict(), 'log loss market',round(ll(Z.mk,Z.y),4),'NBA blend',round(ll(Z.fu,Z.y),4))
rep('blind unders',Z,'under'); rep('blind overs',Z,'over')
for e in(0,.02,.03,.04,.06): rep(f'all unders edge>{e}',Z[Z.e>e],'under')
for e in(.02,.04): rep(f'all overs edge>{e}',Z[Z.eo>e],'over')
u=Z[Z.e>.02]
for m,q in u.groupby('mkt'): rep(f'  {m} 2%+',q,'under')
for l,k in(('May-Jul',u.mon<=7),('Aug',u.mon==8),('Sep+',u.mon>=9)): rep('  '+l,u[k],'under')
for l,k in(('road',u.ishome==False),('home',u.ishome==True),('nobody missing',u.outm==0),('regulars missing',u.outm>0),('minutes model lower than avg',u.mh<u.em)): rep('  '+l,u[k],'under')
# one bet per player per game
o=u.sort_values('e',ascending=False).drop_duplicates(['gid','k']); rep('best one per player',o,'under'); rep('best one per player 4%+',o[o.e>.04],'under')
print('simple angles, 2024+2026'); b=pd.read_pickle('/home/claude/multi/wnba.pkl'); b=b[b.s.astype(int).ne(2025)&(b.act!=b.line)&b.pr.between(-180,160)].copy(); b['gid']=b.gid.astype(str); b['w']=b.w.astype(float); R=[]
SP={'all':b.line>-1,'home':b.ishome==True,'road':b.ishome==False,'b2b':b.rest<=1,'opp b2b':b.orest<=1,'avg 15%+ below':b.gapu>=.15,'avg 15%+ above':b.gapu<=-.15,'line up 1+':b.lm>=1,'line down 1+':b.lm<=-1,'fav 7+':b.spr>=7,'dog 7+':b.spr<=-7,'total 170+':b.tot>=170,'total <=160':b.tot<=160}
for m in b.mkt.unique():
    for sd in('over','under'):
        for n,k in SP.items():
            q=b[(b.mkt==m)&(b.side==sd)&k]
            if len(q)>=100: a=q.groupby('gid').p.agg(['sum','size']); mu=q.p.mean(); se=np.sqrt(((a['sum']-mu*a['size'])**2).sum())/len(q); R.append((f'{m} {sd} | {n}',len(q),round(q.w.mean()*100,1),round(q.be.mean()*100,1),round(mu*100,1),round(mu/se,1),{k:round(v*100) for k,v in q.groupby('s').p.mean().items()}))
R=pd.DataFrame(R,columns='rule n hit need roi t by'.split()); print(len(R),'checks',(R.roi>0).sum(),'positive'); print(R.sort_values('t',ascending=False).head(10).to_string(index=False))
