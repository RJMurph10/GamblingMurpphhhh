from frame import *
import warnings; warnings.filterwarnings('ignore')
D={l:pd.read_pickle(f'{l}.pkl') for l in('nfl','nba','mlb','nhl')}
def side(d,home,w=''):  # spread bet on home where mask True else away
    return np.where(home,bet(d,'home',w),bet(d,'away',w))
def ml(d,home,w=''): return np.where(home,bet(d,'mlh',w),bet(d,'mla',w))
def hist(d):
    L={};R=[]
    for r in d.itertuples():
        o={}
        for k,t,m,pf,pa in(('h',r.h,r.M,r.hs,r.as_),('a',r.a,-r.M,r.as_,r.hs)):
            q=L.get((t,r.s),[]); o[k+'n']=len(q); o[k+'lm']=q[-1][0] if q else np.nan; o[k+'lf']=q[-1][1] if q else np.nan; o[k+'la']=q[-1][2] if q else np.nan; o[k+'off']=(r.day-q[-1][3]).days if q else np.nan; o[k+'t2']=0
        R.append(o)
        for t,m,pf,pa in((r.h,r.M,r.hs,r.as_),(r.a,-r.M,r.as_,r.hs)): L.setdefault((t,r.s),[]).append((m,pf,pa,r.day))
    return pd.concat([d,pd.DataFrame(R,index=d.index)],axis=1)
D={k:hist(v) for k,v in D.items()}
for l,d in D.items():
    s=d.s; print('\n=========',l.upper()); hf=d.sp<0; dogh=d.sp>0
    show(bet(d,'over'),s,'all overs, close'); show(bet(d,'under'),s,'all unders, close'); show(bet(d,'over','o'),s,'all overs, open'); show(bet(d,'under','o'),s,'all unders, open')
    if l in('nfl','nba'):
        nz=d.sp!=0; show(side(d,dogh)[nz],s[nz],'underdogs ATS, close'); show(side(d,~dogh)[nz],s[nz],'favorites ATS, close'); n2=(d.spo!=0)&d.spo.notna(); show(side(d,d.spo>0,'o')[n2],s[n2],'underdogs ATS, open'); show(bet(d,'home'),s,'home ATS'); show(bet(d,'away'),s,'road ATS')
        show(ml(d,dogh)[nz],s[nz],'underdogs moneyline')
    else:
        q=d.mlh>d.mla; nz=d.mlh.notna()&(d.mlh!=d.mla); show(ml(d,q)[nz],s[nz],'underdogs ML'); show(ml(d,~q)[nz],s[nz],'favorites ML'); show(bet(d,'mlh'),s,'home ML'); show(bet(d,'mla'),s,'road ML')
        w='o'; q=d.mloh>d.mloa; nz=d.mloh.notna()&(d.mloh!=d.mloa); show(ml(d,q,'o')[nz],s[nz],'underdogs ML, open'); show(ml(d,~q,'o')[nz],s[nz],'favorites ML, open')
d=D['nfl'];s=d.s; ab=d.sp.abs(); dogh=d.sp>0; k=lambda m,u,t:show(np.asarray(u)[np.asarray(m)],s[m],t); dg=side(d,dogh); un,ov=bet(d,'under'),bet(d,'over')
print('\n--- NFL: rules published before this test (VSiN / Covers, back to 2010)')
k((ab>=1)&(ab<=3),dg,'dogs +1 to +3'); k((ab>0)&(ab<=2.5)&~dogh,dg,'road dogs +2.5 or less'); k((ab>=3.5)&(ab<=7),side(d,~dogh),'favorites -3.5 to -7'); k(ab>7,dg,'dogs +7.5 or more'); k(d.tot>=37,un,'total 37+ under'); k(d.tot<37,ov,'total under 37, over'); k(d.tot>=39,un,'total 39+ under'); k((d.tot>=37)&(d.s<2025),un,'  37+ under 2022-24')
for a,n in(('h','home'),('a','away')): pass
m=(d.hlf<10)|(d.alf<10); k(m,ov,'a team scored <10 last game: over'); k((d.alm<=-10),bet(d,'away'),'road team off 10+ loss'); k((d.hlm<=-10),bet(d,'away'),'fade home team off 10+ loss'); f20=((d.hlm>=20)&(d.sp<0)); f21=((d.alm>=20)&(d.sp>0)); k(f20|f21,side(d,f20),'favorite off a 20+ win'); k((d.hla<=7),bet(d,'away'),'fade home team that allowed 7 or less')
k((d.hlf>=34)|(d.alf>=34),side(d,~(d.hlf>=34)),'fade team that scored 34+')
wk=pd.Series(np.maximum(d.hn,d.an)+1); 
for w in(1,2,3): k(wk==w,dg,f'week {w} dogs'); k(wk==w,un,f'week {w} under')
mv=d.tot-d.toto; k(mv<=-1,un,'total fell 1+: follow under, close'); k(mv>=1,ov,'total rose 1+: follow over, close'); ms=d.sp-d.spo; k(ms.abs()>=1,side(d,ms<0),'spread moved 1+: follow'); k(ms.abs()>=1,side(d,ms>0),'spread moved 1+: fade')
CO={'JH':{'BAL':range(2022,2026),'NYG':[2026]},'MV':{'TEN':[2022,2023],'NE':[2025,2026]},'SM':{'BUF':range(2022,2026)},'DQ':{'WSH':range(2024,2027)},'AR':{'KC':range(2022,2027)}}
for c,t in CO.items():
    h=np.array([r.h in t and r.s in t[r.h] for r in d.itertuples()]); a=np.array([r.a in t and r.s in t[r.a] for r in d.itertuples()]); k(pd.Series(h|a),side(d,h),f'coach {c} ATS')
