# assists: ball control share x teammates' makes x defense, with passer-to-shooter links and arena scorer lean
s0=open('all.py').read(); exec(s0[:s0.index("C={'Points'")])
COL=['points','field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted','assists','turnovers']
P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','team_id','opponent_team_id','minutes','starter','home_away']+COL) for y in range(2023,2028)]); P=P[P.season_type.isin([2,3])]
for c in['minutes']+COL: P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0)
P=P[P.minutes>0].sort_values(['game_date','game_id']); P['gid']=P.game_id.astype(str); P['dt']=pd.to_datetime(P.game_date); P['aid_']=pd.to_numeric(P.athlete_id).astype(int)
A=pd.concat([pd.read_parquet(f'pb{y}.parquet',columns=['game_id','assist_player_id','shooter_player_id','athlete_id_1','athlete_id_2','shot_distance','points_attempted','is_made_shot','text']) for y in range(2023,2028)]); A=A[A.text.fillna('').str.contains(r' assists\)')]
A['sh']=pd.to_numeric(A.shooter_player_id,errors='coerce').fillna(pd.to_numeric(A.athlete_id_1,errors='coerce')); A['pa']=pd.to_numeric(A.assist_player_id,errors='coerce').fillna(pd.to_numeric(A.athlete_id_2,errors='coerce')); A=A[A.sh.notna()&A.pa.notna()]
A['three']=A.text.str.contains('three point').astype(int); A['rim']=((pd.to_numeric(A.shot_distance,errors='coerce').fillna(9)<=4)&(A.three==0)).astype(int); A['gid']=A.game_id.astype(str)
E_=defaultdict(list)
for g,p,h,t,r in zip(A.gid,A.pa.astype(int),A.sh.astype(int),A.three,A.rim): E_[g].append((p,h,t,r))
print('assists linked',len(A),'games',len(E_))
S={}; O=defaultdict(lambda:[np.zeros(6),0.]); TM=defaultdict(lambda:[np.zeros(6),0.]); AR=defaultdict(lambda:[0.,0.]); L=[np.zeros(6),0.]; LK=defaultdict(dict); FGq={}; R=[]; last={}
# team vector: FGM FGA AST 3PM astOn3 TOV
for (dt,g),x in P.groupby(['dt','gid'],sort=False):
    ids=x.aid_.to_numpy(); mn=x.minutes.to_numpy(float); tm=x.team_id.to_numpy(); op=x.opponent_team_id.to_numpy(); B=x[COL].to_numpy(float); home=(x.home_away=='home').to_numpy(); ht=tm[home][0] if home.any() else tm[0]; st=x.starter.to_numpy(); ev=E_.get(g,[])
    lg_=L[0]/L[1] if L[1]>20 else np.array([42,88,26,12.6,10.5,13.5]); ar=AR[ht]; arf=ar[0]/(ar[1]+400)   # assists above expected per make in this arena
    now=set(ids); tv={}
    for t in np.unique(tm):
        k=tm==t; q3=0;  # expected make rate of today's teammates, minutes weighted
        w=[(FGq.get(a,(0,0,1e-9))) for a in ids[k]]; fga=sum(v[1]/v[2]*S[a]['mbar'] if a in S else 0 for a,v in zip(ids[k],w)); fgm=sum((v[0]+lg_[0]/lg_[1]*150)/(v[1]+150)*(v[1]/v[2]*S[a]['mbar'] if a in S else 0) for a,v in zip(ids[k],w))
        prev=last.get(t,{}); back=sum(S[a]['ar']/S[a]['arm']*S[a]['mbar'] for a in ids[k] if a in S and a not in prev and S[a]['n']>=5 and S[a]['t']==t and S[a]['mbar']>=15)
        tv[t]=(fga,fgm/max(fga,1e-6),back)
    for i,a in enumerate(ids):
        q=S.get(a)
        if q and q['n']>=5:
            o=O[op[i]]; of=(o[0]+lg_*10)/(o[1]+10)/lg_; T=TM[tm[i]]; tf=(T[0]+lg_*4)/(T[1]+4)/lg_
            lk=LK[a]; tot=sum(lk.values()); gone=sum(v for h,v in lk.items() if h not in now)/tot if tot>5 else 0.; top=max(lk.values())/tot if tot>5 else 0.
            topout=0.
            if tot>5:
                h=max(lk,key=lk.get); topout=float(h not in now)
            ap=(q['ar']+0*1)/(q['tr']+1e-6); fga,fgp,back=tv[tm[i]]
            R.append((g,a,q['al']/q['ml'],q['ar']/q['arm'],q['asl'],ap,q['a3']/max(q['aa'],1),q['arim']/max(q['aa'],1),q['tov']/q['ml'],q['us']/q['ml'],q['tl'],np.mean(q['h'][-3:]),np.std(q['h'][-15:]),q['h'][-1],gone,top,topout,fga,fgp,back,of[0],of[2],of[2]/of[0],of[4],of[5],tf[0],tf[2],arf,float(ht==tm[i]),q['stp'],float(st[i])))
    for i,a in enumerate(ids):
        k=tm==tm[i]; tF=B[k,1].sum(); tA=B[k,2].sum(); f=mn[i]/48; mates=max((tF-B[i,1])*f,.1)
        exp=sum(((FGq[b][0]+lg_[0]/lg_[1]*150)/(FGq[b][1]+150) if b in FGq else lg_[0]/lg_[1])*B[j,2] for j,b in enumerate(ids) if k[j] and j!=i)*f
        q=S.setdefault(a,dict(n=0,al=0.,ml=1e-9,ar=0.,arm=1e-9,ms_=0.,al_m=0.,asl=.1,tr=1e-9,a3=0.,arim=0.,aa=0.,tov=0.,us=0.,tl=0.,h=[],mbar=mn[i],stp=0.,t=0)); q['n']+=1; ast=B[i,5]
        q['al']=q['al']*.985+ast; q['ml']=q['ml']*.985+mn[i]; q['ar']=q['ar']*.82+ast; q['arm']=q['arm']*.82+mn[i]; q['al_m']=q['al_m']*.985+mates; q['asl']=q['al']/q['al_m']; q['tr']=q['tr']*.82+mates; q['tov']=q['tov']*.985+B[i,6]; q['us']=q['us']*.985+B[i,2]; q['tl']=q['tl']*.8+(mates-exp)*q['asl']; q['h']=(q['h']+[ast])[-20:]; q['mbar']=q['mbar']*.88+mn[i]*.12; q['stp']=q['stp']*.8+.2*float(st[i]); q['t']=tm[i]
        q['aa']*=.985; q['a3']*=.985; q['arim']*=.985; d=LK[a]
        for h in list(d):
            d[h]*=.96
            if d[h]<.05: del d[h]
        v=FGq.get(a,(0.,0.,1e-9)); FGq[a]=(v[0]*.98+B[i,1],v[1]*.98+B[i,2],v[2]*.98+mn[i])
    for p,h,t3,rm in ev:
        if p in S: q=S[p]; q['aa']+=1; q['a3']+=t3; q['arim']+=rm; LK[p][h]=LK[p].get(h,0)+1
    tid=dict(zip(ids,tm)); 
    for t in np.unique(tm):
        k=tm==t; o3=sum(e[2] for e in ev if tid.get(e[0])==t); v=np.array([B[k,1].sum(),B[k,2].sum(),B[k,5].sum(),B[k,3].sum(),o3,B[k,6].sum()]); ot=op[k][0]
        T=TM[t]; base=(T[0][2]/T[0][0] if T[1]>5 else lg_[2]/lg_[0]); od=O[ot]; allow=(od[0][2]/od[0][0] if od[1]>5 else lg_[2]/lg_[0]); ex=(base+allow)/2*v[0]; AR[ht][0]=AR[ht][0]*.98+(v[2]-ex); AR[ht][1]=AR[ht][1]*.98+v[0]
        for z,dc in((O[ot],.96),(T,.96),(L,.998)): z[0]=z[0]*dc+v; z[1]=z[1]*dc+1
        last[t]=set(ids[k])
