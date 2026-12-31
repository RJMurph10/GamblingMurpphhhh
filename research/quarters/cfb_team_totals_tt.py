# college football full-game team totals from Action Network
import json,gzip,glob,pandas as pd,numpy as np,collections
C=collections.Counter();R=[];seen=set()
for f in sorted(glob.glob('an/ncaaf/*.gz')):
    for g in json.load(gzip.open(f)):
        if g['id'] in seen or g['st']!='complete' or g['fin'][0] is None: continue
        seen.add(g['id']);n={x[0]:x[2] for x in g['teams']}
        for bk,m in g['m'].items():
            for ty in m.get('event',{}): C[(bk,ty)]+=1
        b=dict(id=g['id'],t=g['t'],season=g['season'],ty=g['ty'],wk=f.split('-')[-1][:3],hm=g['hm'],aw=g['aw'],hn=n.get(g['hm']),an=n.get(g['aw']),fa=g['fin'][0],fh=g['fin'][1])
        for bk,nm in(('68','dk'),('69','fd'),('30','op'),('15','co'),('75','mg'),('123','cz')):
            e=g['m'].get(bk,{}).get('event',{})
            def s(k,sd,tid=None):
                z=[(v,o) for a,v,o,t in e.get(k,[]) if a==sd and (tid is None or t==tid)];return z[0] if z else (None,None)
            b[nm+'_s'],b[nm+'_sh']=s('spread','home');b[nm+'_t'],b[nm+'_to']=s('total','over')
            for q,tid in(('h',g['hm']),('a',g['aw'])):
                l1,o=s('core_bet_type_6_team_score','over',tid);l2,u=s('core_bet_type_6_team_score','under',tid);b[f'{nm}_{q}t'],b[f'{nm}_{q}to'],b[f'{nm}_{q}tu']=(l1,o,u) if l1==l2 else (None,None,None)
        R.append(b)
d=pd.DataFrame(R);d.to_pickle('cfbtt.pkl');print([x for x in C.most_common(60) if 'team' in x[0][1] or 'spread' in x[0][1]]);print(d.groupby('season')[[c for c in d if c.endswith('_ht') or c.endswith('_t')]].count().to_string())
