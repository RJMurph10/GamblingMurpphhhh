from new import *
import collections
# NBA preseason 2026 X+ props
R=[]
f=lambda s,k:float(str(s.get(k,'0')).split('-')[0] or 0)
S={'Points Milestones':('PTS',),'Rebounds Milestones':('REB',),'Assists Milestones':('AST',),'3-Point Field Goals Milestones':('3PT',),'Points + Rebounds Milestones':('PTS','REB'),'Points + Assists Milestones':('PTS','AST'),'Points + Assists + Rebounds Milestones':('PTS','AST','REB')}
g0=L('nba',2026); print(list(g0[5]['box'].items())[:2],g0[5]['starters'][:3])
cnt=collections.Counter()
for g in g0:
    for b in g['props'].values():
        for r in b['rows']:
            if r['t'] not in S or not r['a']: continue
            x=g['box'].get(r['a']); cnt['box' if x else 'nobox']+=1
            if not x or x.get('dnp') or not x.get('s') or x['s'].get('MIN') in(None,'0','','--'): cnt['void']+=1; continue
            v=sum(f(x['s'],k) for k in S[r['t']]); p=(r.get('px') or [None,None]); 
            R.append(dict(d=g['date'][:10],g=g['id'],n=x['n'],a=r['a'],st=r['a'] in g['starters'],t=r['t'],line=r['cur'][0],cur=p[0],op=p[1],v=v,min=f(x['s'],'MIN')))
p=pd.DataFrame(R); p.to_pickle('nbap.pkl'); print(len(p),cnt,p.min.__class__); p['hit']=p.v>=p.line
pay=lambda o:np.where(o<0,-100/o,o/100); 
for c in('op','cur'):
    q=p[p[c].notna()]; p['u'+c]=np.where(p.hit,pay(p[c]),-1); p.loc[p[c].isna(),'u'+c]=np.nan
p['imp']=np.where(p.cur<0,-p.cur/(100-p.cur),100/(100+p.cur))
def sh(q,l): print(f"{l:38s} n{len(q):5d} hit {q.hit.mean():.3f} priced {q.imp.mean():.3f} over cur {q.ucur.sum():+7.1f}u {100*q.ucur.mean():+5.1f}% open {q.uop.sum():+7.1f}u")
sh(p,'all X+ overs')
for t,q in p.groupby('t'): sh(q,t)
sh(p[p.st],'starters'); sh(p[~p.st],'bench')
dd=pd.to_datetime(p.d); 
for lo,hi in(('2026-10-01','2026-10-07'),('2026-10-07','2026-10-12'),('2026-10-12','2026-10-25')): sh(p[(p.d>=lo)&(p.d<hi)],lo)
P=p[p.t=='Points Milestones']
for lo,hi in((0,10),(10,13),(13,16),(16,40)): sh(P[(P.line>=lo)&(P.line<hi)],f'points line {lo}-{hi}')
print(P.groupby(['g','a']).size().describe()); print('games',p.g.nunique(),'players',p.a.nunique()); print(P[['n','line','cur','v','min']].head(12)); 
# NFL 2026 half / team totals
print(); rows=collections.defaultdict(list)
for g in L('nfl',2026)[:1]:
    for b in g['props'].values(): print(json.dumps(b['rows'])[:2500]); print(g['teams'])
