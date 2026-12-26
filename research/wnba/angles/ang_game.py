import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
F=pd.read_pickle('F.pkl'); F['m']=F.hs-F.as_; F['T']=F.hs+F.as_; F['mon']=F.t.dt.tz_convert('America/New_York').dt.month; F['po']=F.type==3; F['nat']=F.broadcast_market.eq('national'); F['att']=pd.to_numeric(F.attendance,errors='coerce'); lm=F.groupby('s').ct.transform('mean'); reg=~F.po; ex={(2025,'GS'),(2026,'TOR'),(2026,'POR')}; F['hex']=[(s,t) in ex for s,t in zip(F.s,F.h)]; F['aex']=[(s,t) in ex for s,t in zip(F.s,F.a)]; ob=lambda v:v.fillna(False).astype(bool)
D=F; a,h=F.aage,F.hage; bigT=F.ct-lm
# each team-side spot: mask when it applies to the HOME team, mask when it applies to the ROAD team. Test "bet on this team"
TS={
'travel 1500+ mi since last game':(F.hmi>=1500,F.ami>=1500),'travel 2000+ mi':(F.hmi>=2000,F.ami>=2000),'2+ time zones east':(F.htz>=2,F.atz>=2),'2+ time zones west':(F.htz<=-2,F.atz<=-2),'long trip on 1 day rest or less':((F.hmi>=1000)&(F.hrest<=2.2),(F.ami>=1000)&(F.arest<=2.2)),'3000+ mi in last week':(F.hmi7>=3000,F.ami7>=3000),
'crossed Canada border':(F.hbord==1,F.abord==1),'plays in/for Toronto':((F.h=='TOR'),(F.a=='TOR')),
'back-to-back':(F.hrest<=1.4,F.arest<=1.4),'3rd game in 4 days':(F.hg4>=3,F.ag4>=3),'4th game in 7 days':(F.hg7>=4,F.ag7>=4),'5+ days rest':(F.hrest>=5,F.arest>=5),'rest edge 2+ days':(F.hrest-F.arest>=1.8,F.arest-F.hrest>=1.8),'off overtime':(F.hot==1,F.aot==1),'home after 3+ road / 4th+ road':((F.hrun==1)&(F.hmi>300),(F.arun>=4)),'long home stand 4+':(F.hrun>=4,F.hrun<-1),
'old team (30.5+)':(h>=30.5,a>=30.5),'young team (<26.5)':(h<26.5,a<26.5),'3+ yrs older':(h-a>=3,a-h>=3),'3+ yrs younger':(a-h>=3,h-a>=3),'old team, tired (b2b or 3 in 4)':((h>=29.5)&((F.hrest<=1.4)|(F.hg4>=3)),(a>=29.5)&((F.arest<=1.4)|(F.ag4>=3))),'young team, tired':((h<27.5)&((F.hrest<=1.4)|(F.hg4>=3)),(a<27.5)&((F.arest<=1.4)|(F.ag4>=3))),'old team, rested 4+':((h>=29.5)&(F.hrest>=4),(a>=29.5)&(F.arest>=4)),'old team late season':((h>=29.5)&(F.mon>=8)&reg,(a>=29.5)&(F.mon>=8)&reg),'old team in playoffs':((h>=29.5)&F.po,(a>=29.5)&F.po),'young team early season':((h<27.5)&(F.mon<=6),(a<27.5)&(F.mon<=6)),
'2+ college teammate pairs':(F.hcolp>=2,F.acolp>=2),'3+ college teammate pairs':(F.hcolp>=3,F.acolp>=3),'more college pairs than opp':(F.hcolp-F.acolp>=2,F.acolp-F.hcolp>=2),
'tallest big 6-7+ ':(F.htall>=79,F.atall>=79),'tall edge 3+ in at center':(F.htall-F.atall>=3,F.atall-F.htall>=3),'team taller by 1+ in':(F.hht-F.aht>=1,F.aht-F.hht>=1),'30%+ minutes foreign-born':(F.hintl>=.3,F.aintl>=.3),'intl team, May':((F.hintl>=.25)&(F.mon==5),(F.aintl>=.25)&(F.mon==5)),
'new roster (low games together)':((F.hcont<=6)&(F.hn>=8),(F.acont<=6)&(F.an>=8)),'expansion team':(F.hex,F.aex),'opp is expansion':(F.aex,F.hex),
'regulars out 40+ min':(F.hout>=40,F.aout>=40),'regulars out 60+ min':(F.hout>=60,F.aout>=60),'opp missing 40+':(F.aout>=40,F.hout>=40),
'lost last by 20+':(F.hlm<=-20,F.alm<=-20),'won last by 20+':(F.hlm>=20,F.alm>=20),'win streak 4+':(F.hstr>=4,F.astr>=4),'losing streak 4+':(F.hstr<=-4,F.astr<=-4),'lost last meeting':(F.reva==1,F.revh==1),'lost last meeting by 15+':((F.reva==1)&(F.mm>=15),(F.revh==1)&(F.mm>=15)),'same opp as last game':(F.hsame==1,F.asame==1),
'favorite 10+':(F.cs<=-10,F.cs>=10),'underdog 10+':(F.cs>=10,F.cs<=-10),'favorite 3-6.5':(F.cs.between(-6.5,-3),F.cs.between(3,6.5)),'underdog 3-6.5':(F.cs.between(3,6.5),F.cs.between(-6.5,-3)),'national TV':(F.nat,F.nat&False),'crowd 15,000+':(F.att>=15000,F.att<-1),'crowd under 6,000':(F.att<6000,F.att<-1),'matinee (before 3 ET)':(F.mb<15,F.mb<-1),
}
R=[]
def add(l,k,w,push,sd):
    ok=k&~push; n=ok.sum()
    if n<60: return
    roi=lambda q:(w[q].mean()*210/110-1)*100 if q.sum() else np.nan
    e=ok&(F.s<=2023); c=ok&(F.s>=2024); by=[roi(ok&(F.s==s)) for s in range(2021,2027) if (ok&(F.s==s)).sum()>=10]
    p=w[ok].mean(); R.append((l,sd,n,round(p*100,1),round(roi(ok),1),round((p-.5)/np.sqrt(.25/n),1),int(e.sum()),round(roi(e),1),int(c.sum()),round(roi(c),1),sum(v>0 for v in by),len(by)))
