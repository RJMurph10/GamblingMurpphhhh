import pandas as pd,numpy as np,itertools,warnings; warnings.filterwarnings('ignore')
X,GX,hx,Y,GY,hy,RO,TH,T=pd.read_pickle('/home/claude/mb/t1.pkl')
pick=lambda G,h,s:np.where(h,G['h'+s],G['a'+s]).astype(float); opp=lambda G,h,s:np.where(h,G['a'+s],G['h'+s]).astype(float)
def common(Q,G,h):
    Q['ump_runs']=G.ump.values; Q['temp']=G.tc.values; Q['wx']=2*G.mk_w.values; Q['park_runs']=G.pf.values; Q['tot_move']=(G.c_ft-G.o_ft).values; Q['tot']=G.c_ft.values; Q['night']=G.night.values*1.; Q['dome_']=G.dome.values*1.; Q['mlwin']=np.where(h,G.c_ph,1-G.c_ph); Q['opp_implied']=(G.c_ft.values/2-(np.where(h,G.c_ph,1-G.c_ph)-.5)*5)
common(X,GX,hx);common(Y,GY,hy)
# umpire strikeouts / walks from earlier games
pa=pd.read_parquet('/home/claude/mb/pa.parquet',columns=['game_id','season','outcome']); a=pa.groupby('game_id').agg(n=('season','size'),k=('outcome',lambda x:(x=='K').sum()),b=('outcome',lambda x:(x=='BB').sum())).reset_index()
g=pd.read_pickle('/home/claude/mb/G3.pkl')[['game_id','date','umphome','season','home','away']].merge(a,on='game_id').sort_values('date'); g=g[g.season>=2019]; g['kr']=g.k/g.n;g['br']=g.b/g.n
for c in('kr','br'): g[c]=g[c]-g.groupby('season')[c].transform('mean'); g['u'+c]=(g.groupby('umphome')[c].cumsum()-g[c])/(g.groupby('umphome').cumcount()+25)
U=g.set_index('game_id')[['ukr','ubr']]
for Q,G in((X,GX),(Y,GY)):
    for c in U: Q[c]=G.game_id.map(U[c]).values
