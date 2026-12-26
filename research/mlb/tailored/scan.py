# simple angles on MLB props: spots known before the game, every season reported
import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
b=pd.read_pickle('/home/claude/multi/mlb.pkl'); b=b[b.pr.between(-250,220)&(b.act!=b.line)].copy(); b['s']=b.s.astype(int); b['gk']=b.gid; b['w']=b.w.astype(float); b['night']=b.hr>=18; R=[]
def r(l,m):
    q=b[m]
    if len(q)<250: return
    a=q.groupby('gk').p.agg(['sum','size']); mu=q.p.mean(); se=np.sqrt(((a['sum']-mu*a['size'])**2).sum())/len(q); y=q.groupby('s').p.agg(['mean','size']); y=y[y['size']>=60]; R.append((l,len(q),round(q.w.mean()*100,1),round(q.be.mean()*100,1),round(mu*100,1),round(mu/se,1),int((y['mean']>0).sum()),len(y),' '.join(f'{v*100:+.0f}' for v in y['mean'])))
SP={'all':b.line>-1,'home':b.ishome==True,'road':b.ishome==False,'avg 20%+ below line':b.gapu>=.2,'avg 20%+ above line':b.gapu<=-.2,'line up 1+ from last':b.lm>=1,'line down 1+':b.lm<=-1,'fav 150+':b.wp>=.6,'dog 150+':b.wp<=.4,'total 9+':b.tot>=9,'total <=7.5':b.tot<=7.5,'day game':~b.night,'last game went way over':b.lastv>=b.line*1.75+.01,'last game went way under':b.lastv<=b.line*.4,'plus price':b.pr>=100,'heavy fav -150+':b.pr<=-150}
for mk in b.mkt.unique():
    for sd in('over','under'):
        k=(b.mkt==mk)&(b.side==sd)
        for n,m in SP.items(): r(f'{mk} {sd} | {n}',k&m)
R=pd.DataFrame(R,columns='rule n hit need roi t pos seas by'.split()); print(len(R),'checks, positive',(R.roi>0).sum(),'t>2',(R.t>2).sum(),'t<-2',(R.t<-2).sum()); print(R[(R.pos==R.seas)&(R.seas==3)].sort_values('t',ascending=False).head(25).to_string(index=False)); print(R.sort_values('t',ascending=False).head(12).to_string(index=False))
