import io,contextlib
src=open('t3.py').read()
# same conditions built for every season, thresholds as set on 2021-23
src=src.replace("d=g[g.season.between(2021,2026)].copy(); yr=d.season.values; a=yr<=2023","d=g[g.season.between(2011,2026)].copy(); yr=d.season.values; a=(yr<=2023)&(yr>=2021)")
with contextlib.redirect_stdout(io.StringIO()): exec(src[:src.index("def tot(w,o_)")])
old=(yr<=2020)&(yr>=2011); M_=(d.hr-d.ar).values
x=(d['T']-d.c_tot).values; ok=d.c_tot.between(5,16).values&old; und=np.where(x<0,100/110,np.where(x>0,-1,0)); ovr=np.where(x>0,100/110,np.where(x<0,-1,0)); okm=old&(M_!=0)&d.c_mlh.abs().ge(100).values&d.c_mla.abs().ge(100).values; hm=np.where(M_>0,pay(d.c_mlh),-1);rm=np.where(M_<0,pay(d.c_mla),-1)
OU={'over':(ovr,ok),'under':(und,ok),'home ML':(hm,okm),'road ML':(rm,okm)}
for k,(u,o) in OU.items(): show(u[o],np.full(o.sum(),2020),f'2011-20 close, blind {k}')
R=pd.read_pickle('R_open.pkl'); R['T']=R.t1+R.t2; C=R[(R.t1>1)&(R.t2>1)&R.mkt.isin(OU)].sort_values('T',ascending=False); rows=[]
one=np.ones(len(d),bool)
for r in C.itertuples():
    u,o=OU[r.mkt]; k=Ms[r.a]&(Ms[r.b] if r.b else one)&o; n=k.sum()
    if n>=60: rows.append((r.mkt,r.a,r.b,int(r.n1+r.n2),100*(r.n1*r.r1+r.n2*r.r2)/(r.n1+r.n2),r.t1,r.t2,n,100*u[k].mean(),u[k].mean()/u[k].std()*n**.5))
Z=pd.DataFrame(rows,columns='mkt a b n_new roi_new t1 t2 n_old roi_old t_old'.split()); print(len(Z),'rules good in both 2021-23 and 2024-26. In 2011-20 at the close: average',round(np.average(Z.roi_old,weights=Z.n_old),1),'won',round(100*(Z.roi_old>0).mean())); print(Z.groupby('mkt').agg(rules=('a','size'),old=('roi_old','mean'),won=('roi_old',lambda v:(v>0).mean())).round(2).to_string()); print(Z[Z.t_old>1.0].sort_values('t_old',ascending=False).round(2).head(30).to_string())
F=(d.tc*10+72).values; out=d.dome.values==0; q=.0
aw=d.ao_w; thr=np.nanquantile(aw[a],.8); rel=(aw-d.groupby('season').ao_w.transform('mean'))/d.groupby('season').ao_w.transform('std'); print('road-bats cut',round(thr,4),'share',(aw>=thr).groupby(yr).mean().round(2).to_dict())
new=~old&d.dk_o_tot.notna().values&d.dk_o_un.notna().values; xo=(d['T']-d.dk_o_tot).values; uo=np.where(xo<0,pay(d.dk_o_un),np.where(xo>0,-1,0))
for l,k in [(f'<{t}F, bats >= fixed cut',out&(F<t)&(aw>=thr).values) for t in(55,60,65,68,72)]+[(f'<{t}F, bats {z}+ SD above that season',out&(F<t)&(rel>=z).values) for t in(60,65,70) for z in(.5,.84,1.1)]+[('<65F, home bats .84+',out&(F<65)&(((d.ho_w-d.groupby('season').ho_w.transform('mean'))/d.groupby('season').ho_w.transform('std'))>=.84).values),('<65F any',out&(F<65)),('Wrigley in 8+',(d.wwi>=.8).values),('Wrigley out 10+ (over)',(d.wwo>=1).values)]:
    if 'over' in l: show(np.where(xo>0,pay(d.dk_o_ov),np.where(xo<0,-1,0))[k&new],yr[k&new],l+' | open'); show(ovr[k&ok],yr[k&ok],'    2011-20 close')
    else: show(uo[k&new],yr[k&new],l+' | open'); show(und[k&ok],yr[k&ok],'    2011-20 close')
