s=open('/tmp/s27.py').read().split("x=walk(")[0]; exec(s)
import json
OL=json.load(open('/home/claude/nbaprops/scripts/model-props/nba_weights.json'))
LN0=pd.read_pickle('/home/claude/hp/LN.pkl'); LN0=LN0[LN0.mkt.isin(['Rebounds','Blocks'])&LN0.s.isin(C)]; LN0['r']=[C[a].index(b) if b in C[a] else 99 for a,b in zip(LN0.s,LN0.book)]; LN0=LN0[LN0.r<99].sort_values('r'); LN0['gid']=LN0.gid.astype(N.gid.dtype)
OPN=LN0[LN0.when=='open'].drop_duplicates(['gid','aid','mkt'])
nw={}
L3=N[['gid','aid','l3']].drop_duplicates(['gid','aid'])
for mk in('Rebounds','Blocks'):
    T={'open':table(OPN,N,mk),'close':table(CL,N,mk)}
    for k in T: T[k]=T[k].merge(L3,on=['gid','aid']); T[k]=T[k][T[k].em>=12]
    past={k:v[v.s!='2026-27'] for k,v in T.items()}; past['pooled']=pd.concat(past.values())
    nw[mk]={k:weights(v) for k,v in past.items()}
    old=(OL[mk]['spread'],np.array(OL[mk]['weights'])); print('==',mk,'old',old); [print('  new',k,v[0],v[1].round(4)) for k,v in nw[mk].items()]
    for k in('open','close'):
        t=T[k][T[k].s=='2026-27']; print('  this season',k,'n',len(t),'logloss book',ll(t.q,t.y).round(5),end=' ')
        for nn,(al,w) in(('old',old),*nw[mk].items()):
            f=chance(t,al,w); q=t.assign(e=f-t.beu,p=np.where(t.y==1,pay(t.u.values),-1.)); q=q[(q.l3-q.em>-4)]; a=q[q.e>.01]; b=q[q.e>.03]
            print(f'\n    {nn:7} ll {ll(f,t.y):.5f} 1+: {int(a.y.sum())}-{int(len(a)-a.y.sum())} {a.p.sum():+.1f}u {100*a.p.mean():+.1f}% | 3+: {int(b.y.sum())}-{int(len(b)-b.y.sum())} {b.p.sum():+.1f}u',end='')
        print()
    # walk forward: weights from filed openers of earlier seasons vs clean ones
    LS=pd.read_pickle('/home/claude/hp/LS.pkl'); LS=LS[LS.mkt==mk]; LS['gid']=LS.gid.astype(N.gid.dtype); O=table(LS,N,mk); O=O[O.em>=12]
    for i,s_ in enumerate(ORD[1:],1):
        pr=ORD[:i]; A={'filed':O[O.s.isin(pr)],'open':T['open'][T['open'].s.isin(pr)],'close':T['close'][T['close'].s.isin(pr)]}
        for k in('open','close'):
            t=T[k][T[k].s==s_]; r=[]
            for nn,tr in A.items():
                al,w=weights(tr); f=chance(t,al,w); q=t.assign(e=f-t.beu,p=np.where(t.y==1,pay(t.u.values),-1.)); q=q[(q.l3-q.em>-4)&(q.e>.01)]; r.append(f'{nn}: ll {ll(f,t.y):.5f} {len(q)} {q.p.sum():+.0f}u {100*q.p.mean():+.1f}%')
            print('  ',s_,k,' | '.join(r))
