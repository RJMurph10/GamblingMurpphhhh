from lib import *
Z=pd.read_pickle('ZG.pkl'); S=pd.read_pickle('/home/claude/ml/SP.pkl')[['gid','k','ps_inefficient']]; Z['gid']=Z.gid.astype(str); S['gid']=S.gid.astype(str); S['k']=S.k.str.replace(' ','');Z['k']=Z.k.str.replace(' ','')
h=Z[Z.mkt=='Hits allowed'].merge(S,on=['gid','k']); h=h[(h.pr_under>=-200)&np.isfinite(h.p_under.astype(float))]; a=h[h.ps_inefficient]; print(len(h),len(a))
show(a.p_under,a.s,'wasteful starter, hits allowed under')
m=h.gap.median()
for lab,k in(('model leans under',a.gap<0),('model leans over',a.gap>=0),('cool/wind-in day',a.wx<=0),('warm/wind-out day',a.wx>0),('total came down',a.mv<0),('total flat/up',a.mv>=0)): show(a.p_under[k],a.s[k],'  + '+lab)
e=Z[Z.mkt=='Earned runs allowed'].merge(S,on=['gid','k']); e=e[(e.pr_under>=-200)]; show(e.p_under[e.ps_inefficient],e.s[e.ps_inefficient],'wasteful starter, earned runs under')
