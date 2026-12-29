import sys,os,io,contextlib; sys.path.insert(0,'/home/claude/nbaprops/scripts/model-props'); os.chdir('/home/claude/xg')
with contextlib.redirect_stdout(io.StringIO()): exec(open('bet.py').read().split("if __name__")[0])
import nhl_shots as e, json; from sklearn.linear_model import PoissonRegressor; from scipy.stats import poisson
D=pd.read_pickle('prod/D.pkl'); X=e.derive(D); Bm=pd.read_pickle('B2.pkl').set_index('gid'); X=X.merge(Bm[['y','ohm','oam','chm','cam','po_','pc_','ot','oto','otu','ct','cto','ctu']],left_on='gid',right_index=True); X['s']=X.season
def fit(c,tr,y,kind):
    sc=StandardScaler().fit(tr[c]); m=(LogisticRegression(C=.05) if kind=='l' else PoissonRegressor(alpha=1.)).fit(sc.transform(tr[c]),tr[y]); return dict(columns=list(c),mean=[float(v) for v in sc.mean_],scale=[float(v) for v in sc.scale_],coef=[float(v) for v in np.ravel(m.coef_)],intercept=float(np.ravel(m.intercept_)[0]))
def weights(tr):
    a=tr[(tr.games>=5)&tr.y.notna()]; b=tr[tr.goals200.notna()]; return dict(win=fit(e.WIN,a,'y','l'),plain=fit(e.PLAIN,a,'y','l'),total=fit(e.TOTAL,b,'total','p'))
O=[]
for s in range(2015,2028): O.append(e.predict(X[(X.season==s)&X.goals200.notna()],weights(X[(X.season<s)&(X.season>=2011)])))
P=pd.concat(O); P.to_pickle('prod/P.pkl')
if __name__=='__main__':
    k=P.y.notna()&P.po_.notna(); q=P[k]; print('log loss: new',round(ll(q.p_shots,q.y),4),'plain',round(ll(q.p_plain,q.y),4),'opener',round(ll(q.po_,q.y),4),'close',round(ll(q.pc_,q.y),4),'| 2024+',[round(ll(q[c][q.s>=2024],q.y[q.s>=2024]),4) for c in('p_shots','p_plain','po_','pc_')])
    dn,do=q.p_shots-q.po_,q.p_plain-q.po_
    def g(m,l):
        w=q[m]; h=dn[m]>0; r=lambda a,b:np.where(h,np.where(w.y==1,pay(w[a]),-1.),np.where(w.y==0,pay(w[b]),-1.)); v=w.assign(r=r('ohm','oam')); rep(l,v); rep('    since 2022',v[v.s>=2022]); v=w.assign(r=r('chm','cam')); rep('    at the close since 2022',v[(v.s>=2022)&v.chm.notna()])
    same=np.sign(dn)==np.sign(do)
    for t in(.04,.05,.06): g(same&(dn.abs()>t)&(do.abs()>t),f'both {t}')
    g(dn.abs()>.06,'new alone .06'); g((dn.abs()>.05)&(do.abs()>.05)&same&(q.games>=10),'both .05, 10+ games')
    z=P[(P.s>=2024)&P.ot.notna()&P.oto.notna()&P.otu.notna()]; print('total corr model',round(np.corrcoef(z.goals,z.total)[0,1],3),'opener',round(np.corrcoef(z.ot,z.total)[0,1],3))
    def T(z,wt,l='ot',o='oto',u='otu'):
        L=z[l]; a=1-poisson.cdf(np.floor(L),z.goals); b=poisson.cdf(np.ceil(L)-1,z.goals); c=(a/(a+b)); pm=imp(z[o])/(imp(z[o])+imp(z[u])); f=sg(lg(pm)+wt*(lg(c)-lg(pm))); w=np.where(z.total>L,1,np.where(z.total<L,0,np.nan)); pl=a+b
        return pd.concat([z.assign(side='O',e=pl*(f*(1+pay(z[o]))-1),pr=z[o],r=np.where(w==1,pay(z[o]),np.where(w==0,-1.,0))),z.assign(side='U',e=pl*((1-f)*(1+pay(z[u]))-1),pr=z[u],r=np.where(w==0,pay(z[u]),np.where(w==1,-1.,0)))])
    for wt in(.6,.8,1):
        x=T(z,wt)
        x=x[x.games>=10]
        for t in(.03,.04,.05,.06,.08): rep(f'total weight {wt} edge {t}',x[x.e>t])
    x=T(z,.8); x=x[x.e>.05]; rep(' 5%+ over',x[x.side=='O']); rep(' 5%+ under',x[x.side=='U']); rep(' 5%+ first 10 games',x[x.games<10]); rep(' 10-20',x[x.games.between(10,19)]); rep(' 20+',x[x.games>=20])
    c=x[x.ct.notna()&x.cto.notna()&x.ctu.notna()].copy(); c['r']=np.where(c.side=='O',np.where(c.total>c.ct,pay(c.cto),np.where(c.total<c.ct,-1.,0)),np.where(c.total<c.ct,pay(c.ctu),np.where(c.total>c.ct,-1.,0))); rep(' same at the close',c)
