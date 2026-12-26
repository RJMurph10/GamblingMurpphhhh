import pandas as pd,numpy as np,pickle,base; from sklearn.linear_model import Ridge; from t1h import *
m=base.m; P=pd.read_pickle('/home/claude/cb2/P.pkl'); XG=pd.read_pickle('/home/claude/cb2/XG.pkl')
C=['rsh','rv','ro','rd','ish','iv','io','id','po','pd']; yr=lambda s:int(s[:4])+1; par=dict(m.BASE,shrink=.75,half_life=30)
def extra(s):  # women's seasons with no history file, from player boxes
    d=pd.read_parquet(f'/home/claude/cb2/pb/w{yr(s)}.parquet',columns=['game_id','game_date_time','team_id','home_away','team_score','field_goals_attempted','field_goals_made','three_point_field_goals_made','three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','turnovers'])
    c=list(d.columns[5:]); d[c]=d[c].apply(pd.to_numeric,errors='coerce').fillna(0); g=d.groupby(['game_id','home_away']).agg(dt=('game_date_time','min'),t=('team_id','first'),sc=('team_score','first'),**{x:(x,'sum') for x in c}); R=[]
    for gid,q in g.groupby(level=0):
        q=q.droplevel(0)
        if not {'home','away'}<=set(q.index): continue
        f=lambda k:[str(int(q.t[k])),float(q.sc[k])]; b=lambda k:[q.loc[k,x] for x in('field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','turnovers')]
        dt=pd.Timestamp(q.dt['home']).strftime('%Y-%m-%dT%H:%MZ'); R.append(dict(id=str(gid),date=dt,day=base.day(dt),type=2,neutral=False,conf=False,h=f('home'),a=f('away'),bs=dict(h=b('home'),a=b('away'))))
    return sorted(R,key=lambda r:r['date'])
