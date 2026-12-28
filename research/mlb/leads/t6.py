import pandas as pd,numpy as np
X,Y=pd.read_pickle('XY.pkl'); 
def show(q,l):
    if len(q)<30: print(l,len(q)); return
    p=q.p.astype(float); c=q[q.pc.notna()]; gs=q.groupby('gid').p.sum(); print(f"{l:52s} {int((p>0).sum())}-{int((p<0).sum())} {p.sum():+6.1f}u {100*p.mean():+5.1f}% t{p.mean()/p.std()*len(p)**.5:4.1f} |",' '.join(f'{y%100}:{v.p.sum():+.0f}({len(v)})' for y,v in q.groupby('s')),f'| close {100*c.pc.mean():+.1f}% n{len(c)}')
E_=X[(X.mkt=='Earned runs allowed')&(X.side=='under')].copy(); 
print(E_.groupby('s').book.value_counts().to_string() if 'book' in E_ else E_.columns.tolist())
a=E_.s<2026; cut=np.nanquantile(E_.pen_woba[a],[.1,.25,.4,.5,.75]); print(cut)
show(E_,'ER under, all')
for l,c in zip(('best 10%','best 25%','best 40%','best 50%'),cut): show(E_[E_.pen_woba<=c],f'bullpen {l}')
show(E_[E_.pen_woba>=cut[4]],'bullpen worst 25%')
B=E_[E_.pen_woba<=cut[1]]
for l,k in(('day',B.night==0),('night',B.night==1),('lefty',B.lefty==1),('righty',B.lefty==0),('home',B.home_==1),('road',B.home_==0),('line 2.5+',B.line>=2.5),('line 1.5-',B.line<2),('-130 or better',B.pr>=-130),('worse than -130',B.pr<-130),('HR-prone (top 25%)',B.p_hr>=np.nanquantile(E_.p_hr[a],.75)),('HR-prone (top 50%)',B.p_hr>=np.nanquantile(E_.p_hr[a],.5)),('pen rested',B.pen_use<np.nanmedian(E_.pen_use[a])),('pen used',B.pen_use>=np.nanmedian(E_.pen_use[a]))): show(B[k],'  best 25% + '+l)
show(E_[E_.night==0],'day games, any pen'); show(E_[E_.lefty==1],'lefties, any pen'); show(E_[(E_.night==0)&(E_.lefty==1)],'day + lefty')
o=X[(X.mkt=='Earned runs allowed')&(X.side=='over')]; show(o[o.pen_woba<=cut[1]],'ER OVER, same spot')
for m in('Hits allowed','Outs recorded','Pitcher strikeouts','Walks allowed'):
    for s in('under','over'): q=X[(X.mkt==m)&(X.side==s)]; show(q[q.pen_woba<=cut[1]],f'{m} {s}, best 25% pen')
