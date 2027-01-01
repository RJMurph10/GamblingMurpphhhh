import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
b=pd.read_pickle('/tmp/w18/b2.pkl');u=pd.read_pickle('/tmp/w18/u.pkl')
# implied points: sp = team's favor margin
b['imp']=(b.tl+b.sp)/2;b['pts']=(b.tot+b.m)/2;b['oi']=(b.tl-b.sp)/2;b['op']=(b.tot-b.m)/2
k=b.season.astype(str)+b[['team','opp']].apply(lambda r:'-'.join(sorted(r)),axis=1);n=b[b.rst].groupby(k[b.rst]).team.size()
x=b[b.rst&(k.map(n)==1)]
def rec(a,l):
    w,lo=(a>l).sum(),(a<l).sum();return f"{w}-{lo} ({100*w/max(w+lo,1):.0f}%, {w*.909-lo:+.1f}u)"
for nm,s in(('all',x.season>0),('2002-09',x.season<2010),('2010-17',x.season.between(2010,2017)),('2018-25',x.season>=2018)):
    y=x[s];hf=lambda v:np.floor(v)+.5
    print(nm,'n',len(y),'| resting team total over',rec(y.pts,hf(y.imp)),f"avg {(y.pts-y.imp).mean():+.1f}",'| opponent team total over',rec(y.op,hf(y.oi)),f"avg {(y.op-y.oi).mean():+.1f}")
for nm,s in(('opp eliminated',x.opp.values!=None),):
    pass
o=b[['season','team','out']].rename(columns={'team':'opp','out':'oout'});x=x.merge(o,on=['season','opp'])
for v in(True,False):
    y=x[x.oout==v];print('opponent eliminated' if v else 'opponent alive/in','n',len(y),'rest TT',rec(y.pts,np.floor(y.imp)+.5),'opp TT',rec(y.op,np.floor(y.oi)+.5))
for nm,s in(('resting at home',x.h==1),('resting away',x.h==0),('opp allows 23+',x.team!=''),):
    y=x[s];print(nm,len(y),'rest TT',rec(y.pts,np.floor(y.imp)+.5),'opp TT',rec(y.op,np.floor(y.oi)+.5))
# control: every final-week game without a resting team
c=b[~b.rst&~k.isin(n.index)];print('other finales TT over',rec(c.pts,np.floor(c.imp)+.5))
# opponent top receiver and back by era
for pos,rl,col in(('WR',1,'receiving_yards'),('RB',1,'rushing_yards'),('RB',1,'carries'),('QB',1,'passing_yards')):
    z=u[(u.position==pos)&(u.role==rl)&(u['a_'+col]>0)&u.played];f=(z[~z['last']][col]/z[~z['last']]['a_'+col]).median();q=z[z['last']&(z.orst==True)&(z.rst!=True)]
    print('opp',pos,rl,col,[rec(t[col],t['a_'+col]*f) for t in(q,q[q.season<2010],q[q.season.between(2010,2017)],q[q.season>=2018])])
# rested-team starters who did play: how much, line-free
q=u[(u.rst==True)&u['last']];
for (p,r,c0) in(('QB',1,'attempts'),('RB',1,'carries'),('WR',1,'targets')):
    z=q[(q.position==p)&(q.role==r)];e=z[z.season>=2018];y=e[e.played];print(p,r,'2018+: sat',(~e.played).sum(),'of',len(e),'; those who played got',round((y[c0]/y['a_'+c0]).median()*100),'% of usual',c0)
