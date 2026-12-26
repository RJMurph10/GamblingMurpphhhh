import json,pandas as pd,numpy as np
d=pd.DataFrame(json.load(open('/tmp/wp18.json')),columns='gid s m p t mk ct ot hs as_ cs'.split()); d['T']=d.hs+d.as_; d['ct']=pd.to_numeric(d.ct); d['ot']=pd.to_numeric(d.ot)
def r(l,c,e,side=0):
    x=d.t-d[c]; k=(x.abs()>=e)&(d['T']!=d[c])&d[c].notna()&(d.mk==True)
    if side: k&=(np.sign(x)==side)
    w=(np.sign(x)==np.sign(d['T']-d[c]))[k]; print(f'{l:30s} {int(w.sum())}-{int((~w).sum())} {w.mean()*100:.1f}% {(w.mean()*210/110-1)*100:+.1f}% |',' '.join(f"{s%100}:{int(v.sum())}-{int((~v).sum())}({v.sum()*100/110-(~v).sum():+.1f}u)" for s,v in w.groupby(d.s[k])))
for e in(2,3,4,5): r(f'vs close {e}+','ct',e)
r('vs close 3+ overs','ct',3,1); r('vs close 3+ unders','ct',3,-1)
for e in(2,3,4): r(f'vs opener {e}+','ot',e)
print('total miss ours/line',{int(s):(round((g.t-g['T']).abs().mean(),2),round((g.ct-g['T']).abs().mean(),2)) for s,g in d.groupby('s')})
