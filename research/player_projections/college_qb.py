import sys; sys.path.insert(0,'/tmp')
from evl import *
R=go('cfb'); Q=R[R.m.isin(['Pass yds','Pass att','Completions','Pass TDs'])]
print('COLLEGE QB'); 
for n,q in(('unders edge 10%+',Q[Q.eu>=.1]),('unders edge 20%+',Q[Q.eu>=.2]),('overs edge 10%+',Q[Q.eo>=.1])): sh(n,q,'o' if 'over' in n else 'u')
ru=Q[(Q.gap<=-.2)&(Q.u>=-160)]; sh('current rule',ru,'u'); sh(' rule + model agrees 5%+',ru[ru.eu>=.05],'u'); sh(' rule, model says no',ru[ru.eu<.05],'u'); sh(' model 10%+, rule says no',Q[(Q.eu>=.1)&~((Q.gap<=-.2)&(Q.u>=-160))],'u')
z=Q[(Q.eu>=.1)]; sh('model bowls',z[z.bowl==1],'u'); sh('model regular season',z[z.bowl==0],'u'); one=z.sort_values('eu',ascending=False).drop_duplicates(['d','n']); sh('one bet per QB per game',one,'u')
r=one.ru.values; k=pd.factorize(one.d+one.n)[0]; rg=np.random.default_rng(1); b=[rg.choice(r,len(r)).mean() for _ in range(4000)]; print('95% range',np.percentile(b,[2.5,97.5]).round(3))
