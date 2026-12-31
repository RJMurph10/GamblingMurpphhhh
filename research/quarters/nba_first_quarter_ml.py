import pandas as pd,numpy as np,json,gzip,glob,collections
from t3 import dec
from sklearn.ensemble import HistGradientBoostingClassifier as H
f=lambda s:s.astype('Int64').astype(str);Q=[]
for y in range(2023,2028):
    q=pd.read_parquet(f'sc/np{y}.parquet',columns=['game_id','period_number','type_text','scoring_play','score_value','athlete_id_1','athlete_id_2']);q['g']=q.game_id.astype(str);ty=q.type_text.fillna('').str.lower();sc=q.scoring_play.astype(bool)
    a=q[sc&q.athlete_id_1.notna()];b=q[sc&q.athlete_id_2.notna()&~ty.str.contains('free')];c=q[ty.str.contains('rebound')&q.athlete_id_1.notna()&~ty.str.contains('team')]
    z=pd.concat([a.assign(a=f(a.athlete_id_1),v=a.score_value.astype(float),k='Points'),b.assign(a=f(b.athlete_id_2),v=1.,k='Assists'),c.assign(a=f(c.athlete_id_1),v=1.,k='Rebounds')])
    z['q1']=z.v*(z.period_number==1);Q.append(z.groupby(['g','a','k'])[['q1','v']].sum().reset_index())
