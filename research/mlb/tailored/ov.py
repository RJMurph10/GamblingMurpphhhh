from cal import *
import warnings; warnings.filterwarnings('ignore')
d=pd.read_pickle('G.pkl'); d['mon']=pd.to_datetime(d.date).dt.month; c=d[d.ct.notna()].copy(); s=c.s.values; T=c['T'].values
print('AT CLOSE')
for e in(.05,.08,.12,.16): bets(f'over close {e}',(c.poc.values-.5>e),T>c.ct.values,c.co.fillna(-110).values,s,T==c.ct.values); bets(f'under close {e}',(.5-c.poc.values>e),T<c.ct.values,c.cu.fillna(-110).values,s,T==c.ct.values)
k=d.ot.notna()&((d.ct-d.ot).abs()<=1)&d.oo.fillna(-110).between(-140,120)&~((d.s==2025)&((d.ct-d.ot).abs()==1)); q=d[k&(d.poo-.5>.12)]; ss=q.s.values
print('over 12+ open, clean',len(q))
for l,m in(('Apr-May',q.mon.isin([4,5])),('Jun-Jul',q.mon.isin([6,7])),('Aug-Oct',q.mon>=8),('line<=7.5',q.ot<=7.5),('line 8+',q.ot>=8),('starters known',q.gid.isin(set(json.loads(open('/tmp/st.json').read())) if False else set(x['id'] for x in json.load(open('/tmp/mlbg.json')) if 'starters' in x))),('home COL',q.h=='COL')): bets(l,m.values,(q['T']>q.ot).values,q.oo.fillna(-110).values,ss,(q['T']==q.ot).values)
print(q.h.value_counts().head(8).to_dict()); print('dates 2026',pd.to_datetime(q[q.s==2026].date).dt.month.value_counts().to_dict())
r=(q['T']-q.ot); print('avg runs over the line',r.groupby(q.s).agg(['mean','median','size']))
