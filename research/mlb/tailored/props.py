import pandas as pd,numpy as np,re,unicodedata,warnings; warnings.filterwarnings('ignore')
from scipy.stats import nbinom,poisson
from scipy.optimize import minimize
from sklearn.ensemble import HistGradientBoostingRegressor as H
nm=lambda s:re.sub(r'\b(jr|sr|ii|iii|iv)\b|[^a-z ]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
lg=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995))); sig=lambda z:1/(1+np.exp(-z)); imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a)); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
def fit(X,y): return minimize(lambda t:np.logaddexp(0,X@t).sum()-(y*(X@t)).sum()+.5*(t[1:]**2).sum(),np.zeros(X.shape[1]),jac=lambda t:X.T@(sig(X@t)-y)+np.r_[0,t[1:]]).x
def rep(l,x,sd):
    if len(x)<60: print(f'{l:50s} n{len(x)}'); return
    p=x['p_'+sd]; a=p.groupby(x.gid).agg(['sum','size']); m=p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x)
    print(f"{l:50s} n{len(x):5d} hit {x['w_'+sd].mean()*100:.1f} need {x['be'+sd[0]].mean()*100:.1f} roi {m*100:+.1f} t{m/se:+.1f} u{p.sum():+.0f} |",' '.join(f'{s}:{y.p.mean()*100:+.0f}({len(y)})' for s,y in x.assign(p=p).groupby('s')))
def nbq(mu,line,al): mu=np.maximum(mu,.02); v=mu*(1+al*mu)+1e-6; r=mu**2/(v-mu); return nbinom.cdf(np.floor(line),r,r/(r+mu)).clip(.005,.995)
P=pd.read_pickle('P.pkl'); B=pd.read_pickle('B.pkl'); b=pd.read_pickle('/home/claude/multi/mlb.pkl'); b['s']=b.s.astype(int); b['gid']=b.gid.astype(str); b['k']=b.pl.map(nm); P['k']=P.pl.map(nm); B['k']=B.pl.map(nm)
B['a_1B']=B.a_1B.clip(lower=0); B['a_HRR']=B.a_H+B.a_R+B.a_RBI; B['home']=B.home.astype(float); P['home']=P.home.astype(float)
cp=['n','ebf','eo','epc','l1','l3','rest','home','r_K','r_BB','r_H','r_ER','r_HR','tK','tBB','tH','tHR','pfH','pfHR','pfK']; cb=['epa','l1','l5','home','r_H','r_HR','r_BB','r_K','r_R','r_RBI','r_TB','r_1B','s_K','s_BB','s_H','s_ER','s_HR','p_K','p_BB','p_H','p_ER','p_HR','pfH','pfHR','pfTB','trR','trH']
gi=b.drop_duplicates(['gid','tm'])[['gid','tm','tot','spr']]
TG={'Pitcher strikeouts':(P,cp,'a_K','r_K','ebf','tK'),'Walks allowed':(P,cp,'a_BB','r_BB','ebf','tBB'),'Hits allowed':(P,cp,'a_H','r_H','ebf','tH'),'Earned runs allowed':(P,cp,'a_ER','r_ER','ebf',None),'Outs recorded':(P,cp,'o',None,'eo',None),
 'Hits':(B,cb,'a_H','r_H','epa',None),'Total bases':(B,cb,'a_TB','r_TB','epa',None),'Singles':(B,cb,'a_1B','r_1B','epa',None),'Runs':(B,cb,'a_R','r_R','epa',None),'RBIs':(B,cb,'a_RBI','r_RBI','epa',None),'Hits+Runs+RBIs':(B,cb,'a_HRR',None,'epa',None),'Walks':(B,cb,'a_BB','r_BB','epa',None)}
Zs=[]
for mk,(F,c,tg,rt,vol,tm_) in TG.items():
    F=F.merge(gi,on=['gid','tm'],how='left'); base=F[rt]*F[vol] if rt else (F[vol] if tg=='o' else (F.r_H+F.r_R+F.r_RBI)*F[vol]); F['base']=base*(F[tm_] if tm_ else 1); cc=c+['base','tot','spr']; F['q']=np.nan
    for y in(2025,2026):
        tr=F[F.s<y]; te=F.s==y; m=H(loss='poisson',max_depth=4,learning_rate=.05,max_iter=150,min_samples_leaf=200 if len(tr)>20000 else 60,l2_regularization=10).fit(tr[cc],tr[tg]); F.loc[te,'q']=m.predict(F[te][cc])
        # training-side predictions out of fold, for the blend
        if y==2025:
            h=tr.gid.map(hash)%4; o=pd.Series(np.nan,index=tr.index)
            for i in range(4): o[h==i]=H(loss='poisson',max_depth=4,learning_rate=.05,max_iter=150,min_samples_leaf=200 if len(tr)>20000 else 60,l2_regularization=10).fit(tr[h!=i][cc],tr[h!=i][tg]).predict(tr[h==i][cc])
            F.loc[tr.index,'q']=o
    x=b[b.mkt==mk].drop_duplicates(['gid','k','side']); w=x.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{a}_{z}' for a,z in w.columns]; w=w.astype(float).reset_index().merge(x.drop_duplicates(['gid','k'])[['gid','k','s','line','act','date']],on=['gid','k']).merge(F[['gid','k','q','base',tg]],on=['gid','k']); n0=len(w); w=w[((w.act-w[tg]).abs()<.6)&(w.act!=w.line)&w.pr_over.between(-250,220)&w.pr_under.between(-250,220)&w.q.notna()].reset_index(drop=True)
    po,pu=imp(w.pr_over),imp(w.pr_under); w['beu'],w['beo']=pu,po; w['hold']=po+pu; w=w[w.hold.between(1.0,1.15)].reset_index(drop=True); w['mk']=w.beu/w.hold; w['y']=(w.act<w.line)*1.; w['f']=np.nan; txt=[]
    for y in(2025,2026):
        tr=w[w.s<y]; te=w.s==y
        if len(tr)<300 or te.sum()<100: continue
        al=min((0,.03,.08,.15,.25,.4,.7),key=lambda a:ll(nbq(tr.q,tr.line,a),tr.y)); f=lambda z:np.c_[np.ones(len(z)),lg(z.mk),lg(nbq(z.q,z.line,al))]; t=fit(f(tr),tr.y.values); w.loc[te,'f']=sig(f(w[te])@t); txt.append(f'{y}:{t.round(2)}')
    z=w[w.f.notna()].assign(mkt=mk); Zs.append(z)
    if len(z)<100: print('==',mk,'too few',len(w)); continue
    print(f'== {mk} matched {n0}->{len(w)} | weights',*txt,f'| log loss market {ll(z.mk,z.y):.4f} blend {ll(z.f,z.y):.4f}')
    for e in(.0,.02,.04): rep(f'  under edge>{e}',z[z.f-z.beu>e],'under'); rep(f'  over  edge>{e}',z[1-z.f-z.beo>e],'over')
pd.concat(Zs).to_pickle('Zm.pkl')
