import io,contextlib
from lib import *
import json,collections
g=pd.read_pickle('/home/claude/mb/G3.pkl'); 
with contextlib.redirect_stdout(io.StringIO()): exec(open('/home/claude/mb/dev2.py').read().split("if __name__")[0].replace("pd.read_pickle('/home/claude/mb/G2.pkl')","pd.read_pickle('/home/claude/mb/G3.pkl')"))
F=SETS['mkt,wx,v3']
# line shopping at the opener
d=prep('dk',range(2021,2026)); p=loso(d,F); u,s,m,o=grade(d,p,.04); base=u.sum(),len(u)
z=d[m].copy(); oo=o[m]; pp=p[m]; best=np.full(len(z),-9.); res=np.zeros(len(z)); T=z['T'].values
for bk in('dk','fd','cz','mg','b3','br'):
    L,ov,un=[z[f'{bk}_o_{c}'].values for c in('tot','ov','un')]; dl=(L-z.L.values); pw=np.where(oo,pp-dl*.085,1-pp+dl*.085); pr=np.where(oo,pay(ov),pay(un)); ev=np.where(np.isnan(L)|(abs(dl)>1),-9,pw*(1+pr)-1); r=np.where(oo,T-L,L-T); uu=np.where(r>0,pr,np.where(r<0,-1,0)); k=ev>best; best=np.where(k,ev,best); res=np.where(k,uu,res)
print('DK only',round(base[0],1),base[1]); show(res,z.season.values,'same picks, best of 6 books at the open')
for rule in(('dk',),('dk','fd')):
    tot=None
# picks found at any big book: bet where EV best >.04 with each book's own opener
E=[];
for bk in('dk','fd','cz','mg','b3','br'):
    x=prep(bk,range(2021,2026)); q=loso(x,F); u,s,mk,o=grade(x,q,-1); eo=q*(1+pay(x.ov))-1;eu=(1-q)*(1+pay(x.un))-1; E.append(pd.DataFrame(dict(id=x.game_id,ev=np.maximum(eo,eu),u=u,s=s,bk=bk,o=eo>eu)))
E=pd.concat(E); 
for th in(.02,.04,.06):
    y=E[E.ev>th].sort_values('ev',ascending=False).drop_duplicates('id'); show(y.u,y.s,f'best book per game EV>{th}')
    c=E.groupby(['id','o']).ev.agg(['mean','size']); 
# agreement between books' openers
P=E.pivot_table(index='id',columns='bk',values='ev'); n4=(P>.04).sum(1); y=E[(E.bk=='dk')&(E.ev>.04)].copy(); y['n']=y.id.map(n4); 
for k in(1,2,3,4,5,6): show(y.u[y.n==k],y.s[y.n==k],f'DK pick, {k} books agree')
# which other markets have prices?
for yr in(2024,2025,2026):
    c=collections.Counter(); n=0
    for l in open(f'/home/claude/ml/l{yr}.jsonl') if False else open(f'/home/claude/ml/h{yr}.jsonl'):
        j=json.loads(l); n+=1
        if n==400: print(yr,str(j)[:900])
        for q_ in j.get('props',[]) or j.get('lines',[]) or []: c[q_[1] if isinstance(q_,list) else str(q_)[:30]]+=1
    print(yr,n,c.most_common(40))
