import pickle,numpy as np,pandas as pd,sys
from collections import defaultdict
A=pickle.load(open('box.pkl','rb')); A=[g for g in A if g.get('gametype')!='playoff']
T=defaultdict(lambda:np.zeros(6)); seen={}; LG=np.zeros(6); st=defaultdict(list); car=defaultdict(int); last={}; R=[]
for g in A:
    d=pd.Timestamp(g['date']); y=g['s']; tm=(g['visteam'],g['hometeam']); fin=[]
    pen={}
    for t in tm:
        if seen.get(t)!=y:
            if t in seen: T[t]=T[t]*.5
            seen[t]=y
        v=T[t]
        if LG[0]>3000 and v[0]>0:
            L=LG/LG[0]; r=(v+300*L)/(v[0]+300); w=(.89*(r[1]-r[3])+2.1*r[3]+.7*r[2])/(.89*(L[1]-L[3])+2.1*L[3]+.7*L[2]); fip=(13*r[3]+3*r[2]-2*r[4])-(13*L[3]+3*L[2]-2*L[4]); pen[t]=(w,fip,r[5]/L[5])
    dan={t:t in last and (d-last[t][0]).days==1 and last[t][1]=='night' and g['daynight']=='day' for t in tm}
    for sd in(0,1):
        p=g['st'].get(sd); 
        if p is None: continue
        o,h,er,bb,k,hr,pc,bf=g['P'][p][1:]; q=[z for z in st[p] if z[0]==y]; z=q[-5:]; so=sum(x[1] for x in z); a10=st[p][-10:]
        R.append((g['id'],y,d,g['daynight']=='night',tm[sd],tm[1-sd],sd,p,car[p],len(q),sum(x[6] for x in z)/max(so,1) if z else np.nan,np.mean([x[2] for x in a10]) if a10 else np.nan,np.mean([x[3] for x in a10]) if a10 else np.nan,np.mean([x[1] for x in a10]) if a10 else np.nan,*pen.get(tm[sd],(np.nan,)*3),dan[tm[sd]],dan[tm[1-sd]],o,h,er,bb,k,pc,bf))
        fin.append((p,(y,o,h,er,bb,k,pc)))
    for p,x in fin: st[p].append(x); car[p]+=1
    for p,v in g['P'].items():
        if p in g['st'].values(): continue
        z=np.array([v[8],v[2],v[4],v[6],v[5],v[3]],float); T[tm[v[0]]]+=z; LG+=z
    for t in tm: T[t]*=.98; last[t]=(d,g['daynight'])
F=pd.DataFrame(R,columns='game_id s date night tm opp home pid cst ns ppo ah aer ao bw bf bera dan odan o h er bb k pc tbf'.split())
fit=F[(F.s>=2012)&(F.s<2026)]
for c in('bw','bf','bera'): F['z'+c]=(F[c]-fit[c].mean())/fit[c].std()
F['pen']=F[['zbw','zbf','zbera']].mean(axis=1); F.to_pickle('F.pkl'); print(len(F), F[['ppo','pen','ah']].describe().round(2).to_string()); print({c:(round(fit[c].mean(),4),round(fit[c].std(),4)) for c in('bw','bf','bera')},'median pen',F.pen[F.s.between(2012,2025)].median())
