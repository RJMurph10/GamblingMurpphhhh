import pandas as pd,numpy as np,itertools,json
dec=lambda p:np.where(p>0,1+p/100,1+100/np.abs(p)); L=[]
x=pd.read_csv('/home/claude/roi/nbat/open.csv'); 
for a,b,s in(('ml_home','home_pts',1),('ml_away','away_pts',-1)): q=x[x[a].notna()&x.home_pts.notna()]; L.append(pd.DataFrame(dict(lg='nba',day=q.date.str[:10],y=q.season,ml=q[a],w=((q.home_pts-q.away_pts)*s>0)*1,g=q.date+q.home)))
f=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); mc=[c for c in f.columns if 'ml' in c.lower() or 'money' in c.lower()]; print(mc,f.season.min())
h,a=[c for c in mc if 'home' in c.lower()][0],[c for c in mc if 'away' in c.lower()][0]
for c,s in((h,1),(a,-1)): q=f[f[c].notna()&f.home_pts.notna()&(f.home_pts!=f.away_pts)]; L.append(pd.DataFrame(dict(lg=q.league,day=q.kickoff.astype(str).str[:10],y=q.season,ml=pd.to_numeric(q[c],errors='coerce'),w=((q.home_pts-q.away_pts)*s>0)*1,g=q.kickoff.astype(str)+q.home.astype(str) if 'home' in q else q.index.astype(str))))
P=pd.read_pickle('/home/claude/xg/prod/P.pkl')
for c,s in(('chm',1),('cam',0)): q=P[P[c].notna()&P.y.notna()&(P.season!=2023)]; L.append(pd.DataFrame(dict(lg='nhl',day=q.date.astype(str).str[:10],y=q.season,ml=q[c],w=(q.y==s)*1,g=q.gid.astype(str))))
D=pd.concat(L); D=D[D.ml.abs()>=100]; D['dec']=dec(D.ml); D['u']=np.where(D.w==1,D.dec-1,-1)
print('blind favorites'); 
for l,g in D.groupby('lg'):
    for lo,hi in((-170,-130),(-270,-190),(-450,-270)): q=g[g.ml.between(lo,hi)]; print(' ',l,lo,hi,len(q),f'hit {q.w.mean():.1%} need {(1/q.dec).mean():.1%} roi {100*q.u.mean():+.1f}%')
r=np.random.default_rng(0); F=D[D.ml.between(-270,-190)].drop_duplicates('g'); R=[]
for d,q in F.groupby('day'):
    q=q.sample(frac=1,random_state=1)
    for i in range(0,len(q)//3*3,3): z=q.iloc[i:i+3]; R.append((d,z.dec.prod(),z.w.prod()))
R=pd.DataFrame(R,columns='d dec w'.split()); u=np.where(R.w==1,R.dec-1,-1); print('3 favorites -190..-270, every sport:',len(R),f'avg +{100*(R.dec.mean()-1):.0f} hit {R.w.mean():.1%} need {(1/R.dec).mean():.1%} roi {100*u.mean():+.1f}% {u.sum():+.0f}u')
# two of ours: what if the live edge is half the backtest, a third, none
exec(open('/tmp/par.py').read().split("def show(")[0].split("print('our")[0]); exec('def build'+open('/tmp/par.py').read().split('def build')[1].split('def show')[0])
Q=build(2,2.7,3.3,1); Q.to_pickle('/tmp/q.pkl'); print('legs won: 0/1/2',Q.w.value_counts(normalize=True).sort_index().round(3).to_dict(),'days',len(Q)); leg=.63
for lab,p in(('as backtested',(Q.w.mean()/2)),('half the edge',None),('no edge',None)):
    need=np.sqrt(1/3.14); full=Q.w.mean()/2; p=p or (need+(full-need)/2 if lab[0]=='h' else need*.955); hit=p*p; print(lab,f'leg {p:.1%} parlay {hit:.1%} roi {100*(hit*3.14-1):+.0f}%','chance of 5 losses in a row starting now',f'{(1-hit)**5:.0%}','month of 20 parlays loses money',f'{np.mean((r.random((40000,20))<hit).sum(1)*3.14<20):.0%}')
    w=r.random((20000,20)); p1=p; s=((r.random((20000,20,2))<p1)*(1/need)-1).sum((1,2)); print('     same 40 legs as singles: losing month',f'{(s<0).mean():.0%}')
# NHL: is our gap to the opener worth less early?
P=P[P.po_.notna()&P.y.notna()&(P.playoff==0)&P.p_shots.notna()].copy(); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)); P['k']=ll(P.p_shots,P.y)-ll(P.po_,P.y); P['gap']=(P.p_shots-P.po_).abs()
print('\nNHL win model vs opener (minus = ours better)'); 
for lo,hi in((0,5),(5,10),(10,20),(20,41),(41,90)):
    q=P[P.games.between(lo,hi-1)]; e=q.p_shots-q.po_; v=q.y-q.po_; b=(e*v).sum()/(e*e).sum(); se=(v-b*e).std()/np.sqrt((e*e).sum()); print(f'  games {lo}-{hi}: n{len(q)} log loss gap {q.k.mean():+.4f} size of gap {100*q.gap.mean():.1f}pts share right {b:.2f}±{se:.2f}')
x=pd.read_pickle('/tmp/nbatot.pkl'); z=x[(x.di<10)&(x.e.abs()>=8)]; w=np.where(np.sign(z.r)==np.sign(z.e),1/1.1,np.where(z.r==0,0,-1.)); print('NBA totals first 10 days 2007-21',(w>0).sum(),(w<0).sum(),w.sum().round(1),pd.Series(w,z.season).groupby(level=0).sum().round(1).to_dict())
m=x.groupby('season')['T'].mean(); q=x[x.di<10].groupby('season').apply(lambda g:pd.Series(dict(o=(g.pred_total-g['T']).mean(),l=(g.line_total-g['T']).mean()))); c=m.diff(); print('corr of league scoring change with our early miss',round(c.corr(q.o),2),'line',round(c.corr(q.l),2))