N='aL aR shL shR p3 prim tovm usm mluck h3 hsd hl gone top topout tfga tfgp back oFM oA oAr oA3 oTO tFM tA arena hm stp stt'.split()
Q=pd.DataFrame(R,columns=['gid','aid']+N); D=pd.read_pickle('DS.pkl'); D['aid']=pd.to_numeric(D.aid).astype(int); D=D.drop_duplicates(['gid','aid']).merge(Q,on=['gid','aid'],how='left'); print('arena lean spread',Q.arena.describe()[['std','min','max']].round(3).to_dict())
D['timp']=D.imp; D['xa']=D.shL*D.tfga*D.tfgp*D.mh/48; D['xa2']=D.aL*D.mh*D.oA; D['xa3']=D.aR*D.mh
F0=['mh','outm','outp','outa','posn','rest','spr','r_Assists','f_Assists','o_Assists']; BASE=F0+['aL','aR','xa2','xa3','h3','hsd','stp','stt','tot','imp']
F=BASE+[c for c in N if c not in BASE and c!='hl']+['xa','r_Points','r_Turnovers']; kw=dict(loss='poisson',max_depth=4,learning_rate=.05,max_iter=220,min_samples_leaf=300,l2_regularization=10)
def run(F,name):
    D[name]=np.nan
    for y in(2025,2026,2027):
        tr=D[(D.sea<y)&D.mh.notna()&(D.em>=12)&D.xa.notna()]; te=(D.sea==y)&D.xa.notna(); D.loc[te,name]=H(**kw).fit(tr[F],tr.a_Assists).predict(D[te][F])
        if y==2025:
            gk=tr.gid.map(lambda z:int(z)%4)
            for i in range(4): D.loc[tr.index[gk==i],name]=H(**kw).fit(tr[gk!=i][F],tr[gk!=i].a_Assists).predict(tr[gk==i][F])
def sc(n):
    q=D[(D.sea>=2025)&(D.em>=15)&D[n].notna()&D.q_Assists.notna()&D.n_Assists.notna()]; return round(((q[n]-q.a_Assists)**2).mean()**.5,4),{int(y):round(((g[n]-g.a_Assists)**2).mean()**.5,3) for y,g in q.groupby('sea')}
run(F,'n_Assists'); print('old',sc('q_Assists')); print('NEW',sc('n_Assists'))
G=dict(basic=set(F)-set(BASE),links=['gone','top','topout'],arena=['arena','hm'],shot_mix=['p3','prim'],defense=['oFM','oA','oAr','oA3','oTO','xa2','o_Assists'],team_shooting=['tfga','tfgp','xa','mluck','tFM','tA'],handler_back=['back'],team_total=['tot','imp','spr'])
for k,v in G.items(): run([f for f in F if f not in v],'tmp_'); print('without',k,sc('tmp_'))
D.drop(columns='tmp_').to_pickle('DA.pkl')
