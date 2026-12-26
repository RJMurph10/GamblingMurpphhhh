import sys; sys.path.insert(0,'/home/claude/hp'); import json,glob,pandas as pd,numpy as np
from hoops import nm
pay=lambda a:np.where(a<0,100/-a,a/100)
def closed(l):
    R=[]
    for f in glob.glob(f'/tmp/nfl/{l}/closed/*.json'):
        g=json.load(open(f)); g=g[0] if isinstance(g,list) else g
        for r in g['props']: R.append((str(g['id']),nm(r[0]),r[2],r[3],r[4],r[5],r[6] if len(r)>6 else None))
    return pd.DataFrame(R,columns=['gid','k','mkt','cl','co','cu','opn']).drop_duplicates(['gid','k','mkt'])
def rep(l,p,w,s):
    print(f'{l:52s} n{len(p)} {int((w==1).sum())}-{int((w==0).sum())} {np.nanmean(w)*100:.1f}% roi {p.mean()*100:+.1f}% u{p.sum():+.1f} |',' '.join(f'{k}:{v.mean()*100:+.0f}%/{v.sum():+.0f}u({len(v)})' for k,v in p.groupby(s)))
def late(l,x):
    # x: s gid k line u act (unders)
    p=pd.Series(np.where(x.act==x.line,0,np.where(x.act<x.line,pay(x.u),-1)),x.index); rep(l+' at saved line',p,pd.Series(np.where(x.act==x.line,np.nan,x.act<x.line),x.index),x.s)
    y=x[x.cu.notna()&x.cl.notna()]; y=y[(y.cu.abs()>=100)&y.cu.between(-250,250)]
    if len(y)<20: print('   no closing prices',len(y)); return
    p0=pd.Series(np.where(y.act==y.line,0,np.where(y.act<y.line,pay(y.u),-1)),y.index); p1=pd.Series(np.where(y.act==y.cl,0,np.where(y.act<y.cl,pay(y.cu.astype(float)),-1)),y.index)
    rep('   same bets with a close: saved line',p0,pd.Series(np.where(y.act==y.line,np.nan,y.act<y.line),y.index),y.s); rep('   same bets with a close: closing line',p1,pd.Series(np.where(y.act==y.cl,np.nan,y.act<y.cl),y.index),y.s); print(f'   same line {100*(y.cl==y.line).mean():.0f}% moved our way {100*(y.cl<y.line).mean():.0f}% against {100*(y.cl>y.line).mean():.0f}%')
b=pd.read_pickle('/home/claude/multi/mlb.pkl'); b=b[b.side=='under'].copy(); b['gid']=b.gid.astype(str); b['k']=b.pl.map(nm); C=closed('mlb')
w=b[(b.mkt=='Walks allowed')&b.u.between(-160,150)&(b.n>=8)].merge(C,on=['gid','k','mkt'],how='left'); print('site mlb line = opened',(w.opn==w.line)[w.opn.notna()].mean())
for a,z in((.2,9),(.15,.2),(.1,.15)): late(f'MLB walks under, avg {a}-{z} low',w[(w.gapu>=a)&(w.gapu<z)])
x=w[w.gapu>=.2]; print(' price buckets'); 
for l,m in(('line 1.5',x.line==1.5),('line 2.5',x.line==2.5),('home',x.ishome==True),('road',x.ishome==False),('juiced',x.u<-110),('-110+',x.u>=-110)): late('  '+l,x[m])
W=pd.read_pickle('/home/claude/hp/WN_known.pkl'); W=W[(W.side=='under')&(W.e>.01)]; W['gid']=W.gid.astype(str); D=closed('wnba')
for m in('Rebounds','Reb+Ast','Assists'): late(f'WNBA {m} under 1%+',W[W.mkt==m].merge(D,on=['gid','k','mkt'],how='left').reset_index(drop=True))
for a,z in((.03,1),(.01,.03)): late(f'WNBA Rebounds {a}-{z}',W[(W.mkt=='Rebounds')&(W.e>a)&(W.e<=z)].merge(D,on=['gid','k','mkt'],how='left').reset_index(drop=True))
q=W[W.mkt.isin(['Rebounds','Reb+Ast'])].sort_values('e',ascending=False).drop_duplicates(['gid','k']); late('WNBA reb or reb+ast, one per player',q.merge(D,on=['gid','k','mkt'],how='left').reset_index(drop=True))
