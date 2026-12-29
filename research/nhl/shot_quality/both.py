exec(open('bet.py').read().split("if __name__")[0]); V,V2=pd.read_pickle('V.pkl'); B=pd.read_pickle('B2.pkl')
RS=['b2h','b2a','r3h','r3a','pog']; 
def pred(c):
    p=pd.Series(np.nan,B.index)
    for s in range(2013,2028):
        tr=B[(B.s<s)&(B.s>=2011)&(B.gn>=5)&B.y.notna()]; te=B[B.s==s]; p[te.index]=make_pipeline(StandardScaler(),LogisticRegression(C=.05)).fit(tr[c],tr.y).predict_proba(te[c])[:,1]
    return p
old=pred(['d_g_0.025','d_sog_0.04','d_gke']+RS); new=V['base']; bl=V2['base + market memory']
k=B.po_.notna()&old.notna()&new.notna()&bl.notna()&(B.s>=2015); o=B[k].copy(); do=old[o.index]-o.po_; dn=new[o.index]-o.po_
def g(d,m,l,q0=2015):
    r=np.where(d>0,np.where(o.y==1,pay(o.ohm),-1.),np.where(o.y==0,pay(o.oam),-1.)); w=o.assign(r=r)[m]; rep(l,w); rep('     since 2022',w[w.s>=2022])
    h=d[m]>0; cr=np.where(h,np.where(w.y==1,pay(w.chm),-1.),np.where(w.y==0,pay(w.cam),-1.)); w2=w.assign(r=cr)[w.chm.notna()]; rep('     at the close, since 2022',w2[w2.s>=2022])
ag=np.sign(do)==np.sign(dn)
g(do,do.abs()>.06,'old, usual starter assumed, 6+'); g(dn,dn.abs()>.06,'new 6+')
for t in(.04,.05,.06): g(dn,ag&(do.abs()>t)&(dn.abs()>t),f'both {t*100:.0f}+ on the same side')
g(do,(do.abs()>.06)&~(ag&(dn.abs()>.04)),'old 6+ only, new disagrees or under 4'); g(dn,(dn.abs()>.06)&~(ag&(do.abs()>.04)),'new 6+ only')
av=(do+dn)/2; g(av,av.abs()>.06,'average of the two 6+'); g(av,av.abs()>.05,'average 5+'); g(av,av.abs()>.08,'average 8+')
