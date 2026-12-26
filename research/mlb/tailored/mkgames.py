import json,pandas as pd
d=pd.read_pickle('L.pkl'); S={}
def outs(x): a,_,b=str(x).partition('.'); return int(a or 0)*3+int(b or 0)
for y in(2024,2025,2026):
    for l in open(f'h{y}.jsonl'):
        g=json.loads(l); z=[None,None]
        for i,v in g['box'].items():
            if v['pos']=='SP' or ('IP' in v['s'] and v['pos']=='SP'):
                s=v['s']; k=0 if v['tm']==g['away']['abbr'] else 1; f=lambda n:int(s.get(n) or 0); z[k]=[i,outs(s.get('IP','0')),f('ER'),f('K'),f('BB'),f('HR')]
        S[g['id']]=z
o=[]
for r in d.itertuples():
    if r.hs!=r.hs: continue
    g={'id':r.gid,'date':r.date,'status':'final','part':'reg','season':r.s,'away':{'team':{'id':r.aid,'abbr':r.a},'score':r.as_},'home':{'team':{'id':r.hid,'abbr':r.h},'score':r.hs},'odds':{}}
    if r.gid in S and all(S[r.gid]): g['starters']=S[r.gid]
    g['ct']=None if r.ct!=r.ct else r.ct; g['ot']=None if r.ot!=r.ot else r.ot; o.append(g)
json.dump(o,open('/tmp/mlbg.json','w')); print(len(o),sum('starters' in g for g in o))
