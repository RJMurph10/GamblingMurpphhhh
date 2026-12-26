import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore'); from sklearn.linear_model import Ridge
G=pd.read_csv('../fb/football.csv',parse_dates=['kickoff']); G=G[(G.league=='cfb')&G.home_pts.notna()].copy(); G['open']=G.total_open; G['tot']=G.home_pts+G.away_pts; G=G.sort_values('kickoff').reset_index(drop=True); G['mh']=G.total_close/2-G.spread_close/2; G['ma']=G.total_close/2+G.spread_close/2
teams=sorted(set(G.home)|set(G.away)); T={t:i for i,t in enumerate(teams)}; nT=len(teams)
def fit(sub,w,po,pd_,avg,pw,cols=('home_pts','away_pts'),iters=25):
    hi=sub.home.map(T).values; ai=sub.away.map(T).values; hs=sub[cols[0]].values.astype(float); as_=sub[cols[1]].values.astype(float); off=po.copy(); de=pd_.copy(); h=np.where(sub.neutral.astype(bool),0,1.25); ws=np.bincount(hi,w,nT)+np.bincount(ai,w,nT)
    for _ in range(iters):
        os_=np.bincount(hi,w*(hs-avg-h-de[ai]),nT)+np.bincount(ai,w*(as_-avg+h-de[hi]),nT); ds_=np.bincount(ai,w*(hs-avg-h-off[hi]),nT)+np.bincount(hi,w*(as_-avg+h-off[ai]),nT); off=(os_+pw*po)/(ws+pw); de=(ds_+pw*pd_)/(ws+pw)
    return off,de
FIN={}; z=np.zeros(nT)
for s,S in G.groupby('season'): avg=np.r_[S.home_pts,S.away_pts].mean(); FIN[s]=(*fit(S,np.ones(len(S)),z,z,avg,2),avg,set(S.home)|set(S.away))
Q={}
for y in range(2016,2026):
    p=pd.read_csv(f'ps{y}.csv',low_memory=False); g=lambda c,v=None:p[p[c].notna()].groupby(['team',c]).agg(n=(c,'size'),**({'y':(v,'sum')} if v else {})).reset_index().rename(columns={c:'id'})
    pas=pd.concat([g('completion_player_id','completion_yds'),g('incompletion_player_id'),g('interception_thrown_player_id').assign(y=lambda d:-45*d.n)]).fillna(0).groupby(['team','id']).sum().reset_index(); ru=g('rush_player_id','rush_yds'); re=g('reception_player_id','reception_yds'); df=pd.concat([g(c).assign(n=lambda d,c=c:d.n*k) for c,k in(('sack_player_id',1.),('interception_player_id',1.),('pass_breakup_player_id',.6),('fumble_forced_player_id',.8)) if c in p]).groupby(['team','id']).n.sum().reset_index()
    M=None
    for n,d in(('pa',pas),('ru',ru),('re',re),('df',df)):
        d=d.copy(); d[n]=d.n/d.groupby('team').n.transform('sum')
        if 'y' in d: d[n+'v']=(d.y-d.n*(d.y.sum()/d.n.sum()))/(d.n+40)*(d[n])
        d=d[['team','id']+[c for c in d if c.startswith(n)]]; M=d if M is None else M.merge(d,on=['team','id'],how='outer')
    M=M.fillna(0); M['id']=M.id.astype('int64'); M['w']=M[['pa','ru','re','df']].sum(axis=1); Q[y]=M.sort_values('w').drop_duplicates('id',keep='last')
