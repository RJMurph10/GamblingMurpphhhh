import io,contextlib,re
s=open('g2.py').read(); i=s.index("for tg,y,B0")
with contextlib.redirect_stdout(io.StringIO()): exec(s[:i])
k=(L.s>=2024)&(L.gn>=3)&L.tt.notna(); r=lambda p:f"miss {rm(p,'tt',k&p.notna()):.3f} | 1.5+ {bet(p,'tt','ot',1.5,k&p.notna())} | 2.5+ {bet(p,'tt','ot',2.5,k&p.notna())} | 4+ {bet(p,'tt','ot',4,k&p.notna())}"
print('opener miss',round(rm(L.ot,'tt',k&L.ot.notna()),3),'close',round(rm(L.ct,'tt',k&L.ct.notna()),3))
for since in(2018,2019,2020,2021): print('trained since',since,r(pred(TO,'tt',2024,since)))
for al in(3,10,100,300): print('ridge',al,r(pred(TO,'tt',2024,2018,al)))
for drop in TO:
    print('without',drop,r(pred([c for c in TO if c!=drop],'tt',2024,2018)))
print('pace+eff only',r(pred(['s_pace','s_eff','pe'],'tt',2024,2018))); m=pred(TO,'tt',2024,2018)
for w in(.3,.5,.7): print('blend with opener memory',w,r(w*m+(1-w)*L.mt))
