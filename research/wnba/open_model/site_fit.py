"""Fits the WNBA totals weights (ridge, every season since 2018), writes src/data/wnba/total-start.json and grades each season on the ones before.
  python3 site_fit.py /tmp/wd.json"""
import json,sys,pandas as pd,numpy as np
d=json.load(open(sys.argv[1])); D=pd.DataFrame(d['rows'],columns='s id date x ready tt ot ct a h'.split()); X=np.array(D.x.tolist())[:,1:]
def fit(k,al=30):
    m,sd=X[k].mean(0),X[k].std(0); Z=(X[k]-m)/sd; y=D.tt[k].values; b=np.linalg.solve(Z.T@Z+al*np.eye(Z.shape[1]),Z.T@(y-y.mean())); c=b/sd; return [float(y.mean()-c@m),*map(float,c)]
W={s:fit(((D.s<s)&D.ready).values) for s in range(2024,2028)}
P=pd.concat([pd.Series(W[s][0]+X[(D.s==s).values]@np.array(W[s][1:]),D.index[D.s==s]) for s in(2024,2025,2026)]); D['p']=P; q=D[D.p.notna()&D.ready&D.ot.notna()]
for th in(1.5,2,2.5,3,4):
    z=q[(q.p-q.ot).abs()>=th]; w=(z.tt-z.ot)*np.sign(z.p-z.ot); u=np.where(w>0,1/1.1,np.where(w<0,-1,0)); print(th,f'{(w>0).sum()}-{(w<0).sum()}-{(w==0).sum()} {u.sum():+.1f}u {100*u.mean():+.1f}%',{int(s):f'{(w[z.s==s]>0).sum()}-{(w[z.s==s]<0).sum()} {u[(z.s==s).values].sum():+.1f}' for s in(2024,2025,2026)})
z=q[(q.p-q.ot).abs()>=1.5]; o=z.p>z.ot; w=(z.tt-z.ot)*np.sign(z.p-z.ot); print('overs',(w[o]>0).sum(),(w[o]<0).sum(),'unders',(w[~o]>0).sum(),(w[~o]<0).sum()); c=z[z.ct.notna()]; wc=(c.tt-c.ct)*np.sign(c.p-c.ot); print('at the close',(wc>0).sum(),(wc<0).sum(),'moved our way',(((c.ct-c.ot)*np.sign(c.p-c.ot))>0).mean().round(2),'against',(((c.ct-c.ot)*np.sign(c.p-c.ot))<0).mean().round(2)); print('miss',((q.p-q.tt)**2).mean()**.5,'opener',((q.ot-q.tt)**2).mean()**.5)
r=lambda v:round(v,4)
json.dump({s:dict(level=[r(v) for v in d['states'][str(s)]['level']],teams={t:[r(v) for v in x] for t,x in d['states'][str(s)]['teams'].items()},weights=[round(v,6) for v in W[s]]) for s in(2024,2025,2026,2027)},open('/home/claude/nbaprops/src/data/wnba/total-start.json','w'),separators=(',',':')); D.to_pickle('/home/claude/wx/site.pkl')