Q=pd.concat(Q)
R=[];FL={};BX=[];P=[]
KM={'Total Points':'Points','Total Assists':'Assists','Total Rebounds':'Rebounds'};c={'Points':'PTS','Assists':'AST','Rebounds':'REB'}
for y in('2022-23','2023-24','2024-25','2025-26','2026-27'):
    L={l['id']:l for l in json.load(open(f'ph/nba-lines/nba-lines-{y}.json'))}
    for l in gzip.open(f'ph/nba/{y}.jsonl.gz','rt'):
        d=json.loads(l);cl=(L.get(d['id']) or {}).get('close') or [None,None];hm=d['home']['abbr']
        T=collections.defaultdict(dict)
        for b in d['books'].values():
            for r in b['rows']:
                if not r.get('a'): continue
                v=r.get('cur') or r.get('op')
                if r['t'] in KM and v and v[0] is not None:
                    e=T[(str(r['a']),KM[r['t']])].setdefault(v[0],[None,None]);px=r.get('px')
                    if v[1] is not None:e[0]=v[1]
                    if v[2] is not None:e[1]=v[2]
                if y=='2026-27' and 'Milestones - 1st Quarter' in r['t'] and r.get('px'): P.append((d['id'],d['date'],str(r['a']),r['t'].split()[0],v[0],r['px'][0],r['px'][1]))
        main={}
        for (a,k),z in T.items():
            two=[x for x,e in z.items() if e[0] and e[1]]
            if two: main[(a,k)]=min(two,key=lambda x:abs(z[x][0])+abs(z[x][1]))
            elif z: 
                xs=sorted(x for x in z if x%1);main[(a,k)]=xs[len(xs)//2] if xs else None
        for a,x in (d.get('box') or {}).items():
            s=x.get('s') or {}
            if x.get('dnp') or not s.get('MIN') or s['MIN'] in('0','--'): continue
            for k in KM.values(): BX.append((y,d['id'],d['date'],a,k,x.get('pos'),x['tm']==hm,cl[0] if x['tm']==hm else (-cl[0] if cl[0] is not None else None),cl[1],float(s['MIN']),float(s[c[k]]),main.get((a,k)),bool(x.get('st') or x.get('starter'))))
X=pd.DataFrame(BX,columns='y g date a k pos home sp tot min full line st'.split()).merge(Q,on=['g','a','k'],how='left').fillna({'q1':0});X=X[X.g.isin(set(Q.g))].sort_values('date').reset_index(drop=True);print(len(X),X.groupby('y').line.count().to_dict(),X.st.mean())
g=X.groupby(['a','k'],sort=False)
for n,cc,h in(('aq','q1',8),('af','full',8),('am','min',5),('aq20','q1',25)): X[n]=g[cc].transform(lambda s:s.shift().ewm(halflife=h,min_periods=3).mean())
for t in(1,2,3,4,5,6,8,10): X[f'h{t}']=g.q1.transform(lambda s:(s.shift()>=t).astype(float).where(s.shift().notna()).ewm(halflife=15,min_periods=5).mean())
F=['need','line','aq','aq20','af','am','sp','tot','home','hit','lr'];OUT=[]
P=pd.DataFrame(P,columns='g date a k line op pr'.split()).drop_duplicates(['g','a','k','line']);P['need']=np.ceil(P.line);P=P.merge(X.drop(columns=['date','line']).assign(fl=X.line),on=['g','a','k']);print('priced',len(P),P.g.nunique())
def fe(Z,need,fl):
    r=pd.DataFrame(dict(need=need,line=fl,aq=Z.aq,aq20=Z.aq20,af=Z.af,am=Z.am,sp=Z.sp.astype(float),tot=Z.tot.astype(float),home=Z.home.astype(float)));T=np.array([1,2,3,4,5,6,8,10]);j=np.abs(T[None,:]-np.asarray(need)[:,None]).argmin(1);r['hit']=Z[[f'h{t}' for t in T]].values[np.arange(len(Z)),j];r['lr']=np.log((np.asarray(need)+.5)/(np.where(np.isnan(r.line),r.af,r.line)*.26+.5));return r[F]
MONTHS=['2026-10-01','2026-11-10','2026-11-25','2026-12-10','2027-02-01']
for k in KM.values():
    for a,b in zip(MONTHS,MONTHS[1:]):
        te=P[(P.k==k)&(P.date>=a)&(P.date<b)]
        if not len(te): continue
        tr=X[(X.k==k)&(X.date<a)&X.aq.notna()&(X.am>14)];S=[];Y=[]
        for t in range(1,13 if k=='Points' else 6): S.append(fe(tr,np.full(len(tr),t),tr.line));Y.append(tr.q1.values>=t)
        S=pd.concat(S);Y=np.concatenate(Y);m=H(max_iter=300,learning_rate=.05,max_leaf_nodes=20,min_samples_leaf=300,l2_regularization=5,monotonic_cst=[-1,1,0,0,0,0,0,0,0,0,-1]).fit(S,Y);OUT.append(te.assign(p=m.predict_proba(fe(te,te.need,te.fl))[:,1]))
O=pd.concat(OUT);O['w']=O.q1>=O.need;O.to_pickle('nbaO.pkl')
for q in('op','pr'):
    z=O[O[q].notna()&(O[q].abs()>=100)].copy();z['b']=1/dec(z[q])/1.21;z['u']=np.where(z.w,dec(z[q])-1,-1);l=lambda p:np.log(p/(1-p));z['mix']=1/(1+np.exp(-(l(z.p.clip(.02,.98))+l(z.b.clip(.02,.98)))/2))
    LL=lambda p:-np.mean(np.where(z.w,np.log(p.clip(.02)),np.log((1-p).clip(.02))));print(q,len(z),'hit',z.w.mean().round(3),'we said',z.p.mean().round(3),'price said',z.b.mean().round(3),'log loss ours',LL(z.p).round(4),'price',LL(z.b).round(4),'mix',LL(z.mix).round(4))
    for t in(0,.05,.1,.2):
        v=z[z.p*dec(z[q])-1>t];hv=np.array_split(v.sort_values('date').u.values,2) if len(v)>10 else [];print(f'   our edge >{t:.0%}: {len(v)} {v.u.mean():+.1%}',{a:f'{len(x)} {x.u.mean():+.0%}' for a,x in v.groupby('k')},'halves',[f'{x.mean():+.0%}' for x in hv])
