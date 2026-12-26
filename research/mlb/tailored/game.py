from cal import *
import warnings; warnings.filterwarnings('ignore')
from collections import defaultdict
from sklearn.linear_model import PoissonRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from scipy.stats import nbinom
def outs(x): a,_,b=str(x).partition('.'); return int(a or 0)*3+int(b or 0)
bx={}
for y in(2024,2025,2026):
    for l in open(f'h{y}.jsonl'): g=json.loads(l); bx[g['id']]=g
d=pd.read_pickle('G.pkl').sort_values('date').reset_index(drop=True); L=pd.read_pickle('L.pkl').sort_values('date'); L=L[L.hs.notna()]
T=defaultdict(lambda:dict(rs=0.,ra=0.,n=0.,fs=0.,fa=0.,fn=0.,last=None)); PK=defaultdict(lambda:[0.,0.]); SP=defaultdict(lambda:np.zeros(6)); BP=defaultdict(lambda:np.zeros(6)); pen=defaultdict(list); lgr=[4.4*2000,2000.]; feat={}; yr=None
lp=np.array([.225,.083,.031,.22,.047,1.]) # K BB HR H ER(per bf) bf
def rate(v,k): r=(v[:5]+lp[:5]*k)/(v[5]+k); return r/lp[:5]
for r in L.itertuples():
    if yr!=r.s:
        yr=r.s
        for t in T.values():
            for k in('rs','ra','n'): t[k]*=.35
            t['fs']=t['fa']=t['fn']=0.
    dt=pd.Timestamp(r.date); lm=lgr[0]/lgr[1]; g=bx.get(r.gid); row={}
    sps={}
    if g:
        for i,v in g['box'].items():
            if v['pos']=='SP': sps[v['tm']]=i
    pk=PK[r.h]; pf=(pk[0]+100)/(pk[1]+100)
    for sd,t,o in(('h',r.h,r.a),('a',r.a,r.h)):
        x,z=T[t],T[o]; row|={f'{sd}off':np.log((x['rs']+25*lm)/(x['n']+25)/lm),f'{sd}form':np.log((x['fs']+12*lm)/(x['fn']+12)/lm),f'{sd}odef':np.log((z['ra']+25*lm)/(z['n']+25)/lm),f'{sd}odform':np.log((z['fa']+12*lm)/(z['fn']+12)/lm)}
        s=np.log(rate(SP[sps[o]],220)) if o in sps else np.zeros(5); q=np.log(rate(BP[o],400)); row|={f'{sd}sp{i}':s[i] for i in range(5)}|{f'{sd}bp{i}':q[i] for i in range(5)}|{f'{sd}pen':sum(p for w,p in pen[o] if 0<(dt-w).total_seconds()/86400<3.3)/100,f'{sd}rest':min((dt-T[t]['last']).total_seconds()/86400,3) if T[t]['last'] is not None else 3}
    row|={'park':np.log(pf),'lm':np.log(lm/4.4),'known':len(sps)==2}; feat[r.gid]=row
    # update
    for t,rs,ra in((r.h,r.hs,r.as_),(r.a,r.as_,r.hs)):
        x=T[t]; x['rs']=x['rs']*.99+rs; x['ra']=x['ra']*.99+ra; x['n']=x['n']*.99+1; x['fs']=x['fs']*.9+rs; x['fa']=x['fa']*.9+ra; x['fn']=x['fn']*.9+1; x['last']=dt
    e=(T[r.h]['rs']+T[r.h]['ra'])/(T[r.h]['n'])/2+(T[r.a]['rs']+T[r.a]['ra'])/(T[r.a]['n'])/2; pk[0]=pk[0]*.995+(r.hs+r.as_)/e; pk[1]=pk[1]*.995+1; lgr[0]=lgr[0]*.9995+r.hs+r.as_; lgr[1]=lgr[1]*.9995+2
    if g:
        for i,v in g['box'].items():
            s=v['s']
            if 'IP' not in s: continue
            f=lambda k:int(s.get(k) or 0); o=outs(s['IP']); bf=o+f('H')+f('BB'); a=np.array([f('K'),f('BB'),f('HR'),f('H'),f('ER'),bf],float)
            if v['pos']=='SP': SP[i]=SP[i]*.985+a
            else: BP[v['tm']]=BP[v['tm']]*.997+a; pen[v['tm']]=[z for z in pen[v['tm']] if (dt-z[0]).days<5]+[(dt,f('PC'))]
