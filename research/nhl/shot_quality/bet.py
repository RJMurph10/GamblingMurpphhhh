import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('base.py').read())
B=pd.read_pickle('B.pkl'); 
def walk(w,pm,lo,first=2015):
    """win chance: the price plus the model's disagreement, weight learned on earlier seasons only"""
    out=pd.Series(np.nan,B.index); ws={}
    for s in range(first,2028):
        tr=B[(B.s<s)&B[w].notna()&B[pm].notna()&(B.s>=2013)]; te=B[(B.s==s)&B[w].notna()&B[pm].notna()]
        if not len(te): continue
        f=lambda q:np.c_[lg(q[w]),lg(q[pm])-lg(q[w])]
        m=LogisticRegression(C=100).fit(f(tr),tr.y); out[te.index]=m.predict_proba(f(te))[:,1]; ws[s]=round(m.coef_[0][1],2)
    return out,ws
def bets(p,h,a,mask=None):
    q=B[p.notna()&B[h].notna()].copy(); q['f']=p[q.index]
    if mask is not None: q=q[mask[q.index]]
    x=pd.concat([q.assign(side='H',e=q.f*(1+pay(q[h]))-1,pr=q[h],r=np.where(q.y==1,pay(q[h]),-1.)),q.assign(side='A',e=(1-q.f)*(1+pay(q[a]))-1,pr=q[a],r=np.where(q.y==0,pay(q[a]),-1.))]); return x
def rep(l,x):
    if len(x)<20: print(l,'n',len(x)); return
    t=x.r.mean()/x.r.std()*len(x)**.5; by=x.groupby('s').r.sum(); print(f"{l:40} {(x.r>0).sum()}-{(x.r<0).sum()} {x.r.sum():+.1f}u {100*x.r.mean():+.1f}% t{t:+.1f} up {(by>0).sum()}/{len(by)} | "+' '.join(f"{s%100}:{v:+.0f}" for s,v in by.items()))
if __name__=='__main__':
    for nm,w,h,a,pm in(('OPENER, model on open info','po_','ohm','oam','p_open'),('OPENER, lineup+goalie known','po_','ohm','oam','p_all'),('CLOSE, lineup+goalie known','pc_','chm','cam','p_all'),('CLOSE, open info','pc_','chm','cam','p_open')):
        p,ws=walk(w,pm,0); print('\n##',nm,'weights',ws); k=p.notna(); print('log loss blend',round(ll(p[k],B.y[k]),4),'price',round(ll(B[w][k],B.y[k]),4))
        x=bets(p,h,a)
        for t in(0,.02,.04,.06,.08,.1): rep(f'edge {t:.0%}+',x[x.e>t])
        z=x[x.e>.04]
        for l,q in(('fav',z[z.pr<0]),('dog',z[z.pr>0]),('dog 150+',z[z.pr>=150]),('home',z[z.side=='H']),('road',z[z.side=='A']),('first 20 gms',z[z.gn<20]),('20+',z[z.gn>=20]),('playoffs',z[z.po])): rep('   4%+ '+l,q)
    p,_=walk('po_','p_open',0); x=bets(p,'ohm','oam'); z=x[(x.e>.04)&x.chm.notna()]; cl=np.where(z.side=='H',z.pc_-z.po_,z.po_-z.pc_); print('\nline moved to our side',(cl>.002).mean().round(3),'away',(cl<-.002).mean().round(3),'avg pts',round(100*cl.mean(),2)); z=z.assign(r=np.where(z.side=='H',np.where(z.y==1,pay(z.chm),-1.),np.where(z.y==0,pay(z.cam),-1.))); rep('same bets at the close',z)