ALL={}
for lg in 'mw':
    D,d1=base.data(lg)
    if lg=='w':
        for s in('2019-20','2020-21'): D[s]=extra(s); print('women added',s,len(D[s]))
    SE=[s for s in m.SEASONS+['2026-27'] if D.get(s)]; S,fin,pv={},{},None
    for s in SE:
        S[s]=m.Season(D[s],d1 if s=='2026-27' else None); pr=m.prior_from(pv[0],pv[1],S[s],par) if pv else m.empty_prior(S[s]); fin[s]=m.fit(S[s],len(D[s]),dict(par,half_life=0),pr); pv=(S[s],fin[s])
    F={}
    for a,b in zip(SE[:-1],SE[1:]):
        q=P[(P.lg==lg)&(P.y==yr(a))]; g=q.groupby('tid').gid.nunique(); q=q.groupby(['pid','tid']).agg(mn=('min','sum'),v=('ind','sum')).reset_index().sort_values('mn').drop_duplicates('pid',keep='last')
        q['sh']=q.mn/(q.tid.map(g)*40); l=q.v.sum()/q.mn.sum(); q['rt']=(q.v-l*q.mn)/(q.mn+200)*40; Sa=S[a]; off,de=fin[a][2],fin[a][3]; ok=lambda t:t in Sa.slot and Sa.d1[Sa.slot[t]]
        q['o']=[off[Sa.slot[t]] if ok(t) else -12 for t in q.tid]; q['d']=[de[Sa.slot[t]] if ok(t) else 12 for t in q.tid]
        n=P[(P.lg==lg)&(P.y==yr(b))]; t0=n.groupby(['tid','gid']).dt.min().reset_index().sort_values('dt'); t0['k']=t0.groupby('tid').cumcount(); n=n.merge(t0[['tid','gid','k']],on=['tid','gid'])
        for K in(0,1,2):   # roster = names listed through game K (0 = that team's first box, listed players incl. those who sat)
            z=n[n.k<=K].drop_duplicates(['tid','pid'])[['tid','pid']].rename(columns={'tid':'nt'}).merge(q,on='pid',how='left'); z['tid']=z.tid.fillna('').astype(str); z=z.fillna(0); z['r']=z.nt.astype(str)==z.tid; f=pd.DataFrame(index=S[b].ids)
            for nm,k in(('r',z.r),('i',~z.r)):
                w=z[k]; f[nm+'sh']=w.sh.groupby(w.nt).sum(); f[nm+'v']=(w.sh*w.rt).groupby(w.nt).sum(); f[nm+'o']=(w.sh*w.o/5).groupby(w.nt).sum(); f[nm+'d']=(w.sh*w.d/5).groupby(w.nt).sum()
            f=f.fillna(0); f['po']=[off[Sa.slot[t]] if ok(t) else np.nan for t in f.index]; f['pd']=[de[Sa.slot[t]] if ok(t) else np.nan for t in f.index]; f['to']=fin[b][2]; f['td']=fin[b][3]; f['d1']=S[b].d1; F[b,K]=f
    kk=n[['tid','gid','k']].drop_duplicates()
    rows=[]
    for i,b in enumerate(SE[1:]):
        if i<1: continue
        rat={}
        for K in(0,1,2):
            T=pd.concat([F[x,K] for x in SE[1:] if x<b]); T=T[T.d1&T.po.notna()]; f=F[b,K]; g=f.d1&f.po.notna(); mo=Ridge(3).fit(T[C],T.to); md=Ridge(3).fit(T[C],T.td); rat[K]=(dict(zip(f.index[g],mo.predict(f[C][g]))),dict(zip(f.index[g],md.predict(f[C][g]))))
        cnt={}; R=D[b]; Sb=S[b]; pr0=m.prior_from(S[SE[i]],fin[SE[i]],Sb,par); j=0; N=len(R)
        while j<N:
            e=j
            while e<N and Sb.days[e]==Sb.days[j]: e+=1
            need=[x for x in range(j,e) if min(cnt.get(R[x]['h'][0],0),cnt.get(R[x]['a'][0],0))<3 and not Sb.nond1[x]]
            if need:
                fits={}
                def fk(Kv):
                    pr={k:(v.copy() if hasattr(v,'copy') else v) for k,v in pr0.items()}
                    for t,s_ in Sb.slot.items():
                        K=min(2,cnt.get(t,0)) if Kv=='asof' else Kv
                        o,d=rat[K]
                        if t in o: pr['off'][s_],pr['def'][s_]=o[t],d[t]
                    return m.fit(Sb,j,par,pr)
                fits={v:fk(v) for v in(0,'asof',2)}
                for x in need:
                    r=R[x]; rows.append((str(r['id']),b,cnt.get(r['h'][0],0),cnt.get(r['a'][0],0),*[m.predict(Sb,x,fits[v],par)[u] for v in(0,'asof',2) for u in(0,1)]))
            for x in range(j,e):
                for t in(R[x]['h'][0],R[x]['a'][0]): cnt[t]=cnt.get(t,0)+1
            j=e
    Z=pd.DataFrame(rows,columns='id s gh ga m0 t0 mA tA m2 t2'.split()); Q=XG[XG.lg==lg].merge(Z.drop(columns='s'),on='id'); ALL[lg]=Q; Q.to_pickle(f'/home/claude/cb2/E_{lg}.pkl')
    Q['n']=Q[['gh','ga']].min(axis=1); bad=((np.sign(Q.m0)!=np.sign(-Q.cs))&(Q.m0.abs()>=4)&(Q.cs.abs()>=4)); print('\n#####',lg,'opposite-favorite lines (possible flips), kept separately:',bad.groupby(Q.s).sum().to_dict())
    for nm,c in(('as shipped (3 boxes)','m2'),('first box only','m0'),('known before tip-ish (boxes through this game)','mA')):
        for wh,ln in(('open','os'),('close','cs')):
            e=Q[c]+Q[ln]; k=(e.abs()>=5)&(e.abs()<20)&~bad&Q[ln].notna(); print(nm,wh,by(Q[k],(np.sign(e)*(Q.mar+Q[ln]))[k]))
    for nm,c in(('total shipped','t2'),('total first box','t0')):
        for wh,ln in(('open','ot'),('close','ct')): e=Q[c]-Q[ln]; k=(e.abs()>=6)&Q[ln].notna(); print(nm,wh,by(Q[k],(np.sign(e)*(Q.tt-Q[ln]))[k]))
