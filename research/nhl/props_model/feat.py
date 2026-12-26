import sys; sys.path.insert(0,'/home/claude/hp'); import pandas as pd,numpy as np,unicodedata,re,warnings; warnings.filterwarnings('ignore'); from collections import defaultdict
D=pd.concat([pd.read_parquet(f'n{y}.parquet') for y in range(2022,2028)]); D['s']=D.season.astype(str).str[4:].astype(int); D['typ']=D.game_id.astype(str).str[4:6]; D=D[D.typ.isin(['02','03'])]; D['toi']=D.toi.fillna('0:00').map(lambda t:int(str(t).split(':')[0])+int(str(t).split(':')[1])/60 if ':' in str(t) else 0.); D=D[D.toi>0].copy(); D['position']=D.position.fillna('G'); D['dt']=pd.to_datetime(D.game_date)
for c in['goals','assists','shots_on_goal','hits','blocked_shots','power_play_goals','saves','shots_against','goals_against','shifts']: D[c]=pd.to_numeric(D[c],errors='coerce').fillna(0.)
D=D.sort_values(['dt','game_id']); STAT=['shots_on_goal','goals','assists','hits','blocked_shots','power_play_goals']
S={}; TF=defaultdict(lambda:[np.zeros(6),0.]); TA=defaultdict(lambda:[np.zeros(6),0.]); LG=[np.zeros(6),1e-9]; GP=defaultdict(list); GL={}; R=[];Q=[]; sta=defaultdict(list)
for (dt,g),x in D.groupby(['dt','game_id'],sort=False):
    sea=x.s.iloc[0]; ts=list(x.team_abbrev.unique())
    if len(ts)!=2: continue
    lg=LG[0]/LG[1] if LG[1]>50 else np.array([30,3.1,5.2,22,15,.6]); gol=x[x.position=='G'].sort_values('toi').groupby('team_abbrev').tail(1).set_index('team_abbrev')
    T={}
    for t in ts:
        h=GP[(t,sea)]; last=h[-1] if h else None; rest=(dt-last[0]).days if last else 9; n3=sum((dt-z[0]).days<=3 for z in h[-3:]); rot=defaultdict(list)
        for i,z in enumerate(h[-10:]):
            for p,m in z[1].items(): rot[p].append((i,m))
        L=len(h[-10:]); absn=[(p,v) for p,v in rot.items() if v[-1][0]<L-1 and v[-1][0]>=L-6 and len(v)>=.3*L]; miss_pts=sum((S[p]['v'][1]+S[p]['v'][2])/S[p]['m']*np.mean([a for _,a in v]) for p,v in absn if p in S); miss_sh=sum(S[p]['v'][0]/S[p]['m']*np.mean([a for _,a in v]) for p,v in absn if p in S)
        gs=sta[t][-20:]; T[t]=dict(rest=rest,n3=n3,mp=miss_pts,ms=miss_sh,top=max(set(gs),key=gs.count) if len(gs)>=8 else None,gp=len(h),lasth=last[2] if last else None)
    for t in ts:
        o=ts[1-ts.index(t)]; y=x[x.team_abbrev==t]; hm=y.home_away.iloc[0]=='home'; fr=lambda z:(z[0]+lg*8)/(z[1]+8)/lg; of,oa,tf,ta=fr(TF[o]),fr(TA[o]),fr(TF[t]),fr(TA[t]); og=gol.player_id.get(o); ogq=GL.get(og); osv=(ogq[0]+.902*600)/(ogq[1]+600) if ogq else .902; obk=T[o]['top'] is not None and og!=T[o]['top']
        for r in y.itertuples():
            if r.position=='G':
                if gol.player_id.get(t)!=r.player_id: continue
                q=GL.get(r.player_id); 
                if q and q[2]>=5: h=q[3]; Q.append((g,sea,dt,t,o,r.player_id,r.player_name,hm,q[2],(q[0]+.902*600)/(q[1]+600),np.mean([a[0] for a in h[-10:]]),np.mean([a[0] for a in h[-3:]]),h[-1][0],h[-1][1],np.mean([a[2] for a in h[-10:]]),(dt-q[4]).days,T[t]['rest'],T[o]['rest'],of[0],ta[0],of[1],tf[0],T[o]['ms'],T[t]['top'] is not None and T[t]['top']!=r.player_id,r.saves,r.shots_against,r.toi))
                continue
            q=S.get(r.player_id)
            if not q or q['n']<8: continue
            h=q['h']; v,m,rr,rm=q['v'],q['m'],q['r'],q['rm']; gap=0
            for z in reversed(GP[(t,sea)]):
                if r.player_id in z[1]: break
                gap+=1
            R.append((g,sea,dt,t,o,r.player_id,r.player_name,r.position,hm,q['n'],q['mw']/q['w'],h[-1][0],np.mean([a[0] for a in h[-3:]]),*(v/m*60),*(rr/rm*60),h[-1][1],np.mean([a[1] for a in h[-3:]]),h[-1][2],sum(a[2] for a in h[-5:]),np.std([a[1] for a in h[-15:]]),(dt-q['d']).days,gap,T[t]['rest'],T[o]['rest'],T[t]['n3'],T[t]['mp'],T[t]['ms'],*of,*oa,*tf,osv,obk,q['tg'] if q['t']==t else 0,o in q['tm'],min(h[-3:],key=lambda a:a[1])[1],T[t]['lasth'],r.toi,r.shots_on_goal,r.goals+r.assists,r.assists,r.goals,r.hits,r.blocked_shots))
    for t in ts:
        o=ts[1-ts.index(t)]; y=x[x.team_abbrev==t]; V=y[STAT].to_numpy(float); 
        for i,r in enumerate(y.itertuples()):
            if r.position=='G':
                if gol.player_id.get(t)==r.player_id: q=GL.setdefault(r.player_id,[0.,0.,0,[],dt]); q[0]=q[0]*.99+r.saves; q[1]=q[1]*.99+r.shots_against; q[2]+=1; q[3]=(q[3]+[(r.saves,r.toi,r.shots_against)])[-20:]; q[4]=dt
                continue
            q=S.setdefault(r.player_id,dict(n=0,v=np.zeros(6),m=1e-9,r=np.zeros(6),rm=1e-9,mw=0.,w=0.,h=[],d=dt,t=t,tg=0,tm=set())); q['n']+=1; q['v']=q['v']*.985+V[i]; q['m']=q['m']*.985+r.toi; q['r']=q['r']*.88+V[i]; q['rm']=q['rm']*.88+r.toi; q['mw']=q['mw']*.85+r.toi; q['w']=q['w']*.85+1; q['h']=(q['h']+[(r.toi,r.shots_on_goal,r.goals+r.assists)])[-20:]; q['d']=dt
            if q['t']!=t: q['tm'].add(q['t']); q['t']=t; q['tg']=0
            q['tg']+=1
        tot=V.sum(0)
        for z in(TF[t],TA[o]): z[0]=z[0]*.97+tot; z[1]=z[1]*.97+1
        LG[0]=LG[0]*.999+tot; LG[1]=LG[1]*.999+1; GP[(t,sea)].append((dt,dict(zip(y.player_id,y.toi)),y.home_away.iloc[0]=='home'))
        if gol.player_id.get(t) is not None: sta[t].append(gol.player_id.get(t))
st=['sog','g','a','hit','blk','ppg']; C=['g','s','dt','tm','op','pid','name','pos','home','n','em','l1','l3']+['v_'+k for k in st]+['r_'+k for k in st]+['sh1','sh3','pt1','pt5','ssd','prest','gap','rest','orest','n3','mp','ms']+['of_'+k for k in st]+['oa_'+k for k in st]+['tf_'+k for k in st]+['osv','obk','tg','former','minsh3','lasthome','toi','a_Shots on goal','a_Points','a_Assists','a_Goals','a_Hits','a_Blocked shots']
R=pd.DataFrame(R,columns=C); Q=pd.DataFrame(Q,columns=['g','s','dt','tm','op','pid','name','home','n','svp','s10','s3','s1','toi1','sa10','prest','rest','orest','of','ta','ofg','tf','oms','backup','a_Saves','sa','toi']); R.to_pickle('R.pkl'); Q.to_pickle('Q.pkl'); print(R.shape,Q.shape,D.dt.max()); print(sorted(R.tm.unique()))
