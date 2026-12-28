import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('final26.py').read().split("p=pred(T1,bt); Z=None")[0])
q=(4,4.5,45); ALL=pd.concat([T0,T1]); F=SETS['mkt,wx,v3']
def run(K,yrs,ths):
    R={(y,t):[] for y in yrs for t in ths}; W_={k:[0,0] for k in R}
    for s in range(K):
        e=noise(ALL,q,1000+s)
        for y in yrs:
            tr_=e[e.season<y]; te_=e[e.season==y]; p=pred(te_,fit(tr_))
            for t in ths: u,_,mk,o=grade(te_,p,t); R[y,t].append((u.sum(),len(u),(u>0).sum(),(u<0).sum()))
    for t in ths:
        tot=0;n=0
        for y in yrs: a=np.array(R[y,t],float); tot+=a[:,0].mean();n+=a[:,1].mean(); print(f'EV>{t} {y}: {a[:,2].mean():.0f}-{a[:,3].mean():.0f} {a[:,0].mean():+.1f}u {100*a[:,0].sum()/a[:,1].sum():+.1f}%  draw sd {a[:,0].std():.1f}  10-90% {np.percentile(a[:,0],10):+.0f}..{np.percentile(a[:,0],90):+.0f}')
        print(f'   total {tot:+.1f}u {100*tot/n:+.1f}%')
run(60,range(2022,2027),(.02,.03,.04))
# the exact earlier call, more seeds
for block in (range(100,104),range(100,112),range(100,160),range(300,360)):
    a=[]
    for sd in block: te_=noise(T1,q,sd); u,_,_,_=grade(te_,pred(te_,fit(noise(T0,q,sd-100))),.02); a.append(u.sum())
    print('earlier method seeds',block,np.mean(a).round(1),np.std(a).round(1))
print('=== simple: market ratings + weather only'); F=SETS['mkt, weather']; run(60,range(2022,2027),(.02,.03)); print('weights',np.mean([fit(noise(ALL,q,1000+s)) for s in range(60)],0).round(4))
