exec(open('/tmp/sc.py').read())
import sys
def go(lg,new,olds,minold,minnew):
    b=pd.read_pickle(f'/home/claude/multi/{lg}.pkl'); b=b[b.pr.between(-160,150)&b.p.notna()&(b.n>=5)].copy(); b['s']=b.s.astype(str)
    b=b[b.s.isin(olds+new)]; b['g']=np.where(b.avg.notna()&(b.line>0),b.line/b.avg.where(b.avg>0)-1,np.nan); b=b[b.g.notna()]
    b['old']=~b.s.isin(new); rows=[]
    A=(('any',lambda g:g.g.notna()),('line<=avg',lambda g:g.g<=0),('10%+ under avg',lambda g:g.g<=-.1),('line>avg',lambda g:g.g>0),('10%+ over avg',lambda g:g.g>=.1),('20%+ over',lambda g:g.g>=.2))
    X=(('any',lambda g:g.g.notna()),('b2b',lambda g:g.rest<=1),('dog',lambda g:g.spr>3),('fav',lambda g:g.spr<-3),('line up',lambda g:g.lm>=1),('line down',lambda g:g.lm<=-1),('last>line',lambda g:g.lastv>g.line),('last<line',lambda g:g.lastv<g.line))
    for (mk,sd),g in b.groupby(['mkt','side']):
        for hn,h in(('any',g.ishome.notna()),('home',g.ishome.astype(bool)),('road',~g.ishome.astype(bool))):
            for an,a in A:
                am=a(g)&h
                for xn,x in X:
                    q=g[am&x(g)]; o=q[q.old]; n=q[~q.old]
                    if len(o)>=minold and len(n)>=minnew:
                        ys=o.groupby('s').p.agg(['size','mean']); ys=ys[ys['size']>=15]
                        rows.append((mk,sd,hn,an,xn,len(o),o.p.mean(),zz(o.p),ys['mean'].min(),len(n),n.p.mean(),n.p.sum(),zz(q.p),q.p.mean(),q.p.sum()))
    r=pd.DataFrame(rows,columns='mkt side ha avg extra no old zo miny nn new unew z all u'.split())
    t=r[(r.zo>2)&(r.miny>0)].sort_values('zo',ascending=False); print('\n#####',lg,len(r),'rules; passed on old',len(t),'| new avg %.1f%%'%(100*np.average(t.new,weights=t.nn)) if len(t) else '','share up',(t.new>0).mean() if len(t) else '')
    pd.set_option('display.width',220); print(t.head(40).round(3).to_string())
for lg in('nba','nhl','mlb','wnba','cfb'):
    b=pd.read_pickle(f'/home/claude/multi/{lg}.pkl'); print(lg,b.groupby('s').size().to_dict(),[c for c in('avg','n','lm','lastv','spr','rest','ishome') if c not in b])
    del b
go('nba',['2025-26','2026-27'],['2022-23','2023-24','2024-25'],250,60)
for lg,new,old in(('nhl',['2025-26','2026-27'],['2023-24','2024-25']),('mlb',['2026'],['2024','2025']),('cfb',['2026'],['2024','2025'])):
    try: go(lg,new,old,150,40)
    except Exception as e: print(lg,'ERR',repr(e))
