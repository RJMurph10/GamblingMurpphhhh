s=open('scobet.py').read(); exec(s[:s.index("D=pd.read_pickle")]); Z=pd.read_pickle('ZS.pkl'); Z=Z[Z.f_n.notna()].copy(); Z['eu']=Z.f_n-Z.beu; Z['eo']=1-Z.f_n-Z.beo
U=Z.assign(side='under',e=Z.eu,p=Z.p_under,w=Z.w_under,be=Z.beu,pr=Z.pr_under); O=Z.assign(side='over',e=Z.eo,p=Z.p_over,w=Z.w_over,be=Z.beo,pr=Z.pr_over); A=pd.concat([U,O]); B=A[A.e>.02].copy()
def r(l,q):
    if len(q)<40: print(f'{l:44s} n{len(q)}'); return
    a=q.p.groupby(q.gid).agg(['sum','size']); m=q.p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(q); print(f"{l:44s} n{len(q):5d} hit {q.w.mean()*100:.1f} need {q.be.mean()*100:.1f} roi {m*100:+.1f} t{m/se:+.1f} |",' '.join(f"{s}:{v.p.mean()*100:+.0f}%/{v.p.sum():+.0f}u({len(v)})" for s,v in q.groupby('s')))
print('SCORING PROPS 2%+'); r('points + 3s, both sides',B[B.mkt.isin(['Points','3-pointers'])]); r('all scoring markets',B)
one=B.sort_values('e',ascending=False).drop_duplicates(['gid','k']); r('one bet per player',one); r('one per player: overs',one[one.side=='over']); r('one per player: unders',one[one.side=='under'])
for t in(.01,.03,.05,.07): r(f'one per player {t}+',one[one.e>t] if t>.02 else A[A.e>t].sort_values('e',ascending=False).drop_duplicates(['gid','k']))
print('injury knowledge'); r('no regular missing on his team',one[one.outm==0]); r('regulars missing',one[one.outm>0]); r('  missing, overs',one[(one.outm>0)&(one.side=='over')]); r('  nobody missing, overs',one[(one.outm==0)&(one.side=='over')])
P=B[B.mkt.isin(['Points','3-pointers'])]
for m in('Points','3-pointers'):
    q=P[P.mkt==m]; print(m); L=((0,9.5),(9.5,15.5),(15.5,21.5),(21.5,50)) if m=='Points' else ((0,.6),(.6,1.6),(1.6,2.6),(2.6,9))
    for sd in('under','over'):
        for a_,b_ in L: r(f'  {sd} line {a_}-{b_}',q[(q.side==sd)&(q.line>a_)&(q.line<=b_)])
        r(f'  {sd} starters',q[(q.side==sd)&(q.st==1)]); r(f'  {sd} bench',q[(q.side==sd)&(q.st==0)]); r(f'  {sd} hot shooter',q[(q.side==sd)&((q.luck if m=="Points" else q.luck3)>(1.5 if m=="Points" else .35))]); r(f'  {sd} cold shooter',q[(q.side==sd)&((q.luck if m=="Points" else q.luck3)<(-1.5 if m=="Points" else -.35))])
        r(f'  {sd} opp gives up 3s',q[(q.side==sd)&(q.o3a>1.04)]); r(f'  {sd} fav 8+',q[(q.side==sd)&(q.sp0>=8)]); r(f'  {sd} dog 8+',q[(q.side==sd)&(q.sp0<=-8)]); r(f'  {sd} plus price',q[(q.side==sd)&(q.pr>=100)])
# with rebound/assist model, whole card
RA=pd.read_pickle('Z.pkl'); RA=RA[RA.mkt.isin(['Rebounds','Assists'])]; a=[]
RA['e_']=RA.fu-RA.beu; x=RA[RA.e_>.02].assign(side='under',e=lambda d:d.e_,p=lambda d:d.p_under,w=lambda d:d.w_under,be=lambda d:d.beu); C=pd.concat([one,x]); C['gid']=C.gid.astype(str); r('CARD: scoring one per player + reb/ast unders',C); r('CARD best single bet per player',C.sort_values('e',ascending=False).drop_duplicates(['gid','k'])); print('bets per season day',{s:round(len(v)/max(v.gid.nunique(),1),2) for s,v in C.groupby('s')},'per game')