d=D['nba'];s=d.s; ab=d.sp.abs(); dogh=d.sp>0; dg=side(d,dogh); un,ov=bet(d,'under'),bet(d,'over'); print('\n--- NBA preseason')
for a,b in((0.5,3),(3.5,6.5),(7,10),(10.5,40)): k((ab>=a)&(ab<=b),dg,f'dogs {a}-{b}')
for a,b in((180,217),(217,221),(221,225),(225,229),(229,260)): k((d.tot>=a)&(d.tot<b),ov,f'over, total {a}-{b}')
n=np.maximum(d.hn,d.an)+1
for w in(1,2,3,4,5,6): k(n==w,un,f'game {w} under'); k(n==w,dg,f'game {w} dogs')
k((d.hoff==1)^(d.aoff==1),side(d,d.aoff==1),'against team on back-to-back'); k((d.hoff==1)|(d.aoff==1),un,'back-to-back under'); mv=d.tot-d.toto; k(mv<=-2,un,'total fell 2+: under'); k(mv>=2,ov,'total rose 2+: over'); k(mv<=-2,ov,'total fell 2+: over'); k(mv.abs()>=2,np.where(mv<0,bet(d,'under','o'),bet(d,'over','o')),'(if you got the open before a 2+ move)'); ms=d.sp-d.spo; k(ms.abs()>=2,side(d,ms<0),'spread moved 2+: follow'); k(ms.abs()>=2,side(d,ms>0),'spread moved 2+: fade'); k((d.hlm<=-15),bet(d,'home'),'home off 15+ loss'); k((d.alm<=-15),bet(d,'away'),'road off 15+ loss')
d=D['mlb'];s=d.s; un,ov=bet(d,'under'),bet(d,'over'); uo,oo=bet(d,'under','o'),bet(d,'over','o'); print('\n--- MLB spring')
AZ={'ARI','ATH','OAK','CHC','CHW','CIN','CLE','COL','KC','LAA','LAD','MIL','SD','SF','SEA','TEX'}; az=d.h.isin(AZ)
for t,m in(('Arizona',az),('Florida',~az)): k(m,un,t+' under'); k(m,ov,t+' over'); k(m,bet(d,'mla'),t+' road ML'); k(m,bet(d,'mlh'),t+' home ML')
c=pd.concat([d[['day','h']].rename(columns={'h':'t'}),d[['day','a']].rename(columns={'a':'t'})]).value_counts(); hs2=np.array([c.get((r.day,r.h),0)>1 for r in d.itertuples()]); as2=np.array([c.get((r.day,r.a),0)>1 for r in d.itertuples()]); k(pd.Series(hs2|as2),un,'split squad: under'); k(pd.Series(hs2|as2),ov,'split squad: over'); o1=pd.Series(hs2^as2); k(o1,ml(d,as2),'against the split squad, ML'); k(o1,ml(d,hs2),'on the split squad, ML')
for a,b in((5,9),(9,10),(10,11),(11,20)): k((d.tot>=a)&(d.tot<b),un,f'under, total {a}-{b}'); k((d.tot>=a)&(d.tot<b),ov,f'over, total {a}-{b}')
mo=pd.to_datetime(d.day); last=mo.dt.month.eq(3)&mo.dt.day.ge(20); k(last,ov,'last week over'); k(last,un,'last week under'); k(~last&mo.dt.month.eq(2),ov,'February over'); k(~last&mo.dt.month.eq(2),un,'February under'); 
for a,b in((100,125),(125,150),(150,400)): q=d.mlh>d.mla; p=np.where(q,d.mlh,d.mla); m=pd.Series((p>=a)&(p<b)&(d.mlh!=d.mla)); k(m,ml(d,q),f'dogs +{a} to +{b}')
mv=d.tot-d.toto; k(mv<=-.5,un,'total fell: under'); k(mv>=.5,ov,'total rose: over'); k(mv<=-.5,ov,'total fell: over'); k(mv>=.5,un,'total rose: under')
d=D['nhl'];s=d.s; un,ov=bet(d,'under'),bet(d,'over'); print('\n--- NHL preseason')
for a in(5,5.5,6,6.5): k(d.tot==a,un,f'under {a}'); k(d.tot==a,ov,f'over {a}')
for a,b in((100,125),(125,150),(150,500)): q=d.mlh>d.mla; p=np.where(q,d.mlh,d.mla); m=pd.Series((p>=a)&(p<b)&(d.mlh!=d.mla)); k(m,ml(d,q),f'dogs +{a} to +{b}')
k(((d.hoff==1)^(d.aoff==1)),ml(d,d.aoff==1),'against back-to-back ML')
