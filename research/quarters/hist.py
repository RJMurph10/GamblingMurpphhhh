import json,subprocess,collections,re,unicodedata
import pandas as pd,numpy as np
C=subprocess.check_output(['git','log','--format=%h %cI','origin/props-site','--','markets/nfl.json'],text=True).split('\n')[:-1]
last={};first={}
for c in C[::-1]:
    h,t=c.split();d=json.loads(subprocess.check_output(['git','show',f'{h}:markets/nfl.json']))
    for g in d['games']:
        k=(g['away'],g['home'],g['commence'][:10]);at=g.get('at') or d['at']
        if at<g['commence']:
            if g.get('pp'): last[k]=(at,g);first.setdefault(k,(at,g))
print(len(last)); c=collections.Counter((p[1],p[2]) for a,g in last.values() for p in g['pp']);print(c.most_common(40))
json.dump([[*k,v[0],v[1]['full'],v[1]['pp']] for k,v in last.items()],open('/tmp/q/pp26.json','w'));json.dump([[*k,v[0],v[1]['full'],v[1]['pp']] for k,v in first.items()],open('/tmp/q/pp26f.json','w'))
