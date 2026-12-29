import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('bet.py').read().split("if __name__")[0])
import collections,math; from sklearn.linear_model import PoissonRegressor
B=pd.read_pickle('B2.pkl').sort_values(['date','gid']).reset_index(drop=True); g2=B.gid.values
LOC=dict(ANA=(33.8,-117.9,-8),ARI=(33.5,-112.2,-7),BOS=(42.4,-71.1,-5),BUF=(42.9,-78.9,-5),CGY=(51,-114,-7),CAR=(35.8,-78.7,-5),CHI=(41.9,-87.7,-6),COL=(39.7,-105,-7),CBJ=(40,-83,-5),DAL=(32.8,-96.8,-6),DET=(42.3,-83,-5),EDM=(53.5,-113.5,-7),FLA=(26.2,-80.3,-5),LAK=(34,-118.3,-8),MIN=(44.9,-93.1,-6),MTL=(45.5,-73.6,-5),NSH=(36.2,-86.8,-6),NJD=(40.7,-74.2,-5),NYI=(40.7,-73.6,-5),NYR=(40.8,-74,-5),OTT=(45.3,-75.9,-5),PHI=(39.9,-75.2,-5),PIT=(40.4,-80,-5),SJS=(37.3,-121.9,-8),STL=(38.6,-90.2,-6),TBL=(27.9,-82.5,-5),TOR=(43.6,-79.4,-5),VAN=(49.3,-123.1,-8),WSH=(38.9,-77,-5),WPG=(49.9,-97.1,-6),VGK=(36.1,-115.2,-8),SEA=(47.6,-122.4,-8))
def km(a,b):
    la,lo,_=LOC[a];lb,lp,_=LOC[b];p=math.pi/180;return 12742*math.asin(math.sqrt(math.sin((la-lb)*p/2)**2+math.cos(la*p)*math.cos(lb*p)*math.sin((lo-lp)*p/2)**2))
off=pd.concat([pd.read_parquet(f'ex/off{y}.parquet') for y in range(2010,2028)]); off=off[off.role=='referee']; RF=off.groupby(off.game_id.astype(str)).name.apply(list).to_dict()
at={};trip=collections.Counter();stand=collections.Counter();sea={};rp=collections.defaultdict(lambda:[0.,0.]);rg=collections.defaultdict(lambda:[0.,0.]);ven=collections.defaultdict(lambda:[0.,0.]); fin=collections.defaultdict(lambda:[0.,0.]);form=collections.defaultdict(list);h2h={}; X=collections.defaultdict(list)
Zx=pd.read_pickle('Z.pkl'); hpen=(Zx.h_pen_0.values if 0 else None)
for r in B.itertuples():
    h,a,s=r.h,r.a,r.s; gd=r.date
    for t in(h,a):
        if sea.get(t)!=s: sea[t]=s;at[t]=t;trip[t]=0;stand[t]=0;form[t]=[]
    X['kmh'].append(km(at[h],h)/1000);X['kma'].append(km(at[a],h)/1000);X['tz'].append(LOC[h][2]-LOC[at[a]][2]);X['tza'].append(LOC[h][2]-LOC[a][2]);X['tripa'].append(min(trip[a],6));X['standh'].append(min(stand[h],6));X['frome'].append(1. if stand[h]==0 and trip[h]>=3 else 0);X['alt'].append(1. if h=='COL' else 0.)
    rf=RF.get(r.gid,[]); v=[rp[x] for x in rf]; X['refp'].append(np.mean([q[0]/(q[1]+40) for q in v]) if v else 0.); v=[rg[x] for x in rf]; X['refg'].append(np.mean([q[0]/(q[1]+60) for q in v]) if v else 0.)
    q=ven[h];X['ven'].append(q[0]/(q[1]+40))
    for t,p in((h,'h'),(a,'a')): z=fin[t];X['fin'+p].append(z[0]/(z[1]+60)); f=form[t][-10:];X['for'+p].append(np.mean(f) if len(f)>=5 else 0.)
    d0=h2h.get((min(h,a),max(h,a),s)); X['h2h'].append((d0 if h<a else -d0) if d0 is not None else 0.)
    # after the game
    pen=r.r_h_xp+r.r_a_xp; tg=r.hg+r.ag; xs_=r.r_h_x+r.r_a_x; ep=getattr(r,'_pen',None)
    pp=B.at[r.Index,'h_pen_0.02']+B.at[r.Index,'a_pen_0.02']
    for x in rf: q=rp[x];q[0]=q[0]*.995+(Zx.at[r.gid,'r_h_xp']+Zx.at[r.gid,'r_a_xp'])-pp*.1;q[1]=q[1]*.995+1; q=rg[x];q[0]=q[0]*.995+(tg-(B.at[r.Index,'h_x_0.04']+B.at[r.Index,'a_x_0.04']));q[1]=q[1]*.995+1
    q=ven[h];q[0]=q[0]*.99+(tg-xs_);q[1]=q[1]*.99+1
    for t,o,gf,xf in((h,a,r.r_h_g,r.r_h_x),(a,h,r.r_a_g,r.r_a_x)):
        z=fin[t];z[0]=z[0]*.985+gf-xf;z[1]=z[1]*.985+1;form[t].append(gf-xf)
    at[h]=h;at[a]=h;trip[a]+=1;trip[h]=0;stand[h]+=1;stand[a]=0;h2h[(min(h,a),max(h,a),s)]=(1 if (r.y==1)==(h<a) else -1)
