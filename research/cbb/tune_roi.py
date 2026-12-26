import pandas as pd,numpy as np,pickle,itertools; from t1h import *
# star features: points and top-scorer share of missing regulars, known before the game
P=pd.read_pickle('P.pkl'); rows=[]
for (lg,y,t),q in P[P.y>=2020].groupby(['lg','y','tid'],sort=False):
    g=q.groupby('gid').agg(dt=('dt','min'),m=('min','sum')); g=g[g.m>=150].sort_values('dt'); gi={x:i for i,x in enumerate(g.index)}; q=q[q.gid.isin(gi)]
    if len(gi)<4: continue
    pl={x:i for i,x in enumerate(q.pid.unique())}; M=np.zeros((len(pl),len(gi))); S=M.copy(); a=q.pid.map(pl).values; b=q.gid.map(gi).values; M[a,b]=q['min']; S[a,b]=q.pts
    for x,i in gi.items():
        if i<3: continue
        lo=max(0,i-10); W=M[:,lo:i]; pc=(W>0).sum(1); av=np.where(pc>0,W.sum(1)/np.maximum(pc,1),0); pp=np.where(pc>0,S[:,lo:i].sum(1)/np.maximum(pc,1),0); k=(av>=15)&(pc>=2)&(M[:,i-1]==0); rk=np.argsort(-np.where(pc>=2,pp,0)); top=rk[0]
        rows.append((lg,f'{y-1}-{str(y)[2:]}',x,t,pp[k].sum(),bool(k[top]),bool(k[rk[:2]].any()),int(k.sum())))
Z=pd.DataFrame(rows,columns='lg s id t pts top top2 num'.split()); X=pd.read_pickle('XC.pkl')
Y=pickle.load(open('Y.pkl','rb')); Yv=pd.concat(Y.values())[['lg','id','bm','bt','em','et']]; X=X.drop(columns=['bm','bt','em','et']).merge(Yv,on=['lg','id'])
for sd in 'ha': X=X.merge(Z.rename(columns={'t':sd,**{c:f'{sd}_{c}' for c in('pts','top','top2','num')}}),on=['lg','s','id',sd],how='left')
X.to_pickle('XS.pkl')
def pay(o): o=pd.to_numeric(o,errors='coerce').astype(float); o=np.where(np.isnan(o)|(abs(o)<100)|(abs(o)>200),-110,o); return np.where(o>0,o/100,100/abs(o))
def cell(v,u,m): v,u=v[m],u[m]; n=(v!=0).sum(); return f'{(v>0).sum()}-{(v<0).sum()} {100*(v>0).sum()/max(n,1):.1f}% {u.sum():+.0f}u ROI {100*u.sum()/max(n,1):+.1f}%'
def line(lab,q,m,cut): tr=m&(q.s<=cut); te=m&(q.s>cut); up=[(q.u[m&(q.s==s)].sum()>0) for s in SS if (m&(q.s==s)).any()]; print(f'{lab:44s} pick: {cell(q.v,q.u,tr):38s}| test: {cell(q.v,q.u,te):38s}| all: {cell(q.v,q.u,m)} up {sum(up)}/{len(up)}')
def mk(q,e,res,ph,pa): q=q.copy(); q['e']=e; q['v']=np.sign(e)*res; o=pay(np.where(e>0,q[ph],q[pa])) if ph else np.full(len(q),1/1.1); q['u']=np.where(q.v>0,o,np.where(q.v<0,-1.,0.)); return q
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=mk(w,w.d,w.mar+w.cs,'cph','cpa'); A=q.e.abs(); sg=np.sign(q.e); out=lambda c:np.where(q.e>0,q['a_'+c],q['h_'+c]); f=q.cs.abs(); ag=sg*(q.em+q.cs)
print('=== WOMEN SHORT-HANDED at saved closing prices (pick on <=2022-23, test after)'); c='2022-23'
top=pd.Series(out('top'),q.index).fillna(False).astype(bool); top2=pd.Series(out('top2'),q.index).fillna(False).astype(bool); pd_=pd.Series(out('pts'),q.index)-pd.Series(np.where(q.e>0,q.h_pts,q.a_pts),q.index); num=pd.Series(out('num'),q.index)
b=A>=35
for l,m in (('shipped 35+',b),('35+ spread<=14',b&(f<=14)),('  dropped: spread>14',b&(f>14)),('35+ spread<=10',b&(f<=10)),('  dropped: 10.5-14',b&(f>10)&(f<=14)),('35+ spread<=20',b&(f<=20)),('  14.5-20',b&(f>14)&(f<=20)),('  20.5+',b&(f>20)),('model agrees',b&(ag>0)),('  model disagrees',b&(ag<=0)),('model agrees or against<4',b&(ag>-4)),('  against 4+',b&(ag<=-4)),('agrees & <=14',b&(ag>0)&(f<=14)),('  disagree & <=14',b&(ag<=0)&(f<=14)),
  ('top scorer out',b&top),('  top scorer not out',b&~top),('top-2 scorer out',b&top2),('  neither',b&~top2),('top scorer out, any min 15+',(A>=15)&top),('top out,15+, <=14',(A>=15)&top&(f<=14)),('pts gap 15+',b&(pd_>=15)),('  pts gap <15',b&(pd_<15)),('pts gap 20+',b&(pd_>=20)),('pts gap 12+ (no min rule)',pd_>=12),('pts gap 15+ (no min rule)',pd_>=15),('3+ regulars out',b&(num>=3)),('  1-2 out',b&(num<3)),
  ('45+ <=14',(A>=45)&(f<=14)),('30+ <=14',(A>=30)&(f<=14)),('25+ <=14 agrees',(A>=25)&(f<=14)&(ag>0)),('25-35 <=14 agrees',(A>=25)&(A<35)&(f<=14)&(ag>0)),('25-35 <=14',(A>=25)&(A<35)&(f<=14))): line(l,q,m,c)
