s=open('lad.py').read(); exec(s[:s.index("# same check")].replace("print(","(lambda *a,**k:None)(").replace("rep(","(lambda *a:None)("))
def best(z): return z.sort_values('e',ascending=False).drop_duplicates(['gid','k'])
b=best(X[X.e>.02]); print('2025 one per player',len(b),f"{int(b.w_under.sum())}-{int((1-b.w_under).sum())}",round(b.w_under.mean()*100,1),'units',round(b.p_under.sum(),1),'roi',round(b.p_under.mean()*100,1)); q=X[(X.e>.02)&(X.mkt=='Rebounds')]; print('rebounds',f"{int(q.w_under.sum())}-{int((1-q.w_under).sum())}",round(q.p_under.sum(),1)); print('games covered',X.gid.nunique(),X.groupby('mkt').size().to_dict())
for m,z in X[X.e>.02].groupby('mkt'): print('  ',m,len(z),round(z.w_under.mean()*100,1),round(z.p_under.mean()*100,1))
dt=pd.read_pickle('L.pkl').set_index('gid').date.str[5:7]; z=X[X.e>.02]; print({m:(len(v),round(v.p_under.mean()*100)) for m,v in z.groupby(z.gid.map(dt))})
# does the ladder find the real line in 2026?
A=pd.read_pickle('C.pkl'); A['gid']=A.gid.astype(str); A['k']=A.pl.map(nm); A=A[(A.s==2026)&A.t.str.contains('Milestone')]; print(A.t.value_counts().to_dict()); MM={'Points Milestones':'Points','Rebounds Milestones':'Rebounds','Assists Milestones':'Assists'}; A=A[A.t.isin(MM)]; A['mkt']=A.t.map(MM); Zc=pd.read_pickle('Z.pkl'); Zc=Zc[Zc.s==2026].set_index(['gid','k','mkt']).line.to_dict(); ds=[]
for key,v in A.groupby(['gid','k','mkt']):
    if key not in Zc: continue
    v=v.dropna(subset=['cur','o']).drop_duplicates('cur').sort_values('cur'); 
    if len(v)<4: continue
    p=np.array([imp1(z) for z in v.o]); x=v.cur.values
    if p.max()<.52 or p.min()>.52: continue
    i=np.where(p>=.52)[0].max(); j=min(i+1,len(p)-1); med=x[i]+(p[i]-.52)/(p[i]-p[j]+1e-9)*(x[j]-x[i]) if j>i else x[i]; ds.append((np.floor(med)-.5+(1 if med%1>=.5 else 0))-Zc[key])
ds=np.array(ds); print('2026 check: props',len(ds), 'within half',round((abs(ds)<=.5).mean(),2) if len(ds) else '', 'within 1',round((abs(ds)<=1).mean(),2) if len(ds) else '')
X.to_pickle('X25.pkl')