R={y:pd.read_csv(f'ro{y}.csv',usecols=['athlete_id','team','year','position'],low_memory=False).assign(id=lambda d:pd.to_numeric(d.athlete_id,errors='coerce')).dropna(subset=['id']).assign(id=lambda d:d.id.astype('int64')).drop_duplicates(['id','team']) for y in range(2016,2027)}
def feats(b):
    a=b-1; off,de,_,fbs=FIN[a]; m=R[b].merge(Q[a].rename(columns={'team':'pt'}),on='id',how='left').merge(R[a][['id','team']].rename(columns={'team':'rt'}).drop_duplicates('id'),on='id',how='left'); m['pt']=m.pt.fillna(m.rt).fillna(''); m=m.fillna({c:0 for c in('pa','pav','ru','ruv','re','rev','df')}); m['ret']=m.team==m.pt; m['o']=[off[T[t]] if t in T and t in fbs else -10. for t in m.pt]; m['d']=[de[T[t]] if t in T and t in fbs else 10. for t in m.pt]; F=pd.DataFrame(index=[t for t in teams])
    for n,k in(('r',m.ret),('i',(~m.ret)&(m.pt!=''))):
        x=m[k]; g=x.groupby('team')
        for c in('pa','pav','ru','ruv','re','rev','df'): F[n+c]=g[c].sum()
        for c in('pa','ru','re'): F[n+c+'o']=(x[c]*x.o).groupby(x.team).sum()
        F[n+'dfd']=(x.df*x.d).groupby(x.team).sum(); F[n+'n']=g.size()
    F['yr']=pd.to_numeric(R[b].year,errors='coerce').groupby(R[b].team).mean(); F=F.fillna(0); F['po']=[off[T[t]] if t in fbs else np.nan for t in teams]; F['pd']=[de[T[t]] if t in fbs else np.nan for t in teams]
    if a-1 in FIN: o2,d2,_,f2=FIN[a-1]; F['po2']=[o2[T[t]] if t in f2 else np.nan for t in teams]; F['pd2']=[d2[T[t]] if t in f2 else np.nan for t in teams]; F['po2']=F.po2.fillna(F.po); F['pd2']=F.pd2.fillna(F.pd)
    if b in FIN: F['to'],F['td']=FIN[b][0],FIN[b][1]; F['ok']=[t in FIN[b][3] for t in teams]
    return F
FE={b:feats(b) for b in range(2017,2027)}; C=[c for c in FE[2018] if c not in('to','td','ok')]; PRI={}
from sklearn.pipeline import make_pipeline; from sklearn.preprocessing import StandardScaler
for b in range(2019,2027):
    tr=pd.concat([FE[y] for y in range(2017,b) if y!=2021 or True]); tr=tr[tr.ok.astype(bool)&tr.po.notna()]; F=FE[b]; k=F.po.notna(); M=lambda y:make_pipeline(StandardScaler(),Ridge(60)).fit(tr[C].fillna(0),y); o=pd.Series(M(tr.to).predict(F[C].fillna(0)),F.index)[k]; d=pd.Series(M(tr.td).predict(F[C].fillna(0)),F.index)[k]; PRI[b]=(o,d)
    B=lambda c1,c2:Ridge(1).fit(tr[[c1,c2]],tr['to' if c1=='po' else 'td'])
    if b in FIN:
        e=F[k&F.ok]; n=e.to-e.td; r2=pd.Series(B('po','po2').predict(e[['po','po2']])-B('pd','pd2').predict(e[['pd','pd2']]),e.index); print(b,len(e),'net miss: carry 60%',round((.6*(e.po-e.pd)-n).abs().mean(),2),'| two-year team only',round((r2-n).abs().mean(),2),'| rosters',round((o[e.index]-d[e.index]-n).abs().mean(),2),'| total side: carry',round((.6*(e.po+e.pd)-(e.to+e.td)).abs().mean(),2),'rosters',round((o[e.index]+d[e.index]-(e.to+e.td)).abs().mean(),2))
