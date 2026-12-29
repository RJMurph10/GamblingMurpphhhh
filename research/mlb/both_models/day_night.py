exec(open('/tmp/tot2.py').read().split("print('weights fitted")[0])
exec("def G"+open('/tmp/tot2.py').read().split("def G")[1].split("print('\\nFORECAST")[0])
P=pd.read_pickle('/home/claude/mp/tot.pkl'); day=(~d.night.astype(bool)).values; R={}
F_=pd.read_pickle('/home/claude/mp/gamebets.pkl').set_index('game_id'); sp=d.game_id.isin(F_.index).values; old=(d.n16>=.56).values
for s in range(12):
    n=noisy(d,4,4.5,45,s); e=d.copy(); e['wxm']=2*(n.values@b); p=loso(e,L)
    for th in(.02,.03,.04):
        k=G(e,p,th)
        for lab,m in(('all',True),('day',day),('night',~day),('night, old rule agrees',~day&old),('night, not',~day&~old),('day, not in the two spot rules',day&~sp)):
            z=k&m; R.setdefault((lab,th),[]).append([z.sum(),d.u[z].sum()]+[d.u[z&(d.season==y).values].sum() for y in range(2021,2027)])
print('typical day-ahead forecast error, unders')
for k,v in R.items(): v=np.mean(v,0); print(f'  {str(k):48s} {v[0]:.0f} bets {v[1]:+.0f}u {100*v[1]/v[0]:+.1f}%',v[2:].round(0))
q=d[(d.evl>.02).values&day]; r=np.random.default_rng(1); print('day, recorded weather 95%',np.percentile([r.choice(q.u,len(q)).mean() for _ in range(3000)],[2.5,97.5]).round(3)); 
print('blind day unders',line(d,pd.Series(day,d.index)),'| blind night',line(d,pd.Series(~day,d.index)))
f=prep('fd',range(2021,2026)); f['u']=np.where(f.y.isna(),0,np.where(f.y==0,pay(f.un),-1.)); k=G(f,loso(f,L)); dy=(~f.night.astype(bool)).values; print('FanDuel day',line(f,k&dy),'| night',line(f,k&~dy))
# is it in the older years? closing totals 2011-20 at -110, market model against the close
o=g[g.season.between(2011,2020)&g.c_tot.notna()&g.mk_a.notna()&(g.season!=2020)&(g.outs>=51)].copy(); gap=(o.mk0-o.c_ft); u=np.where(o['T']<o.c_tot,1/1.1,np.where(o['T']>o.c_tot,-1.,0)); x=-.0608+.1607*gap+.3989*o.wxm; pu=1-expit(x+logit(.5)); kk=(pu*(1+1/1.1)-1>.02).values; dy=(~o.night.astype(bool)).values
for l,m in(('day',dy),('night',~dy)): z=kk&m; print('2011-19 at the CLOSE',l,z.sum(),round(u[z].sum(),1),round(100*u[z].mean(),1),'| blind',round(100*u[m].mean(),1))
