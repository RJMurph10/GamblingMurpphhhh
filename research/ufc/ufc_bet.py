import numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
f=pd.read_pickle('/home/claude/rs/ufc.pkl').reset_index(drop=True); f['yr']=f.dt.dt.year
nanv=np.nan
def ex(r):
    q=r.q; o={}
    for k in('ka','kb','kda','kdb','ksa','ksb','kka','kkb'): o[k]=q.get(k,nanv)
    o['red']=q.get('red',nanv)
    if 'espn' in q:
        i=q['i']; P=[]
        for bid,b in q['espn']['B'].items():
            isaway=(b['aw0'])==(i==0); mine,opp=('a','h') if isaway else ('h','a')
            if 1<1/b['a']+1/b['h']<1.12: P.append((b[mine],b[opp]))
            if bid in('58','100') and 1<1/b['oa']+1/b['oh']<1.14:
                o['oA'],o['oB'],o['cA'],o['cB']=b['o'+mine],b['o'+opp],b[mine],b[opp]
            if bid in('58','100','40','36','45') and b['t'] and b['ov']==b['ov'] and b['un']==b['un'] and 1<1/b['ov']+1/b['un']<1.13 and 'tl' not in o: o['tl'],o['tov'],o['tun']=b['t'],b['ov'],b['un']; 
            if bid in('58','100') and b['oov']==b['oov'] and b['oun']==b['oun'] and b['ot']:
                try: o['otl']=float(str(b['ot']).lower().replace('o','').replace('u','')); o['otov'],o['otun']=b['oov'],b['oun']
                except: pass
            if bid=='58':
                for m,w in(('A','v'+mine),('B','v'+opp)):
                    for k,v in b[w].items(): o['m_'+k+m]=v
        if P: P=np.array(P); im=1/P/(1/P).sum(1,keepdims=True); o['pE']=np.median(im[:,0]); o['eA'],o['eB']=np.median(P,0)
    return o
f=pd.concat([f,pd.DataFrame([ex(r) for r in f.itertuples()])],axis=1)
g=f.ka.notna()&f.kb.notna(); s=1/f.ka+1/f.kb; g&=s.between(.98,1.14); f['pK']=np.where(g,1/f.ka/s,np.nan)
f['p']=f.pK.fillna(f.pE); f['PA']=np.where(f.pK.notna(),f.ka,f.eA); f['PB']=np.where(f.pK.notna(),f.kb,f.eB)
print('corr K v E',f[['pK','pE']].corr().iloc[0,1],'fights priced',f.p.notna().sum(),'openers',f.oA.notna().sum(), 'totals',f.tl.notna().sum(),'open tot',f.otl.notna().sum())
lg=lambda p:np.log(p/(1-p)); ll=lambda p,y:-np.mean(y*np.log(p)+(1-y)*np.log(1-p))
def show(b,t):
    if not len(b): print(t,'none'); return
    z=b.groupby('yr').u.agg(['size','sum']); print(f'{t:34s} n={len(b):5d} {(b.u>0).sum()}-{(b.u<0).sum()} {b.u.sum():+6.1f}u {100*b.u.mean():+5.1f}% |',' '.join(f"{str(k)[2:]}:{int(r['size'])},{r['sum']:+.0f}" for k,r in z.iterrows()))
D={}
for k in('elo','n','ssd','tdd','ctd','kd','lay','lw','str_','koL','age','reach'): D[k]=(f[k+'_a']-f[k+'_b'])
D['elo']/=200;D['lay']=(f.lay_a.clip(0,900)-f.lay_b.clip(0,900))/365;D['age']/=5;D['reach']/=5;D['n']=np.log1p(f.n_a)-np.log1p(f.n_b);D['deb']=(f.n_a==0).astype(int)-(f.n_b==0).astype(int)
X=pd.DataFrame(D).fillna(0)
import statsmodels.api as sm
m=f.p.notna()&(f.yr>=2010); r=sm.Logit(f.y[m],np.c_[lg(f.p[m]),X[m]]).fit(disp=0); print(pd.DataFrame(dict(c=r.params.values,z=r.tvalues.values),index=['mkt']+list(X)).round(2).T.to_string())
m2=f.oA.notna(); po=(1/f.oA)/(1/f.oA+1/f.oB); r=sm.Logit(f.y[m2],np.c_[lg(po[m2]),X[m2]]).fit(disp=0); print('opener',pd.DataFrame(dict(c=r.params.values,z=r.tvalues.values),index=['mkt']+list(X)).round(2).T.to_string())
print('ll open',ll(po[m2],f.y[m2]),'close',ll(((1/f.cA)/(1/f.cA+1/f.cB))[m2],f.y[m2]))
BB=[]
for yr in range(2014,2027):
    tr=m&(f.yr<yr); te=(f.yr==yr)&f.p.notna(); A=np.c_[lg(f.p[tr]),X[tr]]
    # symmetrize
    M=LogisticRegression(C=.05,fit_intercept=False,max_iter=500).fit(np.r_[A,-A],np.r_[f.y[tr],1-f.y[tr]])
    for nme,P,pa,pb in(('close',f.p,f.PA,f.PB),('open',po,f.oA,f.oB)):
        t=te&P.notna()&pa.notna(); 
        if not t.any(): continue
        pr=M.predict_proba(np.c_[lg(P[t]),X[t]])[:,1]
        for o,pp,w in((pa[t],pr,f.y[t]),(pb[t],1-pr,1-f.y[t])): BB.append(pd.DataFrame(dict(yr=yr,k=nme,o=o,ev=pp*o-1,u=np.where(w==1,o-1,-1))))
