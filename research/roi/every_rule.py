"""Every game rule in the calendar, same bets graded at the opener, at the last line, and at half a point worse than the line on file."""
import json,collections,re,numpy as np,pandas as pd
R=[]
for y in range(2018,2027):
    for r in json.load(open(f'nbaprops/public/data/past-bets/{y}.json'))['bets']:
        if not r[10]: R.append(r[:14])
B=pd.DataFrame(R,columns='lg when gid away home rule mkt side line price pl tm v u'.split()); print(B.groupby(['lg','mkt']).size().to_string()); print(B.groupby('rule').head(1)[['rule','when','gid','away','home','mkt','side','line','price']].to_string())
print('=======')
LX={}
for y,l in json.load(open('/tmp/cfbg.json')).items():
    for x in l:
        if x['hs'] is not None: LX[x['id']]=dict(os=x['so'],cs=x['sc'],ot=x['to'],ct=x['tc'],mar=x['hs']-x['as_'],tt=x['hs']+x['as_'],cph=None)
X=pd.read_pickle('cb2/XS.pkl')
for r in X.itertuples(): LX[str(r.id)]=dict(os=r.os,cs=r.cs,ot=r.ot,ct=r.ct,mar=r.mar,tt=r.tt)
W=pd.read_pickle('wn/L18.pkl'); NM={}
for r in W.dropna(subset=['hs']).itertuples(): NM.setdefault((r.date,r.h),dict(os=r.os,cs=r.cs,ot=r.ot,ct=r.ct,mar=r.hs-r.as_,tt=r.hs+r.as_))
AB={'IND':'IND'}; ex=W.h.unique(); print(sorted(ex))
def lines(b):
    if b.lg=='cfb': return LX.get(b.gid)
    if b.lg in('cbb','wcbb'): return LX.get(b.gid)
    if b.lg=='wnba': return NM.get((b.when,b.home)) or NM.get((b.when,{'LV':'LVA','NY':'NYL','WSH':'WAS','LA':'LAS','GS':'GSV','PHX':'PHO','CON':'CONN'}.get(b.home,b.home)))
out=[]; nomatch=collections.Counter()
def side(b,l,k):
    # value of the bet at that line; line is from the bet side's view
    if b.mkt=='total':
        v=l['ot' if k=='o' else 'ct']; 
        if v is None or v!=v: return None
        d=l['tt']-v; d=d if b.side=='over' else -d; return v,d
    s=l['os' if k=='o' else 'cs']
    if s is None or s!=s: return None
    v=s if b.side=='home' else -s; d=(l['mar'] if b.side=='home' else -l['mar'])+v; return v,d
g=lambda d:0. if d==0 else (1/1.1 if d>0 else -1.)
for b in B.itertuples():
    if b.lg not in('cfb','cbb','wcbb','wnba'): continue
    l=lines(b)
    if not l: nomatch[b.rule]+=1; continue
    o,c=side(b,l,'o'),side(b,l,'c')
    if not c: nomatch[b.rule,'nocl']+=1; continue
    got=[k for k,z in(('open',o),('close',c)) if z and abs(z[0]-b.line)<.01]
    y=int(b.when[:4]); s=y if b.lg=='wnba' or int(b.when[5:7])>=8 else y-1
    better=None if not o else ((b.line-c[0]) if (b.mkt=='spread' or b.side=='under') else (c[0]-b.line))
    out.append((b.lg,b.rule,s,b.line,b.u,g(o[1]) if o else np.nan,g(c[1]),better,'/'.join(got) or 'other',g((o or c)[1]-.5)))
Q=pd.DataFrame(out,columns='lg rule s line filed open close clv graded half'.split()); Q.to_pickle('bk/audit.pkl'); print('no match',dict(nomatch))
f=lambda u:f'{(u>0).sum()}-{(u<0).sum()} {u.sum():+.1f}u {100*u.mean():+.1f}%'
for r,q in Q.groupby('rule'):
    k=q[q.open.notna()]; t=q.close.mean()/(q.close.std()/len(q)**.5)
    print(f'{r}: filed {f(q.filed)} | graded at {q.graded.value_counts().to_dict()} | open {f(k.open)} -> close {f(k.close)} | all close {f(q.close)} t{t:+.1f} | open worse by .5 {f(k.half)} | line beats close by {q.clv.mean():+.2f}, moved our way {100*(q.clv>0).mean():.0f}% against {100*(q.clv<0).mean():.0f}%')
    print('      close by season',{s:round(v.close.sum(),1) for s,v in q.groupby('s')},' open',{s:round(v.open.sum(),1) for s,v in k.groupby('s')})
import pandas as pd,numpy as np
Q=pd.read_pickle('bk/audit.pkl'); f=lambda u:f'{(u>0).sum()}-{(u<0).sum()} {u.sum():+.1f}u {100*u.mean():+.1f}%'
for r in('cbb-total-strong','wcbb-total','wnba-total','cbb-spread-strong','cbb-spread','cfb-open-total','cfb-early','cfb-rivalry'):
    q=Q[(Q.rule==r)&Q.open.notna()].copy()
    if r=='cbb-total-strong': q['clv']=q.clv+.5  # filed half a point worse than the opener
    print('##',r)
    for a,b in((-99,-.01),(-.01,.01),(.01,1),(1,2),(2,3),(3,99)):
        k=q[(q.clv>a)&(q.clv<=b)]
        if len(k)>9: print(f'   moved our way ({a},{b}] n{len(k)} open {f(k.open)} | from the last line {f(k.close)} | seasons',{s:round(v.close.sum(),1) for s,v in k.groupby('s')})
    k=q[q.clv<1]; print('   NOT moved a point+ :',f(k.close),{s:round(v.close.sum(),1) for s,v in k.groupby('s')}); k=q[q.clv>=1]; print('   moved a point+ :',f(k.close))
