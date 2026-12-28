import json,glob,pandas as pd,numpy as np,re
pay=lambda p:np.where(p<0,100/-p,p/100)
R=[]
for f in sorted(glob.glob('/tmp/cf26/*.json')):
    d=json.load(open(f)); d=d if isinstance(d,list) else [d]
    for g in d:
        for p in g.get('props',[]):
            if len(p)>6 and p[6] is not None and p[4] is not None and p[5] is not None: R.append((g['id'],g['date'][:10],p[0],p[1],p[2],p[3],p[4],p[5],p[6]))
D=pd.DataFrame(R,columns='gid d pl tm mkt line o u act'.split()); D=D[(D.u.between(-250,250))&(D.o.between(-250,250))]
D['pu']=np.where(D.act<D.line,pay(D.u.values),np.where(D.act>D.line,-1.,0)); D['po']=np.where(D.act>D.line,pay(D.o.values),np.where(D.act<D.line,-1.,0))
f=lambda x:f'{(x>0).sum()}-{(x<0).sum()} {x.sum():+.1f}u {100*x.mean():+.1f}%'
print('all',len(D),D.d.min(),D.d.max(),'under',f(D.pu),'over',f(D.po))
for k,g in D.groupby('mkt'): print(f'{k:14} {len(g)} under {f(g.pu)} over {f(g.po)} mae {(g.act-g.line).abs().mean()/g.line.mean():.2f} zero {100*(g.act==0).mean():.0f}%')
D['m']=D.d.str[:7]; print(D.groupby('m').pu.agg(['size','mean','sum']).round(3))
j=json.load(open('/tmp/cfpu.json')); P=pd.DataFrame(j['picks'],columns='when gid game pl tm mkt line u avg act res'.split()[:len(j['picks'][0])]); print(len(P)); P['p']=np.where(P.res=='win',pay(P.u.values),np.where(P.res=='loss',-1.,0)); P['m']=P.when.str[:7]; Q=['Pass att','Completions','Pass yds','Pass TDs']; P['qb']=P.mkt.isin(Q)
for k,g in [*P.groupby('qb'),*P.groupby('m'),*P.groupby('mkt')]: print('rule',k,f(g.p))
print('zeros in rule',(P.act==0).mean().round(3),'without zeros',f(P[P.act>0].p)); 
K=set(zip(P.gid.astype(str),P.pl,P.mkt)); D['r']=[(str(a),b,c) in K for a,b,c in zip(D.gid,D.pl,D.mkt)]; M=['Pass att','Completions','Pass yds','Pass TDs','Receptions','Rec yds']; q=D[D.mkt.isin(M)]; print('same markets: rule',f(q[q.r].pu),'| every other under',f(q[~q.r].pu))
g=P.groupby('gid').p.agg(['sum','size']); print('one-game luck: t',round(P.p.mean()/(np.sqrt(((g['sum']-P.p.mean()*g['size'])**2).sum())/len(P)),2),'games',len(g)); g2=P[P.act>0].groupby(['gid','pl']).p.first(); print('one bet a player',f(P.groupby(['gid','pl']).p.first()))
L=[x for x in j['posted'] if x.get('result')]; print('live rows',len(L),L[0] if L else '')
print('------ zeros')
G=json.load(open('/tmp/cflog.json'))['games']; nn=lambda s:re.sub('[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?','',s.lower())); 
Z=P[P.act==0]; c={'in box':0,'targeted':0,'no sign':0,'no log':0}; keep=[]
def sign(r):
    g=G.get(str(r.gid))
    if not g: return 'no log'
    if any(nn(p[0])==nn(r.pl) for p in g['p']): return 'in box'
    s=nn(r.pl); 
    if any(nn(t)==s or (nn(t)[:1]==s[:1] and nn(t)[-5:]==s[-5:]) for t in g.get('t',[])): return 'targeted'
    return 'no sign'
Z=Z.assign(s=[sign(r) for r in Z.itertuples()]); print(Z.groupby('s').p.agg(['size','sum'])); print(Z.groupby('mkt').s.value_counts()); print(Z[Z.s=='no sign'].head(6)[['when','game','pl','mkt','line','avg']])
W=P.drop(Z.index[Z.s=='no sign']); print('voiding zeros with no sign of playing:',f(W.p)); 
for k,g in W.groupby('qb'): print('  qb' if k else '  rec',f(g.p))
A2=D[D.mkt.isin(M)&~D.r]; print('others voiding zeros entirely',f(A2[A2.act>0].pu),'zero share',(A2.act==0).mean())
print('others: zeros counted',f(A2.pu))