def side(l,H,A,c,sd):
    H,A=ob(H),ob(A); r=F.m+F[c]; has=F[c].notna()
    both=pd.concat([pd.DataFrame({'k':H&~A,'w':r>0,'p':(r==0)|~has}),pd.DataFrame({'k':A&~H,'w':r<0,'p':(r==0)|~has})]); return both
def run(c,sd):
    global F
    for l,(H,A) in TS.items():
        b=side(l,H,A,c,sd); S=pd.concat([D.s,D.s]).values; b=b.reset_index(drop=True); FF=F; F=pd.DataFrame({'s':S}); add(l,b.k,b.w,b.p,sd); F=FF
run('cs','close'); run('os','open'); G1=pd.DataFrame(R,columns='spot line n hit roi z n1 roi21_23 n2 roi24_26 pos seas'.split()); print('SPREADS',len(G1),'checks; |z|>2:',(G1.z.abs()>2).sum(),'expected by luck',round(len(G1)*.046))
C=G1[G1.line=='close']; print(C[(C.roi21_23>0)&(C.roi24_26>0)].sort_values('z',ascending=False).to_string(index=False)); print('fade side (hit under 47.6 both halves)'); print(C[(C.roi21_23<-9)&(C.roi24_26<-9)].sort_values('z').to_string(index=False)); print('OPEN 2024-26 best'); print(G1[G1.line=='open'].sort_values('z',ascending=False).head(7)[['spot','n','hit','roi','z','pos','seas']].to_string(index=False)); print(G1[G1.line=='open'].sort_values('z').head(5)[['spot','n','hit','roi','z','pos','seas']].to_string(index=False))
# totals
R=[]; TT={'either long travel 1500+':(F.hmi>=1500)|(F.ami>=1500),'road team 2000+ mi':F.ami>=2000,'both b2b or 3in4':((F.hrest<=1.4)|(F.hg4>=3))&((F.arest<=1.4)|(F.ag4>=3)),'either b2b':(F.hrest<=1.4)|(F.arest<=1.4),'both rested 4+':(F.hrest>=4)&(F.arest>=4),'both old 29.5+':(h>=29.5)&(a>=29.5),'both young <27.5':(h<27.5)&(a<27.5),'old and tired either':TS['old team, tired (b2b or 3 in 4)'][0]|TS['old team, tired (b2b or 3 in 4)'][1],'two tall centers 6-6+':(F.htall>=78)&(F.atall>=78),'big height gap at center 4+':(F.htall-F.atall).abs()>=4,'many college pairs both':(F.hcolp+F.acolp>=4),'new rosters both':(F.hcont<=8)&(F.acont<=8)&(F.hn>=8),'expansion team in game':F.hex|F.aex,'border game Toronto':(F.h=='TOR')|(F.a=='TOR'),'regulars out both 25+':(F.hout>=25)&(F.aout>=25),'regulars out 60+ either':(F.hout>=60)|(F.aout>=60),'nobody out':(F.hout.fillna(0)==0)&(F.aout.fillna(0)==0),'off OT either':(F.hot==1)|(F.aot==1),'first 5 games':(F.hn<5)|(F.an<5),'May':F.mon==5,'June':F.mon==6,'July':F.mon==7,'August':F.mon==8,'Sept+ reg':(F.mon>=9)&reg,'playoffs':F.po,'3rd+ meeting':(F.meet>=2)&reg,'same opp again':F.hsame==1,'line 10+':F.cs.abs()>=10,'line <=3':F.cs.abs()<=3,'total high (+7 vs avg)':bigT>=7,'total low (-7)':bigT<=-7,'matinee':F.mb<15,'national TV':F.nat,'crowd 15,000+':F.att>=15000,'both on losing streak':(F.hstr<=-2)&(F.astr<=-2),'both intl heavy':(F.hintl>=.25)&(F.aintl>=.25)}
for l,k in TT.items():
    for c,n in(('ct','close'),('ot','open')):
        r=F['T']-F[c]; add(l+' OVER',ob(k),r>0,(r==0)|F[c].isna(),n); add(l+' UNDER',ob(k),r<0,(r==0)|F[c].isna(),n)
