import os,sys,glob,json,pandas as pd,numpy as np
os.chdir('/home/claude/cb2'); sys.path.insert(0,'/home/claude/cb2'); src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")],globals()); OUT=[]
OK=('2019-20','2020-21','2021-22','2022-23','2023-24','2024-25','2025-26')
def put(l,q,m,ru): z=q[m&q.s.isin(OK)]; OUT.append(pd.DataFrame(dict(rule=ru if isinstance(ru,str) else ru[z.index],s=z.s,date=z.date.astype(str),id=z.id.astype(str),e=z.e,u=np.where(z.v>0,z.u,np.where(z.v<0,-1.,0.)))))
z=X[(X.lg=='m')&X.ot.notna()&~X.neu&(X.s>='2023-24')].copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values; z=z[z.bt.notna()]; q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); strong=(q.e.abs()>=10)|(q.os.abs()>10)|q.conf.astype(bool); put('cbb',q,(q.e.abs()>=6)&(q.os.abs()<=20)&strong,'cbb-total-strong')
z=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu&(X.s>='2023-24')]; q=mk(z,z.bm+z.os,z.mar+z.os,None,None); a=q.e.abs(); put('cbb',q,(a>=6)&(q.os.abs()<=20),'cbb-spread-strong')
z=X[(X.lg=='w')&X.bt.notna()&X.ot.notna()&(X.s>='2023-24')]; q=mk(z,z.bt-z.ot,z.tt-z.ot,None,None); put('wcbb',q,q.e.abs()>=4,'wcbb-total')
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=mk(w,w.d,w.mar+w.cs,'cph','cpa'); ag=np.sign(q.e)*(q.em+q.cs); put('wcbb',q,(q.e.abs()>=35)&(q.cs.abs()<=14)&(ag>0),'wcbb-short-strong'); q2=q.assign(e=ag); put('wcbb',q2,(q.e.abs()>=35)&(q.cs.abs()<=14)&(ag>0),'wcbb-short-strong (ratings gap)')
D=pd.concat(OUT); D.to_pickle('/tmp/ed_cb.pkl'); print(D.groupby('rule').agg(n=('u','size'),u=('u','sum')).to_string())
