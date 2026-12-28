import pandas as pd,numpy as np,statsmodels.api as sm,warnings; warnings.filterwarnings('ignore')
g=pd.read_pickle('/home/claude/mb/G.pkl'); g['T']=g.ar+g.hr; g['M']=g.hr-g.ar
# run model v2-open: side rows
def sides(g):
    R=[]
    for b,f,ho in(('a','h',0),('h','a',1)):
        d=pd.DataFrame({'i':g.index,'y':g.season,'ho':ho,'ow':g[b+'o_w'],'ok':g[b+'o_k'],'o2':g[b+'o2_w'],'sw':g[f+'s_w'],'sk':g[f+'s_k'],'sb':g[f+'s_bb'],'sh':g[f+'s_h'],'sg':g[f+'s_gb'],'ss':g[f+'s_sw']/g[f+'s_pn'],'pw':g[f+'p_w'],'pk':g[f+'p_k'],'pf':g.pf,'nt':g.night*1.,'p3':(g[f+'_pen3']-25)/10,'p1':(g[f+'_pen1']-10)/10,'dan':g[b+'_dan'],'tc':g.tc,'wo':g.wo,'wi':g.wi,'wx':g.wx,'wwo':g.wwo,'wwi':g.wwi,'dome':g.dome,'ump':g.ump,'r':g[b+'r']})
        sh=(g[f+'s_dep']/38).clip(.3,.8); d['sh']=d.sh; d['shr']=sh; d['sx']=d.sw*sh; d['px']=d.pw*(1-sh); R.append(d)
    return pd.concat(R)
S=sides(g); X0=['ho','ow','ok','sx','px','sk','sb','sh','shr','pf','nt']; X1=X0+['p3','dan','tc','wo','wi','wx','wwo','wwi']; X2=X1+['o2','sg','ss','pk','p1','dome']; X3=X2+['ump']
ok=g.outs>=51; S=S[S.i.map(ok)]
for n,X in(('v1',X0),('v2',X1),('v3',X2),('v3u',X3)):
    out=pd.Series(np.nan,index=g.index)
    for y in range(2013,2026):
        tr=S[S.y<y]; te=S[S.y==y]; m=sm.GLM(tr.r,sm.add_constant(tr[X]),family=sm.families.Poisson()).fit(); out=out.fillna((m.predict(sm.add_constant(te[X],has_constant='add'))).groupby(te.i).sum())
    g['m_'+n]=out
g.to_pickle('/home/claude/mb/G2.pkl')
d=g[(g.season>=2021)&(g.season<=2025)&g.o_ft.notna()&g.mk_a.notna()&g.m_v3.notna()].copy()
d['mk0']=d.mk_a+d.mk_h; d['wxm']=2*d.mk_w; d['rr0']=d.rr_a+d.rr_h; e=d['T']-d.o_ft; mv=d.c_ft-d.o_ft
def fit(y,cs,lab):
    X=sm.add_constant(np.column_stack(cs)); k=~np.isnan(X).any(1)&y.notna().values; r=sm.OLS(y.values[k],X[k]).fit(); print(f'{lab:52s}',' '.join(f'{b:+.2f}(t{t:.1f})' for b,t in zip(r.params,r.tvalues)),'R2 %.4f'%r.rsquared)
print('games',len(d),'mean err',e.mean().round(3),'sd',e.std().round(2))
fit(e,[d.mk0+d.wxm-d.o_ft],'result ~ market rating w/ weather')
fit(e,[d.mk0-d.o_ft,d.wxm],'result ~ market rating, weather')
fit(mv,[d.mk0-d.o_ft,d.wxm],'move ~ market rating, weather')
for n in('v1','v2','v3','v3u'): fit(e,[d['m_'+n]-d.o_ft],'result ~ '+n)
fit(e,[d.mk0+d.wxm-d.o_ft,d.m_v2-d.o_ft],'result ~ mkt, v2'); fit(e,[d.mk0+d.wxm-d.o_ft,d.m_v3-d.o_ft],'result ~ mkt, v3'); fit(e,[d.mk0+d.wxm-d.o_ft,d.m_v3-d.o_ft,d.rr0+2*d.rr_w-d.o_ft,d.ump],'result ~ mkt, v3, runs, ump')
fit(e,[mv],'result ~ line move'); fit(d['T']-d.c_ft,[d.mk0+d.wxm-d.c_ft,d.m_v3-d.c_ft],'result vs CLOSE ~ mkt, v3')
fit(d['T']-d.c_ft,[-mv],'reversal at close')
fit(e,[d.tc,d.wo,d.wi,d.wx,d.dan if 'dan' in d else d.a_dan+d.h_dan,d.a_pen3+d.h_pen3-50,d.dome],'raw: temp out in cross dan pen dome')
# margin at open
mo=__import__('scipy.stats',fromlist=['norm']).norm.ppf(d.o_ph.clip(.15,.85))*4.3; fit(d.M-mo,[d.mk_h-d.mk_a-mo],'margin ~ mkt rating at open'); fit(__import__('scipy.stats',fromlist=['norm']).norm.ppf(d.c_ph.clip(.15,.85))*4.3-mo,[d.mk_h-d.mk_a-mo],'ML move ~ mkt rating')
