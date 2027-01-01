import json,glob,pandas as pd,numpy as np,collections
G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False);G=G[G.espn.notna()];G['e']=G.espn.astype(int).astype(str);ty=G.set_index('e')
pay=lambda p:p/100 if p>0 else 100/-p
R=[]
for y in(2024,2025):
    for f in sorted(glob.glob(f'site/nfl/{y}/*.json')):
        for g in json.load(open(f)):
            i=str(g['id'])
            if i not in ty.index:continue
            t=ty.loc[i]
            for r in g.get('props',[]):
                if r[3] is None or r[6] is None:continue
                R.append((y,t.week,t.game_type,i,r[0],r[1],r[2],r[3],r[4],r[5],r[6]))
d=pd.DataFrame(R,columns='season week type gid pl tm mkt line over under act'.split());d['post']=d.type!='REG';d.to_pickle('real.pkl')
print(d[d.post].groupby(['season','gid']).size())
for y in(2024,2025):
  print(y)
  for mk,q in d[(d.season==y)].groupby('mkt'):
    p=q[q.post&(q.act!=q.line)];r=q[~q.post&(q.act!=q.line)]
    if len(p)<15:continue
    def roi(z,s):
        z=z[z[s].notna()];z=z[(z[s].abs()>=100)&z[s].between(-200,200)]
        if not len(z):return ''
        w=(z.act<z.line) if s=='under' else (z.act>z.line);return f"{w.sum()}-{(~w).sum()} {100*np.where(w,z[s].map(pay),-1).mean():+.1f}%"
    print(f"{mk:14s} reg under {100*(r.act<r.line).mean():.1f}% | post under {100*(p.act<p.line).mean():.1f}% ({len(p)}) | post under {roi(p,'under')} | post over {roi(p,'over')} | reg under {roi(r,'under')}")