import pickle; pickle.dump((PRI,FIN,teams),open('cfprior.pkl','wb'))
def run(pri,pw=4):
    out=[]; po,pd_,pav=z,z,28.
    for s,S in G.groupby('season'):
        S=S.copy(); a,b_=.6*po,.6*pd_
        if pri and s in PRI: 
            a,b_=a.copy(),b_.copy()
            for t,v in PRI[s][0].items(): a[T[t]]=v; b_[T[t]]=PRI[s][1][t]
        P=np.full((len(S),4),np.nan)
        for wk in sorted(S.week.unique()):
            past=S[S.week<wk]; ix=np.where(S.week.values==wk)[0]; td=S.iloc[ix]; hi,ai=td.home.map(T).values,td.away.map(T).values; h=np.where(td.neutral.astype(bool),0,1.25)
            if len(past): w=np.exp(-(wk-past.week.values)/8.); sc=np.r_[past.home_pts,past.away_pts]; ww=np.r_[w,w]; avg=(pav*16+(sc*ww).sum()/ww.sum()*min(len(sc),200))/(16+min(len(sc),200)); o,d=fit(past,w,a,b_,avg,pw)
            else: o,d,avg=a,b_,pav
            P[ix,0]=o[hi]+d[ai]-o[ai]-d[hi]+2*h; P[ix,1]=2*avg+o[hi]+d[ai]+o[ai]+d[hi]
            pm=past.dropna(subset=['mh','ma'])
            if len(pm): w=np.exp(-(wk-pm.week.values)/5.); sc=np.r_[pm.mh,pm.ma]; av=(sc*np.r_[w,w]).sum()/(2*w.sum()); o,d=fit(pm,w,z,z,av,3,('mh','ma')); P[ix,2]=o[hi]+d[ai]-o[ai]-d[hi]+2*h; P[ix,3]=2*av+o[hi]+d[ai]+o[ai]+d[hi]
        S['em'],S['et'],S['mm'],S['mt']=P.T; out.append(S); av=np.r_[S.home_pts,S.away_pts].mean(); po,pd_=fit(S,np.ones(len(S)),z,z,av,1); pav=av
    D=pd.concat(out); return D[D.season>=2019]
def rc(v): w,l=(v>0).sum(),(v<0).sum(); return f'{w}-{l} {100*w/max(w+l,1):.1f}% {w/1.1-l:+.0f}u'
def by(q,v): return ' | '.join(f'{str(s)[2:]} {rc(v[q.season==s])}' for s in sorted(q.season.unique()))+' || '+rc(v)
for lab,p,pw in(('carry (site)',0,4),('rosters pw4',1,4),('rosters pw3',1,3),('rosters pw6',1,6)):
    D=run(p,pw); D['mar']=D.home_pts-D.away_pts; print('\n###',lab,'MAE margin wk1-4',round((D.em-D.mar)[D.week<=4].abs().mean(),2),'wk5+',round((D.em-D.mar)[D.week>4].abs().mean(),2),'line',round((D.spread_close+D.mar)[D.week<=4].abs().mean(),2),'| total wk1-4',round((D.et-D.tot)[D.week<=4].abs().mean(),2),'line',round((D.total_close-D.tot)[D.week<=4].abs().mean(),2))
    q=D[D.open.notna()&(D.week>=3)&D.mt.notna()]; e=.5*q.et+.5*q.mt-q.open; k=e.abs()>=4; print('  open total 4+',by(q[k],(np.sign(e)*(q.tot-q.open))[k]))
    q=D[D.open.notna()&(D.week<=2)]; e=q.et-q.open; 
    for th in(6,): k=e.abs()>=th; print('  wk1-2 totals 6+',by(q[k],(np.sign(e)*(q.tot-q.open))[k]))
    q=D[D.spread_open.notna()]; 
    for n,k0,m in(('wk1-2 spread 4+',q.week<=2,q.em),('wk3-5 blend 4+',q.week.between(3,5),.5*q.em+.5*q.mm),('wk6+ blend 4+',q.week>5,.5*q.em+.5*q.mm)): e=m+q.spread_open; k=k0&(e.abs()>=4)&(e.abs()<25); print('  '+n,by(q[k],(np.sign(e)*(q.mar+q.spread_open))[k]))
