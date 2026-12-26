import pandas as pd,numpy as np,pickle,sys,base; from t1h import *; m=base.m; PR=pickle.load(open('/home/claude/cb2/prior.pkl','rb'))
XG=pd.read_pickle('/home/claude/cb2/XC.pkl'); S0=m.Season; pf0=m.prior_from; keep=set(zip(XG.lg,XG.id))
DD={l:base.data(l) for l in'mw'}; MK={}
def run(lg,roster=True,lam=0.,ft=0.,pw=5.,hl=30,mw=None):
    D,d1=DD[lg]; m.DATA=D; cur=[None]
    class SS(S0):
        def __init__(s,rows):
            super().__init__(rows,d1 if rows is D['2026-27'] else None); s.name=next(k for k in D if D[k] is rows); s.rHS,s.rAS=s.HS.copy(),s.AS.copy()
            if lam or ft:
                b=[(r.get('bs') or {}) for r in rows]; g=lambda sd,i:np.array([ (x.get(sd) or [np.nan]*9)[i] if (x.get(sd) and x[sd][i] is not None) else np.nan for x in b],float)
                for sd,A in(('h','HS'),('a','AS')):
                    t3,a3,fm,fa=g(sd,2),g(sd,3),g(sd,4),g(sd,5); p3=np.nansum(t3)/max(np.nansum(a3),1); pf=np.nansum(fm)/max(np.nansum(fa),1); adj=lam*3*(t3-p3*a3)+ft*(fm-pf*fa); setattr(s,A,getattr(s,A)-np.nan_to_num(adj))
    def pf(ps,pfit,S,P):
        pr=pf0(ps,pfit,S,P)
        if roster and S.name in PR[lg]:
            o,d=PR[lg][S.name]
            for t,i in S.slot.items():
                if t in o: pr['off'][i],pr['def'][i]=o[t],d[t]
        return pr
    m.Season=SS; m.prior_from=pf; out=m.run_all(dict(m.BASE,shrink=.75,half_life=hl,prior_w=pw),m.SEASONS+['2026-27']); m.Season=S0; m.prior_from=pf0
    R={}
    for s,p in out.items():
        for r,mm,tt,k,nd in p: R[str(r['id'])]=(mm,tt)
    Y=XG[XG.lg==lg].copy(); z=np.array([R[i] for i in Y.id]); Y['em'],Y['et']=z[:,0],z[:,1]
    w=np.where(Y.ng<=8,.7,.5) if lg=='m' else .5
    if mw is not None: w=mw
    Y['bm']=np.where(Y.ng>=3,w*Y.mm+(1-w)*Y.em,np.nan); Y['bt']=np.where(Y.ng>=3,w*Y.mt+(1-w)*Y.et,np.nan); return Y
def show(Y,lg,lab):
    T0='2023-24'; q=Y[Y.s>=T0]; n=q[q.ng>=3]; a=n.ot.notna(); 
    print(f'\n### {lg} {lab}: MAE eff margin',round(abs(n.em-n.mar).mean(),3),'total',round(abs(n.et-n.tt).mean(),3),'| first 3 games margin',round(abs(q[q.ng<3].em-q[q.ng<3].mar).mean(),3),'total',round(abs(q[q.ng<3].et-q[q.ng<3].tt).mean(),3))
    th=6 if lg=='m' else 4; e=n.bt-n.ot; k=(e.abs()>=th)&((~n.neu) if lg=='m' else True); print('  ★ total ',by(n[k],(np.sign(e)*(n.tt-n.ot))[k]),' close',rec((np.sign(e)*(n.tt-n.ct))[k]))
    e=n.bm+n.os; k=(e.abs()>=6)&~n.neu; print('  spread6 ',by(n[k],(np.sign(e)*(n.mar+n.os))[k]),' close',rec((np.sign(e)*(n.mar+n.cs))[k]))
    z=q[q.ng<3]; e=z.et-z.ot; k=e.abs()>=6; print('  games 0-2 tot6',by(z[k],(np.sign(e)*(z.tt-z.ot))[k])); e=z.em+z.os; k=e.abs()>=5; print('  games 0-2 sp5 ',by(z[k],(np.sign(e)*(z.mar+z.os))[k]))
if __name__=='__main__':
    for lg in'mw':
        for lab,kw in(('current',dict(roster=False)),('roster',{}),('roster pw8',dict(pw=8)),('roster pw12',dict(pw=12)),('luck .4/.6 only',dict(roster=False,lam=.4,ft=.6)),('roster+luck',dict(lam=.4,ft=.6)),('roster pw8+luck',dict(pw=8,lam=.4,ft=.6)),('roster pw8+luck .7/1',dict(pw=8,lam=.7,ft=1))): show(run(lg,**kw),lg,lab)
