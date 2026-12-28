import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t7.py').read())
# what the site can count live: starts / batters faced this season and last
pa=pd.read_parquet('pa.parquet',columns=['game_id','season','pitcher','starter']); s=pa.groupby(['pitcher','season','game_id']).agg(bf=('starter','size'),st=('starter','max')).reset_index(); s['date']=pd.to_datetime(s.game_id.str[3:11]); s=s.sort_values(['date','game_id'])
by={p:(v.date.values,v.bf.values,v.st.values) for p,v in s.groupby('pitcher')}
def cnt(p,dt):
    v=by.get(p); 
    if v is None: return 0,0,0,0
    m=v[0]<np.datetime64(dt); y=(v[0].astype('datetime64[Y]').astype(int)+1970)
    return v[1][m].sum(), v[2][m].sum(), v[2][m&(y==dt.year)].sum(), v[1][m&(y>=dt.year-1)].sum()
Q=pd.DataFrame([cnt(p,t) for p,t in zip(d.hsp,d.date)],columns=['cbf','cst','sst','bf2'],index=d.index)
for l,k in (('career starts <= 5',Q.cst<=5),('career starts <= 10',Q.cst<=10),('career starts <= 20',Q.cst<=20),('BF this+last season <= 150',Q.bf2<=150),('<= 200',Q.bf2<=200),('<= 250',Q.bf2<=250),('<= 300',Q.bf2<=300),('<= 400',Q.bf2<=400),('experienced (career 30+ starts) but <=250 lately',(Q.cst>=30)&(Q.bf2<=250)),('starts this season <=2, not April',(Q.sst<=2)&(d.date.dt.month>=5))):
    k=k.values&dan; show(uo[k&new],yr[k&new],l+' +DAN open'); show(und[k&ok],yr[k&ok],'     old')
k0=(Q.bf2<=250).values
for l,k in (('home team DAN only',(d.h_dan==1)&(d.a_dan==0)),('road DAN only',(d.a_dan==1)&(d.h_dan==0)),('both',(d.a_dan==1)&(d.h_dan==1)),('Apr-May',dan&(d.date.dt.month<=5)),('Jun on',dan&(d.date.dt.month>=6)),('total 8.5+',dan&(d.dk_o_tot.fillna(d.c_tot)>=8.5)),('total 8-',dan&(d.dk_o_tot.fillna(d.c_tot)<=8))): k=k.values&k0; show(uo[k&new],yr[k&new],'  '+l); show(und[k&ok],yr[k&ok],'     old')
x2=(d['T']-d.dk_o_tot).values; print('overs same spot'); k=k0&dan; oo=np.where(x2>0,pay(d.dk_o_ov),np.where(x2<0,-1,0)); show(oo[k&new],yr[k&new],'over')
rng=np.random.default_rng(1); u=uo[k&new]; print('95% new',np.percentile([rng.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5]).round(3)); u=np.r_[u,und[k&ok]]; print('all',len(u),u.sum().round(1),u.mean().round(3),'95%',np.percentile([rng.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5]).round(3))
