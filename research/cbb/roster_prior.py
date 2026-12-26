import pandas as pd,numpy as np,sys,base; m=base.m
from sklearn.linear_model import Ridge
P=pd.read_pickle('/home/claude/cb2/P.pkl')
def go(lg,ext=None):
    D,d1=base.data(lg); m.DATA=D; SEAS=[s for s in m.SEASONS+['2026-27'] if D.get(s)]; yr=lambda s:int(s[:4])+1
    par=dict(m.BASE,shrink=.75,half_life=30); S={}; fin={}; prev=None
    for s in SEAS:
        S[s]=m.Season(D[s],d1 if s=='2026-27' else None); pr=m.prior_from(prev[0],prev[1],S[s],par) if prev else m.empty_prior(S[s]); f=m.fit(S[s],len(D[s]),dict(par,half_life=0),pr); fin[s]=f; prev=(S[s],f)
    R=P[P.lg==lg]; feats={}
    for a,b in zip(SEAS[:-1],SEAS[1:]):
        q=R[R.y==yr(a)]; g=q.groupby('tid').gid.nunique(); q=q.groupby(['pid','tid']).agg(mn=('min','sum'),v=('ind','sum'),pts=('pts','sum')).reset_index(); q=q.sort_values('mn').drop_duplicates('pid',keep='last')
        q['sh']=q.mn/(q.tid.map(g)*40); lgr=q.v.sum()/q.mn.sum(); q['rt']=(q.v-lgr*q.mn)/(q.mn+200)*40; Sa=S[a]; off,de=fin[a][2],fin[a][3]; q['o']=[off[Sa.slot[t]] if t in Sa.slot and Sa.d1[Sa.slot[t]] else -12 for t in q.tid]; q['d']=[de[Sa.slot[t]] if t in Sa.slot and Sa.d1[Sa.slot[t]] else 12 for t in q.tid]
        n=R[R.y==yr(b)]; t0=n.groupby('gid').dt.min(); n=n.assign(t=n.gid.map(t0)).sort_values('t'); go_=n.drop_duplicates(['tid','gid']).assign(k=lambda z:z.groupby('tid').cumcount())[['tid','gid','k']]; n=n.merge(go_,on=['tid','gid']); ros=n[n.k<3].drop_duplicates(['tid','pid'])[['tid','pid']].rename(columns={'tid':'nt'})
        z=ros.merge(q,on='pid',how='left'); z['mn']=z.mn.notna()*1; z['tid']=z.tid.fillna('').astype(str); z=z.fillna(0); z['ret']=(z.nt.astype(str)==z.tid)
        F=pd.DataFrame(index=S[b].ids)
        for nm,k in(('r',z.ret),('i',~z.ret)):
            w=z[k]; F[nm+'sh']=(w.sh).groupby(w.nt).sum(); F[nm+'v']=(w.sh*w.rt).groupby(w.nt).sum(); F[nm+'o']=(w.sh*w.o/5).groupby(w.nt).sum(); F[nm+'d']=(w.sh*w.d/5).groupby(w.nt).sum()
        F=F.fillna(0); F['po']=[off[Sa.slot[t]] if t in Sa.slot and Sa.d1[Sa.slot[t]] else np.nan for t in F.index]; F['pd']=[de[Sa.slot[t]] if t in Sa.slot and Sa.d1[Sa.slot[t]] else np.nan for t in F.index]
        F['to']=fin[b][2]; F['td']=fin[b][3]; F['d1']=S[b].d1; feats[b]=F
    C=['rsh','rv','ro','rd','ish','iv','io','id','po','pd']; pri={}
    for i,b in enumerate(SEAS[1:]):
        tr=[x for x in SEAS[1:] if x<b] ; F=feats[b]; ok=F.d1&F.po.notna()
        if not tr and ext is None: continue
        T=pd.concat([feats[x] for x in tr]) if tr else pd.concat([ext[x] for x in ext if x<b]); T=T[T.d1&T.po.notna()]; mo=Ridge(3).fit(T[C],T.to); md=Ridge(3).fit(T[C],T.td); po=pd.Series(mo.predict(F[C].fillna(0)),F.index)[ok]; pdv=pd.Series(md.predict(F[C].fillna(0)),F.index)[ok]
        q=F[ok]; n0=.75*(q.po-q.pd); print(lg,b,'preseason net vs final: old corr',round(np.corrcoef(n0,q.to-q.td)[0,1],3),'MAE',round(abs(n0-(q.to-q.td)).mean(),2),'| roster corr',round(np.corrcoef(po-pdv,q.to-q.td)[0,1],3),'MAE',round(abs(po-pdv-(q.to-q.td)).mean(),2)); pri[b]=(po.to_dict(),pdv.to_dict())
    print('  coef',dict(zip(C,mo.coef_.round(2))),'| def',dict(zip(C,md.coef_.round(2)))); return (pri,feats)
if __name__=='__main__':
    import pickle; pm,fm=go('m'); pw,fw=go('w',fm); pickle.dump({'m':pm,'w':pw},open('/home/claude/cb2/prior.pkl','wb')); pickle.dump((fm,fw),open('/home/claude/cb2/rfeats.pkl','wb'))
