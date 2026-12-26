import pandas as pd,numpy as np,json,warnings; warnings.filterwarnings('ignore')
src=open('/home/claude/win/w.py').read()
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from scipy.stats import norm
from scipy.optimize import minimize
L=pd.read_pickle('L.pkl'); 
for c in 'hs as_ os ot omh oma cs ct cmh cma'.split(): L[c]=pd.to_numeric(L[c],errors='coerce')
x=L.merge(pd.DataFrame(json.load(open('/tmp/wp.json')),columns='gid am ap atot'.split()),on='gid').merge(pd.read_pickle('rapm.pkl'),on='gid').sort_values('date').reset_index(drop=True); im=lambda p:np.where(p<0,-p/(100-p),100/(100+p)); pay=lambda p:np.where(p<0,100/-p,p/100); lg=lambda p:np.log(p/(1-p)); sig=lambda z:1/(1+np.exp(-z)); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
x['m']=x.hs-x.as_; x['y']=(x.m>0)*1; x['T']=x.hs+x.as_
for k in 'oc': x['p'+k]=im(x[k+'mh'])/(im(x[k+'mh'])+im(x[k+'ma']))
last={}; b=[]
for r in x.itertuples():
    dt=pd.Timestamp(r.date); f=lambda t:min((dt-last[t]).total_seconds()/86400,5) if t in last else 5; h,a=f(r.h),f(r.a); b.append((h<1.5,a<1.5,min(h,4)-min(a,4))); last[r.h]=last[r.a]=dt
x[['hb','ab','rd']]=np.array(b,float); x['s']=x.s.astype(int); S=[2021,2022,2023,2024,2025,2026]
kn=[c for c in x if c.startswith('knows_')]; us=[c for c in x if c.startswith('usual_')]; print(len(x),x.groupby('s').size().to_dict())
sets={'site + rest':['am','hb','ab','rd'],'usual players':['am','hb','ab','rd']+us,'knows who plays':['am','hb','ab','rd']+kn}
for n,c in sets.items():
    for s in S[2:]:
        tr=(x.s<s); te=x.s==s; m=make_pipeline(StandardScaler(),RidgeCV(np.logspace(0,4,20))).fit(x[tr][c],x.m[tr]); sd=(x.m[tr]-m.predict(x[tr][c])).std(); x.loc[te,'m_'+n]=m.predict(x[te][c]); x.loc[te,'p_'+n]=norm.cdf(x.loc[te,'m_'+n]/sd)
x.to_pickle('x.pkl'); t=x[(x.s>=2023)&x.pc.notna()&x.cs.notna()]; y=t.y
def row(l,p,m,k=None):
    k=np.ones(len(t),bool) if k is None else k; q=t[k]; p=np.clip(np.asarray(p)[k],.01,.99); print(f'{l:18s} n{len(q)} right {((p>.5)==q.y).mean()*100:.1f} logloss {ll(p,q.y):.4f} miss {(q.m-np.asarray(m)[k]).abs().mean():.2f} |',' '.join(f'{s}:{ll(p[(q.s==s).values],q.y[q.s==s]):.4f}/{(q.m-np.asarray(m)[k])[q.s==s].abs().mean():.2f}' for s in S[2:] if (q.s==s).any()))
row('site now',t.ap,t.am)
for n in sets: row(n,t['p_'+n],t['m_'+n])
row('close',t.pc,-t.cs); o=(t.po.notna()&t.os.notna()).values; print('games with openers'); row('site now',t.ap,t.am,o); row('knows who plays',t['p_knows who plays'],t['m_knows who plays'],o); row('usual players',t['p_usual players'],t['m_usual players'],o); row('open',t.po,-t.os,o); row('close',t.pc,-t.cs,o)
def ats(l,m,c,e):
    r=t.m+t[c]; ed=m+t[c]; k=(ed.abs()>=e)&(r!=0)&t[c].notna(); w=(np.sign(ed)==np.sign(r))[k]
    if k.sum()>30: print(f'  {l} {c} {e}+ n{k.sum()} hit {w.mean()*100:.1f} roi {(w.mean()*210/110-1)*100:+.1f}',{s:(round(v.mean()*100),len(v)) for s,v in w.groupby(t.s[k])})
for n in sets:
    for c in('os','cs'):
        for e in(2,3,5): ats(n,t['m_'+n],c,e)
def ml(l,p,mh,ma,e):
    H=(p-im(t[mh])>e)&t[mh].notna(); A=(1-p-im(t[ma])>e)&t[ma].notna(); v=pd.concat([pd.Series(np.where(t.y==1,pay(t[mh]),-1.)[H],index=t.s[H]),pd.Series(np.where(t.y==0,pay(t[ma]),-1.)[A],index=t.s[A])]); print(f'  ML {l} {mh} {e} n{len(v)} roi {v.mean()*100:+.1f} t{v.mean()/v.std()*len(v)**.5:+.1f}',{s:(round(g.mean()*100),len(g)) for s,g in v.groupby(level=0)})
for n in sets:
    for e in(.03,.06): ml(n,t['p_'+n],'omh','oma',e); ml(n,t['p_'+n],'cmh','cma',e)
