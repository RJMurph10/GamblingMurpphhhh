import pandas as pd,numpy as np,json,re,unicodedata
from collections import defaultdict
from scipy.stats import nbinom
from sklearn.ensemble import HistGradientBoostingRegressor as H
src=open('/home/claude/gs/bet.py').read(); exec(src[src.index('nm=lambda'):src.index('M=pd.read_pickle')]); exec("from scipy.optimize import minimize\n"+src[src.index('def fit'):src.index("print(w.groupby('s')")]); 
lg=lambda p:np.log(p/(1-p)); imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a))
def rep(l,x,sd):
    if len(x)<30: print(f'{l:52s} n{len(x)}'); return
    p=x['p_'+sd]; a=p.groupby(x.gid).agg(['sum','size']); m=p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x)
    print(f"{l:52s} n{len(x):5d} hit {x['w_'+sd].mean()*100:.1f} need {x['be'+sd[0]].mean()*100:.1f} roi {m*100:+.1f} t{m/se:+.1f} u{p.sum():+.0f} | "+' '.join(f'{y.p.mean()*100:+.0f}({len(y)})' for s,y in x.assign(p=p).groupby('s')))
C={'Points':'points','Rebounds':'rebounds','Assists':'assists','Steals':'steals','Blocks':'blocks','3-pointers':'three_point_field_goals_made','Turnovers':'turnovers'}
CM={'Pts+Ast':['Points','Assists'],'Pts+Reb':['Points','Rebounds'],'Pts+Reb+Ast':['Points','Rebounds','Assists'],'Reb+Ast':['Rebounds','Assists']}
P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_id','team_abbreviation','opponent_team_id','minutes','athlete_position_abbreviation']+list(C.values())) for y in range(2021,2027)]); P=P[P.season_type.isin([2,3])]
for c in['minutes']+list(C.values()): P[c]=pd.to_numeric(P[c],errors='coerce')
P=P[P.minutes>0].fillna({c:0 for c in C.values()}).sort_values(['game_date','game_id'])
up=[g for g in []]; ids={}
for g in up:                          # tonight's games as rows with unknown results
    prop={nm(r[0]) for r in g['props']}; ab=[g['away']['abbr'],g['home']['abbr']]
    r=P[(P.season==2026)&P.team_abbreviation.isin(ab)].drop_duplicates('athlete_id',keep='last'); r=r[r.athlete_display_name.map(nm).isin(prop)].copy(); tid={a:P[P.team_abbreviation==a].team_id.iloc[-1] for a in ab}
    r['opponent_team_id']=r.team_abbreviation.map({ab[0]:tid[ab[1]],ab[1]:tid[ab[0]]}); r['game_id']=int(g['id']); r['game_date']=pd.Timestamp('2026-12-25').date() if not isinstance(P.game_date.iloc[-1],str) else '2026-12-25'
    r[['minutes']+list(C.values())]=np.nan; r['minutes']=-1.; P=pd.concat([P,r])
P['gid']=P.game_id.astype(str); P['dt']=pd.to_datetime(P.game_date)
print('tonight rows',(P.minutes<0).sum())
V=list(C.values()); A=P[V].to_numpy(float); S={}; opp=defaultdict(lambda:[np.zeros(len(V)),0.]); lgm=[np.zeros(len(V)),0.]; out=[]; hist=defaultdict(list)
pos=0
for (gd,g),x in P.groupby(['dt','gid'],sort=False):
    n=len(x); a=A[pos:pos+n]; pos+=n; I=list(zip(x.athlete_id,x.minutes,x.team_id,x.opponent_team_id,x.season)); live=x.minutes.iloc[0]<0
    am={}
    for t in x.team_id.unique():
        q=hist[(t,x.season.iloc[0])][-10:]; now=set(x.athlete_id[x.team_id==t]); al=defaultdict(list)
        for i,gm in enumerate(q):
            for p_,v in gm.items(): al[p_].append((i,v))
        o=np.zeros(4)
        if len(q)>=3:
            for p_,v in al.items():
                if p_ not in now and v[-1][0]>=len(q)-6 and len(v)>=.3*len(q):
                    m=np.mean([z[1] for z in v],axis=0)
                    if m[0]>=12: o+=m
        am[t]=o
    for i,(p_,mn,t,op,se) in enumerate(I):
        s=S.get(p_)
        if s and s['n']>=5:
            m=s['m']/s['w']; O=opp[op]; L=lgm[0]/max(lgm[1],1); of=(O[0]+L*10)/(O[1]+10)/np.maximum(L,1e-6); out.append((g,p_,se,mn,m,max(.5,s['mm']/s['w']-m*m)**.5,s['l'][-1],np.mean(s['l'][-3:]),(gd-s['d']).days,s['n'],*am[t],*(s['r']/s['rm']),*(s['f']/s['fm']),*of,*(a[i])))
    if live: continue
    for i,(p_,mn,t,op,se) in enumerate(I):
        s=S.setdefault(p_,dict(n=0,w=0.,m=0.,mm=0.,l=[],r=np.zeros(len(V)),rm=0.,f=np.zeros(len(V)),fm=0.)); s['n']+=1; s['w']=s['w']*.88+1; s['m']=s['m']*.88+mn; s['mm']=s['mm']*.88+mn*mn; s['l']=(s['l']+[mn])[-5:]; s['r']=s['r']*.98+a[i]; s['rm']=s['rm']*.98+mn; s['f']=s['f']*.85+a[i]; s['fm']=s['fm']*.85+mn; s['d']=gd
    for t in x.team_id.unique():
        k=(x.team_id==t).to_numpy(); op=x.opponent_team_id[k].iloc[0]; tot=a[k].sum(0); O=opp[op]; O[0]=O[0]*.96+tot; O[1]=O[1]*.96+1; lgm[0]=lgm[0]*.998+tot; lgm[1]=lgm[1]*.998+1
        hist[(t,x.season.iloc[0])].append({p_:np.array([mn,*a[j][:3]]) for j,(p_,mn,tt,_,_) in enumerate(I) if tt==t})
