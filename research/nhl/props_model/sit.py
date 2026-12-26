from mod import *; import itertools
R['mk']=0; b2=b[b.o.between(-200,180)|b.u.between(-200,180)]; K=['tm','day','k']; day=pd.to_datetime(b2.date,utc=True); b2=b2.assign(hr=(day-pd.Timedelta(hours=5)).dt.hour,home_=b2.tm==b2.home.replace(E2N))
W={'ANA','LAK','SJS','SEA','VAN','VGK','CGY','EDM'}; Ea={'BOS','BUF','CAR','CBJ','DET','FLA','MTL','NJD','NYI','NYR','OTT','PHI','PIT','TBL','TOR','WSH'}
sk=b2[b2.mkt.isin(['Shots on goal','Points','Assists','Blocked shots'])].merge(R.drop(columns=['spr','tot','wp','s','g','day','dt'],errors='ignore').assign(day=R.day),on=K); go_=b2[b2.mkt=='Saves'].merge(Q.drop(columns=['spr','tot','wp','s','g','dt'],errors='ignore'),on=K)
def F(q):
    q=q.copy(); f={}
    f['b2b']=q.rest==1; f['opp_b2b']=q.orest==1; f['rested4']=q.rest.between(4,8); f['home']=q['home_'] ; f['road']=~q['home_']; f['matinee']=q.hr<=15; f['west_early']=q.tm.isin(W)&~q['home_']&q.op.isin(Ea)&(q.hr<=18); f['bigfav']=q.wp>=.62; f['bigdog']=q.wp<=.38; f['tot_hi']=q.tot>=6.5; f['tot_lo']=q.tot<=5.5; m=pd.to_datetime(q.day).dt.month; f['oct']=m==10; f['spring']=m.isin([3,4]); f['playoffs']=m.isin([5,6])
    if 'gap' in q:
        f.update(first_back=q.gap.between(3,40),missed1_2=q.gap.between(1,2),shots5_last=q.sh1>=5,shots3=q.minsh3>=4,noshots=q.sh1==0,pts3_last=q.pt1>=3,cold5=q.pt5==0,hot5=q.pt5>=7,toi_up=q.l1>=q.em+3,toi_dn=q.l1<=q.em-3,opp_many=q.oa_sog>=1.07,opp_few=q.oa_sog<=.93,star_out=q.mp>=.8,team_shots=q.tf_sog>=1.07,opp_shoots=q.of_sog>=1.07,opp_quiet=q.of_sog<=.93,backup=q.obk==True,new_team=(q.tg<=5),former=q.former==True,defense=q.pos=='D',three_in4=q.n3>=2)
    else: f.update(busy_last=q.s1>=38,quiet_last=q.s1<=17,pulled=q.toi1<45,backup_g=q.backup==1,opp_shoots=q.of>=1.07,opp_quiet=q.of<=.93,leaky=q.ta>=1.07,tight=q.ta<=.93,rust=q.prest>=7,opp_star_out=q.oms>=3)
    return q,{k:np.asarray(v,bool) for k,v in f.items()}
def side(q,s):
    p=np.where(q.act==q.line,0,np.where((q.act<q.line) if s=='under' else (q.act>q.line),pay((q.u if s=='under' else q.o).to_numpy(float)),-1)); pr=(q.u if s=='under' else q.o); return p,pr.between(-200,180).to_numpy()
def show(l,q,s,m):
    p,ok=side(q,s); k=m&ok
    if k.sum()<60: print(f'  {l:44s} n{k.sum()}'); return
    x=pd.DataFrame(dict(p=p[k],s=q.s.to_numpy()[k])); print(f"  {l:44s} n{len(x):5d} {x.p.mean()*100:+.1f}% t{x.p.mean()/x.p.std()*len(x)**.5:+.1f} |",' '.join(f'{a[2:]}:{v.mean()*100:+.0f}%({len(v)})' for a,v in x.groupby('s').p))
H=[('Shots on goal','b2b','under'),('Shots on goal','first_back','under'),('Shots on goal','shots5_last','under'),('Shots on goal','shots3','under'),('Shots on goal','noshots','over'),('Shots on goal','toi_up','over'),('Shots on goal','toi_dn','under'),('Shots on goal','opp_many','over'),('Shots on goal','opp_few','under'),('Shots on goal','star_out','over'),('Shots on goal','new_team','under'),('Shots on goal','former','over'),('Shots on goal','west_early','under'),('Shots on goal','matinee','under'),('Shots on goal','bigdog','under'),('Shots on goal','opp_b2b','over'),('Points','pts3_last','under'),('Points','cold5','over'),('Points','hot5','under'),('Points','star_out','under'),('Points','backup','over'),('Points','opp_b2b','over'),('Points','b2b','under'),('Points','first_back','under'),('Points','bigdog','under'),('Assists','star_out','under'),('Assists','hot5','under'),('Blocked shots','opp_quiet','under'),('Blocked shots','opp_shoots','over'),('Blocked shots','bigfav','under'),('Blocked shots','bigdog','over'),('Saves','busy_last','under'),('Saves','quiet_last','over'),('Saves','pulled','under'),('Saves','backup_g','over'),('Saves','opp_shoots','over'),('Saves','opp_quiet','under'),('Saves','leaky','over'),('Saves','tight','under'),('Saves','b2b','over'),('Saves','bigfav','under'),('Saves','rust','under')]
C={}
for mk in('Shots on goal','Points','Assists','Blocked shots','Saves'): C[mk]=F((go_ if mk=='Saves' else sk[sk.mkt==mk]).reset_index(drop=True))
print('A) SITUATIONS, side first'); 
for mk,f,s in H: q,m=C[mk]; show(f'{mk} {f} {s}',q,s,m[f])
rs=[]
for mk,(q,M) in C.items():
    M=dict(M); med=q.line.median(); M['line_hi']=(q.line>med).to_numpy(); M['line_lo']=(q.line<=med).to_numpy(); yr=q.s.to_numpy()
    for s in('under','over'):
        p,ok=side(q,s); pr=(q.u if s=='under' else q.o); N_={**M,'plus':(pr>=100).to_numpy(),'minus':(pr<100).to_numpy()}
        for a,c in list(itertools.combinations(N_,2))+[(a,a) for a in N_]:
            k=N_[a]&N_[c]&ok; k1=k&(yr!='2026-27'); k2=k&(yr=='2026-27')
            if k1.sum()<100 or k2.sum()<50: continue
            rs.append((mk,s,a,c if c!=a else '',k1.sum(),p[k1].mean(),p[k1].mean()/p[k1].std()*k1.sum()**.5,k2.sum(),p[k2].mean()))
Z=pd.DataFrame(rs,columns='mkt side f1 f2 n1 r1 t1 n2 r2'.split()); print('B) SCAN',len(Z),'rules, all avg this season',round(np.average(Z.r2,weights=Z.n2)*100,1))
for t in(1.5,2,2.5): z=Z[Z.t1>t]; print(f't>{t}: {len(z)} rules, this season {np.average(z.r2,weights=z.n2)*100:+.1f}%, positive {(z.r2>0).mean()*100:.0f}%') if len(z) else print(t,0)
print(Z[(Z.t1>1.7)&(Z.r2>.03)].sort_values('t1',ascending=False).head(15).round(3).to_string())
