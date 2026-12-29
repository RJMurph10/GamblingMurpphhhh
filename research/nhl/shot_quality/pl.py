exec(open('bet.py').read().split("if __name__")[0]); V,V2=pd.read_pickle('V.pkl'); from scipy.stats import poisson
E1=pd.read_pickle('espn.pkl'); mu=pd.read_pickle('mu.pkl').set_index('gid').mu; B['mu']=B.gid.map(mu)
B['tg']=B.hg+B.ag+((B.hg==B.ag)&~B.po)*1.; B['mar']=np.where(B.hg!=B.ag,B.hg-B.ag,np.where(B.y==1,1,-1))
def pick(p):
    e=E1[(E1.y>=2024)&E1[p+'hso'].abs().ge(100)&E1[p+'aso'].abs().ge(100)&E1[p+'hs'].abs().eq(1.5)].copy(); e['I']=imp(e[p+'hso'])+imp(e[p+'aso']); e=e[e.I.between(1.005,1.1)]; e['w']=imp(e[p+'hso'])/e.I; m=e.groupby(['date','h','a']).w.transform('median'); return e.assign(d=(e.w-m).abs()).sort_values('d').drop_duplicates(['date','h','a'])[['date','h','a',p+'hs',p+'hso',p+'aso','w']]
for p,win in(('o',V2['base']),('c',V2['base'])):
    q=B.assign(f=win).merge(pick(p),on=['date','h','a']); q=q[q.f.notna()]
    # cover chance from win chance: learned on earlier-season results, by which side is favoured
    q['cov']=((q.mar+q[p+'hs'])>0)*1.; T=B[(B.s<=2023)&(B.s>=2013)&B.pc_.notna()].copy(); fm=LogisticRegression(C=100).fit(np.c_[lg(T.pc_),T.mu],(T.mar>1.5)*1); fp=LogisticRegression(C=100).fit(np.c_[lg(T.pc_),T.mu],(T.mar>-1.5)*1)
    X=np.c_[lg(q.f),q.mu]; q['g']=np.where(q[p+'hs']<0,fm.predict_proba(X)[:,1],fp.predict_proba(X)[:,1]); print('\npuck line',p,len(q),'ll model',round(ll(q.g,q['cov']),4),'price',round(ll(q.w,q['cov']),4))
    for wt in(1,.5):
        g=sg(lg(q.w)+wt*(lg(q.g)-lg(q.w))); x=pd.concat([q.assign(side='H',e=g*(1+pay(q[p+'hso']))-1,pr=q[p+'hso'],r=np.where(q['cov']==1,pay(q[p+'hso']),-1.),l=q[p+'hs']),q.assign(side='A',e=(1-g)*(1+pay(q[p+'aso']))-1,pr=q[p+'aso'],r=np.where(q['cov']==0,pay(q[p+'aso']),-1.),l=-q[p+'hs'])])
        for t in(0,.03,.06): rep(f' weight {wt} edge {t}+',x[x.e>t]); 
        y=x[x.e>.03]; rep('    laying 1.5',y[y.l<0]); rep('    taking 1.5',y[y.l>0])
print('\nTOTALS, clean seasons only (each season graded with the weight learned on the others)')
for p in 'oc':
    q=B[(B.s>=2024)&B[p+'t'].notna()&B.mu.notna()&B[p+'to'].notna()&B[p+'tu'].notna()].copy(); L=q[p+'t']; o,u=q[p+'to'],q[p+'tu']; q['pm']=imp(o)/(imp(o)+imp(u)); q['win']=np.where(q.tg>L,1,np.where(q.tg<L,0,np.nan)); f=pd.Series(np.nan,q.index); 
    print(p,'corr with goals: line',round(np.corrcoef(L,q.tg)[0,1],3),'model',round(np.corrcoef(q.mu,q.tg)[0,1],3))
    a=1-poisson.cdf(np.floor(L),q.mu); b=poisson.cdf(np.ceil(L)-1,q.mu); q['pq']=(a/(a+b)).clip(.05,.95); X=lambda d:np.c_[lg(d.pm),lg(d.pq)-lg(d.pm)]; ws=[]
    for s in q.s.unique():
        tr=q[(q.s!=s)&q.win.notna()]; te=q[q.s==s]; m=LogisticRegression(C=1).fit(X(tr),tr.win); f[te.index]=m.predict_proba(X(te))[:,1]; ws.append(round(m.coef_[0][1],2))
    q['f']=f; k=q.win.notna(); print(' weights',ws,'ll',round(ll(q.f[k],q.win[k]),4),'price',round(ll(q.pm[k],q.win[k]),4))
    x=pd.concat([q.assign(side='O',e=q.f*(1+pay(o))-1,r=np.where(q.win==1,pay(o),np.where(q.win==0,-1.,0))),q.assign(side='U',e=(1-q.f)*(1+pay(u))-1,r=np.where(q.win==0,pay(u),np.where(q.win==1,-1.,0)))])
    for t in(0,.02,.04,.06): rep(f'  edge {t}+',x[x.e>t])
