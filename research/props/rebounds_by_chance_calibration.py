import pandas as pd,numpy as np
W,O=pd.read_pickle('/home/claude/bk/rebW.pkl'); L=pd.read_pickle('/home/claude/hp/GL.pkl')
def prep(X):
    X=X.copy(); X['mt']=X.l3-X.em; X=X[(X.mt>-4)&(X.act!=X.line)] if 'act' in X else X[X.mt>-4]; X['ch']=X.e+X.beu; X['w']=X.win.astype(bool); return X
W,O=prep(W),prep(O); print(list(W.columns)); print(W.groupby('s').size().to_dict(), L.columns.tolist() if hasattr(L,'columns') else type(L))
f=lambda q:f"{int(q.w.sum())}-{int((~q.w).sum())} {100*q.w.mean():.1f}% {q.p.sum():+.1f}u ({100*q.p.mean():+.1f}%)" if len(q) else '-'
for nm,X in(('LAST LINE',W),('OPENER',O)):
    print('##',nm,'picks we bet: model 1+ or strong rule'); B=X[(X.e>.01)|X.strong]
    for a,b in((0,.5),(.5,.55),(.55,.6),(.6,.65),(.65,.7),(.7,.75),(.75,1)):
        q=B[(B.ch>=a)&(B.ch<b)]; 
        if len(q): print(f'  {a:.0%}-{b:.0%} said {100*q.ch.mean():.0f}% need {100*q.beu.mean():.0f}%',f(q),'|',' '.join(f"{s[2:]}:{100*g.w.mean():.0f}%/{g.p.sum():+.0f}" for s,g in q.groupby('s')))
print('=========')
def day(X):
    X=X.copy(); X['t']=pd.to_datetime(X.date,utc=True,format='mixed'); X['day']=(X.t-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); X['both']=X.strong&(X.e>.01); X['ret']=X.ch/X.beu-1; X['star']=np.where(X.e>.03,2,1); X['grp']=np.where(X.both&(X.e>.03),4,np.where(X.e>.03,3,np.where(X.both,2,1))); return X
rg=np.random.default_rng(3)
for nm,X in(('LAST LINE',W),('OPENER',O)):
    X=day(X); B=X[((X.e>.01)|X.strong)&(X.beu<=160/260+1e-9)].copy(); B['rnd']=rg.random(len(B)); n=B.groupby('day').size(); print('##',nm,'days',len(n),'picks a day',n.median())
    def top(cols,k=1,Y=B): return Y.sort_values(['day',*cols,'t','k'],ascending=[True,*[False]*len(cols),True,True]).groupby('day').head(k)
    for l,c in(('now: group, then start time',['grp']),('group, then chance',['grp','ch']),('group, then edge over price',['grp','e']),('group, then expected return',['grp','ret']),('chance only',['ch']),('edge only',['e']),('return only',['ret']),('both rules agree, then chance',['both','ch'])):
        a,b=top(c),top(c,3); m=a.assign(m=a.day.str[:7]).groupby('m').p.sum(); print(f'  {l:32s} top1 {f(a)} | top3 {f(b)} | losing months {(m<0).sum()}/{len(m)} |',' '.join(f"{s[2:]}:{g.p.sum():+.0f}" for s,g in a.groupby('s')))
    r=[]; 
    for i in range(200): B['rnd']=rg.random(len(B)); a=top(['grp','rnd']); r.append((a.w.mean(),a.p.sum()))
    r=np.array(r); print('  random within group: hit',r[:,0].mean().round(3),'units',r[:,1].mean().round(1),'5-95%',np.percentile(r[:,1],[5,95]).round(0))
    for t in(.6,.62,.65): q=B[(B.ch>=t)&B.both]; print(f'  both agree and {t:.0%}+',f(q),'days',q.day.nunique(),' '.join(f"{s[2:]}:{100*g.w.mean():.0f}%/{g.p.sum():+.0f}" for s,g in q.groupby('s')))