BB=pd.concat(BB)
for k in('close','open'):
    for e in(-1,0,.03,.06,.1): show(BB[(BB.k==k)&(BB.ev>e)],f'model {k} ev>{e}')
# situational, both sides
L=[]
for a,b_,pa,w,oa in(('a','b','PA',f.y,'oA'),('b','a','PB',1-f.y,'oB')):
    z=pd.DataFrame(dict(yr=f.yr,o=f[pa],op=f[oa],w=w,red=(f.red.astype(float) if a=='a' else 1-f.red.astype(float)),wom=f.WEIGHTCLASS.str.contains('Women'),wc=f.WEIGHTCLASS,rds=f.rds))
    for k in('age','lay','n','koL','lw','reach','str_','elo'): z[k]=f[k+'_'+a]; z[k+'2']=f[k+'_'+b_]
    L.append(z)
Z=pd.concat(L); Z=Z[Z.yr>=2010]; Z['u']=np.where(Z.w==1,Z.o-1,-1); Z['uo']=np.where(Z.w==1,Z.op-1,-1)
c=Z.o.notna()
T={'all':c,'fav <1.25':c&(Z.o<1.25),'1.25-1.5':c&Z.o.between(1.25,1.5),'1.5-2':c&Z.o.between(1.5,2),'dog 2-2.5':c&Z.o.between(2,2.5),'dog 2.5-4':c&Z.o.between(2.5,4),'dog 4+':c&(Z.o>4),
'5+ yrs younger':c&(Z.age<=Z.age2-5),'8+ yrs younger':c&(Z.age<=Z.age2-8),'5+ yrs older':c&(Z.age>=Z.age2+5),'opp 36+, self<32':c&(Z.age2>=36)&(Z.age<32),'8+ younger dog':c&(Z.age<=Z.age2-8)&(Z.o>=2),'8+ younger fav':c&(Z.age<=Z.age2-8)&(Z.o<2),
'layoff 1yr+':c&(Z.lay>400)&(Z.lay2<250),'vs layoff 1yr+':c&(Z.lay2>400)&(Z.lay<250),'debut vs vet':c&(Z.n==0)&(Z.n2>=3),'vet vs debut':c&(Z.n2==0)&(Z.n>=3),'off KO loss':c&(Z.koL==1)&(Z.koL2==0),'vs off KO loss':c&(Z.koL2==1)&(Z.koL==0),'off loss v off win':c&(Z.lw==0)&(Z.lw2==1),'off win v off loss':c&(Z.lw==1)&(Z.lw2==0),'reach +4':c&(Z.reach>=Z.reach2+4),'blue corner':c&(Z.red==0),'red corner':c&(Z.red==1),'women dogs':c&Z.wom&(Z.o>=2),'women favs':c&Z.wom&(Z.o<2),'5 rd favs':c&(Z.rds==5)&(Z.o<2),'5 rd dogs':c&(Z.rds==5)&(Z.o>=2),'elo+150 dog':c&(Z.elo>Z.elo2+100)&(Z.o>=2)}
for k,v in T.items(): show(Z[v],k)
print('--- at opener')
for k in('5+ yrs younger','8+ yrs younger','opp 36+, self<32','vs layoff 1yr+','vet vs debut','vs off KO loss'):
    q=Z[T[k]&Z.op.notna()].copy(); q['u']=q.uo; show(q,k)
# totals and methods
f['dur']=f.mins/5; t=f.tl.notna()&(f.rds.isin([3,5]))
def tot(l,ov,un,m_,name):
    h=f[m_]; w=h.dur>h[l]; 
    for nm_,uu in(('over',np.where(w,h[ov]-1,-1)),('under',np.where(w,-1,h[un]-1))): 
        b=pd.DataFrame(dict(yr=h.yr,u=uu,l=h[l],o=h[ov if nm_=='over' else un],rds=h.rds)); show(b,name+' '+nm_)
        for ln in(1.5,2.5,4.5): show(b[b.l==ln],f'  {name} {nm_} {ln}')
        for lo,hi in((1,1.6),(1.6,2.1),(2.1,9)): show(b[b.o.between(lo,hi)],f'  {name} {nm_} price {lo}-{hi}')
tot('tl','tov','tun',t,'close'); tot('otl','otov','otun',f.otl.notna()&f.otov.notna(),'open')
dec=f.meth.str.startswith('Dec'); ko=f.meth.str.contains('KO')|f.meth.str.contains('DQ'); sub=f.meth.eq('Submission')
for c_,mm in(('d',dec),('s',sub),('k',ko)):
    H=[]
    for sd,w in(('a',f.y==1),('b',f.y==0)): h=f['k'+c_+sd]; q=h.notna(); H.append(pd.DataFrame(dict(yr=f.yr[q],o=h[q],u=np.where((mm&w)[q],h[q]-1,-1))))
    H=pd.concat(H); show(H,'method '+c_)
    for lo,hi in((1,2.5),(2.5,5),(5,10),(10,60)): show(H[H.o.between(lo,hi)],f'   {c_} {lo}-{hi}')
f.to_pickle('/home/claude/rs/ufc2.pkl')
