import pandas as pd,numpy as np
from collections import defaultdict
Z=6; Y=range(2023,2028)
c=pd.concat([pd.read_parquet(f'ch{y}.parquet') for y in Y])
p=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_id','opponent_team_id','team_abbreviation','home_away','minutes','rebounds','athlete_position_abbreviation']) for y in Y])
p=p[p.season_type.isin([2,3])]
for k in('minutes','rebounds'): p[k]=pd.to_numeric(p[k],errors='coerce')
p=p[p.minutes>0].merge(c,on=['game_id','athlete_id'],how='inner').sort_values(['game_date','game_id'])
DC=[f'dc{i}' for i in range(Z)];OC=[f'oc{i}' for i in range(Z)];DR=[f'dr{i}' for i in range(Z)];OR=[f'or{i}' for i in range(Z)]
lr_d=np.array([.116,.13,.145,.137,.133,.167]); lr_o=np.array([.059,.048,.035,.043,.039,.02])
pos0={'C':1.55,'PF':1.25,'F':1.2,'SF':.95,'G':.75,'SG':.8,'PG':.75}
T=defaultdict(lambda:dict(o=np.zeros(Z),d=np.zeros(Z),m=0.,drb=0.,drbx=0.)) # per-48 misses: own offense, forced on defense
Pl={}; last={}; rows=[]; L=np.array([8.9,10.1,3.2,6.5,15.6,2.3]) # league misses per 48
Lw=200.
g=p.groupby('game_id',sort=False)
for gid,x in g:
    tms=x.team_id.unique()
    if len(tms)!=2: continue
    sea=x.season.iloc[0]; A=x[DC+OC+DR+OR].to_numpy(float); ids=x.athlete_id.to_numpy(); tid=x.team_id.to_numpy(); mn=x.minutes.to_numpy(float); reb=x.rebounds.to_numpy(float); po=x.athlete_position_abbreviation.to_numpy()
    def prof(t,k):
        q=T[t]; return (q[k]+L*12)/(q['m']+12)     # shrunk by 12 games
    ex={}
    for t in tms:
        o=[u for u in tms if u!=t][0]
        opp_miss=prof(o,'o')*prof(t,'d')/L; own_miss=prof(t,'o')*prof(o,'d')/L
        orbf=(T[o]['drb']+300)/(T[o]['drbx']+300)   # opponent's hold on its own glass
        ex[t]=(opp_miss,own_miss,1/max(orbf,.5)**0)
    for i,a in enumerate(ids):
        s=Pl.get(a); t=tid[i]
        if s and s['n']>=5:
            om,wm,_=ex[t]; m=s['mw']/s['mn']; ms=max(.5,(s['mv']/s['mn']-m*m))**.5
            pf=pos0.get(po[i],1.)
            # overall grab rate, then zone tilt shrunk toward it
            kd=60; bd=(s['dr'].sum()+kd*pf*.128)/((s['dc']*lr_d).sum()/.128+kd); ko=60; bo=(s['or'].sum()+ko*pf*.046)/((s['oc']*lr_o).sum()/.046+ko)
            zd=(s['dr']+120*bd*lr_d/.128*1)/(s['dc']+120); zo=(s['or']+200*bo*lr_o/.046)/(s['oc']+200)
            f=m/48
            full=f*((om*zd).sum()+(wm*zo).sum())
            noz=f*((om*bd*lr_d/.128).sum()+(wm*bo*lr_o/.046).sum())      # matchup volume, no player shot-type tilt
            nomatch=f*((L*zd).sum()+(L*zo).sum())
            simple=m*s['rm']/s['mm']
            rows.append((gid,sea,a,x.athlete_display_name.iloc[i],x.team_abbreviation.iloc[i],mn[i],reb[i],m,ms,full,noz,nomatch,simple,s['ra']/s['mn'],om[3]+om[4],s['n'],po[i]))
    for i,a in enumerate(ids):
        s=Pl.setdefault(a,dict(n=0,mw=0.,mn=0.,mv=0.,ra=0.,rm=0.,mm=0.,dc=np.zeros(Z),oc=np.zeros(Z),dr=np.zeros(Z),**{'or':np.zeros(Z)},sea=sea))
        if s['sea']!=sea:
            for k in('mw','mn','mv','ra'): s[k]*=.5
            s['sea']=sea
        s['n']+=1
        for k in('mw','mn','mv','ra'): s[k]*=.88
        s['mw']+=mn[i]; s['mv']+=mn[i]**2; s['mn']+=1; s['ra']+=reb[i]
        for k in('rm','mm'): s[k]*=.98
        s['rm']+=reb[i]; s['mm']+=mn[i]
        for k,j in(('dc',0),('oc',1),('dr',2),('or',3)): s[k]=s[k]*.985+A[i,j*Z:(j+1)*Z]
    for t in tms:
        k=tid==t; tm=mn[k].sum()/5/48
        if tm<=0: continue
        d=A[k,:Z].sum(0)/5/tm; o=A[k,Z:2*Z].sum(0)/5/tm; q=T[t]; w=.96
        q['m']=q['m']*w+1; q['d']=q['d']*w+d; q['o']=q['o']*w+o
        L=L*(1-1/Lw)+o/Lw
M=pd.DataFrame(rows,columns='gid sea aid pl tm min reb em ms full noz nomatch simple avg o3 n pos'.split()); M['gid']=M.gid.astype(str); M.to_pickle('M.pkl')
q=M[(M.em>=15)&(M.sea>=2024)]
print(len(q),'MAE',{k:round((q[k]-q.reb).abs().mean(),3) for k in('full','noz','nomatch','simple','avg')},'bias',{k:round((q[k]-q.reb).mean(),3) for k in('full','noz','nomatch','simple','avg')},'RMSE',{k:round(((q[k]-q.reb)**2).mean()**.5,4) for k in('full','noz','nomatch','simple','avg')})
q=q[q['min']>=10]; 
for k in('full','noz','nomatch','simple'): print('minutes known: RMSE',k,round(((q[k]/q.em*q['min']-q.reb)**2).mean()**.5,4))
