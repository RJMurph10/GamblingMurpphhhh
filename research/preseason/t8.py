from new import *
def allpx(l,ys):
    "median under/over/spread price over every book, by game"
    P={}
    for y in ys:
        for g in L(l,y):
            v={'un':[],'ov':[]}
            for b in g['lines']:
                if str(b['id']) in F.LIVE: continue
                for k,o in(('un','under'),('ov','over')):
                    p=np.nan
                    for w in('close','current'):
                        p=px(F.am(((b.get(w) or {}).get(o)))); 
                        if p==p: break
                    if p!=p: p=px(F.am(b.get(o+'Odds')))
                    if p==p: v[k].append(p)
            P[g['id']]={k:(F.np.median([x if x>0 else x for x in q]) if q else np.nan) for k,q in v.items()}
    return P
def line(u,s,l): show(np.asarray(u,float),np.asarray(s),l)
def two(m,u,s,l,new,mn=1):
    m=np.asarray(m); u=np.asarray(u,float); s=np.asarray(s); show(u[m],s[m],l,mn)
    for t,k in(('     first-pass seasons',~np.isin(s,new)),('     fresh seasons',np.isin(s,new))): show(u[m&k],s[m&k],t,mn)
print('##### NFL'); z=fr('nfl',[2018,2019,2021,2022,2023,2024,2025,2026]); NEW=[2018,2019,2021]; a=z.sp.abs(); u=side(z,z.sp>0); v=ml(z,z.sp>0); wk=np.maximum(z.hn,z.an); fin=(z.s.isin([2018,2019])&(wk>=4))|(~z.s.isin([2018,2019])&(wk>=3)); B=(a>=.5)&(a<=3)
two(B,u,z.s,'BASE dogs +0.5..+3',NEW); print('   95%',ci(u[B])); two(B&~fin,u,z.s,'not final game',NEW); print('   95%',ci(u[B&~fin])); two(B&fin,u,z.s,'final game (would drop)',NEW)
for l,m in(('+0.5 to +1.5',a<=1.5),('+2 to +2.5',(a>=2)&(a<=2.5)),('+3',a==3),('+3.5 to +4',(a>=3.5)&(a<=4)),('home dog',z.sp>0),('road dog',z.sp<0),('total <37',z.tot<37),('total 37+',z.tot>=37),('dog off a loss',np.where(z.sp>0,z.hlm,z.alm)<0),('dog off a win',np.where(z.sp>0,z.hlm,z.alm)>0),('week 1',wk==1),('week 2',wk==2),('dog price worse than -112',np.where(z.sp>0,z.sph,z.spa)<-112)): two((B if 'to +4' not in l else a>0)&m,u,z.s,'  '+l,NEW)
two(B&~fin,v,z.s,'moneyline, not final',NEW); print('   95%',ci(v[B&~fin])); two(B&fin,v,z.s,'moneyline, final',NEW); two((a>=3.5)&(a<=7)&~fin,v,z.s,'ML +3.5..7 not final',NEW); print('prices known',z[B].sph.notna().mean().round(2),'spread corr no leak: followers of move', )
o=z[B&z.spo.notna()]; print('open->close move vs result corr',np.corrcoef(z.sp[z.spo.notna()]-z.spo[z.spo.notna()],(-z.M-z.spo)[z.spo.notna()])[0,1].round(2))
bo=(z.spo.abs()>=.5)&(z.spo.abs()<=3); show(side(z,z.spo>0,'o')[bo&~fin],z.s[bo&~fin],'taken at opener, not final')
print('\n##### MLB Arizona'); z=fr('mlb',range(2020,2026)); NEW=[2020,2021,2022]; P=allpx('mlb',range(2020,2026)); z['un2']=[P[i]['un'] for i in z.id]; z['ov2']=[P[i]['ov'] for i in z.id]
bu=lambda p:np.where(z.tot.isna(),np.nan,np.where(z['T']<z.tot,F.pay(p),np.where(z['T']>z.tot,-1,0)))
u=bu(z.un2.fillna(-110)); known=z.un2.notna(); az=z.h.isin(AZ); mo=pd.to_datetime(z.day); feb=mo.dt.month==2; print('Arizona price known, any book',known[az&z.tot.notna()].groupby(z.s).mean().round(2).to_dict(),'median',z.un2[az].median())
two(az,u,z.s,'BASE Arizona under',NEW); two(az&feb,u,z.s,'February (would drop)',NEW); M=az&~feb; two(M,u,z.s,'Arizona under, March on',NEW); print('   95%',ci(u[M])); two(M&known,u,z.s,'  real price only',NEW); print('   95%',ci(u[M&known])); two(M,bu(pd.Series(-115.,z.index)),z.s,'  all at -115',NEW); two(M,bu(pd.Series(-120.,z.index)),z.s,'  all at -120',NEW)
for l,m in(('Mar 1-10',(mo.dt.month==3)&(mo.dt.day<=10)),('Mar 11-20',(mo.dt.month==3)&mo.dt.day.between(11,20)),('Mar 21+',(mo.dt.month>3)|((mo.dt.month==3)&(mo.dt.day>20))),('total <10',z.tot<10),('10-10.5',z.tot.between(10,10.5)),('11+',z.tot>=11),('price -115 or better',known&(z.un2>=-115)),('price worse',known&(z.un2<-115))): two(M&m,u,z.s,'  '+l,NEW)
two(M&(z.tot>=11),u,z.s,'Arizona March 11+',NEW); two(~az&feb,bet(z,'over'),z.s,'Florida Feb over',NEW); two((z.tot>=11)&~az,u,z.s,'Florida 11+ under',NEW); two((z.tot>=11),u,z.s,'11+ both',NEW)
t=z[M]; op=t.toto.notna()&t.tot.notna(); print('corr(close-open, result-open)',np.corrcoef((t.tot-t.toto)[op],(t['T']-t.toto)[op])[0,1].round(2)); show(bet(z,'under','o')[M],z.s[M],'at the open'); print('avg total',t.tot.mean().round(2),'avg runs',t[t.tot.notna()]['T'].mean().round(2),'median',t[t.tot.notna()]['T'].median())
d2=pd.DataFrame({'d':z.day,'u':u})[M].dropna(); g=[q.u.values for _,q in d2.groupby('d')]; r=np.random.default_rng(1); b=[]; 
for _ in range(3000): x=np.concatenate([g[i] for i in r.integers(0,len(g),len(g))]); b.append(x.mean())
print('95% resampling whole days',np.percentile(b,[2.5,97.5]).round(3))
print('\n##### NHL 6.5'); z=fr('nhl',range(2021,2026)); u=bet(z,'under'); m=z.tot==6.5; show(u[m],z.s[m],'under 6.5'); print(ci(u[m])); n=np.maximum(z.hn,z.an)
for l,k in(('games 1-3',n<=3),('4+',n>=4),('b2b',(z.hoff==1)|(z.aoff==1)),('price > -115',z.un>=-115),('price worse',z.un<-115)): show(u[m&k],z.s[m&k],'  '+l)
op=m&z.toto.notna(); print('move corr',np.corrcoef((z.tot-z.toto)[op],(z['T']-z.toto)[op])[0,1].round(2))
print('\n##### Summer League'); z=pd.read_pickle('sl.pkl'); a=z.sp.abs(); u=side(z,z.sp>0); 
for lo,hi in((2,6.5),(2.5,6.5),(3,6),(3,6.5),(3,7),(3,8.5),(3.5,6.5),(.5,6.5)): m=(a>=lo)&(a<=hi); show(u[m],z.s[m],f'dogs +{lo}..+{hi}')
n=np.maximum(z.hn,z.an); m=(a>=3)&(a<=6.5)
for l,k in(('home listed',z.sp>0),('road listed',z.sp<0),('game 1-2',n<=2),('3-4',n.between(3,4)),('5+',n>=5),('low total',z.tot<z.groupby('s').tot.transform('median')),('high total',z.tot>=z.groupby('s').tot.transform('median'))): show(u[m&k],z.s[m&k],'  '+l)
# how often luck alone would find a band this good in five-for-five seasons
r=np.random.default_rng(2); q=z[(a>0)&z.sp.notna()]; A=q.sp.abs().values; S=q.s.values; bands=[(l,h) for l in(.5,2,2.5,3,3.5,4,5) for h in(2.5,3,4.5,5,6.5,8.5,30) if h>l]; c=c2=0
for _ in range(3000):
    w=np.where(r.random(len(A))<.5,.909,-1); f=0
    for l,h in bands:
        k=(A>=l)&(A<=h)
        if k.sum()>=100 and all(w[k&(S==y)].sum()>0 for y in range(2022,2027)): f=1; break
    c+=f
print('luck finds a five-for-five band',c/3000)
