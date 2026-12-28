import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t10.py').read())
f=d.tc.values*10+72; wrig=(d.wwi>=.5).values&(mo>=6); s4=out&(f<65)&(rel>=.84)&(gap<-.05); l1=A_&(L>=8.5)
for n,k in(('L1',l1),('L4',s4),('L5',wrig)): k=k&has; show(u[k],yr[k],n); r=np.random.default_rng(1); v=u[k]; print('   95%',np.percentile([r.choice(v,len(v)).mean() for _ in range(3000)],[2.5,97.5]).round(3))
print('overlap 1&4',(l1&s4&has).sum(),'1&5',(l1&wrig&has).sum(),'4&5',(s4&wrig&has).sum())
print('L1 neighbours at 8.5+:'); 
for c in(3,5,8,10,12,15,20): print('  starts<=',c,line((Q.cst<=c).values&dan&(L>=8.5)))
print('  veteran, dan, 8.5+',line((Q.cst>20).values&dan&(L>=8.5))); print('  new, not dan, 8.5+',line((Q.cst<=10).values&~dan&(L>=8.5))); print('  DK close 21-26'); k=l1&nc; show(uc[k],yr[k],'  close'); k=l1&nf; show(uf[k],yr[k],'  FanDuel open')
nz=np.random.default_rng(4); R=[]
for i in range(60):
    w=np.clip(d.wwi.values*10+nz.normal(0,4.5,len(d)),0,None)*(d.park.values=='CHI11')*(d.wwi.values>0); k=(w>=5)&(mo>=6)&has; R.append((k.sum(),u[k].sum()))
print('Wrigley, wind forecast off by 4.5 mph',np.mean(R,0).round(1))
R=[]
for i in range(60): k=out&(f+nz.normal(0,4,len(f))<65)&(rel>=.84)&(gap+nz.normal(0,.04,len(f))<-.05)&has&(yr>=2021); R.append((k.sum(),u[k].sum()))
print('Strong bats 21-26, forecast error',np.mean(R,0).round(1))
