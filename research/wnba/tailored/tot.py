import re
s=open('wm.py').read(); exec(s[:s.index("sets={")]); from sklearn.ensemble import HistGradientBoostingRegressor
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); g=D.groupby('gid').agg(op=('outp','sum'),om=('outm','sum')); pt=D[D.mh.notna()].groupby('gid').q_Points.sum(); x=x.merge(g,on='gid',how='left').merge(pt.rename('ppt'),on='gid',how='left'); x['h_early']=pd.to_datetime(x.date).dt.month<=6
def bt(l,k,side,c,e=None):
    r=x['T']-x[c]; k=k&(r!=0)&x[c].notna(); w=(r>0) if side=='over' else (r<0); w=w[k]
    if k.sum()<30: print(f'  {l} n{k.sum()}'); return
    print(f'  {l:46s} {c} n{k.sum()} {int(w.sum())}-{int((~w).sum())} {w.mean()*100:.1f} roi {(w.mean()*210/110-1)*100:+.1f}',{s:(round((v.mean()*210/110-1)*100),len(v)) for s,v in w.groupby(x.s[k])})
print('site totals'); 
for c in('ot','ct'):
    for e in(2,3,5): bt(f'site over {e}+',x.atot-x[c]>=e,'over',c); bt(f'site under {e}+',x[c]-x.atot>=e,'under',c)
R=x.dropna(subset=['ct']); print('\nangles, close & open')
A={'home b2b':x.hb==1,'road b2b':x.ab==1,'either b2b':(x.hb+x.ab)>0,'home rested 2+ more':x.rd>=2,'road rested 2+ more':x.rd<=-2,'big fav home 10+':x.cs<=-10,'big fav road 10+':x.cs>=10,'close line <=3':x.cs.abs()<=3,'total 175+':x.ct>=175,'total <=158':x.ct<=158,'May-June':x.h_early,'Sep-Oct':pd.to_datetime(x.date).dt.month>=9,'playoffs':x.type==3,'day game':pd.to_datetime(x.date,utc=True).dt.tz_convert('America/New_York').dt.hour<17,'regulars out 40+ min':x.om>=40,'nobody out':x.om==0}
def sp(l,k,side,c):
    r=x.m+x[c]; k=k&(r!=0)&x[c].notna(); w=(r>0) if side=='home' else (r<0); w=w[k]; roi=(w.mean()*210/110-1)*100; by={s:round((v.mean()*210/110-1)*100) for s,v in w.groupby(x.s[k]) if len(v)>=8}
    out.append((l+' '+side+' ATS',c,len(w),round(w.mean()*100,1),round(roi,1),sum(v>0 for v in by.values()),len(by),by))
def to(l,k,side,c):
    r=x['T']-x[c]; k=k&(r!=0)&x[c].notna(); w=(r>0) if side=='over' else (r<0); w=w[k]; roi=(w.mean()*210/110-1)*100; by={s:round((v.mean()*210/110-1)*100) for s,v in w.groupby(x.s[k]) if len(v)>=8}; out.append((l+' '+side,c,len(w),round(w.mean()*100,1),round(roi,1),sum(v>0 for v in by.values()),len(by),by))
out=[]
for l,k in A.items():
    for c in('cs','os'): sp(l,k,'home',c); sp(l,k,'road',c)
    for c in('ct','ot'): to(l,k,'over',c); to(l,k,'under',c)
O=pd.DataFrame(out,columns='rule line n hit roi pos seas by'.split()); print(len(O),'checks, positive',(O.roi>0).sum()); print(O[(O.pos>=O.seas-1)&(O.n>=80)&(O.roi>3)].sort_values('roi',ascending=False).to_string(index=False))