for k,v in X.items(): B['e_'+k]=np.array(v,float)
B['e_find']=B.e_finh-B.e_fina;B['e_fins']=B.e_finh+B.e_fina;B['e_ford']=B.e_forh-B.e_fora;B['e_ixs']=B.h_ix+B.a_ix;B['e_miss']=B.h_miss-B.a_miss
base=['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gke','d_pk','d_ix','b2h','b2a','r3h','r3a','pog']
def pred(c,first=2015,y='y'):
    p=pd.Series(np.nan,B.index); K=B.y.notna()&B[c].notna().all(axis=1)
    for s in range(first,2028):
        tr=B[(B.s<s)&(B.s>=2011)&(B.gn>=5)&K];te=B[(B.s==s)&K];p[te.index]=make_pipeline(StandardScaler(),LogisticRegression(C=.05)).fit(tr[c],tr.y).predict_proba(te[c])[:,1]
    return p
a=B.y.notna()&(B.s.between(2015,2019));b=B.y.notna()&(B.s>=2020); p0=pred(base); L=lambda p,k:1e4*ll(p[k],B.y[k]); print('MONEYLINE change in log loss x10000 (minus = better): 2015-19 | 2020-27'); print('base',round(L(p0,a),1),round(L(p0,b),1))
for nm,c in {'travel km':['e_kmh','e_kma'],'time zones':['e_tz','e_tza'],'trip and home stand':['e_tripa','e_standh','e_frome'],'altitude':['e_alt'],'referees':['e_refp'],'finishing':['e_find'],'form vs shots':['e_ford'],'last meeting':['e_h2h'],'missing players':['e_miss'],'tonight lineup':['d_pa'],'actual goalie':['d_gk'],'market memory':['mk0.15']}.items():
    p=pred(base+c); print(f'  {nm:22}',round(L(p,a)-L(p0,a),1),'|',round(L(p,b)-L(p0,b),1))
# totals
B['tg']=B.hg+B.ag+((B.hg==B.ag)&~B.po.astype(bool))*1.; 
for k in('x5a_0.03','x5a_0.07','f5a_0.04','g5_0.02','xp_0.02','x_0.04','g_0.025','g_0.06','hd_0.03','pen_0.02','gke','gk','ix','pk','pa'): B['s_'+k]=B['h_'+k]+B['a_'+k]
B['b2']=B.b2h+B.b2a; B['lg40']=B.tg.shift().rolling(200,min_periods=50).mean(); B['pf']=B.po.astype(float)
C=['s_x5a_0.03','s_x5a_0.07','s_f5a_0.04','s_g5_0.02','s_xp_0.02','s_x_0.04','s_g_0.025','s_g_0.06','s_hd_0.03','s_pen_0.02','s_gke','s_ix','b2','lg40','pf']
B['mkt_t']=0.; mt=collections.defaultdict(float);lv=5.5;o_=[]
for r in B.itertuples():
    o_.append(lv+mt[r.h]+mt[r.a]); 
    if r.ct==r.ct and 4<r.ct<9: e=r.ct-o_[-1];mt[r.h]+=.08*e;mt[r.a]+=.08*e;lv+=.01*e
B['mkt_t']=o_
def predt(c):
    p=pd.Series(np.nan,B.index);K=B[c].notna().all(axis=1)&B.tg.notna()
    for s in range(2015,2028):
        tr=B[(B.s<s)&(B.s>=2011)&K];te=B[(B.s==s)&K];p[te.index]=make_pipeline(StandardScaler(),PoissonRegressor(alpha=1.)).fit(tr[c],tr.tg).predict(te[c])
    return p
dv=lambda p,k:1e4*np.mean(p[k]-B.tg[k]*np.log(p[k])); q0=predt(C); print('\nTOTAL GOALS change in miss x10000'); print('base',round(dv(q0,a),1),round(dv(q0,b),1))
for nm,c in {'travel':['e_kmh','e_kma'],'time zones':['e_tz'],'altitude':['e_alt'],'referees: penalties':['e_refp'],'referees: goals':['e_refg'],'rink scorer':['e_ven'],'finishing':['e_fins'],'actual goalies':['s_gk'],'tonight lineup':['s_pa'],'market memory':['mkt_t'],'trip':['e_tripa','e_standh']}.items():
    p=predt(C+c); print(f'  {nm:22}',round(dv(p,a)-dv(q0,a),1),'|',round(dv(p,b)-dv(q0,b),1))
B.to_pickle('B3.pkl')
