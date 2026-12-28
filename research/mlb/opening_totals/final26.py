import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('/home/claude/mb/dev3.py').read().split("for lab,q in(")[0])
import statsmodels.api as sm
src=open('/home/claude/mb/dev1.py').read(); 
ns={}; exec(src[:src.index("ok=g.outs>=51")].replace("pd.read_pickle('/home/claude/mb/G.pkl')","_G"),{'_G':g.copy()},ns) if False else None
exec(src[src.index("def sides(g):"):src.index("S=sides(g)")]); S=sides(g); X0=['ho','ow','ok','sx','px','sk','sb','sh','shr','pf','nt']; X2=X0+['p3','dan','tc','wo','wi','wx','wwo','wwi']+['o2','sg','ss','pk','p1','dome']
ok=g.outs>=51; S=S[S.i.map(ok)]; g['T']=g.ar+g.hr
tr=S[S.y<2026]; m=sm.GLM(tr.r,sm.add_constant(tr[X2]),family=sm.families.Poisson()).fit(); te=sides(g[g.season==2026]); g.loc[g.season==2026,'m_v3']=m.predict(sm.add_constant(te[X2],has_constant='add')).groupby(te.i).sum(); g.to_pickle('/home/claude/mb/G3.pkl')
T0=prep('dk',range(2021,2026)); T1=prep('dk',[2026]); print('2026 games with an opener',len(T1))
def fit(d): X=np.column_stack([np.ones(len(d))]+[f.values for f in F(d)]); k=d.y.notna().values; return fitlogit(X[k],d.y.values[k],logit(d.q.values)[k])
def pred(d,b): return expit(logit(d.q.values)+np.column_stack([np.ones(len(d))]+[f.values for f in F(d)])@b)
def noise(d,q,s): n=noisy(d,*q,s); e=d.copy(); e['wxm']=2*(n.values@b); e['m_v3']=d.m_v3+(n.values-d[W].values)@B2; return e
B0=b; bt=fit(T0); print('weights',bt.round(3)); show(np.where(T1.y.isna(),0,np.where(T1.y==1,pay(T1.ov),-1)),T1.season,'2026 blind over'); show(np.where(T1.y.isna(),0,np.where(T1.y==0,pay(T1.un),-1)),T1.season,'2026 blind under')
p=pred(T1,bt); Z=None
for th in(0,.02,.04,.06,.08): u,s,mk,o=grade(T1,p,th); cl=(T1.c_ft-T1.o_ft)*np.where(o,1,-1); show(u,s,f'2026 recorded weather EV>{th}',f'over {100*o[mk].mean():.0f}% clv {cl[mk].mean():+.2f} toward {(cl[mk]>.1).mean():.2f} away {(cl[mk]<-.1).mean():.2f}')
for sd in('under','over'): u,s,mk,o=grade(T1,p,.04,sd); show(u,s,f'  {sd} EV>.04')
u,s,mk,o=grade(T1,p,.04); z=T1[mk].copy(); z['u']=u; print(z.groupby(z.date.dt.month).u.agg(['size','sum']).round(1).T.to_string())
for lab,q in(('good forecast',(2.5,3,25)),('typical day-ahead',(4,4.5,45)),('poor',(6,6,70))):
    for th in(.02,.04,.06):
        R=[]
        for sd in range(8): b=B0; tr_=noise(T0,q,sd); te_=noise(T1,q,100+sd); u,s,mk,o=grade(te_,pred(te_,fit(tr_)),th); R.append((len(u),u.sum()))
        R=np.array(R); print(f'2026 {lab} EV>{th}: {R[:,0].mean():.0f} bets {R[:,1].mean():+.1f}u {100*R[:,1].sum()/R[:,0].sum():+.1f}%')
F_all=SETS
for n in('mkt rating','mkt, weather','v2 plan model' if False else 'mkt,v3 (no wx term)'):
    F=SETS[n]; u,s,mk,o=grade(T1,pred(T1,fit(T0)),.04); show(u,s,f'  part: {n} EV>.04')
