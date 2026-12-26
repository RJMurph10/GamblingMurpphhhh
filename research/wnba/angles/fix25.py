s=open('/home/claude/gs/allbet.py').read(); a=open('all.py').read(); exec(a[:a.index("C={'Points'")])
exec(s[s.index("def nbq"):s.index("for mk in sorted")])
C=pd.read_pickle('C.pkl'); C=C[C.op.notna()&~C.t.str.contains('Milestone')].copy(); TM={'Total Points':'Points','Total Rebounds':'Rebounds','Total Assists':'Assists','Total 3-Point Field Goals':'3-pointers','Total Points and Rebounds':'Pts+Reb','Total Points and Assists':'Pts+Ast','Total Points, Rebounds, and Assists':'Pts+Reb+Ast','Total Assists and Rebounds':'Reb+Ast'}; C['mkt']=C.t.map(TM); C=C[C.mkt.notna()]; C['k']=C.pl.map(nm); C['gid']=C.gid.astype(str)
g=C.groupby(['s','gid','k','mkt']); O=g.op.agg(n='size',nop='nunique',ncur=lambda v:0,op=lambda v:v.mode().iloc[0],share=lambda v:(v==v.mode().iloc[0]).mean()).reset_index(); print(O.groupby('s')[['n','nop','share']].mean().round(2))
x=C[(C.s==2025)&(C.mkt=='Points')]; q=x[(x.gid==x.gid.iloc[0])&(x.k==x.k.iloc[0])]; print(q[['pl','op','cur','o','u']].drop_duplicates().head(14).to_string())
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); D=D[D.mh.notna()]; D['k']=D.pl.map(nm); Z=pd.read_pickle('Z.pkl'); AL={'Points':.05,'Rebounds':.05,'Assists':.1,'3-pointers':.1,'Pts+Reb':.03,'Pts+Ast':.03,'Pts+Reb+Ast':.03,'Reb+Ast':.05}; WT=dict(Rebounds=(.05,.76,.40),Points=(0.03,.74,.24),Assists=(.03,.62,.38)); o=[]
for mk,w in O.groupby('mkt'):
    w=w.merge(D[['gid','k','em','ms','q_'+mk,'a_'+mk,'outm']].rename(columns={'q_'+mk:'proj','a_'+mk:'act'}),on=['gid','k']); w['q']=nbq(w.proj,w.op,AL[mk],.8*w.ms/w.em); c=WT.get(mk,(.04,.85,.33)); w['f']=sig(c[0]+c[1]*lg(.52)+c[2]*lg(w.q)); o.append(w)
X=pd.concat(o); X=X[(X.act!=X.op)&(X.op%1==.5)]; X['w']=X.act<X.op; pr=100/115
def r(l,z): 
    if len(z)>30: print(f'{l:34s}',{int(s):f"{int(v.w.sum())}-{int((~v.w).sum())} {v.w.mean()*100:.1f}% {(v.w.mean()*(1+pr)-1)*100:+.0f}%" for s,v in z.groupby('s')})
print('sanity: unders overall and how far the opener sits from our projection'); r('all unders',X); print(X.assign(d=(X.op-X.proj).abs(),e=(X.op-X.act).abs(),p=(X.proj-X.act).abs()).query("mkt=='Points'").groupby('s')[['d','e','p']].mean().round(2))
for l,z in(('clean only: one opener per prop',X[X.nop==1]),('opener share 80%+',X[X.share>=.8])): r(l,z)
e=X.f-.535
for sh in(0,.8):
    z=X[X.share>=sh]; ez=z.f-.535; print('share',sh)
    for t in(0,.02,.04): r(f' model under {t}',z[ez>t])
    r(' rebounds under .02',z[(ez>.02)&(z.mkt=='Rebounds')]); r(' model OVER (should lose/flat)',z[z.f<.46])
X.to_pickle('X25.pkl')
