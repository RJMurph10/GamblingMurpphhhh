import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); D=D[D.mh.notna()&(D.em>=15)&(D['min']>=1)]; FP=pd.read_pickle('FP.pkl'); FP['gid']=FP.gid.astype(str); F=pd.read_pickle('F18.pkl'); F=F[F.s>=2021]
D=D.merge(FP,on=['gid','aid'],how='left').merge(F[['gid','h','a','type','t','hmi','ami','hrest','arest','hg4','ag4','htz','atz','hrun','arun','hbord','abord','htall','atall','cs','ct','hage','aage','hcont','acont','broadcast_market','meet','hout','aout']],on='gid'); H=D.tm==D.h; pk=lambda x:np.where(H,D['h'+x],D['a'+x])
for x in('mi','rest','g4','tz','bord','tall','cont','out'): D['t_'+x]=pk(x); D['o_'+x]=np.where(H,D['a'+x],D['h'+x])
D['spr_t']=np.where(H,-D.cs,D.cs); D['mon']=D.t.dt.month; D['opp']=np.where(H,D.a,D.h); C=D.pos.eq('C') if 'pos' in D else D.athlete_position_abbreviation.eq('C'); big=D.ht>=76; g=D.ht<=70; ex=D.opp.isin(['GS'])&(D.sea==2025)|D.opp.isin(['TOR','POR'])&(D.sea==2026); intl=D.ctry.notna()&(D.ctry!='USA')
S={'long travel 1500+':D.t_mi>=1500,'2+ zones east':D.t_tz>=2,'2+ zones west':D.t_tz<=-2,'back-to-back':D.t_rest<=1.4,'3 in 4 days':D.t_g4>=3,'opp on b2b':D.o_rest<=1.4,'4+ days rest':D.t_rest>=4,'crossed border':D.t_bord==1,'at Toronto':(D.h=='TOR')&~H,
'age 32+':D.age>=32,'age 34+':D.age>=34,'age 32+ on b2b/3in4':(D.age>=32)&((D.t_rest<=1.4)|(D.t_g4>=3)),'age 32+ rested 4+':(D.age>=32)&(D.t_rest>=4),'age 32+ long travel':(D.age>=32)&(D.t_mi>=1500),'age <=23':D.age<=23.5,'age <=23 b2b':(D.age<=23.5)&((D.t_rest<=1.4)|(D.t_g4>=3)),
'2+ college teammates on team':D.colm>=2,'3 on team':D.colm>=3,'college teammate on other side':D.colo>=1,'2+ on other side':D.colo>=2,'vs former team':D.formr==1,'birthday week':D.bday<=2,
'center (6-4+)':big,'star big (6-4+, 14+ pts)':big&(D['q_Points']>=14),'6-4+ vs opp big 6-7+':big&(D.opptall>=79),'6-4+ vs small team (<=6-3)':big&(D.opptall<=75),'star big vs small team':big&(D['q_Points']>=13)&(D.opptall<=76),'star big vs giant 6-7+':big&(D['q_Points']>=13)&(D.opptall>=79),'guard 5-10- vs giant':g&(D.opptall>=79),'wing 6-0 to 6-3 vs small':D.ht.between(72,75)&(D.opptall<=75),
'international':intl,'intl in May':intl&(D.mon==5),'opp expansion':ex,'new roster':(D.t_cont<=6),'fav 10+':D.spr_t>=10,'dog 10+':D.spr_t<=-10,'national TV':D.broadcast_market=='national','playoffs':D.type==3,'3rd+ meeting':D.meet>=2,'teammates out 40+ min':D.t_out>=40,'opp out 40+ min':D.o_out>=40}
R=[]
for st in('Points','Rebounds','Assists','3-pointers'):
    e=D['a_'+st]-D['q_'+st]; b=e.groupby(D.sea).transform('mean'); e=e-b
    for l,k in S.items():
        k=k.fillna(False)
        if k.sum()<150: continue
        x=e[k]; a=x.groupby(D.gid[k]).agg(['sum','size']); m=x.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x); y=[x[D.sea[k]==s].mean() for s in range(2022,2027) if (D.sea[k]==s).sum()>=40]; R.append((st,l,len(x),round(m,2),round(m/D['q_'+st][k].mean()*100,1),round(m/se,1),sum(np.sign(v)==np.sign(m) for v in y),len(y)))
em=D['min']-D.mh; 
for l,k in S.items():
    k=k.fillna(False)
    if k.sum()>=150: x=em[k]; R.append(('Minutes',l,len(x),round(x.mean()-em.mean(),2),round((x.mean()-em.mean())/D.mh[k].mean()*100,1),round((x.mean()-em.mean())/(x.std()/len(x)**.5),1),0,0))
R=pd.DataFrame(R,columns='stat spot n diff pct t same seas'.split()); print(len(R),'checks'); print(R[(R.t.abs()>=2.2)&(R.seas.eq(0)|(R.same>=R.seas-1))].sort_values(['stat','t'],ascending=[True,False]).to_string(index=False))
# do lines miss them? clean seasons only
Z=pd.read_pickle('Z.pkl'); Z=Z[(Z.s!=2025)&(Z.beu+Z.beo).between(1.01,1.14)]; K=D[['gid','aid','k']].copy(); 
for l,k in S.items(): K[l]=k.fillna(False).values
Z=Z.merge(K,on=['gid','k'],how='inner'); Q=[]
for mk in Z.mkt.unique():
    for l in S:
        for sd in('over','under'):
            q=Z[(Z.mkt==mk)&Z[l]]
            if len(q)<80: continue
            p=q['p_'+sd]; a=p.groupby(q.gid).agg(['sum','size']); m=p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(q); Q.append((mk,sd,l,len(q),round(q['w_'+sd].mean()*100,1),round(m*100,1),round(m/se,1),*(round(q[q.s==s]['p_'+sd].mean()*100) if (q.s==s).sum()>9 else None for s in(2024,2026))))
Q=pd.DataFrame(Q,columns='mkt side spot n hit roi t y24 y26'.split()); print(len(Q),'line checks, positive',(Q.roi>0).sum(),'t>2',(Q.t>2).sum()); print(Q.sort_values('t',ascending=False).head(16).to_string(index=False))
u=Z[Z.e>.02]; print('\nmodel unders 2%+ inside each spot'); W=[]
for l in S:
    q=u[u[l]]
    if len(q)>=60: W.append((l,len(q),round(q.w_under.mean()*100,1),round(q.p_under.mean()*100,1)))
print(pd.DataFrame(W,columns='spot n hit roi'.split()).sort_values('roi').to_string(index=False)); K.to_pickle('K.pkl')
