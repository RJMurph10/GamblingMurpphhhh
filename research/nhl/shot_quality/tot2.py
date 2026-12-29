exec(open('bet.py').read().split("if __name__")[0]); from scipy.stats import poisson
mu=pd.read_pickle('mu.pkl').set_index('gid').mu; B['mu']=B.gid.map(mu); B['tg']=B.hg+B.ag+((B.hg==B.ag)&~B.po)*1.
q=B[(B.s>=2024)&B.ot.notna()&B.mu.notna()&B.oto.notna()&B.otu.notna()].copy(); L=q.ot
q['pm']=imp(q.oto)/(imp(q.oto)+imp(q.otu)); q['win']=np.where(q.tg>L,1,np.where(q.tg<L,0,np.nan))
print('average total: line',round(L.mean(),2),'model',round(q.mu.mean(),2),'goals',round(q.tg.mean(),2)); print(q.groupby('s').apply(lambda d:pd.Series(dict(line=d.ot.mean(),model=d.mu.mean(),goals=d.tg.mean(),over=np.nanmean(d.win)))).round(2).to_string())
print('opening lines',q.ot.value_counts().to_dict()); 
def pr(m,L): a=1-poisson.cdf(np.floor(L),m); b=poisson.cdf(np.ceil(L)-1,m); return a,b
def go(wt,lab,qq=q,o='oto',u='otu',l='ot'):
    a,b=pr(qq.mu,qq[l]); pm=imp(qq[o])/(imp(qq[o])+imp(qq[u])); c=(a/(a+b)).clip(.05,.95); f=sg(lg(pm)+wt*(lg(c)-lg(pm))); push=1-a-b
    w=np.where(qq.tg>qq[l],1,np.where(qq.tg<qq[l],0,np.nan))
    return pd.concat([qq.assign(side='O',e=(1-push)*(f*(1+pay(qq[o]))-1),pr=qq[o],r=np.where(w==1,pay(qq[o]),np.where(w==0,-1.,0))),qq.assign(side='U',e=(1-push)*((1-f)*(1+pay(qq[u]))-1),pr=qq[u],r=np.where(w==0,pay(qq[u]),np.where(w==1,-1.,0)))])
for wt in(.5,.8,1): 
    x=go(wt,''); print('fixed weight',wt)
    for t in(0,.02,.04,.06,.08,.1): rep(f'  edge {t}+',x[x.e>t])
x=go(.8,''); y=x[x.e>.06]
for l,k in(('over',y.side=='O'),('under',y.side=='U'),('5.5',y.ot==5.5),('6',y.ot==6),('6.5',y.ot==6.5),('first 20 games',y.gn<20),('20+',y.gn>=20)): rep('  6%+ '+l,y[k])
rep('blind over',x[x.side=='O']); rep('blind under',x[x.side=='U'])
c=y[y.ct.notna()&y.cto.notna()&y.ctu.notna()].copy(); mv=np.where(c.side=='O',c.ct-c.ot,c.ot-c.ct); pmv=np.where(c.side=='O',imp(c.cto)-imp(c.oto),imp(c.ctu)-imp(c.otu)); print('total moved our way',(mv>0).mean().round(3),'against',(mv<0).mean().round(3),'same number, price our way',((mv==0)&(pmv>0.005)).mean().round(3),'against',((mv==0)&(pmv<-.005)).mean().round(3))
c['r']=np.where(c.side=='O',np.where(c.tg>c.ct,pay(c.cto),np.where(c.tg<c.ct,-1.,0)),np.where(c.tg<c.ct,pay(c.ctu),np.where(c.tg>c.ct,-1.,0))); rep('same bets at the close',c)
s=c[mv==0].copy(); s['r2']=s.r; rep('number unmoved, graded at closing price',s)
print(q.assign(b=pd.cut(q.mu-L,[-9,-1,-.6,-.3,0,.3,.6,1,9])).groupby('b').agg(n=('tg','size'),line=('ot','mean'),model=('mu','mean'),goals=('tg','mean'),over=('win','mean')).round(2).to_string())
q['src']='x'; e=pd.read_pickle('espn.pkl'); 
for (yy,bk),z in e[(e.y>=2024)&e.ot.between(4.5,8.5)&e.oto.abs().ge(100)&e.otu.abs().ge(100)].groupby(['y','src']):
    if len(z)<200: continue
    z=z[['date','h','a','ot','oto','otu']].merge(B[['date','h','a','mu','tg','s','gid','gn']],on=['date','h','a']); z=z[z.mu.notna()]; w=go(.8,'',z); print(yy,bk,end=' '); rep('6%+',w[w.e>.06])
y.to_pickle('tot_bets.pkl')
