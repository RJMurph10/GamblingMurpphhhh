import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t9.py').read())
u=np.where(new,uo,np.where(ok,und,np.nan)); has=new|ok; L=np.where(new,d.dk_o_tot,d.c_tot); un=np.where(new,d.dk_o_un,-110.); era=np.select([yr<=2015,yr<=2020],['11-15','16-20'],'21-26')
g4=pd.read_pickle('G3.pkl').set_index('game_id'); mk=(g4.mk_a+g4.mk_h).reindex(d.game_id).values; wx=2*g4.mk_w.reindex(d.game_id).values; ft=np.where(new,d.o_ft,d.c_ft); gap=.1607*(mk-ft)+.3989*wx-.0608
def line(k): 
    k=k&has; n=k.sum(); 
    if n==0: return 'none'
    return f'{(u[k]>0).sum()}-{(u[k]<0).sum()} {u[k].sum():+.1f}u {100*u[k].mean():+.1f}% ('+' '.join(f'{100*u[k&(era==e)].mean():+.0f}%/{(k&(era==e)).sum()}' for e in('11-15','16-20','21-26') if (k&(era==e)).sum())+')'
def cuts(name,base,F):
    print(f'\n{name}: {line(base)}')
    for l,f in F.items(): f=np.asarray(f); print(f'  {l:34s} keep {line(base&f):62s} | drop {line(base&~f)}')
mo=d.date.dt.month.values; C=lambda c:np.nan_to_num(d[c].values.astype(float),nan=np.nan)
def F(): return {'total 8+':L>=8,'total 8.5+':L>=8.5,'total 9+':L>=9,'our totals model leans under':gap<0,'model leans under .05+':gap<-.05,'below 80F or roof':(d.tc.values*10+72<80)|(d.dome.values==1),'no wind out 8+':~(d.wo.values>=.8),'from June':mo>=6,'before Sept':mo<9,'home team underdog':np.where(new,d.o_ph,d.c_ph)<.5,'home favorite':np.where(new,d.o_ph,d.c_ph)>=.5,'road starter not new':an>200,'park not hitter (pf low 70%)':d.pf.values<=np.nanquantile(d.pf.values[a],.7),'home pen above avg':d.hp_w.values<=np.nanmedian(d.hp_w.values),'home starter lefty? n/a':L>0,'under not dearer than -115':un>=-115}
cuts('1 NEW HOME STARTER, DAN, day',(Q.cst<=10).values&dan,F())
cuts('4 STRONG ROAD BATS <65F',out&(F_:=(d.tc*10+72).values<65)&(rel>=.84),F()|{'top bats 1.1 SD':rel>=1.1,'below 60F':d.tc.values*10+72<60,'home starter ok (woba low half)':d.hs_w.values<=np.nanmedian(d.hs_w.values),'night':d.night.values})
cuts('5 WRIGLEY IN 5+',(d.wwi>=.5).values,F()|{'below 70F':d.tc.values*10+72<70,'below 65F':d.tc.values*10+72<65,'8+ mph':d.wwi.values>=.8})
A_=(Q.cst<=10).values&dan
for e in ('season by season, lead 1 total 8.5+',): show(u[A_&has&(L>=8.5)],yr[A_&has&(L>=8.5)],'lead 1, 8.5+'); show(u[A_&has&(L>=8)],yr[A_&has&(L>=8)],'lead 1, 8+')
for t in (7.5,8,8.5,9,9.5,10): k=A_&has&(L>=t)&(L<t+.5); print(t,line(k))
