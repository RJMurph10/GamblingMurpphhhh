exec(open('rebounds_by_chance_calibration.py').read().split("print('=========')")[0].replace('print(','(lambda *a,**k:None)('))
exec("def day"+open('rebounds_by_chance_calibration.py').read().split("def day")[1].split("rg=np")[0]); rg=np.random.default_rng(5)
import re,json
def S(w,l,u): n=w+l; win=(u+l)/w; m=u/n; return m-np.sqrt(((w*win*win+l)/n-m*m)/n)
G=dict(both=S(1124,762,180.3),reb=S(1482,1021,215.2),prop=S(2048,1521,256),strong=S(829,605,112)); print({k:round(v,4) for k,v in G.items()})
def site(X):
    X=day(X); X=X[((X.e>.01)|X.strong)&(X.beu<=160/260+1e-9)].copy(); X['grp']=np.where(X.both,G['both'],np.where(X.strong,G['reb'],np.where(X.e>.03,G['strong'],G['prop']))); return X
D={}
for nm,X in(('LAST LINE',W),('OPENER',O)):
    B=site(X); print('##',nm)
    def top(c,k=1): return B.sort_values(['day',*c,'t','k'],ascending=[True,*[False]*len(c),True,True]).groupby('day').head(k)
    for l,c in(('site now',['grp']),('site order, chance breaks ties',['grp','ch']),('site order, edge breaks ties',['grp','e'])):
        a,b=top(c),top(c,3); print(f'  {l:32s} top1 {f(a)} | top3 {f(b)} |',' '.join(f"{s[2:]}:{100*g.w.mean():.0f}%/{g.p.sum():+.0f}" for s,g in a.groupby('s')))
    r=[]
    for i in range(300): B['rnd']=rg.random(len(B)); a=top(['grp','rnd']); r.append((a.w.mean(),a.p.sum()))
    r=np.array(r); c=top(['grp','ch']); print('  random tie-break: hit',r[:,0].mean().round(3),'units',r[:,1].mean().round(1),np.percentile(r[:,1],[5,95]).round(0),'| share of random orders the chance beats: hit',(r[:,0]<c.w.mean()).mean().round(2),'units',(r[:,1]<c.p.sum()).mean().round(2)); D[nm]=B
T=pd.DataFrame(json.load(open('/tmp/top.json')),columns='day rank lg rule stars res units x game player text sure bt'.split()); T=T[(T.day>='2022-10-01')]; nk=lambda s:re.sub('[^a-z]','',re.sub(r'\s+(jr|sr|ii|iii|iv)\.?$','',str(s).lower()))
r=T[(T['rank']==1)&(T.lg=='nba')&T.text.str.contains('rebounds')]; X=D['LAST LINE']; rows=[]
for t in r.itertuples():
    q=X[X.day==t.day]; me=q[q.k==nk(t.player)]
    if len(me): me=me.iloc[0]; g=q[q.grp==me.grp].sort_values(['ch','t'],ascending=[False,True]); n=g.iloc[0]; rows.append((t.day,me.s,me.p,n.p,me.k!=n.k))
z=pd.DataFrame(rows,columns='day s old new diff'.split()); g=lambda u:f"{(u>0).sum()}-{(u<0).sum()} {100*(u>0).mean():.0f}% {u.sum():+.1f}u"; print('Bet of the Day on a rebound',len(r),'matched',len(z),'old',g(z.old),'new',g(z.new),'changed',z['diff'].sum()); print(z.groupby('s').apply(lambda q:g(q.old)+' -> '+g(q.new)).to_string())