# pitchers: own traits, opposing bats
for n,c in(('p_gb','s_gb'),('p_whiff','s_sw'),('p_k','s_k'),('p_bb','s_bb'),('p_hr','s_h'),('p_ppa','s_pn'),('p_woba','s_w'),('p_depth','s_dep'),('p_rest','_srest'),('pen_use','_pen3')): X[n]=pick(GX,hx,c)
X['p_whiff']=X.p_whiff/X.p_ppa; X['o_woba']=opp(GX,hx,'o_w');X['o_k']=opp(GX,hx,'o_k');X['o_hr']=opp(GX,hx,'o_h'); X['pen_woba']=pick(GX,hx,'p_w'); X['home_']=hx*1.; sid=np.where(hx,GX.hsp,GX.asp); X['lefty']=pd.Series(sid).map(TH).eq('L').values*1.; X['kfit']=X.p_k*X.o_k
PF=['p_gb','p_whiff','p_k','p_bb','p_hr','p_ppa','p_woba','p_depth','p_rest','pen_use','pen_woba','o_woba','o_k','o_hr','kfit','ukr','ubr','ump_runs','temp','wx','park_runs','tot_move','tot','mlwin','opp_implied','gapu','lm','line','pr']; PB=['lefty','home_','night','dome_']
# batters
ro=RO.rename(columns={'team':'team_'}); Y=Y.merge(ro[['s','team_','k','rid','bats']],on=['s','team_','k'],how='left'); Y['date_']=pd.to_datetime(Y.date_); Y=Y.merge(T.rename(columns={'date':'date_'}).drop_duplicates(['rid','date_']),on=['rid','date_'],how='left'); GY=pd.read_pickle('/home/claude/mb/G3.pkl').loc[Y.i].reset_index(drop=True); hy=Y.hm.values
for n,c in(('sp_gb','s_gb'),('sp_k','s_k'),('sp_bb','s_bb'),('sp_hr','s_h'),('sp_ppa','s_pn'),('sp_woba','s_w'),('sp_depth','s_dep'),('open_','_pen3'),('open_woba','p_w'),('sp_sw','s_sw')): Y[n]=opp(GY,hy,c)
Y['sp_sw']=Y.sp_sw/Y.sp_ppa; th=pd.Series(np.where(hy,GY.asp,GY.hsp)).map(TH); Y['same_hand']=(Y.bats.values==th.values)*1.; Y['lhb_lhp']=((Y.bats=='L').values&(th=='L').values)*1.; Y['rhb_lhp']=((Y.bats=='R').values&(th=='L').values)*1.; Y['switch']=(Y.bats=='B')*1.; Y['gbgb']=Y.b_gb*Y.sp_gb; Y['kk']=Y.b_k*Y.sp_k; Y['swsw']=Y.b_sw*Y.sp_sw; Y['home_']=hy*1.
YF=['b_gb','b_k','b_bb','b_h','b_xb','b_sw','b_pn','b_pa','sp_gb','sp_k','sp_bb','sp_hr','sp_ppa','sp_woba','sp_depth','sp_sw','open_','open_woba','gbgb','kk','swsw','ukr','ubr','ump_runs','temp','wx','park_runs','tot_move','tot','mlwin','opp_implied','gapu','lm','line','pr']; YB=['same_hand','lhb_lhp','rhb_lhp','switch','home_','night','dome_']
print('matched hands',Y.rid.notna().mean().round(3)); R=[]
def z(p): return p.mean()/p.std()*len(p)**.5 if len(p)>5 and p.std()>0 else 0
for Q,F,B in((X,PF,PB),(Y,YF,YB)):
    for (m,s),q in Q.groupby(['mkt','side']):
        yr=q.s.values; a=yr<2026
        if a.sum()<500 or (~a).sum()<300: print('skip',m,s,a.sum(),(~a).sum()); continue
        p=q.p.values.astype(float); pc=q.pc.values.astype(float); Ms={}
        for f in F:
            v=q[f].values.astype(float); lo,hi=np.nanquantile(v[a],[.25,.75])
            Ms[f+' LOW']=v<=lo; Ms[f+' HIGH']=v>=hi
        for f in B: Ms[f+'=1']=q[f].values==1; Ms[f+'=0']=q[f].values==0
        N=list(Ms); A=np.array([Ms[k] for k in N],np.float32); pa_=np.where(a,p,0).astype(np.float32); 
        n1=(A*a)@A.T; s1=(A*pa_)@A.T; n2=(A*~a)@A.T; s2=(A*np.where(~a,p,0))@A.T; sd=p.std()
        for i in range(len(N)):
            for j in range(i,len(N)):
                if n1[i,j]>=150 and n2[i,j]>=80 and N[i].split(' ')[0]!=N[j].split(' ')[0] or (i==j and n1[i,j]>=150): R.append((m,s,N[i],N[j] if i!=j else '',n1[i,j],s1[i,j]/n1[i,j],s1[i,j]/n1[i,j]/sd*n1[i,j]**.5,n2[i,j],s2[i,j]/max(n2[i,j],1),s2[i,j]/max(n2[i,j],1)/sd*n2[i,j]**.5))
R=pd.DataFrame(R,columns='mkt side a b n1 r1 t1 n2 r2 t2'.split()); R.to_pickle('/home/claude/mb/R_traits.pkl'); print(len(R),'rules; 2026 average of all',round(100*np.average(R.r2,weights=R.n2),1))
for t in(1,1.5,2,2.5,3): k=R[R.t1>t]; print(f'found on 2024-25 with t>{t}: {len(k)} rules, 2026 avg {100*np.average(k.r2,weights=k.n2):+.1f}%, won {(k.r2>0).mean()*100:.0f}%') if len(k) else 0
k=R[R.t1>1.5]; print(k.groupby(['mkt','side']).apply(lambda q:pd.Series(dict(rules=len(q),r26=round(100*np.average(q.r2,weights=q.n2),1),won=round(100*(q.r2>0).mean())))).to_string())
print(R[(R.b=='')&(R.r1>0)&(R.r2>0)].round(3).sort_values('t1',ascending=False).head(25).to_string()); print(R[(R.t1>1.5)&(R.t2>1.5)].round(3).sort_values('t1',ascending=False).head(50).to_string())
pd.to_pickle((X,Y),'/home/claude/mb/XY.pkl')
