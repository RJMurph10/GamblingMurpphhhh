s=open('rules.py').read(); exec(s[:s.index("H1=[")]); import json
from collections import defaultdict
outs=lambda x:(lambda a:int(a[0] or 0)*3+int((a[2] or 0)))(str(x).partition('.')); G=[(y,json.loads(l)) for y in(2024,2025,2026) for l in open(f'h{y}.jsonl')]; G.sort(key=lambda z:z[1]['date']); st=defaultdict(list); R=[]
for y,g in G:
    for i,v in g['box'].items():
        if v['pos']=='SP' and 'IP' in v['s']:
            q=st[(i,y)]; f=lambda k:int(float(v['s'].get(k) or 0))
            if len(q)>=3: z=q[-5:]; a=q[-10:]; o=sum(t[1] for t in z); R.append((g['id'],nm(v['n']),i,sum(t[0] for t in z)/max(o,1),sum(t[0] for t in a)/max(sum(t[1] for t in a),1),o/len(z),len(q),np.mean([t[2] for t in z])))
            q.append((f('PC'),outs(v['s']['IP']),f('H')))
I=pd.DataFrame(R,columns=['gid','k','pid','ppo5','ppo10','ao5','ns','ah5']).drop_duplicates(['gid','k']); Z=X.merge(I,on=['gid','k']); q=Z[(Z.mkt=='Hits allowed')&(Z.side=='under')]
print('HITS ALLOWED UNDER by pitches per out, last 5 starts'); rep('all',q)
for a,b_ in((0,4.8),(4.8,5.2),(5.2,5.6),(5.6,6),(6,6.4),(6.4,20)): rep(f'  {a}-{b_}',q[(q.ppo5>a)&(q.ppo5<=b_)])
for t in(5.6,5.8,6,6.2,6.5): rep(f'  {t}+ last 5',q[q.ppo5>=t]); rep(f'  {t}+ last 10',q[q.ppo10>=t])
w=q[(q.ppo5>=6)&(q.ns>=4)]; print('SPLITS, 6+'); rep('base',w)
for l,m in(('line 3.5-',w.line<=3.9),('line 4.5',w.line==4.5),('line 5.5+',w.line>5),('plus price',w.pr>=100),('minus price',w.pr<100),('home',w.ishome==True),('road',w.ishome==False),('avg hits below line',w.ah5<w.line),('avg hits at/above line',w.ah5>=w.line),('favorite',w.wp>=.5),('underdog',w.wp<.5),('avg <15 outs',w.ao5<15),('avg 15+ outs',w.ao5>=15),('Apr-May',w.mon<=5),('Jun-Jul',w.mon.isin([6,7])),('Aug on',w.mon>=8)): rep('  '+l,w[m])
print('pitchers',w.pid.nunique()); t=w.groupby('pid').p.sum().sort_values(ascending=False); print('without 5 best',round(w[~w.pid.isin(t.index[:5])].p.mean()*100,1)); rep('over, same spots',Z[(Z.mkt=='Hits allowed')&(Z.side=='over')&(Z.ppo5>=6)&(Z.ns>=4)])
for m in('Earned runs allowed','Outs recorded','Pitcher strikeouts','Walks allowed'):
    for sd in('under','over'): rep(f'  other: {m} {sd}',Z[(Z.mkt==m)&(Z.side==sd)&(Z.ppo5>=6)&(Z.ns>=4)])
rng=np.random.default_rng(0); g=w.groupby('gid').p.agg(['sum','size']).to_numpy(); bs=[(lambda k:k[:,0].sum()/k[:,1].sum())(g[rng.integers(0,len(g),len(g))]) for _ in range(4000)]; print('90% range',np.round(np.percentile(bs,[5,95])*100,1),'units',round(w.p.sum(),1),w.groupby('s').p.sum().round(1).to_dict(),'close units',round(w.pc.sum(),1),w.groupby('s').pc.sum().round(1).to_dict(),'record',int(w.w.sum()),len(w)-int(w.w.sum()))
print('\nNBA METHOD at openers'); z=pd.read_pickle('Zm.pkl'); z=z[z.f.notna()]
for m,g in z.groupby('mkt'):
    for sd,e,p in(('under',g.f-g.beu,g.p_under),('over',1-g.f-g.beo,g.p_over)):
        k=e>.01
        if k.sum()>=100: print(f"{m:22s} {sd:5s} n{k.sum():5d} {p[k].mean()*100:+.1f}% ",{int(y):f'{p[k&(g.s==y)].mean()*100:+.0f}% ({(k&(g.s==y)).sum()})' for y in(2025,2026)})
