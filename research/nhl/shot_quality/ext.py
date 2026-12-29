import pandas as pd,numpy as np,sys,warnings; warnings.filterwarnings('ignore')
import pyarrow.parquet as pq
def run(y):
    have=pq.ParquetFile(f'p{y}.parquet').schema_arrow.names
    on=[f'{t}_on_{i}_id' for t in('home','away') for i in range(1,7)]
    col=[c for c in ['event_type','event_team_type','period','period_type','game_seconds','home_score','away_score','event_player_1_id','event_goalie_id','strength_state','empty_net','home_skaters','away_skaters','game_id','season_type','home_abbr','away_abbr','home_goalie_id','away_goalie_id','xg','game_date','shot_distance','shot_angle','shot_type','secondary_type','x_fixed','y_fixed','penalty_minutes','situation_code']+on if c in have]
    d=pd.read_parquet(f'p{y}.parquet',columns=col); d['game_id']=d.game_id.astype(str); d=d[d.game_id.str[4:6].isin(['02','03'])].reset_index(drop=True)
    for c in['game_seconds','home_score','away_score','home_skaters','away_skaters','xg','period']: d[c]=pd.to_numeric(d[c],errors='coerce')
    d=d[~((d.period>=5)&(d.game_id.str[4:6]=='02'))].reset_index(drop=True)  # no shootouts
    last=d.groupby('game_id').cumcount(ascending=False)==0
    nx=d.game_seconds.shift(-1); d['dur']=np.where(last,0,(nx-d.game_seconds)).clip(0,120)
    ht=(d.event_team_type=='home'); goal=d.event_type=='GOAL'
    hs=d.home_score.fillna(0)-(goal&ht); as_=d.away_score.fillna(0)-(goal&~ht)
    hs=d.groupby('game_id').home_score.shift().fillna(0) ; as_=d.groupby('game_id').away_score.shift().fillna(0)
    d['sd']=(hs-as_).clip(-3,3)
    hk,ak=d.home_skaters,d.away_skaters
    hg=d.home_goalie_id.notna(); ag=d.away_goalie_id.notna()
    st=np.where((hk==5)&(ak==5)&hg&ag,'5',np.where((hk>ak)&hg&ag&(ak>=3)&(ak<5)&(hk>=4),'h',np.where((ak>hk)&hg&ag&(hk>=3)&(hk<5)&(ak>=4),'a',np.where(~hg|~ag,'e','o'))))
    d['st']=st; d.loc[d.st.eq('5')&False,'st']='5'
    shot=d.event_type.isin(['SHOT','MISSED_SHOT','GOAL']); att=shot|(d.event_type=='BLOCKED_SHOT')
    # the blocked shot's event team is the shooter's in some seasons and the blocker's in others: attempts use unblocked only
    d['en']=d.empty_net.fillna(False).astype(bool)|(d.st=='e')&shot&np.where(ht,~ag,~hg)
    out=[]
    for side,f in(('home',ht),('away',~ht)):
        me,op=('h','a') if side=='home' else('a','h')
        z=d[shot&f]; g=z.groupby('game_id'); w=pd.DataFrame(index=d.game_id.unique())
        def s(k,v): return z[k].groupby(z.game_id[k]).apply(lambda q:0) if 0 else v[k].groupby(z.game_id[k]).sum()
        isg=(z.event_type=='GOAL').astype(float); sog=z.event_type.isin(['SHOT','GOAL']).astype(float); one=pd.Series(1.,z.index); xg=z.xg.fillna(0)
        k5=z.st=='5'; kp=z.st==me; ks=z.st==op; ne=~z.en; close=k5&(z.sd.abs()<=1)
        w['x5']=s(k5,xg); w['f5']=s(k5,one); w['g5']=s(k5,isg); w['xc']=s(close,xg); w['xp']=s(kp,xg); w['gp']=s(kp,isg); w['xs']=s(ks,xg); w['x']=s(ne,xg); w['g']=s(ne,isg); w['sog']=s(ne,sog); w['ga']=s(one>0,isg); w['hd']=s(k5&(xg>=.15),one)
        for sc in range(-3,4): w[f'x5_{sc}']=s(k5&(z.sd==(sc)),xg); w[f'f5_{sc}']=s(k5&(z.sd==sc),one)
        t=d.dur.groupby([d.game_id,d.st]).sum().unstack(fill_value=0); w['t5']=t.get('5'); w['tp']=t.get(me); w['ts']=t.get(op); w['te']=t.get('e'); w['tt']=t.sum(axis=1)
        for sc in range(-3,4): q=(d.st=='5')&(d.sd==sc); w[f't5_{sc}']=d.dur[q].groupby(d.game_id[q]).sum()
        w['side']=side; w['s']=y; out.append(w.fillna(0).rename_axis('gid').reset_index())
    G=pd.concat(out); m=d.groupby('game_id').agg(date=('game_date','first'),h=('home_abbr','first'),a=('away_abbr','first')); G=G.merge(m,left_on='gid',right_index=True)
    # goalies: shots faced, xG faced, goals, minutes
    r=[]
    for side,f in(('home',~ht),('away',ht)):
        gc=f'{side}_goalie_id'; z=d[shot&f&d[gc].notna()&~d.en]; q=pd.DataFrame(dict(gid=z.game_id,id=z[gc].astype(float).astype(int),x=z.xg.fillna(0),g=(z.event_type=='GOAL')*1.,so=z.event_type.isin(['SHOT','GOAL'])*1.)).groupby(['gid','id']).sum().reset_index()
        tt=d[d[gc].notna()]; tt=tt.dur.groupby([tt.game_id,tt[gc].astype(float).astype(int)]).sum().rename('toi').rename_axis(['gid','id']).reset_index(); q=tt.merge(q,on=['gid','id'],how='left').fillna(0); q['side']=side; r.append(q)
    K=pd.concat(r); K['s']=y
    # skaters on the ice at 5 on 5, and all time
    F=[]
    s5=d[(d.st=='5')]; xx=s5.xg.where(shot[s5.index],0).fillna(0); hx=np.where(ht[s5.index],xx,0); ax=np.where(~ht[s5.index],xx,0); hf=np.where(ht[s5.index]&shot[s5.index],1.,0); af=np.where(~ht[s5.index]&shot[s5.index],1.,0)
    for side in('home','away'):
        for i in range(1,7):
            c=f'{side}_on_{i}_id'
            if c not in d: continue
            k=s5[c].notna(); F.append(pd.DataFrame(dict(gid=s5.game_id[k],id=pd.to_numeric(s5[c][k]).astype(int),side=side,t=s5.dur[k],xf=(hx if side=='home' else ax)[k],xa=(ax if side=='home' else hx)[k],ff=(hf if side=='home' else af)[k],fa=(af if side=='home' else hf)[k])))
    F=pd.concat(F).groupby(['gid','side','id']).sum().reset_index(); F['s']=y
    al=[]
    for side in('home','away'):
        for i in range(1,7):
            c=f'{side}_on_{i}_id'
            if c in d: k=d[c].notna()&(d.st==('h' if side=='home' else 'a')); al.append(pd.DataFrame(dict(gid=d.game_id[k],id=pd.to_numeric(d[c][k]).astype(int),tpp=d.dur[k])))
    al=pd.concat(al).groupby(['gid','id']).tpp.sum().reset_index(); F=F.merge(al,on=['gid','id'],how='left').fillna({'tpp':0})
    gl=set(K.id); F=F[~F.id.isin(gl)]
    z=d[shot&~d.en&d.event_player_1_id.notna()]; I=pd.DataFrame(dict(gid=z.game_id,id=pd.to_numeric(z.event_player_1_id).astype(int),ix=z.xg.fillna(0),ig=(z.event_type=='GOAL')*1.,ish=1.,iso=z.event_type.isin(['SHOT','GOAL'])*1.)).groupby(['gid','id']).sum().reset_index()
    F=F.merge(I,on=['gid','id'],how='left').fillna(0)
    G.to_pickle(f'G{y}.pkl');K.to_pickle(f'K{y}.pkl');F.to_pickle(f'F{y}.pkl')
    q=G[G.side=='home']; b=G[G.side=='away']
    print(y,len(q),'goals',round(G.g.mean(),2),'xG',round(G.x.mean(),2),'5v5 min',round(G.t5.mean()/60,1),'pp min',round(G.tp.mean()/60,1),'x5',round(G.x5.mean(),2),'home/away x',round(q.x.mean(),2),round(b.x.mean(),2),'skaters/team',round(len(F)/len(G),1),'toi',round(F.t.groupby([F.gid,F.side]).sum().mean()/300,1),flush=True)
for y in map(int,sys.argv[1:]): run(y)
