import pandas as pd
b=pd.read_pickle('/tmp/w18/b.pkl');e=b[~b.hurt&b.clinched&~b.free].copy()
def kind(r):
    s=set(r.seeds);bye={1} if r.season>=2020 else {1,2}
    if s<=bye: return 'a bye either way'
    if s&bye: return 'bye in reach'
    if s<={2,3,4}: return 'home game either way (2-4)'
    if min(s)>=5: return 'road either way (5-7)'
    return 'division still open'
e['kind']=e.apply(kind,axis=1)
def p(x,l):
    if len(x):print(f"{l:58s} n {len(x):3d} sat {x.sat.sum():2d} ({100*x.sat.mean():.0f}%) sat/pulled {100*(x.sat|x.part).mean():.0f}% move {x.move.mean():+.1f}")
for k,x in e.groupby('kind'):
    p(x,k);p(x[x.season>=2018],'   2018+');y=x[x.season>=2018];p(y[y.move<=-4],'   2018+ line 4+ worse');p(y[y.move>-4],'   2018+ line normal')
    p(x[x.move<=-4],'   all line 4+ worse');p(x[x.move>-4],'   all line normal')
print(e[(e.season>=2018)&e.kind.isin(['home game either way (2-4)','road either way (5-7)','a bye either way'])][['season','team','opp','h','seeds','matters','sp','exp','move','name','sat','share','rest']].round(1).to_string())
