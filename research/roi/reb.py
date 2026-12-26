exec(open('/home/claude/roi/tune.py').read()); import json,re,unicodedata; c=lambda s,b,l:pd.cut(s,b,labels=l).astype(str)
def nm(s): s=unicodedata.normalize('NFD',str(s).lower()); return re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',re.sub(r'[^a-z ]','',s)).replace(' ','')
R=[]
for s in('2022-23','2023-24','2024-25','2025-26','2026-27'):
    j=json.load(open(f'rs-{s}.json')); print(s,j['record'],j.get('strong'),j['updated'],len(j['picks'])); 
    for p in j['picks']: R.append((s,p[0],str(p[1]),nm(p[3]),p[5],p[6],p[7],p[8],p[9]))
R=pd.DataFrame(R,columns='s date gid k line u rproj act res'.split()); R['u']=R.u.astype(float); R['p']=np.where(R.res=='win',np.where(R.u>0,R.u/100,100/R.u.abs()),np.where(R.res=='loss',-1.,0)); R['gap']=(R.line-R.rproj)/R.line.clip(lower=1)
x=pd.read_pickle('/home/claude/hp/PRODBETS.pkl'); x=x[x.mkt=='Rebounds'][['gid','k','line','e','f','u','em']].rename(columns={'line':'ml','u':'mu'}); m=R.merge(x,on=['gid','k'],how='left'); m['dl']=(m.line-m.ml).abs(); m=m.sort_values('dl').drop_duplicates(['gid','k','line']); print('matched',m.e.notna().groupby(m.s).mean().round(2).to_dict(),'same line',(m.dl==0).mean().round(2))
# our chance at the star's own price
imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a)); m['e2']=np.where(m.dl==0,m.f-imp(m.u),np.nan); m['agree']=np.where(m.e2.isna(),'no model line',np.where(m.e2<0,'against',np.where(m.e2<.01,'0-1',np.where(m.e2<.03,'1-3','3+'))))
P=lambda l,q:print(f'{l}: {f(q)}\n     {seas(q)}')
P('all',m)
for a in('against','0-1','1-3','3+','no model line'): P(a,m[m.agree==a])
P('gap30',m[m.gap>=.3]); P('price -110+',m[m.u>=-110]); ok=m.agree.isin(['0-1','1-3','3+'])
for l,k in(('kept',m.agree!='against'),('3+ & gap30',(m.agree=='3+')&(m.gap>=.3)),('3+ & -110+',(m.agree=='3+')&(m.u>=-110)),('1+ & -110+',m.agree.isin(['1-3','3+'])&(m.u>=-110)),('against & -110+',(m.agree=='against')&(m.u>=-110)),('against & gap30',(m.agree=='against')&(m.gap>=.3)),('1+ not star -> see model',m.agree.isin(['1-3','3+']))): P(l,m[k])
q=m[m.agree!='no model line'].copy(); q['gp']=c(q.gap,[0,.15,.2,.3,9],['10-15%','15-20%','20-30%','30%+']); q['price']=c(q.u,[-1000,-140,-110.5,1000],['-160..-141','-140..-111','-110+']); q['ln']=c(q.line,[0,3.6,5.6,8.6,40],['<=3.5','4.5-5.5','6.5-8.5','9.5+']); go('STAR REB UNDERS',q,['agree','gp','price','ln'],['2023-24','2024-25','2025-26','2026-27'],1,200)
m.to_pickle('REB.pkl')
