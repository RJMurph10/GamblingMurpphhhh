import io,contextlib
s=open('t9.py').read(); 
with contextlib.redirect_stdout(io.StringIO()): exec(s[:s.index("two(az,u,z.s,'BASE")])
def Y(u,s,l):
    d=pd.DataFrame({'s':np.asarray(s),'u':np.asarray(u,float)}).dropna(); g=d.groupby('s').u; print(l,{int(k):(round(v,1),f'{(q>0).sum()}-{(q<0).sum()}') for (k,v),(_,q) in zip(g.sum().items(),g)},'total',round(d.u.sum(),1))
M=az&~feb; Y(u[M],z.s[M],'AZ')
z=pd.read_pickle('sl.pkl'); a=z.sp.abs(); m=(a>=3)&(a<=6.5); Y(side(z,z.sp>0)[m],z.s[m],'SL +3..6.5'); m=a>0; Y(side(z,z.sp>0)[m],z.s[m],'SL all dogs')
for lo,hi in((2.5,6.5),(3.5,6.5),(3,6),(3,8.5)): m=(a>=lo)&(a<=hi); Y(side(z,z.sp>0)[m],z.s[m],f'SL {lo}-{hi}')
z=fr('nhl',range(2021,2026)); n=np.maximum(z.hn,z.an); m=z.tot==6.5; Y(bet(z,'under')[m],z.s[m],'NHL 6.5'); m&=n<=3; Y(bet(z,'under')[m],z.s[m],'NHL 6.5 g1-3')
z=fr('nfl',[2018,2019,2021,2022,2023,2024,2025,2026]); a=z.sp.abs(); wk=np.maximum(z.hn,z.an); fin=(z.s.isin([2018,2019])&(wk>=4))|(~z.s.isin([2018,2019])&(wk>=3)); m=(a>=.5)&(a<=3)&~fin; Y(side(z,z.sp>0)[m],z.s[m],'NFL')