G2=pd.DataFrame(R,columns=G1.columns); C=G2[G2.line=='close']; print('\nTOTALS',len(G2),'checks'); print(C[(C.roi21_23>0)&(C.roi24_26>0)].sort_values('z',ascending=False).to_string(index=False)); print('OPEN best'); print(G2[G2.line=='open'].sort_values('z',ascending=False).head(8)[['spot','n','hit','roi','z','pos','seas']].to_string(index=False))
G1.to_pickle('G1.pkl'); G2.to_pickle('G2.pkl')
# do any factors explain what the closing line misses?
r=F.m+F.cs; X=pd.DataFrame({'travel diff (1000 mi)':(F.hmi-F.ami)/1000,'week miles diff':(F.hmi7-F.ami7)/1000,'rest diff':(F.hrest.clip(upper=4)-F.arest.clip(upper=4)),'age diff':h-a,'tall diff':F.htall-F.atall,'height diff':F.hht-F.aht,'college pairs diff':F.hcolp-F.acolp,'intl diff':F.hintl-F.aintl,'together diff':F.hcont-F.acont,'out diff /10min':(F.hout.fillna(0)-F.aout.fillna(0))/10}); k=X.notna().all(axis=1)&r.notna(); Z=(X[k]-X[k].mean())/X[k].std()
for nm_,y in(('margin vs close',r[k]),('margin vs open',(F.m+F.os)[k])):
    q=y.notna(); A=np.c_[np.ones(q.sum()),Z[q]]; b,*_=np.linalg.lstsq(A,y[q],rcond=None); e=y[q]-A@b; se=np.sqrt(np.diag(np.linalg.inv(A.T@A))*e.var()); print(nm_,q.sum(),{c:f'{v:+.2f} (t{v/s:+.1f})' for c,v,s in zip(X.columns,b[1:],se[1:])})
