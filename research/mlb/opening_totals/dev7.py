import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('final26.py').read().split("p=pred(T1,bt); Z=None")[0])
F=SETS['mkt,wx,v3']
def rec(R): R=np.array(R,float); return f'{R[:,0].mean():.0f}-{R[:,1].mean():.0f}, {R[:,2].mean():+.1f}u, {100*R[:,2].sum()/R[:,3].sum():+.1f}%'
q=(4,4.5,45)
for th in(.02,.03,.04):
    A_=[];Bm=collections.defaultdict(list) if (collections:=__import__('collections')) else 0; O=[]; P5=[]
    for sd in range(12):
        tr_=noise(T0,q,sd); te_=noise(T1,q,100+sd); u,s,mk,o=grade(te_,pred(te_,fit(tr_)),th); A_.append(((u>0).sum(),(u<0).sum(),u.sum(),len(u))); mo=te_[mk].date.dt.month.clip(4,9).values
        for m in range(4,10): Bm[m].append(((u[mo==m]>0).sum(),(u[mo==m]<0).sum(),u[mo==m].sum(),max((mo==m).sum(),1)))
        if sd<4:
            u,s,mk,o=grade(tr_,loso(tr_,F),th); P5.append(((u>0).sum(),(u<0).sum(),u.sum(),len(u))); m5=tr_[mk].date.dt.month.clip(4,9).values
            for m in range(4,10): Bm[f'5yr {m}'].append(((u[m5==m]>0).sum(),(u[m5==m]<0).sum(),u[m5==m].sum(),(m5==m).sum()))
    print(f'--- EV>{th} typical forecast | 2021-25',rec(P5),'| 2026',rec(A_))
    for k,v in sorted(Bm.items(),key=lambda z:str(z[0])): print('   ',k,rec(v))
# strict walk-forward: fit only on seasons before the tested one
for th in(.02,.04):
    print('strictly past seasons only, EV>',th)
    for y in range(2022,2027):
        T=T0 if y<2026 else T1; R=[]
        for sd in range(4):
            tr_=noise(T0,q,sd); te_=noise(T,q,sd if y<2026 else 100+sd); te_=te_[te_.season==y]; tr_=tr_[tr_.season<y]; u,s,mk,o=grade(te_,pred(te_,fit(tr_)),th); R.append(((u>0).sum(),(u<0).sum(),u.sum(),len(u)))
        print('   ',y,rec(R))
# first five + team totals at opener 2025
R=pd.read_pickle('R.pkl'); R=R[R.y==2025].drop_duplicates(['i','t','tm']); gg=g.loc[R.i].reset_index(drop=True); R=R.reset_index(drop=True); f=R.t.str.startswith('1st 5'); 
f5=(gg.af5+gg.hf5); r=np.where(f5>R.L,pay(R.ov),np.where(f5<R.L,-1,0)); mt=(gg.mk0 if 'mk0' in gg else gg.mk_a+gg.mk_h)
res=f5[f]-R.L[f]; print('F5 2025 opener error: mean',res.mean().round(2),'n',f.sum(),'corr of result vs model gap',np.corrcoef(res,(gg.m_v3*.55-R.L)[f].fillna(0))[0,1].round(3))
for o in(1,-1):
    for c in(.25,.5): 
        k=f&((gg.m_v3*.55-R.L)*o>c); d_=(f5-R.L)*o; u=np.where(d_>0,pay(R.ov if o==1 else R.un),np.where(d_<0,-1,0)); show(u[k],R.y.values[k],f'F5 {"over" if o==1 else "under"} gap>{c}')
