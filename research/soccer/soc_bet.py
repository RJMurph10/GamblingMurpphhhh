import numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore')
d=pd.read_pickle('/home/claude/rs/soc2.pkl'); z=np.load('/home/claude/rs/grid.npz'); gr,TOT,SUP=z['gr'],z['TOT'],z['SUP']
x=d[d.oh.notna()&d.kh.notna()&d.gh.notna()&(d.cnt>=2)].reset_index(drop=True)
print(len(x),x.groupby(['season','lg']).size().unstack().to_string())
x['ot']=x.oh+x.oa;x['os']=x.oh-x.oa;x['T']=x.hs+x.as_;x['D']=x.hs-x.as_
F={'tot':np.c_[x.kh+x.ka-x.ot,x.gh+x.ga-x.ot],'sup':np.c_[x.kh-x.ka-x.os,x.gh-x.ga-x.os]}
mk=lambda c:np.array([r[(r['bk'])+c] for r in x.to_dict('records')],float)
O={c:mk(c) for c in['omlh','od','omla','otot','oov','oun','opth','osph','opta','ospa','cmlh','cmla','ctot','cov','cun','cpth','csph','cspa']}
def settle(v,line,price):  # v = result margin for the side (already side oriented): win if v>line
    ps=[line] if abs((line*2)%1)<1e-9 else [line-.25,line+.25]
    return np.mean([price-1 if v>p else -1 if v<p else 0 for p in ps])
def pay(dist,vals,line,price): # EV
    ps=[line] if abs((line*2)%1)<1e-9 else [line-.25,line+.25]
    return np.mean([(dist*(vals>p)).sum()*(price-1)-(dist*(vals<p)).sum() for p in ps])
def run(train_mode):
    rows=[]
    for s in sorted(x.season.unique()):
        te=np.where(x.season==s)[0]
        tr=np.where(x.season!=s)[0] if train_mode=='loo' else np.where(x.season<s)[0]
        if train_mode=='fixed': ct,cs=(.35,0),(.18,0)
        elif len(tr)<300: continue
        else:
            ct,cs=[np.linalg.lstsq(np.r_[np.c_[np.ones(len(tr)),F[k][tr]]],(x[t]-x[o]).values[tr],rcond=None)[0][1:] for k,t,o in(('tot','T','ot'),('sup','D','os'))]
            print(train_mode,s,ct.round(2),cs.round(2))
        for i in te:
            t=x.ot[i]+F['tot'][i]@np.array(ct); q=x.os[i]+F['sup'][i]@np.array(cs); lh=max(.16,(t+q)/2);la=max(.16,(t-q)/2)
            a=min(n-1,round((lh-.15)/.05));b=min(n-1,round((la-.15)/.05))
            tt=TOT[a,b];sp=SUP[a,b];tv=np.arange(25);sv=np.arange(-12,13)
            g=lambda c:O[c][i]
            C=[]
            if g('otot')==g('otot'): C+=[('over',pay(tt,tv,g('otot'),g('oov')),settle(x['T'][i],g('otot'),g('oov')),g('oov')),('under',pay(tt,-tv,-g('otot'),g('oun')),settle(-x['T'][i],-g('otot'),g('oun')),g('oun'))]
            if g('opth')==g('opth') and g('opth')==-g('opta') and 1<1/g('osph')+1/g('ospa')<1.17:
                C+=[('ah_h',pay(sp,sv,-g('opth'),g('osph')),settle(x.D[i],-g('opth'),g('osph')),g('osph')),('ah_a',pay(sp,-sv,-g('opta'),g('ospa')),settle(-x.D[i],-g('opta'),g('ospa')),g('ospa'))]
            C+=[('home',sp[13:].sum()*g('omlh')-1,g('omlh')*(x.D[i]>0)-1,g('omlh')),('draw',sp[12]*g('od')-1,g('od')*(x.D[i]==0)-1,g('od')),('away',sp[:12].sum()*g('omla')-1,g('omla')*(x.D[i]<0)-1,g('omla'))]
            for m,ev,u,p in C: rows.append((s,x.lg[i],m,ev,u,p,i))
    return pd.DataFrame(rows,columns='s lg m ev u p i'.split())
n=len(gr)
def show(b,t):
    if not len(b): print(t,'none');return
    g=b.groupby('s').u.agg(['size','sum']); print(f'{t:26s} n={len(b):5d} {(b.u>0).sum()}-{(b.u<0).sum()} {b.u.sum():+7.1f}u {100*b.u.mean():+5.1f}% |',' '.join(f'{s}:{int(r["size"])},{r["sum"]:+.1f}' for s,r in g.iterrows()))
for mode in('fixed','loo'):
    B=run(mode)
    for grp,ms in(('totals',['over','under']),('over',['over']),('under',['under']),('AH',['ah_h','ah_a']),('1X2',['home','draw','away'])):
        for e in(-1,-.02,0,.02,.04,.07): show(B[B.m.isin(ms)&(B.ev>e)],f'{mode} {grp} ev>{e}')
B.to_pickle('/home/claude/rs/soc_b.pkl')
# simple model-difference thresholds on totals
dt=F['tot'][:,0]
for th in(.15,.25,.35,.5):
    r=[(x.season[i],settle(x['T'][i],O['otot'][i],O['oov'][i]) if dt[i]>0 else settle(-x['T'][i],-O['otot'][i],O['oun'][i])) for i in range(len(x)) if abs(dt[i])>th]; show(pd.DataFrame(r,columns=['s','u']),f'market diff>{th}')
