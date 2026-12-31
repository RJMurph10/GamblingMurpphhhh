import pandas as pd,numpy as np,sys
dec=lambda p:np.where(p>0,1+p/100,1+100/np.abs(p))
def ret(win,push,price): return np.where(push,0,np.where(win,dec(price)-1,-1))
def bets(d,b):
    """every side of every line at a book: long table"""
    o=[];m=d.h-d.a;t=d.h+d.a
    def add(mk,sd,ln,pr,w,pu): 
        k=ln.notna()&pr.notna()&(pr.abs()>=100)&(pr.abs()<=400) if ln is not None else pr.notna()&(pr.abs()>=100)
        x=d.loc[k,['id','date','season','per','fs','ft','fa','fh','hm','aw','hn','an']].copy();x['mk']=mk;x['side']=sd;x['line']=ln[k] if ln is not None else 0.;x['pr']=pr[k].astype(float);x['u']=ret(w[k],pu[k],x.pr);o.append(x)
    s,tt=d[b+'_s'].astype(float),d[b+'_t'].astype(float)
    add('spread','home',s,d[b+'_sh'],m+s>0,m+s==0);add('spread','away',-s,d[b+'_sa'],m+s<0,m+s==0)
    add('total','over',tt,d[b+'_to'],t>tt,t==tt);add('total','under',tt,d[b+'_tu'],t<tt,t==tt)
    for z,v in(('h',d.h),('a',d.a)):
        L=d[f'{b}_{z}t'].astype(float)
        add('team','over',L,d[f'{b}_{z}to'],v>L,v==L);o[-1]['tm']=z;add('team','under',L,d[f'{b}_{z}tu'],v<L,v==L);o[-1]['tm']=z
    for z,w in(('h',m>0),('a',m<0)): add('ml',{'h':'home','a':'away'}[z],None,d[f'{b}_m{z}'],w,m==0)
    return pd.concat(o,ignore_index=True)
def load(lg):
    d=pd.read_pickle(f'/tmp/q/{lg}.pkl');d['date']=pd.to_datetime(d.t).dt.tz_localize(None)
    for c in d.columns:
        if c[:3] in('dk_','fd_','op_','co_'): d[c]=pd.to_numeric(d[c],errors='coerce')
    return d
def summ(x): 
    y=x.groupby('season').u.agg(['size','mean']);return f"{len(x):5} {x.u.mean():+6.1%} {x.u.sum():+7.1f}u  "+' '.join(f"{s%100}:{r['mean']:+.0%}({int(r['size'])})" for s,r in y.iterrows())
if __name__=='__main__':
    for lg in sys.argv[1:]:
        d=load(lg);
        for b in('dk','op'):
            X=bets(d,b);X['fav']=np.where(X.side=='home',-X.fs,np.where(X.side=='away',X.fs,np.where(X.get('tm')=='h',-X.fs,X.fs)))
            rows=[]
            q=X.fs.abs();sb=pd.cut(q,q.drop_duplicates().quantile([0,.25,.5,.75,1]).values if False else np.unique(np.quantile(q.dropna(),[0,.33,.67,1])),include_lowest=True).astype(str);tb=pd.cut(X.ft,np.unique(np.quantile(X.ft.dropna(),[0,.33,.67,1])),include_lowest=True).astype(str)
            C={'all':pd.Series(True,X.index),'fav':(X.fav>0),'dog':(X.fav<0)}
            for v in sorted(x for x in sb.unique() if x==x and x!='nan'): C['sprd '+v]=sb==v;C['fav sprd '+v]=(sb==v)&(X.fav>0);C['dog sprd '+v]=(sb==v)&(X.fav<0)
            for v in sorted(x for x in tb.unique() if x==x and x!='nan'): C['tot '+v]=tb==v
            for k,g in X.groupby(['per','mk','side']):
                for c,mk in C.items():
                    z=g[mk[g.index]]
                    if len(z)<60: continue
                    y=z.groupby('season').u.mean();rows.append((z.u.mean(),len(z),(y>0).all(),k,c,summ(z)))
            rows.sort(key=lambda r:-r[0]);print('=====',lg,b,len(rows),'cuts; up every season',sum(r[2] for r in rows),'| blind all',f'{X.u.mean():+.1%}')
            for r in [r for r in rows if r[2]][:14]: print('  ',*r[3],'|',r[4],'|',r[5])