F=pd.DataFrame.from_dict(feat,orient='index').rename_axis('gid').reset_index(); d=d.merge(F,on='gid'); d['known']=d.known.astype(bool)
cs=lambda sd:[f'{sd}{k}' for k in('off','form','odef','odform','pen','rest')]+[f'{sd}sp{i}' for i in range(5)]+[f'{sd}bp{i}' for i in range(5)]+['park','lm']
for te in(2025,2026):
    tr=d[(d.s<te)&(d.s>=2024)&d.known]; X=pd.concat([tr[cs('h')].set_axis(range(18),axis=1).assign(h=1),tr[cs('a')].set_axis(range(18),axis=1).assign(h=0)]); X.columns=X.columns.astype(str); m=make_pipeline(StandardScaler(),PoissonRegressor(alpha=.05,max_iter=500)).fit(X,np.r_[tr.hs,tr.as_])
    t=d.s==te
    for sd,k,n in(('h',1,'nh'),('a',0,'na')): Q=d[t][cs(sd)].set_axis(range(18),axis=1).assign(h=k); Q.columns=Q.columns.astype(str); d.loc[t,n]=m.predict(Q)
    if te==2026: print('drivers',dict(zip(['off','form','odef','odform','pen','rest','spK','spBB','spHR','spH','spER','bpK','bpBB','bpHR','bpH','bpER','park','lm','home'],m[-1].coef_.round(3))))
R0=4.08; K=np.arange(26)
def pm(mu): return nbinom.pmf(K,R0,R0/(R0+mu))
def pr(r,line):
    a,h=pm(r[0]),pm(r[1]); J=np.outer(h,a); tot=np.add.outer(K,K); up=np.tril(J,-1).sum()+np.trace(J)*.505; ov=J[tot>line].sum(); un=J[tot<line].sum(); return up,ov/(ov+un)
t=d[d.nh.notna()&d.known&d.ct.notna()].copy(); z=[pr((a,h),l) for a,h,l in zip(t.na,t.nh,t.ct)]; t['nP'],t['nO']=np.array(z).T; ok=t.ot.notna(); t.loc[ok,'nOo']=[pr((a,h),l)[1] for a,h,l in zip(t[ok].na,t[ok].nh,t[ok].ot)]
t['m']=im(t.cmh)/(im(t.cmh)+im(t.cma)); t['y']=(t.mar>0)*1.
for y,g in t.groupby('s'):
    print(y,len(g)); cal('ML site',g.pH,g.y); cal('ML new',g.nP,g.y); cal('ML close',g.m,g.y); k=g[g['T']!=g.ct]; cal('total site',k.poc,(k['T']>k.ct)*1.); cal('total new',k.nO,(k['T']>k.ct)*1.); print('   total miss site',(g.mu-g['T']).abs().mean().round(3),'new',(g.nh+g.na-g['T']).abs().mean().round(3),'line',(g.ct-g['T']).abs().mean().round(3))
t.to_pickle('T.pkl'); s=t.s.values; TT=t['T'].values
k=t.ot.notna()&((t.ct-t.ot).abs()<=1)&~((t.s==2025)&((t.ct-t.ot).abs()==1)); u=t[k]; us=u.s.values
for e in(.05,.08,.12):
    bets(f'NEW over close {e}',t.nO.values-.5>e,TT>t.ct.values,t.co.fillna(-110).values,s,TT==t.ct.values); bets(f'NEW under close {e}',.5-t.nO.values>e,TT<t.ct.values,t.cu.fillna(-110).values,s,TT==t.ct.values)
    bets(f'NEW over open {e}',u.nOo.values-.5>e,(u['T']>u.ot).values,u.oo.fillna(-110).values,us,(u['T']==u.ot).values); bets(f'NEW under open {e}',.5-u.nOo.values>e,(u['T']<u.ot).values,u.ou.fillna(-110).values,us,(u['T']==u.ot).values)
for e in(.02,.05,.08):
    for l,p,mh,ma in(('close',t.nP,'cmh','cma'),('open',t.nP,'omh','oma')): bets(f'NEW home ML {l} {e}',(p-im(t[mh])>e).values,(t.mar>0).values,t[mh].values,s); bets(f'NEW away ML {l} {e}',(1-p-im(t[ma])>e).values,(t.mar<0).values,t[ma].values,s)
both=(t.nO>.55)&(t.poc>.62); bets('both models over close',both.values,TT>t.ct.values,t.co.fillna(-110).values,s,TT==t.ct.values)
