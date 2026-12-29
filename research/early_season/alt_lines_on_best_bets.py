import pandas as pd,numpy as np,sys,os
A=pd.read_pickle('/tmp/alt.pkl'); A['t']=np.where(A.mk.str.contains('spread'),'spread','total'); dec=lambda p:np.where(p>0,1+p/100,1+100/np.abs(p)); A['dec']=dec(A.price)
def cost(l,t,k):  # typical payout and the best of the books on file
    q=A[(A.lg==l)&(A.t==t)&(A.easier==k)]; b=q.groupby(['id','mk']).dec.max(); return q.dec.median(),b.median()
def tab(name,l,t,m,ks,since=None):
    # m = points our side won by at the main line (0 = push)
    m=np.asarray(m,float); m=m[~np.isnan(m)]; print(f'\n{name}: {len(m)} bets'); o={}
    for k in ks:
        d,b=(1.909,1.909) if k==0 else cost(l,t,k); v=m+k; w=(v>0).mean();pu=(v==0).mean(); roi=w*d+pu-1; rb=w*b+pu-1; am=lambda d:f'{100*(d-1):+.0f}' if d>=2 else f'-{100/(d-1):.0f}'; se=np.where(v>0,d-1,np.where(v==0,0,-1.)).std()/len(m)**.5
        print(f'  {k:+} price {am(d):>5} hit {w/(1-pu):.1%} need {1/d:.1%} roi {100*roi:+.1f}% ±{100*se:.1f} | best book {am(b)} {100*rb:+.1f}%'); o[k]=(w/(1-pu),d,roi)
    return o
x=pd.read_pickle('/tmp/nbatot.pkl'); Z={}
Z['nba']=tab('NBA totals 8+ off (2007-21, opener)','nba','total',(x.r*np.sign(x.e))[x.e.abs()>=8],(-4,-2,0,2,4,6,8,10,15)); tab('  every NBA total, both sides','nba','total',np.r_[x.r,-x.r],(-4,0,4,8,10))
n=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); N=n[(n.league=='nfl')&n.home_pts.notna()&n.total_close.notna()]; T=N.home_pts+N.away_pts
w=(N.wind>=10)&N.roof.astype(str).str.contains('out|open',case=False); K=(-4,-3,0,3,4,6,7,10)
Z['wind']=tab('NFL unders, 10+ mph wind (1999-)','nfl','total',(N.total_close-T)[w],K); tab('  15+ mph, week 9 on','nfl','total',(N.total_close-T)[w&(N.wind>=15)&(N.week>=9)],K)
s=N.spread_close; hm=N.home_pts-N.away_pts; print('\nspread sign: corr with home margin',round(np.corrcoef(s,hm)[0,1],2)); hs=s if np.corrcoef(s,hm)[0,1]<0 else -s  # home line
Z['dog']=tab('NFL home underdog 7+','nfl','spread',(hm+hs)[hs>=7],K); tab('  every NFL spread, both sides','nfl','spread',np.r_[(hm+hs),-(hm+hs)],K)
import io,contextlib
P=pd.read_pickle('/home/claude/xg/prod/P.pkl'); src=open('/home/claude/xg/prod/new.py').read(); 
exec(open('/home/claude/xg/prod/bt2.py').read().split("import nhl_shots")[0].split("with contextlib")[0]); 
from scipy.stats import poisson
imp=lambda p:np.where(p<0,-p/(-p+100),100/(p+100)); pay=lambda p:np.where(p>0,p/100,100/np.abs(p)); lg=lambda p:np.log(p/(1-p)); sg=lambda z:1/(1+np.exp(-z)); 
a=src.index('def tot(M)'); exec(src[a:src.index('fm=lambda')]); M=P[(P.season>=2024)].assign(tl=P.ot,to=P.oto,tu=P.otu); v=tot(M); Z['nhl']=tab('NHL shot-model totals 5%+','nhl','total',np.where(v.side=='over',v.total-v.tl,v.tl-v.total),(-1,0,1,2)); u=v[v.side=='under']; tab('  unders only','nhl','total',u.tl-u.total,(-1,0,1,2))
print('\nPARLAYS from those legs (independent games)')
def par(l,legs): d=np.prod([a[1] for a in legs]); h=np.prod([a[0] for a in legs]); print(f'  {l}: pays +{100*(d-1):.0f} hits {h:.1%} needs {1/d:.1%} roi {100*(h*d-1):+.0f}%')
for l,z,k3 in(('NBA totals',Z['nba'],8),('NFL wind unders',Z['wind'],6),('NFL home dogs',Z['dog'],4)):
    par(l+' 2 legs, normal line',[z[0]]*2); 
    if l=='NBA totals': par(l+' 2 legs, 4 points easier',[z[4]]*2)
    else: par(l+' 2 legs, 3 points easier',[z[3]]*2)
    par(l+f' 3 legs, {k3} points easier',[z[k3]]*3)
