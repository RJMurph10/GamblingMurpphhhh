import pandas as pd,numpy as np,collections
x=pd.read_pickle('/tmp/nbatot.pkl'); res={}
def mem(k,carry,kl):
    M=collections.defaultdict(float); mu=200.; S=None; out=np.zeros(len(x)); n=collections.Counter(); g=np.zeros(len(x))
    for day,ix in x.groupby('date',sort=True).groups.items():
        for i in ix:
            s=x.season[i]
            if s!=S:
                for t in M: M[t]*=carry
                S=s; n.clear()
            out[i]=mu+M[x.home[i]]+M[x.away[i]]; g[i]=min(n[x.home[i]],n[x.away[i]])
        for i in ix:
            e=x.line_total[i]-out[i]; M[x.home[i]]+=k*e; M[x.away[i]]+=k*e; mu+=kl*e; n[x.home[i]]+=1; n[x.away[i]]+=1
    return out,g
def rep(l,d,th):
    q=x[(d.abs()>=th)&(x.season>=2012)]; r=q.r*np.sign(d[q.index]); w=np.where(r>0,1/1.1,np.where(r<0,-1.,0)); o=[]
    for nm,m in(('all',q.di>=0),('first 21',q.di<21),('later',q.di>=21),('last5',q.season>=2021)): v=w[m.values]; o.append(f'{nm} {(v>0).sum()}-{(v<0).sum()} {v.sum():+.1f} {100*v.mean():+.1f}%')
    by=pd.Series(w,q.season).groupby(level=0).sum(); print(f'{l:34s} {th}+ '+' | '.join(o)+f' | up {(by>0).sum()}/{len(by)}')
for t in(5,8): rep('today',x.e,t)
for k,c,kl in((.15,.5,.02),(.1,.6,.01),(.2,.6,.02)):
    m,g=mem(k,c,kl); x['mk']=m; x['g']=g; ok=(x.season>=2009); print(f'\nmarket memory k{k} carry{c}: miss vs next line',round((x.mk-x.line_total)[ok].abs().mean(),2),'miss vs result',round((x.mk-x['T'])[ok].abs().mean(),2),'ours',round((x.pred_total-x['T'])[ok].abs().mean(),2),'line',round(x.r[ok].abs().mean(),2))
    p=pd.Series(np.nan,x.index)
    for s in range(2012,2026):
        tr=x[(x.season<s)&(x.season>=2008)]; F=lambda d:np.c_[d.e,d.mk-d.line_total,d.e*(d.g<8),(d.mk-d.line_total)*(d.g<8)]; b=np.linalg.lstsq(F(tr),tr.r,rcond=None)[0]; te=x[x.season==s]; p[te.index]=F(te)@b
    print(' last weights [ours, memory, extra early ours, extra early memory]',b.round(3)); sd=p[x.season>=2012].abs().quantile
    n8=(x.e.abs()>=8)[x.season>=2012].mean(); n5=(x.e.abs()>=5)[x.season>=2012].mean()
    for l,q in(('same count as 8+',sd(1-n8)),('same count as 5+',sd(1-n5))): rep('learned blend, '+l,p.fillna(0),q)
    for w in(.25,.5): y=(1-w)*x.e+w*(x.mk-x.line_total); rep(f'plain blend {w} memory',y,y[x.season>=2012].abs().quantile(1-n8))
    both=x.e.where((np.sign(x.e)==np.sign(x.mk-x.line_total))&((x.mk-x.line_total).abs()>=1),0); rep('ours 8+, memory agrees 1+',both,8); opp=x.e.where(~((np.sign(x.e)==np.sign(x.mk-x.line_total))&((x.mk-x.line_total).abs()>=1)),0); rep('ours 8+, memory does not',opp,8)
