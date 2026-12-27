src=open('/tmp/ri2.py').read().split("for mk in(")[0]; exec(src)
u=q[(q.mkt=='Rebounds')&(q.side=='under')&q.pr.between(-160,150)].copy()
print('## exact cutoffs, first game back, rebounds under')
for t in(3,4,5,6,7,8,10): L(f'missed {t}+',u[u.gap>=t])
for lo,hi in((3,4),(5,6),(7,9),(10,15),(16,50)): L(f'missed {lo}-{hi}',u[u.gap.between(lo,hi)])
since=lambda n,m:(u.gap>=m)|((u.since<=n-1)&(u.miss>=m))
for m in(4,5,6,7,8,10):
    for n in(1,2,3,5): L(f'games 1-{n} back after {m}+',u[since(n,m)])
b6=since(3,6); L('ONLY games 2-3 after 6+',u[b6&(u.gap<6)])
z=u[since(3,5)]
print('## inside games 1-3 after 5+')
z['proj']=np.where(z.gapu.isna(),'none',np.where(z.gapu>=.1,'10%+ below',np.where(z.gapu>0,'0-10 below','above')))
for v in z.proj.unique(): L('proj '+v,z[z.proj==v])
for lo,hi in((0,3.6),(3.6,5.6),(5.6,8.6),(8.6,30)): L(f'line {lo}-{hi}',z[z.line.between(lo,hi)])
for a,c in(('avg min 28+',z.avm>=28),('avg min 20-28',z.avm.between(20,28)),('avg min <20',z.avm<20),('big',z.pos<=1),('wing/guard',z.pos>1),('home',z.ishome.astype(bool)),('road',~z.ishome.astype(bool)),('line below avg by 10%+',z.line<=.9*z.avr),('line at/above avg',z.line>=z.avr),('price -110+',z.pr>=-110),('price worse',z.pr<-110)): L(a,z[c])
print('minutes in return games vs season avg:'); 
F=u.drop_duplicates(['gid','aid']); 
for a,c in(('1st back 6+',F.gap>=6),('2nd',(F.since==1)&(F.miss>=6)),('3rd',(F.since==2)&(F.miss>=6)),('4th',(F.since==3)&(F.miss>=6)),('5th',(F.since==4)&(F.miss>=6)),('others',(F.gap==0)&(F.since>8))): f=F[c]; print(f'  {a:12} n={len(f)} min {f.min_.mean()-f.avm.mean():+.1f} reb vs avg {f.reb.mean()-f.avr.mean():+.2f} line vs avg {f.line.mean()-f.avr.mean():+.2f} reb vs line {f.reb.mean()-f.line.mean():+.2f}')
r=u[(u.n>=8)&(u.gapu>=.1)]; s5=since(3,5).reindex(r.index); strong=r.line.isin([4.5,5.5])|(r.gapu>=.3)
print('## our rebound rule'); L('rule',r); L('rule, games 1-3 after 5+',r[s5]); L('rule, the rest',r[~s5]); L('strong tier + return',r[strong&s5]); L('weak tier + return',r[~strong&s5]); L('weak tier rest',r[~strong&~s5])
m=since(3,5); no=u[m&~((u.n>=8)&(u.gapu>=.1))]; L('return, NOT in our rule',no)
for c in('top','otop','pg'):
    for v in('in','out still','out new','back'): L(f'rule: {c} {v}',r[r[c]==v])
L('rule: no regular out known',r[r.nout==0]); L('rule: 1+ regular out known',r[r.nout>=1]); L('rule: own big out known',r[r.bigout>=1]); L('rule: opp big out known',r[r.obigout>=1])
print(z.pl.nunique(),z.groupby('pl').p.agg(['size','sum']).sort_values('sum').tail(5)); t=z.groupby('pl').p.sum().sort_values().index[-5:]; L('without best 5',z[~z.pl.isin(t)])
print('dups',u.duplicated(['gid','aid']).sum())
