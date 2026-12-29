exec(open('bet.py').read().split("if __name__")[0])
from sklearn.linear_model import PoissonRegressor; from scipy.stats import poisson
B['tg']=B.hg+B.ag+((B.hg==B.ag)&~B.po)*1.; sm_=lambda k:B['h_'+k]+B['a_'+k]
for k in('x5a_0.03','x5a_0.07','f5a_0.04','g5_0.02','xp_0.02','x_0.04','g_0.025','g_0.06','hd_0.03','pen_0.02','gke','gk','ix','pk'): B['s_'+k]=sm_(k)
B['b2']=(B.hr==1)*1.+(B.ar==1); lgg=B.groupby('s').tg.transform('mean'); B['lg40']=B.sort_values('date').tg.shift().rolling(200,min_periods=50).mean()
C=['s_x5a_0.03','s_x5a_0.07','s_f5a_0.04','s_g5_0.02','s_xp_0.02','s_x_0.04','s_g_0.025','s_g_0.06','s_hd_0.03','s_pen_0.02','s_gke','s_ix','b2','lg40','po']; B['po']=B.po*1.
Q=B[C].notna().all(axis=1)&B.tg.notna(); mu=pd.Series(np.nan,B.index)
for s in range(2013,2028):
    tr=B[(B.s<s)&(B.s>=2011)&Q]; te=B[(B.s==s)&Q]; m=make_pipeline(StandardScaler(),PoissonRegressor(alpha=1.)).fit(tr[C],tr.tg); mu[te.index]=m.predict(te[C])
B['mu']=mu; print('corr model total/goals',round(B[['mu','tg']].corr().iloc[0,1],3),'line/goals',round(B[['ot','tg']].corr().iloc[0,1],3))
for w in 'oc':
    q=B[B[w+'t'].notna()&B.mu.notna()&B[w+'to'].notna()].copy(); L=q[w+'t']
    # old seasons kept one side's price only: the other side is priced with the usual 20-cent gap
    o=q[w+'to']; u=q[w+'tu'] if w+'tu' in q else np.nan; cents=lambda a:np.where(a<0,a+100,a-100)
    est=np.where(cents(o)*-1-20>=0,cents(o)*-1-20+100,cents(o)*-1-20-100); u=np.where(q[w+'tu'].notna(),q[w+'tu'],est); q['u']=u; q['o']=o; q=q[(q.o.abs()>=100)&(q.u.abs()>=100)]; L=q[w+'t']
    I=imp(q.o)+imp(q.u); q['pm']=imp(q.o)/I; q=q[(I>1)&(I<1.1)]; L=q[w+'t']
    a=1-poisson.cdf(np.floor(L),q.mu); b=poisson.cdf(np.ceil(L)-1,q.mu); q['pq']=(a/(a+b)).clip(.05,.95); q['win']=np.where(q.tg>L,1,np.where(q.tg<L,0,np.nan))
    print('\n',w,'rows',q.groupby('s').size().to_dict()); f=pd.Series(np.nan,q.index); ws={}
    X=lambda d:np.c_[lg(d.pm),lg(d.pq)-lg(d.pm)]
    for s in range(2015,2028):
        tr=q[(q.s<s)&q.win.notna()]; te=q[q.s==s]
        if len(te): m=LogisticRegression(C=100).fit(X(tr),tr.win); f[te.index]=m.predict_proba(X(te))[:,1]; ws[s]=round(m.coef_[0][1],2)
    q['f']=f; k=q.f.notna()&q.win.notna(); print('weights',ws,'log loss',round(ll(q.f[k],q.win[k]),4),'price',round(ll(q.pm[k],q.win[k]),4)); q=q[q.f.notna()]
    x=pd.concat([q.assign(side='O',e=q.f*(1+pay(q.o))-1,pr=q.o,r=np.where(q.win==1,pay(q.o),np.where(q.win==0,-1.,0))),q.assign(side='U',e=(1-q.f)*(1+pay(q.u))-1,pr=q.u,r=np.where(q.win==0,pay(q.u),np.where(q.win==1,-1.,0)))])
    for t in(0,.02,.04,.06,.08): rep(f'edge {t:.0%}+',x[x.e>t])
    y=x[x.e>.04]; rep('  over',y[y.side=='O']); rep('  under',y[y.side=='U']); rep('  last four',y[y.s>=2024])
B[['gid','mu']].to_pickle('mu.pkl')