print('\n=== WOMEN TOURNEY UNDERS at close'); t=X[(X.lg=='w')&X.neu&X.conf&(pd.to_datetime(X.day).dt.month==3)&X.ct.notna()]; q=mk(t,pd.Series(-1.,t.index),t.tt-t.ct,'cpo','cpu'); g=q.ct-q.bt
for l,m in (('all',q.v==q.v),('model under line',g>0),('  model over',g<=0),('model 2+ under',g>=2),('  over by 2+',g<=-2),('  over by 4+',g<=-4),('drop over by 4+',g>-4),('total>=130',q.ct>=130),('  <130',q.ct<130),('spread<=7',q.cs.abs()<=7),('  >7',q.cs.abs()>7)): line(l,q,m,c)
def grid(lg,name,q,ths,F):
    print(f'\n=== {name} at opener -110 (pick on <=2024-25, test after)')
    for th in ths:
        for l,m in F(q).items(): line(f'{th}+ {l}',q,(q.e.abs()>=th)&m,'2024-25')
for lg in'wm':
    z=X[(X.lg==lg)&X.bt.notna()&X.ot.notna()&(X.s>='2023-24')]; z=z if lg=='w' else z[~z.neu]
    if lg=='m': z=z.copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values
    q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); q['out']=q.h_lo_min+q.a_lo_min
    def F(q): return {'all':q.v==q.v,'over':q.e>0,'under':q.e<0,'home court':~q.neu,'neutral':q.neu.astype(bool),'conf':q.conf.astype(bool),'non-conf':~q.conf.astype(bool),'spread<=10':q.os.abs()<=10,'spread>10':q.os.abs()>10,'spread>20':q.os.abs()>20,'both 6+ games':q.ng>=6,'3-5 games':q.ng<6,'20+ min out':q.out>=20,'nobody out':q.out==0,'eff & market same side':np.sign(q.mt-q.ot)==np.sign(q.et-q.ot),'halves split':np.sign(q.mt-q.ot)!=np.sign(q.et-q.ot)}
    grid(lg,('WOMEN' if lg=='w' else 'MEN')+' ★ TOTALS',q,(4,5,6,8) if lg=='w' else (6,8,10),F)
z=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu&(X.s>='2023-24')]; q=mk(z,z.bm+z.os,z.mar+z.os,None,None); q['ma']=np.sign(q.e)*q.d
F=lambda q:{'all':q.v==q.v,'conf':q.conf.astype(bool),'non-conf':~q.conf.astype(bool),'spread<=10':q.os.abs()<=10,'10-20':(q.os.abs()>10)&(q.os.abs()<=20),'>20':q.os.abs()>20,'bet home':q.e>0,'bet away':q.e<0,'both 6+ games':q.ng>=6,'3-5 games':q.ng<6,'our side missing 15+':q.ma<=-15,'not missing 15+':q.ma>-15,'opp missing 15+':q.ma>=15,'halves same side':np.sign(q.mm+q.os)==np.sign(q.em+q.os),'halves split':np.sign(q.mm+q.os)!=np.sign(q.em+q.os)}
grid('m','MEN ★ SPREADS (no home edge)',q,(5,6,7,8),F)
