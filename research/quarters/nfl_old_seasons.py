import pandas as pd,numpy as np,glob
G=[]
for y in range(2006,2027):
    f=f'/tmp/q/pb/{y}.parquet' if y<2023 else f'/home/claude/nfv/play_by_play_{y}.parquet'
    p=pd.read_parquet(f,columns=['game_id','qtr','total_home_score','total_away_score']);p=p[p.qtr<=4];q=p.groupby(['game_id','qtr']).max().unstack();q.columns=[('h' if 'home' in a else 'a')+str(int(b)) for a,b in q.columns];G.append(q)
G=pd.concat(G);g=pd.read_csv('/home/claude/nfv/games.csv').set_index('game_id')[['season','spread_line','total_line','location','game_type']];G=G.join(g).dropna(subset=['spread_line','h2','h3']);G.to_pickle('/tmp/q/nflh.pkl')
G['m1']=G.h1-G.a1;G['mh']=G.h2-G.a2;G['t3']=G.h3+G.a3-G.h2-G.a2;G['m3']=(G.h3-G.a3)-G.mh;G['t1']=G.h1+G.a1;G['th']=G.h2+G.a2
import sys;sys.path.insert(0,'/tmp/q');import t3
d=t3.load('nfl');d['fs']=d.fs.astype(float)
def bk(lo,hi,home,per,c):
    z=d[(d.per==per)&((-d.fs if home else d.fs)>=lo)&((-d.fs if home else d.fs)<hi)];return z[c].mean(),len(z)
print('book 1st half line for home favorites vs what really happened, by full spread')
for lo,hi in((1,3.5),(3.5,6.5),(6.5,9.5),(9.5,20)):
    b,n=bk(lo,hi,1,'firsthalf','dk_s');x=G[(G.spread_line>=lo)&(G.spread_line<hi)&(G.location=='Home')];b2,_=bk(lo,hi,0,'firsthalf','dk_s');y=G[(G.spread_line<=-lo)&(G.spread_line>-hi)&(G.location=='Home')]
    bb=-b;print(f'{lo}-{hi} home fav: line -{bb:.1f} (n{n}) real 2006-23 {x[x.season<2024].mh.mean():+.1f} median {x[x.season<2024].mh.median()} covers {np.mean(x[x.season<2024].mh>bb):.1%}/{np.mean(x[x.season<2024].mh<bb):.1%} n{len(x[x.season<2024])} | road fav: line -{b2:.1f} real {-y[y.season<2024].mh.mean():+.1f}')
def cov(x,ln): return
# estimate the book's 1H number from the full spread (2024-26 fit), apply to 2006-23
z=d[(d.per=='firsthalf')&d.dk_s.notna()&d.fs.notna()];tab=z.groupby('fs').dk_s.agg(['median','size']);tab=tab[tab['size']>=3]['median']
o=G[(G.season<2024)&(G.location=='Home')].copy();o['l']=(-o.spread_line).map(tab);o=o.dropna(subset=['l'])
for lo,hi in((1,3),(3,3.5),(3.5,6.5),(6.5,20)):
    x=o[(o.spread_line>=lo)&(o.spread_line<hi)];w=(x.mh+x.l>0).sum();l=(x.mh+x.l<0).sum();e=x.assign(w=x.mh+x.l>0,l_=x.mh+x.l<0,era=pd.cut(x.season,[2005,2011,2017,2023])).groupby('era')[['w','l_']].sum()
    print('home fav',lo,hi,f'est. 1H cover {w}-{l} {w/(w+l):.1%}',[f'{a}-{b}' for a,b in e.values])
z=d[(d.per=='thirdquarter')&d.dk_t.notna()];z=z.assign(b=z.fs.abs()>6);print('3Q total line by spread',z.groupby('b').dk_t.agg(['mean','size']).round(2).to_dict())
o=G[G.season<2024].assign(b=lambda x:x.spread_line.abs()>6);
for ln in(9.5,10.5): print('3Q points 2006-23, over',ln,o.groupby('b').t3.agg(over=lambda s:(s>ln).mean(),mean='mean',n='size').round(3).to_dict('index'))
o['era']=pd.cut(o.season,[2005,2011,2017,2023]);print(o.groupby(['era','b']).t3.agg(over95=lambda s:(s>9.5).mean(),mean='mean').round(3).to_string())
z=d[(d.per=='thirdquarter')&d.dk_t.notna()&(d.fs.abs()>6)];print('prices',z.groupby('dk_t').agg(n=('dk_to','size'),over=('dk_to','median'),under=('dk_tu','median')).to_string())