K=list(C); D=pd.DataFrame(out,columns=['gid','aid','sea','min','em','ms','l1','l3','rest','n','outm','outp','outr','outa']+['r_'+k for k in K]+['f_'+k for k in K]+['o_'+k for k in K]+['a_'+k for k in K])
D=D.merge(P[['gid','athlete_id','athlete_display_name','team_abbreviation','athlete_position_abbreviation']].rename(columns={'athlete_id':'aid','athlete_display_name':'pl','team_abbreviation':'tm'}),on=['gid','aid']); D['posn']=D.athlete_position_abbreviation.map({'C':0,'PF':1,'F':1,'SF':2,'G':4,'SG':3,'PG':4}).fillna(2)
L_=pd.read_pickle('L.pkl'); gi=pd.concat([L_[['gid','h','cs']].set_axis(['gid','tm','spr'],axis=1).assign(ishome=1.),L_[['gid','a','cs']].set_axis(['gid','tm','spr'],axis=1).assign(ishome=0.)]); gi['spr']=pd.to_numeric(gi.spr,errors='coerce').where(gi.ishome==1,-pd.to_numeric(gi.spr,errors='coerce')); gi['gid']=gi.gid.astype(str); gi=gi.drop_duplicates(['gid','tm'])
SPR={}
for g in up: print(g['name'],g['sp'][:2])
D=D.merge(gi,on=['gid','tm'],how='left'); D['aspr']=D.spr.abs(); D['k']=D.pl.map(nm)
F=['em','ms','l1','l3','rest','n','outm','ishome','aspr','spr','posn']; kw=dict(max_depth=5,learning_rate=.06,max_iter=180,min_samples_leaf=80,l2_regularization=5); D['mh']=np.nan
for k in K: D['q_'+k]=np.nan
for y in(2022,2023,2024,2025,2026):
    tr=D[(D.sea<y)&(D.em>=10)]; te=D.sea==y; D.loc[te,'mh']=H(**kw).fit(tr[F],tr['min']).predict(D[te][F]); f=np.arange(len(tr))%3; gk=tr.gid.map(hash)%3; mt=pd.Series(np.nan,index=tr.index)
    for i in range(3): mt[gk==i]=H(**kw).fit(tr[gk!=i][F],tr[gk!=i]['min']).predict(tr[gk==i][F])
    for k in K:
        c=['r_'+k,'f_'+k,'o_'+k,'outm','outp','outr','outa','posn','spr','ishome','rest']; fx=lambda d,m:d[c].assign(mh=m,b=d['r_'+k]*m)
        D.loc[te,'q_'+k]=H(loss='poisson',**{**kw,'max_depth':4,'min_samples_leaf':150}).fit(fx(tr,mt),tr['a_'+k]).predict(fx(D[te],D[te].mh))
for m,cs in CM.items(): D['q_'+m]=sum(D['q_'+c] for c in cs); D['a_'+m]=sum(D['a_'+c] for c in cs)
D.to_pickle('D.pkl')
