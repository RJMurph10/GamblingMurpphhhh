import io,contextlib
with contextlib.redirect_stdout(io.StringIO()):
    exec(open('l2.py').read().split("print('corr realised")[0])
exec(open('/tmp/sc.py').read())
b=b[b.week<=22]; b['s']=b.season.astype(str); r3=b.mkt.eq('Receptions'); O=b.side.eq('over'); U=~O; QB=b.position.eq('QB')
q3=lambda c:b[c].quantile(.33)
L={'first-back':r3&U&b.missed.between(1,2)&(b.ts<.2),'big-back':RB&ry&U&(b.weight>=225)&(b.pf7<=q3('pf7'))&(b.pdl<=q3('pdl')),
'west-early':ry&U&~b.ishome&b.team.isin(['SEA','SF','LA','LAC','LV','ARI'])&(b.gametime.str[:2].astype(int)<=13),
'after-100':r3&U&(WR|TE)&(b.lastyd>=100)&~(b.spr<=-3),'running-qb':ry&U&QB&(b.line>=30)&(b.pr<100),
'tackles':b.mkt.eq('Tackles+Ast')&U&(b.gap>=.2)&(b.n>=4)&(b.pr>=-160),'line-out':b.mkt.eq('Rush+Rec yds')&RB&U&(b.ol_out>0),'dog-kicker':b.mkt.eq('FGs made')&O&(b.spr<=-3)}
b['ha']=np.where(b.ishome,'home','road'); b['avg']=np.where(b.gap.isna(),None,np.where(b.gap<=0,'line<=avg','line>avg')); b['avg2']=cu(b.gap,[-9,-.1,.1,9],['10%+ under avg','near avg','10%+ over avg'])
b['price']=cu(b.pr,[-1000,-130.5,-110.5,1000],['-131 or worse','-130..-111','-110+']); b['fav']=cu(b.spr,[-50,-3,2.9,50],['dog3+','close','fav3+']); b['tl']=np.where(b.total_line>=45,'tot45+','tot<45'); b['short']=np.where(b.rest<=5,'short','no'); b['dv']=np.where(b.div_game==1,'div','nondiv')
b['ls']=np.where(b['last'].isna(),None,np.where(b['last']>b.line,'last over','last under')) if 'last' in b else None
b['ll']=np.where(b.line>=b.groupby('mkt').line.transform('median'),'big line','small line'); b['wk']=np.where(b.week<=9,'wk1-9','wk10+')
if __name__=='__main__':
    D=['ha','avg','avg2','price','fav','tl','short','dv','ll','wk','ls']
    for k,m in L.items():
        q=b[m&b.p.notna()].drop_duplicates(['game_id','gsis_id','mkt']); print('\n=====',k)
        old=q.s!='2026'
        print(line(k,q,['2026']))
        for d in D:
            for v in sorted(q[d].dropna().astype(str).unique()):
                if v in('nan','no','None'): continue
                a=q[q[d].astype(str)==v]
                if len(a)>=25: print('  ',line(f'{d}={v}',a,['2026']))
