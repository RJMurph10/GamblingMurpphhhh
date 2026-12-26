import json,glob,pandas as pd,numpy as np
T={'Total Points':'Points','Total Rebounds':'Rebounds','Total Assists':'Assists','Total Steals':'Steals','Total Blocks':'Blocks','Total Turnovers':'Turnovers'}
imp=lambda o:-o/(100-o) if o<0 else 100/(100+o)
from collections import Counter
names=Counter(); out=[]
def lab(t):
    t0=t.lower().replace('total ','')
    if 'quarter' in t0 or 'half' in t0 or 'milestone' in t0: return None
    p,r,a='point' in t0 and 'three' not in t0 and '3' not in t0,'rebound' in t0,'assist' in t0
    if 'three' in t0 or '3-point' in t0 or '3 point' in t0: return '3-pointers' if 'attempt' not in t0 else '3PA'
    if p and r and a: return 'Pts+Reb+Ast'
    if p and r: return 'Pts+Reb'
    if p and a: return 'Pts+Ast'
    if r and a: return 'Reb+Ast'
    if 'steal' in t0 and 'block' in t0: return 'Stl+Blk'
    for k,v in(('point','Points'),('rebound','Rebounds'),('assist','Assists'),('steal','Steals'),('block','Blocks'),('turnover','Turnovers')):
        if k in t0: return v if k!='point' or p else None
    return None
def main(rows,w):
    P={}
    for r in rows:
        if not r.get('a'): continue
        m=L.setdefault(r['t'],lab(r['t']))
        if not m: names[r['t']]+=1; continue
        c=r.get('op') if w=='op' else (r.get('cur') or r.get('cl') or r.get('op'))
        if not c or c[0] is None: continue
        l,o,u=(list(c)+[None,None])[:3]; e=P.setdefault((r['a'],m,l),[None,None])
        if o is None and u is None and r.get('px'):
            s=r['px'][1 if w=='op' else 0]; s=s if s is not None else r['px'][0]
            if e[0] is None: e[0]=s
            elif e[1] is None: e[1]=s
        else:
            if o is not None: e[0]=o
            if u is not None: e[1]=u
    B={}
    for (a,m,l),(o,u) in P.items():
        if o is None or u is None: continue
        b=abs(imp(o)-imp(u)); 
        if b<=.25 and ((a,m) not in B or b<B[a,m][0]): B[a,m]=(b,l,o,u)
    return B
L={}
for f in glob.glob('/home/claude/lh/repo/data/nba/20*/*.json'):
    s=f.split('/')[-2]; g=json.load(open(f)); S=[]
    if s=='2026-27':
        p=g.get('props') or {}
        if p.get('open'): S.append(('DK','open',p['open']['at'],main(p['open']['rows'],'op')))
        c=p.get('close') or p.get('latest')
        if c: S.append(('DK','close',c['at'],main(c['rows'],'cur')))
    else:
        for b,v in ((g.get('history') or {}).get('books') or {}).items():
            rows=v if isinstance(v,list) else v.get('props') or v.get('rows') or []
            if isinstance(rows,dict): rows=rows.get('rows',[])
            if rows: S+= [(b,'open',None,main(rows,'op')),(b,'close',None,main(rows,'cur'))]
    for b,w,at,B in S:
        for (a,m),(bal,l,o,u) in B.items(): out.append((s,g['id'],g['date'],int(a),m,b,w,at,l,o,u))
D=pd.DataFrame(out,columns='s gid date aid mkt book when at line o u'.split()); D.to_pickle('LN.pkl'); print(D.groupby(['s','book','when']).size().unstack()); print(names.most_common(12)); print(D.groupby(['mkt','s']).size().unstack())
x=D[(D.s=='2026-27')&(D.when=='close')]; print('minutes before tip',((pd.to_datetime(x.date)-pd.to_datetime(x['at'])).dt.total_seconds()/60).describe().round(0).to_dict()); x=D[(D.s=='2026-27')&(D.when=='open')]; print('open hours before',((pd.to_datetime(x.date)-pd.to_datetime(x['at'])).dt.total_seconds()/3600).describe().round(1).to_dict())
