"""Solo tackles under when a player's line is above his usual posted line (January 2, 2027).
Rows are the site's own saved props (props-site nfl/2024 to 2026). Run: python3 research/props/line_above_usual.py"""
from prop_blend_common import *
import subprocess, json
# rows straight from props-site (what the live job reads), 2025 and 2026
import io,tarfile
t=subprocess.run(['git','-C','/home/claude/nbaprops','archive','origin/props-site','nfl/2024','nfl/2025','nfl/2026'],capture_output=True).stdout
R=[]
for m in tarfile.open(fileobj=io.BytesIO(t)):
    if not m.name.endswith('.json'):continue
    d=json.load(tarfile.open(fileobj=io.BytesIO(t)).extractfile(m)) if 0 else None
T=tarfile.open(fileobj=io.BytesIO(t))
for m in T.getmembers():
    if m.name.endswith('.json'):
        try:d=json.load(T.extractfile(m))
        except:continue
        for g in d if isinstance(d,list) else []:
            for r in g.get('props',[]):
                if r[2] in('Tackles','Tackles+Ast') and r[3] is not None and r[6] is not None:R.append((m.name.split('/')[1],g['id'],g['date'],*r[:7]))
d=pd.DataFrame(R,columns='s gid date pl tm mkt line o u act'.split());d=d.sort_values('date',kind='stable').drop_duplicates(['gid','pl','mkt','line']).reset_index(drop=True);print(d.groupby(['mkt','s']).agg(n=('pl','size'),priced=('u',lambda x:x.notna().mean())))
for c in('o','u'):d[c]=pd.to_numeric(d[c])
d=d[~((d.s=='2026')&(d.date<'2026-08-15'))]
d['rk']=d.groupby(['gid','pl','mkt']).cumcount()
a=d[d.o.abs().between(100,200)&d.u.abs().between(100,200)].copy();x,y=1/(1+pay(a.o)),1/(1+pay(a.u));a['bk']=y/(x+y);a=a[(x+y>1)&(x+y<1.2)];a['ab']=(a.bk-.5).abs();a=a.sort_values('ab').drop_duplicates(['gid','pl','mkt']).sort_values('date',kind='stable')
g=a.groupby(['s','pl','mkt']);a['last']=g.line.shift(1);a['n']=g.cumcount();a['avg']=g.line.transform(lambda v:v.shift(1).expanding().mean());a['aavg']=g.act.transform(lambda v:v.shift(1).expanding().mean());a['lact']=g.act.shift(1)
a=a[a.act!=a.line];a['r']=np.where(a.act<a.line,pay(a.u),-1.);a['ro']=np.where(a.act>a.line,pay(a.o),-1.)
def sh(n,q):print(f'{n:44s}',' | '.join(f'{s}: {rec(v)}' for s,v in q.groupby('s')),'| ALL',rec(q))
for k in('Tackles','Tackles+Ast'):
    q=a[a.mkt==k];print('==',k);sh('every under',q);sh('has an earlier line',q[q['last'].notna()])
    for c in(-1,0,1):sh(f'line vs last time {c:+d}',q[(q.line-q['last']).clip(-1,1)==c])
    for t in(.25,.5,.75,1):sh(f'line {t}+ over his average line (2+ earlier)',q[(q.line-q.avg>=t)&(q.n>=2)])
    j=q[(q.line-q['last']>=1)];
    for lo,hi in((-200,-131),(-130,-105),(-104,200)):sh(f'  jump, price {lo} to {hi}',j[j.u.between(lo,hi)])
    sh('  jump after beating his line',j[j.lact>j['last']]);sh('  jump, over side',j.assign(r=j.ro))
    sh('  jump, 2+ earlier lines',j[j.n>=2])
