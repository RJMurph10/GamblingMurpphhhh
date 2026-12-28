import sys; sys.path.insert(0,'hp')
from grade import *
W,O=pd.read_pickle('bk/rebW.pkl')
for X in(W,O): X['mt']=X.l3-X.em
o=O[(O.mt>-4)&((O.e>.01)|(O.strong&(O.e>0)))]
j=o.merge(W[['gid','aid','line','u','o','e','p','win','be','strong','rule']].rename(columns=dict(line='cl',u='cu',o='co',e='ce',p='cp',win='cw',be='cb',strong='cs',rule='cr')),on=['gid','aid'])
def r2(l,q):
    rep(l+' @open',q); rep(l+' @last',q.assign(p=q.cp,win=q.cw,be=q.cb))
d=j.cl-j.line
r2('line fell 1+',j[d<=-1]); r2('same line',j[d==0]); r2('line rose 1+',j[d>=1])
f=j[d<=-1]; still=(f.ce>.01)|(f.cs&(f.ce>0)); r2('fell, still a pick at last line',f[still]); r2('fell, no longer a pick',f[~still])
s=j[d==0]; st=(s.ce>.01)|(s.cs&(s.ce>0)); r2('same line, still',s[st]); r2('same line, price gone',s[~st])
all_=(j.ce>.01)|(j.cs&(j.ce>0)); r2('ALL still',j[all_]); r2('ALL gone',j[~all_])
for a,b in((-1,-.02),(-.02,-.01),(-.01,0),(0,.01),(.01,.03),(.03,1)): rep(f'opener picks, edge at last line {a}..{b}',j[(j.ce>a)&(j.ce<=b)].assign(p=lambda q:q.cp,win=lambda q:q.cw,be=lambda q:q.cb))
# assists 3+ after the minutes cut, last line
D=pd.read_pickle('bk/LC.pkl'); N=pd.read_pickle('hp/N_prod.pkl'); N['gid']=N.gid.astype(str); N['aid']=N.aid.astype(float).astype(int); N=N.drop_duplicates(['gid','aid'])
for w in('open','close'):
    x=walk(D[w][['s','gid','aid','mkt','line','o','u']],N,['Assists'],('2023-24','2024-25','2025-26','2026-27')); x=x[(x.side=='under')&(x.e>.03)].merge(N[['gid','aid','l3']],on=['gid','aid']); k=x[x.l3-x.em>-4]
    rep('assists 3+ '+w,x); rep('  minutes ok',k); print(int(x.win.sum()),int(len(x)-x.win.sum()),round(x.p.sum(),1))
print('ast',int(k.win.sum()),int(len(k)-k.win.sum()),round(k.p.sum(),1), {s:(int(q.win.sum()),int(len(q)-q.win.sum()),round(q.p.sum(),1)) for s,q in k.groupby('s')})
