# college features v2: position, defense by position, missing teammates, kickers, combos
import pandas as pd,numpy as np,re,unicodedata,json,glob,pickle
nk=lambda n: re.sub(r"[^a-z]","",re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$","",unicodedata.normalize('NFKD',str(n).lower())))
num=lambda s:pd.to_numeric(s,errors='coerce').fillna(0.)
P=[];S=[];pos={}
for y in range(2018,2027):
    d=pd.read_parquet(f'/home/claude/rk/raw/cfb_{y}.pq'); s=pd.read_parquet(f'/home/claude/rk/raw/cfbs_{y}.pq'); k=['game_id','athlete_id','team_id','athlete_name']
    r=pd.read_parquet(f'/home/claude/rk/raw/cfbr_{y}.pq'); pos.update({(y,str(a)):p for a,p in zip(r.athlete_id,r.position_abbreviation)})
    S.append(s.assign(t=pd.to_datetime(s.game_date,utc=True,format='mixed'),yr=y).drop_duplicates('game_id')[['game_id','t','yr','neutral_site','home_id','away_id','home_score','away_score']])
    g=lambda c:d[d.category==c].drop_duplicates(k)
    q=g('passing');ca=q['completions/passingAttempts'].astype(str).str.split('/');q=q[k].assign(c=num(ca.str[0]),a=num(ca.str[1]),y=num(q.passingYards),td=num(q.passingTouchdowns),it=num(q.interceptions))
    r=g('rushing');r=r[k].assign(car=num(r.rushingAttempts),ry=num(r.rushingYards),lr=num(r.longRushing)); w=g('receiving'); w=w[k].assign(rec=num(w.receptions),wy=num(w.receivingYards),lw=num(w.longReception))
    f=g('kicking');fa=f['fieldGoalsMade/fieldGoalAttempts'].astype(str).str.split('/');xa=f['extraPointsMade/extraPointAttempts'].astype(str).str.split('/');f=f[k].assign(fg=num(fa.str[0]),fga=num(fa.str[1]),xp=num(xa.str[0]),kp=num(f.totalKickingPoints)); f['kv']=f.fga+num(xa.str[1])
    P.append(q.merge(r,on=k,how='outer').merge(w,on=k,how='outer').merge(f,on=k,how='outer').assign(yr=y))
P=pd.concat(P);S=pd.concat(S); ST='c a y td it car ry lr rec wy lw fg xp kp kv'.split(); P[ST]=P[ST].fillna(0.)
for c in('home_id','away_id','game_id'): S[c]=S[c].astype(int)
P['game_id']=P.game_id.astype(int);P['team_id']=P.team_id.astype(int);S=S.dropna(subset=['home_score','away_score']);P=P[P.game_id.isin(S.game_id)]
m={'QB':'QB','RB':'RB','FB':'RB','WR':'WR','TE':'TE','PK':'K','K':'K'}; P['pos']=[m.get(pos.get((y,str(a))),'?') for y,a in zip(P.yr,P.athlete_id)]
tot=P.groupby('athlete_id')[['a','car','rec','kv']].sum(); guess=np.where(tot.a>tot.car+tot.rec,'QB',np.where(tot.kv>0,'K',np.where(tot.car>tot.rec,'RB','WR'))); gd=dict(zip(tot.index,guess)); P['pos']=[p if p!='?' else gd[a] for p,a in zip(P.pos,P.athlete_id)]
print(P.pos.value_counts().to_dict())
P['pr']=P.y+P.ry;P['rr']=P.ry+P.wy;P['tv']=P.car+P.rec;P['hm']=0
T=P.groupby(['game_id','team_id'])[['a','y','car','ry','rec','wy','kv','tv','kp','fg','xp']].sum().reset_index()
for ps in('RB','WR','TE','QB'):
    z=P[P.pos==ps].groupby(['game_id','team_id'])[['wy','ry']].sum().rename(columns={'wy':'w_'+ps,'ry':'r_'+ps}).reset_index(); T=T.merge(z,on=['game_id','team_id'],how='left')
T=T.fillna(0.)
ho=np.where(S.neutral_site==True,0,1)
G=pd.concat([S.assign(team_id=S.home_id,opp=S.away_id,pf=S.home_score,pa=S.away_score,hm=ho),S.assign(team_id=S.away_id,opp=S.home_id,pf=S.away_score,pa=S.home_score,hm=-ho)])[['game_id','t','yr','team_id','opp','pf','pa','hm']].merge(T,on=['game_id','team_id'],how='left')
tc=[c for c in T if c not in('game_id','team_id')]; G=G.merge(T.rename(columns={c:'o_'+c for c in tc}).rename(columns={'team_id':'opp'}),on=['game_id','opp'],how='left').sort_values(['t','game_id'])
base=dict(off=0.,de=0.,a=31.,y=7.3,c=37.,r=4.6,da=31.,dy=7.3,dc=37.,dr=4.6,dwRB=40.,dwWR=150.,dwTE=35.,drQB=25.,drRB=130.,kp=7.5,fg=1.3,xp=3.4,n=0)
st={};rows=[];last={}
for gid,q in G.groupby('game_id',sort=False):
    pre={}
    for r in q.itertuples():
        s=st.setdefault(r.team_id,dict(base,yr=0))
        if s['yr']!=r.yr:
            for k,v in base.items(): s[k]=v+.55*(s[k]-v) if k!='n' else 0
            s['yr']=r.yr
        pre[r.team_id]=dict(s)
    for r in q.itertuples():
        u=pre[r.team_id];o=pre.get(r.opp) or dict(base); e=27+u['off']+o['de']+1.3*r.hm;eo=27+o['off']+u['de']-1.3*r.hm; lg=last.get(r.team_id); rest=min(30,(r.t-lg).days) if lg is not None else 30; last[r.team_id]=r.t
        rows.append((gid,r.team_id,r.t,r.hm,e,eo,e-eo,e+eo,rest,u['n'],u['a'],u['y'],u['c'],u['r'],u['kp'],u['fg'],u['xp'],o['da'],o['dy'],o['dc'],o['dr'],o['dwRB'],o['dwWR'],o['dwTE'],o['drQB'],o['drRB'],o['a']+o['c'],r.opp))
        s=st[r.team_id];s['n']+=1;s['off']+=.12*(r.pf-e);s['de']+=.12*(r.pa-eo)
        def up(k,v,w=.12): s[k]+=w*(v-s[k])
        if r.a==r.a and r.a>0 and r.car>0: up('a',r.a,.15);up('y',r.y/r.a);up('c',r.car,.15);up('r',r.ry/r.car);up('kp',r.kp);up('fg',r.fg);up('xp',r.xp)
        if r.o_a==r.o_a and r.o_a>0 and r.o_car>0: up('da',r.o_a);up('dy',r.o_y/r.o_a,.1);up('dc',r.o_car);up('dr',r.o_ry/r.o_car,.1);up('dwRB',r.o_w_RB);up('dwWR',r.o_w_WR);up('dwTE',r.o_w_TE);up('drQB',r.o_r_QB);up('drRB',r.o_r_RB)
CTX='hm exp eo marg ptot rest gn ta ty tc tr tkp tfg txp oda ody odc odr owRB owWR owTE orQB orRB opl'.split()
F=pd.DataFrame(rows,columns=['game_id','team_id','t']+CTX+['opp']); P=P.drop(columns='hm').merge(F,on=['game_id','team_id']).sort_values('t'); P['k']=P.athlete_name.map(nk); P['zero']=False
MK={'Pass yds':('y','a'),'Pass att':('a','a'),'Completions':('c','a'),'Pass TDs':('td','a'),'Interceptions':('it','a'),'Pass+Rush yds':('pr','a'),'Rush yds':('ry','car'),'Carries':('car','car'),'Longest rush':('lr','car'),'Rec yds':('wy','rec'),'Receptions':('rec','rec'),'Longest rec':('lw','rec'),'Rush+Rec yds':('rr','tv'),'FGs made':('fg','kv'),'XPs made':('xp','kv'),'Kicking pts':('kp','kv')}
pr=[]
for y in(2024,2025,2026):
    for x in glob.glob(f'/tmp/cg/cfb/{y}/*.json'):
        J=json.load(open(x));J=J if isinstance(J,list) else J.get('games',[J])
        for g in J:
            for r in g.get('props',[]):
                if r[2] in MK and r[6] is not None and r[3] is not None: pr.append((y,g['date'],nk(r[0]),r[0],r[2],r[3],r[4],r[5],r[6]))
D=pd.DataFrame(pr,columns='yr d k n m line o u act'.split()).drop_duplicates(['d','k','m']);D['tl']=pd.to_datetime(D.d,utc=True,format='mixed');D['v']=[MK[m][1] for m in D.m]
# zero games: lined and graded, but no box line in that category
GT={t:g for t,g in F.groupby('team_id')};PK={k:g for k,g in P[['k','t','yr','team_id','athlete_id','athlete_name','game_id','pos']].groupby('k')};have=set(zip(P.k,P.game_id));flag=set();add=[]
for r in D.drop_duplicates(['k','d','v']).itertuples():
    g=PK.get(r.k)
    if g is None: continue
    q=g[(g.t<r.tl+pd.Timedelta('16h'))&(g.yr==r.yr)]
    if not len(q): continue
    l=q.iloc[-1];e=GT[l.team_id];e=e[(e.t-r.tl).abs()<pd.Timedelta('16h')]
    if not len(e): continue
    e=e.iloc[0];flag.add((r.v,l.athlete_id,e.game_id))
    if (r.k,e.game_id) not in have: have.add((r.k,e.game_id));add.append(dict(k=r.k,yr=r.yr,athlete_id=l.athlete_id,athlete_name=l.athlete_name,pos=l.pos,zero=True,**e.to_dict()))
A=pd.DataFrame(add);A[ST+['pr','rr','tv']]=0.;P=pd.concat([P,A],ignore_index=True).sort_values('t');print('zero games',len(A))
TV=T.set_index(['game_id','team_id'])
# who was missing from the team's previous game (known before this one)
miss={}
for v in('rec','car'):
    for (tm,y),g in P[P[v]>0].groupby(['team_id','yr']):
        gs=GT[tm];gs=gs[gs.game_id.isin(P[(P.team_id==tm)&(P.yr==y)].game_id)].sort_values('t').game_id.tolist(); cum={};tt=0;by={a:b for a,b in g.groupby('game_id')};prev=None
        for gi in gs:
            miss[(v,tm,gi)]=sum(c for a,c in cum.items() if prev is not None and a not in prev)/tt if tt else 0.
            b=by.get(gi)
            if b is not None:
                prev=set(b.athlete_id)
                for a,c in zip(b.athlete_id,b[v]): cum[a]=cum.get(a,0)+c;tt+=c
for v in('rec','car'): P['ms_'+v]=[miss.get((v,a,b),0.) for a,b in zip(P.team_id,P.game_id)]
for ps in('QB','RB','WR','TE'): P['is'+ps]=(P.pos==ps).astype(int)
P['odpos']=np.select([P.pos=='RB',P.pos=='WR',P.pos=='TE'],[P.owRB/40,P.owWR/150,P.owTE/35],1.)
FC='avg rq vq l3 eff med sd ng sl s3 sm big old nold mx'.split(); NEW='isQB isRB isWR isTE ms_rec ms_car odpos owRB owWR owTE orQB orRB rest gn mx'.split()
OUT={}
for m,(c,v) in MK.items():
    key=[(v,a,g) in flag for a,g in zip(P.athlete_id,P.game_id)]; vt=P[(P[v]>0)|np.array(key)]
    tv=np.array([TV[v].get((g,t),0.) for g,t in zip(vt.game_id,vt.team_id)]); f=[]
    vt=vt.assign(TT=tv,X_=vt[c],V_=vt[v])
    for aid,g in vt.groupby('athlete_id'):
        h=[]
        for gi,ti,yr,x,vv,tt in zip(g.game_id,g.team_id,g.yr,g.X_,g.V_,g.TT):
            se=[z for z in h if z[0]==yr]
            if len(se)>=2:
                X=np.array([z[1] for z in se]);V=np.array([z[2] for z in se]);Sh=np.array([z[3] for z in se]);w=.5**(np.arange(len(se))[::-1]/4.);ol=[z[1] for z in h if z[0]<yr][-12:]
                f.append((gi,aid,ti,X.mean(),(w*X).sum()/w.sum(),(w*V).sum()/w.sum(),X[-3:].mean(),(w*X).sum()/max(1,(w*V).sum()),np.median(X),X.std(),len(se),Sh[-1],Sh[-3:].mean(),Sh.mean(),X[Sh>=.6*Sh.max()].mean(),np.mean(ol) if ol else np.nan,len(ol),X.max()))
            h.append((yr,x,vv,vv/max(1,tt)))
    f=pd.DataFrame(f,columns=['game_id','athlete_id','team_id']+FC);q=vt.merge(f,on=['game_id','athlete_id','team_id']);q['Y']=q.X_
    if v=='a': q=q[(q.V_>=8)|q.k.isin(D.k)]
    d=D[D.m==m].drop(columns='v').merge(q[['k','t','pos','athlete_id','game_id','team_id','opp','Y']+FC+CTX+[x for x in NEW if x not in FC+CTX]],on='k');d=d[(d.t-d.tl).abs()<pd.Timedelta('16h')].drop_duplicates(['d','k'])
    OUT[m]=(q[['yr','t','pos','Y','V_']+FC+CTX+[x for x in NEW if x not in FC+CTX]],d); print(m,len(q),len(d),d.groupby('yr').size().to_dict(),flush=True)
pickle.dump((OUT,FC,CTX,NEW),open('/tmp/feat.pkl','wb'))
