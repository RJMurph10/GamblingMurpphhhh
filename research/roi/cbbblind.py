import sys; sys.path.insert(0,"/home/claude/cb2"); exec(open('tune.py').read()); import re,os; os.chdir('/home/claude/cb2'); src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")]); c=lambda s,b,l:pd.cut(s,b,labels=l).astype(str)
exec(open('/home/claude/roi/tune.py').read())
O=['2021-22','2022-23','2023-24','2024-25','2025-26','2026-27']
def prep(q,lab):
    q=q.copy(); q['p']=q.u; q['gid']=q.id; return q
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()]; q=prep(mk(w,w.d,w.mar+w.cs,'cph','cpa'),''); q=q[q.e.abs()>=35]; q['mins']=c(q.e.abs(),[0,40,50,500],['35-40','40-50','50+']); q['spread']=c(q.cs.abs(),[-1,7,14,20,80],['0-7','7.5-14','14.5-20','20+']); a=np.sign(q.e)*(q.em+q.cs); q['agree']=np.where(a>0,'yes',np.where(a>-4,'slightly no','no 4+')); q['side']=np.where(q.e>0,'home','away'); q['cf']=q.conf.astype(str); q['dog']=np.where(np.where(q.e>0,q.cs,-q.cs)>0,'dog','fav')
go('WOMEN short-handed 35+',q,['mins','spread','agree','side','cf','dog'],O,2,60)
t=X[(X.lg=='w')&X.neu&X.conf&(pd.to_datetime(X.day).dt.month==3)&X.ct.notna()]; q=prep(mk(t,pd.Series(-1.,t.index),t.tt-t.ct,'cpo','cpu'),''); g=q.ct-q.bt; q['agree']=np.where(g>0,'yes','no'); q['tot']=c(q.ct,[0,125,135,400],['<125','125-135','135+']); q['spread']=c(q.cs.abs(),[-1,5,10,80],['0-5','5.5-10','10+']); go('WOMEN tourney unders',q,['agree','tot','spread'],O,2,60)
O=O[2:]
z=X[(X.lg=='m')&X.ot.notna()&~X.neu&(X.s>='2023-24')].copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values; z=z[z.bt.notna()]
def tot(z,th,lab,ed,mn):
    q=prep(mk(z,z.bt-z.ot,z.tt-z.ot,None,None),''); q=q[q.e.abs()>=th]; q['edge']=c(q.e.abs(),*ed); q['side']=np.where(q.e>0,'over','under'); q['spread']=c(q.os.abs(),[-1,10,20,80],['0-10','10.5-20','20+']); q['cf']=q.conf.astype(str); q['gms']=c(q.ng,[-1,5,12,99],['3-5','6-12','13+']); q['same']=(np.sign(q.mt-q.ot)==np.sign(q.et-q.ot)).astype(str); q['nt']=q.neu.astype(str); go(lab,q,['edge','side','spread','cf','gms','same','nt'],O,1,mn)
tot(z,6,'MEN totals 6+',([5.9,8,10,99],['6-8','8-10','10+']),40); tot(X[(X.lg=='w')&X.ot.notna()&X.bt.notna()],4,'WOMEN totals 4+',([3.9,5,6,8,99],['4-5','5-6','6-8','8+']),60)
z=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu&(X.s>='2023-24')]; q=prep(mk(z,z.bm+z.os,z.mar+z.os,None,None),''); q=q[(q.e.abs()>=5)]; q['edge']=c(q.e.abs(),[4.9,6,8,99],['5-6','6-8','8+']); q['spread']=c(q.os.abs(),[-1,10,20,30,80],['0-10','10.5-20','20.5-30','30+']); q['side']=np.where(q.e>0,'home','away'); q['cf']=q.conf.astype(str); q['gms']=c(q.ng,[-1,5,12,99],['3-5','6-12','13+']); ma=np.sign(q.e)*q.d; q['out']=np.where(ma<=-15,'we miss',np.where(ma>=15,'they miss','even'))
exec(open('/home/claude/roi/tune.py').read().replace('len(tr)<300','len(tr)<100')); go('MEN spreads 5+',q,['edge','spread','side','cf','gms','out'],O,1,30)
