from lib import *
d,Ms,B=pd.read_pickle('t3.pkl'); yr=d.season.values; F=(d.tc*10+72).values; dome=d.dome.values==1; mo=d.date.dt.month.values
for bk in('fd','cz','mg','b3','br'):
    L,ov,un=d[f'{bk}_o_tot'],d[f'{bk}_o_ov'],d[f'{bk}_o_un']; x=L-d['T']; B[bk+' under']=np.where(L.isna()|un.isna(),np.nan,np.where(x>0,pay(un),np.where(x<0,-1,0)))
U,Uc=B['under']; Fd=B['fd under']
def s(k,l,u=U): k=k&~np.isnan(u); show(u[k],yr[k],l)
out=~dome
print('COLD UNDERS at the DraftKings opener (outdoor, first-pitch temp)'); 
for a,b in((0,45),(45,50),(50,55),(55,60),(60,65),(65,70),(70,80),(80,90),(90,130)): s(out&(F>=a)&(F<b),f'{a}-{b}F')
for t in(50,55,58,60,62,65): s(out&(F<t),f'under {t}F, DK open'); s(out&(F<t),f'   same, DK close',Uc); s(out&(F<t),f'   FanDuel open',Fd)
c=out&(F<60)
for l,k in(('Apr',mo<=4),('May',mo==5),('Jun on',mo>=6),('night',d.night.values),('day',~d.night.values),('wind in',d.wi.values>0),('wind out',d.wo.values>0),('low total <=8',d.dk_o_tot.values<=8),('total 8.5+',d.dk_o_tot.values>=8.5)): s(c&k,'  <60F '+l)
print('\nWITH: good road bats (top fifth, last-games wOBA)'); q=np.nanquantile(d.ao_w[yr<=2023],[.6,.8]); hq=np.nanquantile(d.ho_w[yr<=2023],[.6,.8])
for t in(55,60,65): s(out&(F<t)&(d.ao_w>=q[1]).values,f'<{t}F good road bats'); s(out&(F<t)&(d.ho_w>=hq[1]).values,f'<{t}F good home bats'); s(out&(F<t)&(d.ao_w<q[1]).values&(d.ho_w<hq[1]).values,f'<{t}F neither')
s((d.ao_w>=q[1]).values,'good road bats, any temp')
print('\nwalk-prone home starter'); h=np.nanquantile(d.hs_bb[yr<=2023],.8); s(c&(d.hs_bb>=h).values,'<60F'); s(c&(d.hs_bb<h).values,'<60F other')
print('\nFORECAST ERROR, <60F and <60F + good road bats, 40 draws, +-4F'); r=np.random.default_rng(3)
for l,k0 in(('<60F',out),('<60F + good road bats',out&(d.ao_w>=q[1]).values)):
    R=[]
    for i in range(40):
        k=k0&(F+r.normal(0,4,len(F))<60)&~np.isnan(U); R.append([U[k].sum(),k.sum()]+[U[k&(yr==y)].sum() for y in range(2021,2027)]); 
    R=np.mean(R,0); print(l,R[1].round(),R[0].round(1),f'{100*R[0]/R[1]:+.1f}%',R[2:].round(1))
print('\nheat / wind overs at the opener'); O=B['over'][0]
s(out&(F>=85),'85F+ over',O); s(out&(F>=90),'90F+ over',O); s(d.wo.values>=1.2,'12+ mph out over',O); s((d.wo.values>=1)&(F>=75),'10+ out and 75F+ over',O); s((d.wi.values>=1),'10+ in, under'); s((d.wi.values>=1)&(F<65),'10+ in and <65F under'); s((d.wwo.values>=1),'Wrigley out 10+ over',O); s((d.wwi.values>=.8),'Wrigley in 8+ under')
# overlap with the tracked model
