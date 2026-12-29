exec(open('base.py').read())
D['b2h']=(D.hr==1)*1.;D['b2a']=(D.ar==1)*1.;D['r3h']=D.h3;D['r3a']=D.a3; D['pog']=D.po*1.
dif=lambda k:D['h_'+k]-D['a_'+k]
for k in('x5a_0.03','x5a_0.07','f5a_0.04','g5_0.02','xp_0.02','x_0.04','g_0.025','g_0.06','sog_0.04','hd_0.03','pen_0.02','gk','gke','pk','pa','ix','miss'): D['d_'+k]=dif(k)
RS=['b2h','b2a','r3h','r3a','pog']
SETS={'old kind (goals, shots, goalie, rest)':['d_g_0.025','d_sog_0.04','d_gk']+RS,
 'shot quality':['d_x5a_0.03','d_x5a_0.07','d_xp_0.02','d_pen_0.02','d_gk']+RS,
 'shot quality + goals + attempts':['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gk']+RS,
 '+ players (last lineup)':['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gk','d_pk','d_ix']+RS,
 '+ players (tonight lineup)':['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gk','d_pa','d_ix','h_miss','a_miss']+RS,
 'all, expected goalie, last lineup (at the opener)':['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gke','d_pk','d_ix']+RS}
B=D[D.y.notna()].copy(); P={}
for nm,c in SETS.items():
    p=pd.Series(np.nan,B.index)
    for s in range(2013,2028):
        tr=B[(B.s<s)&(B.s>=2011)&(B.gn>=5)]; te=B[B.s==s]; m=make_pipeline(StandardScaler(),LogisticRegression(C=.05)).fit(tr[c],tr.y); p[te.index]=m.predict_proba(te[c])[:,1]
    P[nm]=p
B['p_old']=P['old kind (goals, shots, goalie, rest)'];B['p_all']=P['+ players (tonight lineup)'];B['p_open']=P['all, expected goalie, last lineup (at the opener)']; B.to_pickle('B.pkl')
q=B[B.po_.notna()&B.pc_.notna()&(B.s>=2013)]; print('games with both lines',len(q)); print('home rate      ',round(ll(np.full(len(q),q.y.mean()),q.y),4)); print('opener         ',round(ll(q.po_,q.y),4),' close',round(ll(q.pc_,q.y),4))
for nm,p in P.items():
    p=p[q.index]; print(f'{nm:52}',round(ll(p,q.y),4),'last 4 seasons',round(ll(p[q.s>=2024],q.y[q.s>=2024]),4),'vs open',round(ll(q.po_[q.s>=2024],q.y[q.s>=2024]),4),'close',round(ll(q.pc_[q.s>=2024],q.y[q.s>=2024]),4))
import statsmodels.api as sm
for nm,p in P.items():
    for w in('po_','pc_'):
        for l,k in(('13-22',q.s<=2022),('24-27',q.s>=2024)):
            r=sm.Logit(q.y[k],np.c_[np.ones(k.sum()),lg(q[w][k]),lg(p[q.index][k])-lg(q[w][k])]).fit(disp=0); print(f'  {nm[:40]:40} beyond {w} {l}: weight {r.params.iloc[2]:+.2f} t {r.tvalues.iloc[2]:+.1f}',end='')
        print()
