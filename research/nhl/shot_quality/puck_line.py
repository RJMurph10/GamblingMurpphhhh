import sys,os,io,contextlib; os.chdir('/home/claude/xg')
with contextlib.redirect_stdout(io.StringIO()): exec(open('prod/bt2.py').read().split("O=[]")[0])
P=pd.read_pickle('prod/P.pkl'); P['date']=P.date.astype(str).str[:10]; E1=pd.read_pickle('espn.pkl'); E1['date']=E1.date.astype(str).str[:10]; print(E1.columns.tolist(),E1.groupby('y').size().to_dict())
P['mar']=np.where(P.hg!=P.ag,P.hg-P.ag,np.where(P.y==1,1,-1)); P['h']=P.home;P['a']=P.away
def pick(p):
    e=E1[(E1.y>=2024)&E1[p+'hso'].abs().ge(100)&E1[p+'aso'].abs().ge(100)&E1[p+'hs'].abs().eq(1.5)].copy(); e['I']=imp(e[p+'hso'])+imp(e[p+'aso']); e=e[e.I.between(1.005,1.1)]; e['w']=imp(e[p+'hso'])/e.I; m=e.groupby(['date','h','a']).w.transform('median'); return e.assign(d=(e.w-m).abs()).sort_values('d').drop_duplicates(['date','h','a'])[['date','h','a',p+'hs',p+'hso',p+'aso','w']]
T=P[(P.season<=2023)&P.pc_.notna()&P.goals.notna()&P.y.notna()]; fm=LogisticRegression(C=100).fit(np.c_[lg(T.pc_),T.goals],(T.mar>1.5)*1); fp=LogisticRegression(C=100).fit(np.c_[lg(T.pc_),T.goals],(T.mar>-1.5)*1)
fmt=lambda x:f'{(x.r>0).sum()}-{(x.r<0).sum()} {x.r.sum():+.1f}u {100*x.r.mean():+.1f}% ('+' '.join(f'{int(s)%100}:{v.r.sum():+.0f}/{len(v)}' for s,v in x.groupby('season'))+')' if len(x) else 'none'
res={}
for p in 'oc':
    q=P.merge(pick(p),on=['date','h','a']); q=q[q.y.notna()&(q.games>=10)&(q.playoff==0)&q.p_shots.notna()].copy(); q['cov']=((q.mar+q[p+'hs'])>0)*1.
    for nm in('p_shots','p_plain'):
        X=np.c_[lg(q[nm]),q.goals]; q['g_'+nm]=np.where(q[p+'hs']<0,fm.predict_proba(X)[:,1],fp.predict_proba(X)[:,1])
    print('\n',p,len(q),'log loss shots',round(ll(q.g_p_shots,q['cov']),4),'plain',round(ll(q.g_p_plain,q['cov']),4),'price',round(ll(q.w,q['cov']),4))
    q['mlboth']=0
    if q.ohm.notna().any(): a,b=q.p_shots-q.po_,q.p_plain-q.po_; q['mlboth']=np.where((np.sign(a)==np.sign(b))&(a.abs()>.05)&(b.abs()>.05),np.sign(a),0)
    for wt in(1,.5):
        f=sg(lg(q.w)+wt*(lg(q.g_p_shots)-lg(q.w))); x=pd.concat([q.assign(sd=1,e=f*(1+pay(q[p+'hso']))-1,r=np.where(q['cov']==1,pay(q[p+'hso']),-1.),l=q[p+'hs'],ed=q.g_p_shots-q.w,ed2=q.g_p_plain-q.w),q.assign(sd=-1,e=(1-f)*(1+pay(q[p+'aso']))-1,r=np.where(q['cov']==0,pay(q[p+'aso']),-1.),l=-q[p+'hs'],ed=q.w-q.g_p_shots,ed2=q.w-q.g_p_plain)])
        for t in(0,.02,.03,.05,.08): print(' wt',wt,'value',t,fmt(x[x.e>t]))
    b=x[(x.ed>.05)&(x.ed2>.05)]; print(' BOTH 5+',fmt(b)); 
    for t in(.03,.04,.06,.08): print('   both',t,fmt(x[(x.ed>t)&(x.ed2>t)]))
    print('   laying 1.5',fmt(b[b.l<0])); print('   taking 1.5',fmt(b[b.l>0])); print('   moneyline rule also fires, same side',fmt(b[b.mlboth==b.sd])); print('   moneyline rule silent',fmt(b[b.mlboth==0]))
    m=x[(x.mlboth==x.sd)]; print('   every moneyline-rule side, on the puck line',fmt(m)); k=m.assign(r=np.where(m.sd==1,np.where(m.y==1,pay(m.ohm),-1.),np.where(m.y==0,pay(m.oam),-1.))); print('   same games on the moneyline',fmt(k)); res[p]=x
pd.to_pickle(res,'/tmp/puck.pkl')
