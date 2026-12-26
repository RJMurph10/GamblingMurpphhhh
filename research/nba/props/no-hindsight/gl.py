import json,pandas as pd
R=[]
for s in('2022-23','2023-24','2024-25','2025-26','2026-27'):
    for g in json.load(open(f'/home/claude/tip/l-{s}.json')):
        o,c=(g['open'] or [None]*4),(g['close'] or [None]*4); f=lambda i:o[i] if o[i] is not None else c[i]
        for t,sg in((g['home'],-1),(g['away'],1)):
            R.append((str(g['id']),t,None if f(0) is None else sg*f(0),f(1),None if c[0] is None else sg*c[0],c[1]))
pd.DataFrame(R,columns=['gid','tm','so','to','sc','tc']).to_pickle('GL.pkl')
