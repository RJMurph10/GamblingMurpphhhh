import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
F=pd.read_pickle('F18.pkl'); F['s']=F.s.astype(int); F['m']=F.hs-F.as_; F['T']=F.hs+F.as_; F['mon']=F.t.dt.tz_convert('America/New_York').dt.month; F['po']=F.type==3; bub=F.s==2020
ob=lambda v:v.fillna(False).astype(bool)
def go(l,w,k):
    k=ob(k); q=k; 
    def r(z): return f'{int(w[z].sum())}-{int((~w[z]).sum())} {w[z].mean()*100:.1f}% {(w[z].mean()*210/110-1)*100:+.1f}' if z.sum() else '-'
    print(f'{l:42s} NEW 2018-20: {r(q&(F.s<=2020)):24s} | 2021-26: {r(q&(F.s>2020)):24s} | all {r(q)} |',' '.join(f"{s%100}:{(w[q&(F.s==s)].mean()*210/110-1)*100:+.0f}({(q&(F.s==s)).sum()})" for s in range(2018,2027) if (q&(F.s==s)).sum()>4))
def team(l,H,A,c='cs'):
    H,A=ob(H),ob(A); r=F.m+F[c]; ok=F[c].notna()&(r!=0); k=ok&(H^A); w=np.where(H,r>0,r<0); go(l,pd.Series(w,index=F.index).astype(bool),k)
def tot(l,k,side,c='ct'): r=F['T']-F[c]; go(l+' '+side,(r>0) if side=='OVER' else (r<0),ob(k)&F[c].notna()&(r!=0))
team('underdog 10+',F.cs>=10,F.cs<=-10); 
for x in(8,9,11,12,14): team(f'underdog {x}+',F.cs>=x,F.cs<=-x)
team('home underdog 10+',F.cs>=10,F.cs<-99); team('road underdog 10+',F.cs>99,F.cs<=-10)
for x in(3,4,5,6): team(f'losing streak {x}+',F.hstr<=-x,F.astr<=-x)
team('losing streak 4+, dog under 10',(F.hstr<=-4)&(F.cs<10),(F.astr<=-4)&(F.cs>-10)); team('losing 4+ and dog 10+',(F.hstr<=-4)&(F.cs>=10),(F.astr<=-4)&(F.cs<=-10)); team('dog 10+ not on streak',(F.hstr>-4)&(F.cs>=10),(F.astr>-4)&(F.cs<=-10))
team('fade old+tired',((F.aage>=29.5)&((F.arest<=1.4)|(F.ag4>=3))),((F.hage>=29.5)&((F.hrest<=1.4)|(F.hg4>=3))))
team('back-to-back team',(F.hrest<=1.4)&~bub,(F.arest<=1.4)&~bub)
for x in(1,2,3): team(f'college pairs {x}+',F.hcolp>=x,F.acolp>=x)
team('2+ more college pairs than opp',F.hcolp-F.acolp>=2,F.acolp-F.hcolp>=2)
team('shorter team by 1+ in',F.aht-F.hht>=1,F.hht-F.aht>=1); team('fade old 30.5+',F.aage>=30.5,F.hage>=30.5)
team('lost last meeting by 15+ (fade)',(F.revh==1)&(F.mm>=15),(F.reva==1)&(F.mm>=15))
print()
for x in(77,78,79): tot(f'both centers {x}+ in',(F.htall>=x)&(F.atall>=x),'OVER')
tot('June',(F.mon==6)&~F.po,'OVER'); tot('May+June',F.mon.isin([5,6]),'OVER'); tot('July',F.mon==7,'UNDER'); tot('August',F.mon==8,'UNDER'); tot('Sept+ reg',(F.mon>=9)&~F.po,'UNDER'); tot('Aug-Sept reg',F.mon.isin([8,9])&~F.po,'UNDER'); tot('playoffs',F.po,'UNDER')
tot('line 10+',F.cs.abs()>=10,'OVER'); tot('either b2b',((F.hrest<=1.4)|(F.arest<=1.4)),'OVER'); tot('3rd+ meeting reg',(F.meet>=2)&~F.po,'UNDER'); tot('both rested 4+',(F.hrest>=4)&(F.arest>=4),'OVER'); tot('long travel 1500+ either',((F.hmi>=1500)|(F.ami>=1500))&~bub,'UNDER'); tot('both old 29.5+',(F.hage>=29.5)&(F.aage>=29.5),'UNDER')
