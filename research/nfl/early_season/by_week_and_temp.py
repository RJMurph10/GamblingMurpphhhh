import pandas as pd,numpy as np,json,glob
g=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False)[['game_id','temp','wind','roof']]
x=pd.read_pickle('/home/claude/nfv/x.pkl'); x=x.drop(columns=['roof']).merge(g,on='game_id',how='left'); x=x[x.week<=18]
x['wk']=pd.cut(x.week,[0,4,8,12,18],labels=['1-4','5-8','9-12','13-18'])
out=~x.roof.isin(['dome','closed'])
x['t']=np.select([~out,x.temp>=75,x.temp>=60,x.temp>=45,x.temp<45],['dome','75+','60-74','45-59','<45'],'?')
print(x.drop_duplicates('game_id').groupby(['season','t']).size().unstack())
R=['Rush yds','Carries','Longest rush']; C=['Rec yds','Receptions','Longest rec']
def show(d,by):
    r=d.groupby(by,observed=True).agg(n=('w','size'),hit=('w','mean'),be=('be','mean'),roi=('p','mean'),u=('p','sum')); r['t']=d.groupby(by,observed=True).p.apply(lambda s:s.mean()/s.std()*len(s)**.5)
    s=d.pivot_table(index=by,columns='season',values='p',aggfunc='mean',observed=True)*100
    r[['hit','be','roi']]*=100; print(r.round(1).join(s.round(1).add_prefix('y')).to_string())
for nm,m in(('RUSH',['Rush yds']),('REC',['Rec yds']),('rush all',R),('rec all',C)):
    d=x[x.mkt.isin(m)&(x.side=='under')]
    print('\n##',nm,'under by week'); show(d,'wk'); print('by temp'); show(d,'t')
    print('weeks 1-4 by temp'); show(d[d.wk=='1-4'],'t'); print('weeks 9+ by temp'); show(d[d.week>=9],'t')
print('\nVOLATILITY: abs miss vs line, sd, bias')
for m in ('Rush yds','Rec yds','Pass yds'):
    d=x[(x.side=='under')&(x.mkt==m)].copy(); d['err']=(d.act-d.line); d['rel']=d.err/d.line
    r=d.groupby('wk',observed=True).agg(n=('err','size'),line=('line','mean'),avgact=('act','mean'),med=('err','median'),absmiss=('err',lambda s:s.abs().mean()),sd=('err','std'),relsd=('rel','std')); r['miss%line']=100*r.absmiss/r.line; print(m); print(r.round(2).to_string())
    r=d.groupby(['season','wk'],observed=True).apply(lambda z:pd.Series(dict(rel=100*z.err.abs().mean()/z.line.mean(),corr=z[['line','act']].corr().iloc[0,1])),include_groups=False).unstack(0); print(r.round(2).to_string())
print('\nOVERS'); C=x[(x.side=='over')&x.mkt.isin(['Rec yds','Receptions'])]
show(C[C.week<=4],'t'); show(C[C.week>=13],'t'); show(C[C.week>=13],'mkt')
o=x[(x.side=='over')&(x.mkt=='Rush yds')]; show(o,'wk')
