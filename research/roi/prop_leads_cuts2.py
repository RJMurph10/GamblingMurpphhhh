import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('lt.py').read().split("if __name__")[0])
def yr(q): return ' '.join(f"{s}:{(g.p>0).sum()}-{(g.p<0).sum()} {100*g.p.mean():+.0f}%" for s,g in q.groupby('s'))
def show(k,name,m):
    q=b[L[k]&b.p.notna()].drop_duplicates(['game_id','gsis_id','mkt']); mm=m.reindex(q.index)
    for t,a in((name,q[mm]),('  rest',q[~mm])): 
        if len(a): print(f'{k:11}{t:34}{(a.p>0).sum()}-{(a.p<0).sum()} {a.p.sum():+.1f}u {100*a.p.mean():+.1f}% z{zz(a.p):.1f} | {yr(a)}')
for t in(-6,-3,-1,0,1,3): show('line-out',f'spread<={t} (neg=dog)',b.spr<=t)
show('line-out','dog3+ & tot<45',(b.spr<=-3)&(b.total_line<45)); show('line-out','dog3+ home',(b.spr<=-3)&b.ishome)
for t in(-110,-120,-125,-130,-140,-150): show('first-back',f'price>={t}',b.pr>=t)
show('first-back','div',b.div_game==1); show('first-back','not fav3+',b.spr<3)
for t in(42,43,44,45,46,47,48): show('tackles',f'total<{t}',b.total_line<t)
for t in(-105,-110,-115,-120): show('tackles',f'price>={t}',b.pr>=t)
for t in(43,44,45,46,47): show('big-back',f'total<{t}',b.total_line<t)
show('running-qb','road',~b.ishome); show('running-qb','road & line<=avg',~b.ishome&(b.gap<=0)); show('running-qb','line<=avg',b.gap<=0); 
show('west-early','line<=avg',b.gap<=0); show('west-early','dog',b.spr<0)
show('dog-kicker','price>=-130',b.pr>=-130); show('dog-kicker','price>=-130 no short wk',(b.pr>=-130)&(b.rest>5)); show('dog-kicker','tot45+',b.total_line>=45); show('dog-kicker','price>=-115',b.pr>=-115)
show('after-100','spr<=0..',b.spr<3); show('after-100','road',~b.ishome); show('after-100','price<=-131',b.pr<=-131); show('after-100','-111 or worse',b.pr<=-111)
# generic: does avg vs line matter across NFL markets, unders/overs, split by home/road
print('\nGENERIC NFL: gap bins'); z=b[b.p.notna()&b.gap.notna()&(b.n>=4)].copy(); z['pg']=z.position.replace({'FB':'RB','HB':'RB'})
rows=[]
for (mk,pg,sd),g in z.groupby(['mkt','pg','side']):
    for hn,h in(('any',g.ishome.notna()),('home',g.ishome),('road',~g.ishome)):
        for an,a in(('any',g.gap.notna()),('line<=avg',g.gap<=0),('10%+ under avg',g.gap<=-.1),('line>avg',g.gap>0),('10%+ over avg',g.gap>=.1),('20%+ over',g.gap>=.2)):
            for sn,s in(('any',g.spr.notna()),('dog3+',g.spr<=-3),('fav3+',g.spr>=3)):
                for pn,p in(('any',g.pr.notna()),('-120 or better',g.pr>=-120)):
                    q=g[h&a&s&p]; o=q[q.s!='2026']; n=q[q.s=='2026']
                    if len(o)>=80 and len(n)>=20: rows.append((mk,pg,sd,hn,an,sn,pn,len(o),o.p.mean(),zz(o.p),len(n),n.p.mean(),n.p.sum(),min(o[o.s==y].p.mean() if (o.s==y).any() else -1 for y in('2024','2025')),zz(q.p),q.p.mean(),q.p.sum()))
r=pd.DataFrame(rows,columns='mkt pos side ha avg spr price no old zo nn new unew mino z all u'.split()); print(len(r)); t=r[(r.zo>2)&(r.mino>0)].sort_values('zo',ascending=False); print('passed old',len(t),'avg new',round(100*np.average(t.new,weights=t.nn),1),'share up',(t.new>0).mean().round(2)); pd.set_option('display.width',220); print(t.head(45).round(2).to_string())
