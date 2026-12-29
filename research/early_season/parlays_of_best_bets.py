import json,pandas as pd,numpy as np,itertools
C='day rank lg rule st res u pr game pl text sure bt same key when'.split(); A=pd.DataFrame(json.load(open('/tmp/allb.json')),columns=C); A=A[A.res.isin(['win','loss','push'])&(A.day>='2022')].copy(); A['pr']=A.pr.fillna(-110).clip(-400,400); A['dec']=np.where(A.pr>0,1+A.pr/100,1+100/-A.pr); A['ug']=np.where(A.res=='win',A.dec-1,np.where(A.res=='loss',-1,0))
A['fav']=A.pr<=-130; f=lambda q,c='ug':f'{(q[c]>0).sum()}-{(q[c]<0).sum()} {q[c].sum():+.1f}u {100*q[c].mean():+.1f}%'
print('our ★ bets by price'); 
for a,b in((-400,-200),(-200,-160),(-160,-140),(-140,-125),(-125,-111),(-111,-105),(-105,400)): q=A[(A.pr>a)&(A.pr<=b)]; print(f'  {a}..{b}',f(q),f'hit {(q.res=="win").mean():.1%} need {(1/q.dec).mean():.1%}')
def build(n,lo,hi,sel,since='2022',maxleg=None):
    R=[]
    for d,q in A[A.day>=since].groupby('day'):
        q=q[q.st>=sel]; q=q if maxleg is None else q[q.pr<=maxleg]
        q=q.sort_values('rank').drop_duplicates('game').head(14)
        best=None
        for c in itertools.combinations(range(len(q)),n):
            z=q.iloc[list(c)]; D=z.dec.prod()
            if lo<=D<=hi:
                s=sum(c)
                if best is None or s<best[0]: best=(s,z,D)
        if best:
            z=best[1]; dec=np.prod([r.dec if r.res=='win' else 1. if r.res=='push' else 0. for r in z.itertuples()]); R.append((d,best[2],dec-1,z.u.sum(),z.ug.sum(),(z.res=='win').sum()))
    return pd.DataFrame(R,columns='day dec p u s w'.split())
def show(l,R):
    if len(R)<30: print(l,len(R)); return
    w=R.p>0; run=0;mx=0
    for v in w: run=0 if v else run+1; mx=max(mx,run)
    cs=R.p.cumsum(); dd=(cs.cummax()-cs).max(); m=R.groupby(R.day.str[:7]).p.sum(); y=R.groupby(R.day.str[:4]).p.sum().round(0).astype(int).tolist(); cs2=R.s.cumsum(); 
    print(f'{l:42s} {w.sum()}-{(~w).sum()} hit {w.mean():.1%} needs {(1/R.dec).mean():.1%} avg +{100*(R.dec.mean()-1):.0f} {R.p.sum():+.1f}u {100*R.p.mean():+.1f}% | same legs single, 1u each {R.s.sum():+.1f}u | losing months {(m<0).sum()}/{len(m)} longest losing run {mx} worst dip {dd:.0f}u | years {y}')
show('2 legs +170..+230, any ★',build(2,2.7,3.3,1)); show('2 legs, ★★+',build(2,2.7,3.3,2)); 
show('3 legs +170..+260, any ★',build(3,2.7,3.6,1)); show('3 legs, ★★+',build(3,2.7,3.6,2))
show('2 legs at -110s +240..+290, ★★+',build(2,3.4,3.9,2)); show('3 legs ordinary price +500..+650 ★★+',build(3,6,7.5,2)); show('2 best bets whatever price ★★+',build(2,1.5,6,2)); show('2 best, ★★★ only',build(2,1.5,6,3))
