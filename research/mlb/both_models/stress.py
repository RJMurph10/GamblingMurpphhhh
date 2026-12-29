exec(open('/tmp/tot.py').read().split("if __name__=='__main__'")[0])
n3=open('dev3.py').read(); exec(n3[n3.index("W=['tc'"):n3.index("# v3's own")])
print('weights fitted per season out; live weights', open('/home/claude/nbaprops/src/lib/mlb/open-totals.ts').read().split('OPEN_TOTAL_WEIGHTS')[1][:120].replace('\n',' '))
def G(d,p,th=.02): 
    e=(1-p)*(1+pay(d.un))-1; return np.asarray(e)>th
def line(d,k): return f'{int((d.u[k]>0).sum())}-{int((d.u[k]<0).sum())} {d.u[k].sum():+.1f}u {100*d.u[k].mean():+.1f}% '+' '.join(f'{d.u[k&(d.season==y)].sum():+.0f}' for y in sorted(d.season.unique()))
print('\nFORECAST ERROR, unders 2%+ (mean of 8)')
for lab,q in(('good 2.5F 3mph 25deg',(2.5,3,25)),('typical 4F 4.5mph 45deg',(4,4.5,45)),('poor 6F 6mph 70deg',(6,6,70))):
    A=[]
    for s in range(8):
        n=noisy(d,*q,s); e=d.copy(); e['wxm']=2*(n.values@b); p=loso(e,L); k=G(e,p); A.append([k.sum(),d.u[k].sum()]+[d.u[k&(d.season==y).values].sum() for y in range(2021,2027)])
    A=np.mean(A,0); print(f'  {lab}: {A[0]:.0f} bets {A[1]:+.1f}u {100*A[1]/A[0]:+.1f}% by season',A[2:].round(0))
print('\nno weather at all'); p=loso(d,lambda d:[d.mk0-d.ft]); print('  ',line(d,G(d,p)))
print('walk-forward weights (earlier seasons only)'); X=L(d); X=np.column_stack([np.ones(len(d))]+[x.values for x in X]); p=np.full(len(d),np.nan)
for y in range(2022,2027): tr=((d.season<y)&d.y.notna()).values; bb=fitlogit(X[tr],d.y.values[tr],logit(d.q.values)[tr]); te=(d.season==y).values; p[te]=expit(logit(d.q.values)[te]+X[te]@bb)
print('  ',line(d,G(d,p)))
for bk in('fd','mg','cz','b3','br'):
    try: e=prep(bk,range(2021,2026))
    except Exception as x: print(bk,x); continue
    if len(e)<2000: continue
    e['u']=np.where(e.y.isna(),0,np.where(e.y==0,pay(e.un),-1.)); print(bk,line(e,G(e,loso(e,L))))
k=d.evl>.02
hrs=None
print('\nline moves after the open: toward',((d.dk_c_tot<d.L)&k).sum()/k.sum(),'away',((d.dk_c_tot>d.L)&k).sum()/k.sum(),'same',((d.dk_c_tot==d.L)&k).sum()/k.sum())
print(' if the total is half a run lower when we bet:',end=' '); T=d['T']; uu=np.where(T<d.L-.5,1/1.1,np.where(T>d.L-.5,-1.,0.)); print(round(uu[k].sum(),1),round(100*uu[k].mean(),1)); 
same=k&(d.dk_c_tot==d.L); print(' bets where the number never moved',line(d,same)); 
q=d[k]
def cut(n,m): m=m.reindex(d.index).fillna(False); print(f'  {n:30s} in {line(d,k&m):75s} | out {line(d,k&~m)}')
print('\nSLICES'); mo=d.date.dt.month
for n,m in (('April or earlier',mo<=4),('May',mo==5),('June-July',mo.isin([6,7])),('Aug',mo==8),('Sept on',mo>=9),('total 7.5 or less',d.L<=7.5),('total 8',d.L==8),('8.5',d.L==8.5),('9+',d.L>=9),('10+',d.L>=10),('day',~d.night.astype(bool)),('roof',d.dome==1),('Coors',d.park.astype(str).str.startswith('DEN')),('Wrigley',d.park=='CHI11'),('below 60F',(d.tc*10+72<60)&(d.dome==0)),('above 85F',(d.tc*10+72>85)&(d.dome==0)),('wind out 8+',d.wo>=.8),('wind in 8+',d.wi>=.8),('under juice -115 or worse',d.un<=-115),('plus price',d.un>=100),('old rule 6%+ agrees',d.n16>=.56),('old rule leans over',d.n16<.5)): cut(n,m)
dan=(d.a_dan+d.h_dan)>=1; cut('day after night',dan)
eo=d.p2*(1+pay(d.ov))-1; uo=np.where(d.y.isna(),0,np.where(d.y==1,pay(d.ov),-1.)); z=d.assign(u=uo); print('OVERS 2%+',line(z,eo>.02),'| 4%+',line(z,eo>.04),'| old rule under 50% too',line(z,(eo>.02)&(d.n16<.5)))
d.to_pickle('/home/claude/mp/tot.pkl')
