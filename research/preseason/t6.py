import subprocess
from new import *
R='/home/claude/nbaprops'
b=subprocess.run(['git','-C',R,'show','origin/props-history:nba/2026-27.jsonl.gz'],capture_output=True).stdout
G=[json.loads(x) for x in gzip.decompress(b).decode().splitlines()]; print('regular games',len(G),G[0]['date'],G[-1]['date'],{g.get('seasonType') for g in G})
S={'Points Milestones':('PTS',),'Rebounds Milestones':('REB',),'Assists Milestones':('AST',),'3-Point Field Goals Milestones':('3PT',),'Points + Rebounds Milestones':('PTS','REB'),'Points + Assists Milestones':('PTS','AST'),'Points + Assists + Rebounds Milestones':('PTS','AST','REB')}
f=lambda s,k:float(str(s.get(k,'0')).split('-')[0] or 0)
imp=lambda o:np.where(o<0,-o/(100-o),100/(100+o))
def grade(G,key):
    Rw=[]
    for g in G:
        for b in g[key].values():
            for r in b['rows']:
                if r['t'] in S and r.get('a') and r.get('px') and r['px'][0] and r.get('cur'):
                    x=g['box'].get(r['a'])
                    if not x or x.get('dnp') or not x.get('s') or not f(x['s'],'MIN'): continue
                    Rw.append((g['id'],g['date'][:10],r['a'],x['n'],r['t'],r['cur'][0],r['px'][0],sum(f(x['s'],k) for k in S[r['t']]),f(x['s'],'MIN')))
    d=pd.DataFrame(Rw,columns='g d a n t line p v min'.split()); d['imp']=imp(d.p.values.astype(float)); d['hit']=d.v>=d.line; d['u']=np.where(d.hit,np.where(d.p<0,-100/d.p,d.p/100),-1)
    d['k']=(d.imp-.52).abs(); return d.sort_values('k').drop_duplicates(['g','a','t'])
def sh(q,l): print(f"{l:42s} n{len(q):5d} hit {q.hit.mean():.3f} priced {q.imp.mean():.3f} {q.u.sum():+7.1f}u {100*q.u.mean():+5.1f}% min {q['min'].mean():.1f}")
reg=grade(G,'books'); reg=reg[(reg.imp>.38)&(reg.imp<.68)]
pre=grade(L('nba',2026),'props')
for d,l in((reg,'REGULAR same feed'),(pre,'PRESEASON')):
    sh(d,l); [sh(q,'   '+t) for t,q in d.groupby('t')]
# cluster-safe: by player-game and by game
P=pre[pre.t=='Points Milestones']; print('points hit by game cluster CI',(100*np.percentile([P.sample(len(P),replace=True,random_state=i).hit.mean() for i in range(2000)],[2.5,97.5])).round(1))
gm=[q for _,q in pre.groupby('g')]; r=np.random.default_rng(0); print('all markets hit CI resampling games',np.percentile([pd.concat([gm[i] for i in r.integers(0,len(gm),len(gm))]).hit.mean() for _ in range(600)],[2.5,97.5]).round(3))
for pr in(-110,-120,-130,-140): h=1-P.hit.mean(); print('points under at',pr,'returns %+.1f%%'%(100*(h*100/-pr-(1-h))), 'all: %+.1f%%'%(100*((1-pre.hit.mean())*100/-pr-pre.hit.mean())))
# played in the 2026 Summer League = rookies and second-year players
sl={a for g in L('nba-summer',2026) for a,x in g['box'].items() if x.get('s') and f(x['s'],'MIN')}
sl0={a for y in(2018,2019,2022,2023,2024,2025) for g in L('nba-summer',y) for a,x in g['box'].items() if x.get('s') and f(x['s'],'MIN')}
sh(pre[pre.a.isin(sl)],'played Summer League 2026'); sh(P[P.a.isin(sl)],'   points only'); sh(pre[pre.a.isin(sl-sl0)],'   first-year only'); sh(P[P.a.isin(sl-sl0)],'      points only'); sh(P[~P.a.isin(sl)],'veterans, points')
print(P[P.a.isin(sl-sl0)][['d','n','line','p','v','min']].to_string())
# by expected minutes: starters' last preseason game
for y in(2021,2022,2023,2024,2025,2026):
    gg=L('nba',y); n={}; rows=[]
    for g in gg:
        for t in g['teams']: n[t['id']]=n.get(t['id'],0)+1
        for a,x in g['box'].items():
            if a in g['starters'] and x.get('s'): rows.append((max(n[t['id']] for t in g['teams']),f(x['s'],'MIN')))
    q=pd.DataFrame(rows,columns=['n','m']); print(y,'starter minutes by game',q[q.n<=5].groupby('n').m.mean().round(1).to_dict())
