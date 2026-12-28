from new import *
def dec(q):
    m=float(np.median([p/100 if p>0 else 100/-p for p in q])); return m*100 if m>=1 else -100/m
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
            P[g['id']]={k:(dec(q) if q else np.nan) for k,q in v.items()}
    return P
def line(u,s,l): show(np.asarray(u,float),np.asarray(s),l)
def two(m,u,s,l,new,mn=1):
    m=np.asarray(m); u=np.asarray(u,float); s=np.asarray(s); show(u[m],s[m],l,mn)
    for t,k in(('     first-pass seasons',~np.isin(s,new)),('     fresh seasons',np.isin(s,new))): show(u[m&k],s[m&k],t,mn)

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

print('luck: random 50/50 within same games, P(6-for-6 up and ROI>=this)')
P0=u[M]; S=z.s.values[M]; w=~np.isnan(P0); 
pr=np.where(z.un2>0,z.un2/100,100/-z.un2)[M][w]; S=S[w]; r=np.random.default_rng(3); pb=1/(1+pr)*.955; c=0
for _ in range(5000):
    x=np.where(r.random(len(pr))<pb,pr,-1); c+=x.mean()>=np.nanmean(P0) 
print(c/5000)
k=(z.tot>=11)&~az; two(k,bu(z.un2),z.s,'Florida 11+ alone',NEW); two(~az&~feb,bu(z.un2),z.s,'Florida March under',NEW)
# best available price at the consensus line, and one book at a time
for bid in('58','45','40','36','47','38'):
    R=[]
    for y in range(2020,2026):
        for g in L('mlb',y):
            t={q['homeAway']:q for q in g['teams']}
            if t['home']['abbr'] not in AZ or pd.Timestamp(g['date']).tz_convert('America/New_York').month==2: continue
            for b in g['lines']:
                if str(b['id'])!=bid: continue
                ln=F.am(b.get('overUnder')); p=px(F.am(b.get('underOdds'))); T=t['home']['score']+t['away']['score']
                if ln==ln and 5<=ln<=20 and p==p: R.append((y,F.pay(p)*1. if T<ln else -1. if T>ln else 0.))
    if R: show(np.array([q[1] for q in R]),np.array([q[0] for q in R]),'  book '+bid)
