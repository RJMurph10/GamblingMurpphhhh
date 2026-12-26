import re; src=open('/home/claude/cb2/f1.py').read(); i=src.index("X.to_pickle('XS.pkl')"); 
pre="import pandas as pd,numpy as np; from t1h import *\nX=pd.read_pickle('XS.pkl')\n"+src[i+len("X.to_pickle('XS.pkl')\n"):src.index("w=X[(X.lg=='w')&X.d.notna()")]; exec(pre)
def seas(lab,q,m): print(f'{lab}: {cell(q.v,q.u,m)}\n     '+' | '.join(f"{s[2:]} {(q.v[m&(q.s==s)]>0).sum()}-{(q.v[m&(q.s==s)]<0).sum()} {q.u[m&(q.s==s)].sum():+.0f}u" for s in SS if (q.s==s).any()))
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=mk(w,w.d,w.mar+w.cs,'cph','cpa'); A=q.e.abs(); f=q.cs.abs(); ag=np.sign(q.e)*(q.em+q.cs); b=A>=35
print('WOMEN SHORT'); seas('now',q,b); seas('<=14',q,b&(f<=14)); seas('<=14 & not 4+ against',q,b&(f<=14)&(ag>-4)); seas(' dropped',q,b&~((f<=14)&(ag>-4))); seas('★★ <=14 agrees',q,b&(f<=14)&(ag>0)); seas(' ★ rest',q,b&(f<=14)&(ag<=0)&(ag>-4))
for a in(30,35,40,45): 
    for c in(10,12,14,16,18): m=(A>=a)&(f<=c)&(ag>0); print(f'   sens {a}/{c}',cell(q.v,q.u,m),end=';')
    print()
ab=np.sign(q.e)*(q.bm+q.cs); seas('★★ using blended model instead',q,b&(f<=14)&(ab>0)); o=X.loc[q.index]; print('open lines ★★',by(q[b&(f<=14)&(ag>0)&q.os.notna()],(np.sign(q.e)*(q.mar+q.os))[b&(f<=14)&(ag>0)&q.os.notna()]))
t=X[(X.lg=='w')&X.neu&X.conf&(pd.to_datetime(X.day).dt.month==3)&X.ct.notna()]; q=mk(t,pd.Series(-1.,t.index),t.tt-t.ct,'cpo','cpu'); g=q.ct-q.bt; print('TOURNEY'); seas('agree',q,g>0); seas('disagree',q,g<=0)
z=X[(X.lg=='m')&X.ot.notna()&~X.neu&(X.s>='2023-24')].copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values; z=z[z.bt.notna()]; q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); a=q.e.abs(); print('MEN TOT'); 
for x,y in((6,7),(7,8),(8,9),(9,10),(10,11),(11,12),(12,99),(9,99),(10,99)): seas(f'{x}-{y}',q,(a>=x)&(a<y))
m=(a>=10); print('10+ at close',by(q[m],(np.sign(q.e)*(q.tt-q.ct))[m]),'avg open->close move our way',(np.sign(q.e)*(q.ct-q.ot))[m].mean().round(1)); seas('6+, open spread>20',q,(a>=6)&(q.os.abs()>20)); seas('6+, <=20',q,(a>=6)&(q.os.abs()<=20))
z=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu&(X.s>='2023-24')]; q=mk(z,z.bm+z.os,z.mar+z.os,None,None); a=q.e.abs(); print('MEN SPREADS'); o=q.os.abs()
for x,y in((0,5),(5,10),(10,15),(15,20),(20,25),(25,30),(30,99)): seas(f'6+ spread {x}-{y}',q,(a>=6)&(o>x)&(o<=y))
for th in(5,6): seas(f'{th}+ <=20',q,(a>=th)&(o<=20)); seas(f'{th}+ <=10',q,(a>=th)&(o<=10)); seas(f'{th}+ >20',q,(a>=th)&(o>20))
m=(a>=5)&(o<=20); print('5+<=20 at close',by(q[m],(np.sign(q.e)*(q.mar+q.cs))[m]))
