import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('tests.py').read())
def ci(u):
    u=u[~np.isnan(u)]; r=np.random.default_rng(0); return np.percentile([r.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5]).round(3)
d=D['nfl'];s=d.s; k=lambda m,u,t:show(np.asarray(u)[np.asarray(m)],s[m],t); wk=pd.Series(np.maximum(d.hn,d.an)+1)
print('NFL dogs by size, close / open / moneyline')
for a,b in((.5,1.5),(2,2.5),(3,3),(3.5,4.5),(5,7),(7.5,15)): k((d.sp.abs()>=a)&(d.sp.abs()<=b),side(d,d.sp>0),f'close +{a} to +{b}')
for a,b in((.5,3),(3.5,7)): k((d.spo.abs()>=a)&(d.spo.abs()<=b),side(d,d.spo>0,'o'),f'open +{a} to +{b}'); k((d.sp.abs()>=a)&(d.sp.abs()<=b),ml(d,d.sp>0),f'moneyline +{a} to +{b}')
m=(d.sp.abs()>=.5)&(d.sp.abs()<=3); u=side(d,d.sp>0); k(m,u,'dogs +3 or less'); print('   95%',ci(u[m])); k(m&(wk<=2),u,'  weeks 1-2'); k(m&(wk>=3),u,'  week 3'); k(m&(d.sp>0),u,'  home dogs'); k(m&(d.sp<0),u,'  road dogs'); k((d.sp!=0)&(wk<=2),u,'all dogs weeks 1-2'); print('   95%',ci(u[(d.sp!=0)&(wk<=2)]))
ov=bet(d,'over'); print('NFL overs by total')
for a,b in((30,34.5),(35,35.5),(36,36.5),(37,37.5),(38,38.5),(39,45)): k((d.tot>=a)&(d.tot<=b),ov,f'over {a}-{b}')
k(d.toto<37,bet(d,'over','o'),'over at the open, under 37'); print('   95% close',ci(ov[d.tot<37])); k((d.tot<37)&(wk==1),ov,'  week 1');k((d.tot<37)&(wk==2),ov,'  week 2');k((d.tot<37)&(wk>=3),ov,'  week 3')
d=D['mlb'];s=d.s; un=bet(d,'under'); az=d.h.isin(AZ); print('MLB'); 
for a,b in((6,8.5),(9,9.5),(10,10.5),(11,11.5),(12,16)): k((d.tot>=a)&(d.tot<=b)&az,un,f'Arizona under {a}-{b}'); k((d.tot>=a)&(d.tot<=b)&~az,un,f'Florida under {a}-{b}')
m=d.tot>=11; print('   95% 11+',ci(un[m]),'95% AZ',ci(un[az])); k((d.toto>=11),bet(d,'under','o'),'under 11+ at open'); k((d.toto>=10.5)&az,bet(d,'under','o'),'Arizona 10.5+ open'); print(d[az].groupby('s').venue.first().to_dict(), d[az].un.describe()[['mean','min','max']].to_dict())
q=d.mlh>d.mla; p=np.where(q,d.mlh,d.mla); m=pd.Series((p>=100)&(p<125)&(d.mlh!=d.mla)); k(m,ml(d,q),'small dogs +100 to +124'); k(m&~q,ml(d,q),'  road');k(m&q,ml(d,q),'  home')
d=D['nhl'];s=d.s; un=bet(d,'under'); print('NHL'); k(d.tot==6.5,un,'under 6.5'); print('   95%',ci(un[d.tot==6.5])); k(d.toto==6.5,bet(d,'under','o'),'under 6.5 at the open'); k(d.tot>=6,un,'under 6+'); 
for bk in('58','100','41'): k((d.tot==6.5)&(d.bk==bk),un,f'  book {bk}')
k((d.tot==6.5)&(d.un>=-115),un,'  -115 or better'); k((d.tot==6.5)&(d.un<-115),un,'  worse than -115')
d=D['nba'];s=d.s; u=side(d,d.sp>0); g=np.maximum(d.hn,d.an)+1; print('NBA'); k((d.sp.abs()<=6.5)&(d.sp!=0),u,'dogs +6.5 or less'); print('   95%',ci(u[(d.sp.abs()<=6.5)&(d.sp!=0)])); k((d.spo.abs()<=6.5)&(d.spo!=0),side(d,d.spo>0,'o'),'  at the open'); k((d.sp.abs()<=6.5)&(d.sp!=0)&(d.sp>0),u,'  home dogs');k((d.sp.abs()<=6.5)&(d.sp<0),u,'  road dogs'); k((d.hoff==1)|(d.aoff==1),bet(d,'over'),'over, a team on a back-to-back'); k(g>=5,u,'game 5+ dogs')
