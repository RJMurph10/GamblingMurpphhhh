exec(open('conf.py').read().split("team('underdog 10+'")[0]); import json
U={}
def add(l,w,k):
    k=ob(k); d=pd.DataFrame({'s':F.s[k],'u':np.where(w[k],100/110,-1.),'w':w[k]}); U[l]=d
def T(H,A,c='cs'):
    H,A=ob(H),ob(A); r=F.m+F[c]; return pd.Series(np.where(H,r>0,r<0),index=F.index).astype(bool),F[c].notna()&(r!=0)&(H^A)
w,k=T(F.hstr<=-6,F.astr<=-6); add('losing 6+',w,k); w,k2=T(F.cs>=10,F.cs<=-10); add('dog 10+',w,k2); w3,k3=T((F.cs>=10)|(F.hstr<=-6),(F.cs<=-10)|(F.astr<=-6)); add('dog or streak (no doubles)',w3,k3)
r=F['T']-F.ct; add('b2b over',r>0,((F.hrest<=1.4)|(F.arest<=1.4))&F.ct.notna()&(r!=0))
O=pd.DataFrame(json.load(open('/tmp/hc-out.json'))['w'],columns='gid m p t best'.split()); L=pd.read_pickle('L.pkl')[['gid','s']]; O=O.merge(L,on='gid'); O=O[O.best.isin(['win','loss'])]; U['star totals']=pd.DataFrame({'s':O.s.astype(int),'u':np.where(O.best=='win',100/110,-1.),'w':O.best=='win'})
Z=pd.read_pickle('Z.pkl'); Z=Z[(Z.s!=2025)&(Z.beu+Z.beo).between(1.01,1.14)&(Z.e>.02)]
q=Z[Z.mkt=='Rebounds']; U['rebound unders']=pd.DataFrame({'s':q.s,'u':q.p_under,'w':q.w_under==1}); q=Z.sort_values('e',ascending=False).drop_duplicates(['gid','k']); U['props best per player']=pd.DataFrame({'s':q.s,'u':q.p_under,'w':q.w_under==1})
for l,d in U.items(): print(l,{int(s):f"{int(g.w.sum())}-{int((~g.w).sum())} {g.u.sum():+.1f}" for s,g in d.groupby('s')},'all',round(d.u.sum(),1),'avg/season',round(d.u.sum()/d.s.nunique(),1))
for s in(2024,2025,2026): print(s,'games total',round(sum(U[l][U[l].s==s].u.sum() for l in('dog or streak (no doubles)','b2b over','star totals')),1),'props',round(U['props best per player'].query('s==@s').u.sum(),1))
G=Z[Z.s==2026]; print('2026 games with two-sided props bet',G.gid.nunique()); 
# worst run in 2026 for props, by day
q=U['props best per player'].assign(gid=Z.sort_values('e',ascending=False).drop_duplicates(['gid','k']).gid.values); q=q[q.s==2026]; dt=pd.read_pickle('L.pkl').set_index('gid').date.str[:10]; x=q.groupby(q.gid.map(dt)).u.sum().sort_index().cumsum(); print('max drop',round((x.cummax()-x).max(),1),'days',len(x))
