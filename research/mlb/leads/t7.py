import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t5.py').read().split("F=(d.tc*10+72).values")[0])
F=(d.tc*10+72).values; out=d.dome.values==0; new=~old&d.dk_o_tot.notna().values&d.dk_o_un.notna().values; xo=(d['T']-d.dk_o_tot).values; uo=np.where(xo<0,pay(d.dk_o_un),np.where(xo>0,-1,0)); xc=(d['T']-d.dk_c_tot).values; nc=~old&d.dk_c_tot.notna().values&d.dk_c_un.notna().values; uc=np.where(xc<0,pay(d.dk_c_un),np.where(xc>0,-1,0)); nf=~old&d.fd_o_tot.notna().values&d.fd_o_un.notna().values; xf=(d['T']-d.fd_o_tot).values; uf=np.where(xf<0,pay(d.fd_o_un),np.where(xf>0,-1,0))
def allv(l,k): show(uo[k&new],yr[k&new],l+' | DK open'); show(uc[k&nc],yr[k&nc],'     DK close'); show(uf[k&nf],yr[k&nf],'     FD open'); show(und[k&ok],yr[k&ok],'     2011-20 close')
hn=d.hs_n.values; an=d.as_n.values; lo=np.nanquantile(hn[a],.2); print('home starter workload cut (decayed batters faced)',round(lo)); dan=((d.a_dan+d.h_dan)>=1).values
allv('new-ish home starter + day after night',(hn<=lo)&dan)
for c in(60,120,200,300,450): show(uo[(hn<=c)&dan&new],yr[(hn<=c)&dan&new],f'  home starter <= {c}'); show(und[(hn<=c)&dan&ok],yr[(hn<=c)&dan&ok],f'     old')
allv('new-ish ROAD starter + day after night',(an<=lo)&dan); allv('day after night, any',dan); allv('day after night, veteran home starter',dan&(hn>lo)); allv('new-ish home starter, not DAN',(hn<=lo)&~dan); allv('new-ish home starter, day game',(hn<=lo)&~d.night.values)
rel=((d.ao_w-d.groupby('season').ao_w.transform('mean'))/d.groupby('season').ao_w.transform('std')).values
allv('<65F, top road bats (.84 SD)',out&(F<65)&(rel>=.84)); allv('Wrigley wind in 8+',(d.wwi>=.8).values); allv('Wrigley wind in 10+',(d.wwi>=1).values); allv('Wrigley wind in 5+',(d.wwi>=.5).values)
xw=(d.wwo>=1).values; oo=np.where(xo>0,pay(d.dk_o_ov),np.where(xo<0,-1,0)); show(oo[xw&new],yr[xw&new],'Wrigley out 10+ over open'); show(ovr[xw&ok],yr[xw&ok],'    old close')
