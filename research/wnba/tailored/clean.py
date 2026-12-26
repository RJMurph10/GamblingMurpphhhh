import json,pandas as pd,numpy as np
R=[]
M={'Total Points':'Points','Total Rebounds':'Rebounds','Total Assists':'Assists','Total 3-Point Field Goals':'3-pointers'}
for y in(2024,2025,2026):
    for l in open(f'h{y}.jsonl'):
        g=json.loads(l); nmz={i:v['n'] for i,v in (g.get('box') or {}).items()}
        for b in g['books'].values():
            for r in b['rows']:
                op=(r.get('op') or [None])[0]; cur=(r.get('cur') or [None])[0]
                if r['a'] in nmz and cur is not None: R.append((y,g['id'],nmz[r['a']],r['t'],op,cur,*(r.get('px') or [None,None])))
C=pd.DataFrame(R,columns='s gid pl t op cur o u'.split()); C.to_pickle('C.pkl'); print(C.groupby('s').agg(n=('cur','size'),op=('op','count'))); print(C.t.value_counts().head(12)); k=C[C.op.notna()]; k=k.assign(mv=(k.cur-k.op).abs()); print(k.groupby('s').mv.describe().round(2)); print(k[(k.s==2025)&(k.mv>=4)].head(8).to_string())
gm=k.groupby(['s','gid']).mv.mean(); print(gm.groupby('s').describe().round(2)); m=pd.read_pickle('L.pkl').set_index('gid').date.str[:7]; print(gm.reset_index().assign(mon=lambda d:d.gid.map(m)).groupby('mon').mv.agg(['size','mean',lambda v:(v>1).mean()]).round(2))
