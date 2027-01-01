import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False)
G=G[G.result.notna()&G.spread_line.notna()].copy();fx={'OAK':'LV','SD':'LAC','STL':'LA'}
for c in('home_team','away_team'):G[c]=G[c].replace(fx)
G=G.sort_values(['season','week','gameday']);P0=G[G.game_type!='REG']
# team form
L=pd.concat([G.assign(t=G.home_team,o=G.away_team,m=G.result,s=G.spread_line,pf=G.home_score,pa=G.away_score),G.assign(t=G.away_team,o=G.home_team,m=-G.result,s=-G.spread_line,pf=G.away_score,pa=G.home_score)]).sort_values(['season','week'])
g=L.groupby(['season','t']);L['ats']=np.sign(L.m-L.s);L['l4']=g.ats.transform(lambda v:v.shift().rolling(4).mean());L['pm']=g.m.transform(lambda v:v.shift().expanding().mean());L['lm']=g.m.shift();L['ov']=np.sign(L.pf+L.pa-L.total_line);L['ov4']=g.ov.transform(lambda v:v.shift().rolling(4).mean())
L['tt']=L.pf+L.pa-L.total_line
F=L[['game_id','t','l4','pm','lm','ov4']]
p=P0.merge(F.add_prefix('h_'),left_on=['game_id','home_team'],right_on=['h_game_id','h_t']).merge(F.add_prefix('a_'),left_on=['game_id','away_team'],right_on=['a_game_id','a_t'])
# QB playoff starts before the game
st=pd.concat([P0[['gameday','home_qb_id']].rename(columns={'home_qb_id':'q'}),P0[['gameday','away_qb_id']].rename(columns={'away_qb_id':'q'})])
p['hqs']=[((st.q==q)&(st.gameday<d)).sum() for q,d in zip(p.home_qb_id,p.gameday)];p['aqs']=[((st.q==q)&(st.gameday<d)).sum() for q,d in zip(p.away_qb_id,p.gameday)]
# earlier meeting
reg=G.set_index(['season','home_team','away_team'])
def prev(r):
    x=G[(G.season==r.season)&(G.week<r.week)&(((G.home_team==r.home_team)&(G.away_team==r.away_team))|((G.home_team==r.away_team)&(G.away_team==r.home_team)))]
    return len(x),x.total.mean() if len(x) else np.nan, (np.where(x.home_team==r.home_team,x.result,-x.result).sum() if len(x) else np.nan)
p[['meet','mtot','mmar']]=[prev(r) for r in p.itertuples()]
p['cov']=np.sign(p.result-p.spread_line);p['o']=np.sign(p.total-p.total_line)
neu=(p.location=='Neutral');p['hm']=~neu
def line(l,m,v):
    x=p[m];r=v[m];w,lo,pu=(r>0).sum(),(r<0).sum(),(r==0).sum();n=w+lo
    if n<8:return
    z=(w-n/2)/np.sqrt(n/4);er=[]
    for a,b in((1999,2007),(2008,2016),(2017,2025)):
        q=r[x.season.between(a,b)];er.append(f"{(q>0).sum()}-{(q<0).sum()}")
    print(f"{l:52s} {w}-{lo}-{pu:<2d} {100*w/n:5.1f}% {w*.909-lo:+6.1f}u z {z:+.1f} | {'  '.join(er)}")
c,o=p['cov'],p.o;H=p.hm;hd=p.spread_line<0;ro=p.game_type
print('SPREADS');T=p.season>0
fav=c*np.sign(p.spread_line)
line('Favorite',p.spread_line!=0,fav)
for r in('WC','DIV','CON','SB'):line('Favorite, '+r,(ro==r)&(p.spread_line!=0),fav)
for a,b in((.5,2.5),(3,3),(3.5,6.5),(7,9.5),(10,30)):line(f'Underdog {a}-{b}',p.spread_line.abs().between(a,b),-fav)
line('Home underdog',H&hd,c);line('Home underdog, wild card',H&hd&(ro=='WC'),c);line('Road underdog',H&~hd&(p.spread_line>0),-c);line('Road dog 7+',H&(p.spread_line>=7),-c)
bye=H&(p.home_rest>=12)&(ro=='DIV');line('Home off a bye (DIV)',bye,c)
line('Home, divisional round, no bye',H&(ro=='DIV')&~bye,c);line('Home, conf championship',ro=='CON',c);line('Home, wild card',ro=='WC',c)
line('QB first playoff start vs QB with 1+ (bet against)',((p.hqs==0)!=(p.aqs==0)),np.where(p.hqs==0,-c,c)*pd.Series(1,index=p.index))
line('Short rest team (rest edge 1+), not bye',H&~bye&(p.home_rest!=p.away_rest),c*np.sign(p.home_rest-p.away_rest))
line('Rematch: loser of the season meeting(s)',(p.meet>0)&(p.mmar!=0),-c*np.sign(p.mmar));line('Third meeting, bet home',p.meet>=2,c);line('Swept twice: team that lost both',(p.meet>=2)&(p.mmar.abs()>0),-c*np.sign(p.mmar))
line('Dome team/road outdoors cold <35',H&p.home_team.notna()&(p.temp<35),c)
line('Better ATS last 4',(p.h_l4!=p.a_l4)&p.h_l4.notna(),c*np.sign(p.h_l4-p.a_l4));line('Off a 14+ win vs not',((p.h_lm>=14)!=(p.a_lm>=14)),np.where(p.h_lm>=14,c,-c)*pd.Series(1,index=p.index))
W=['SEA','SF','LA','LAC','LV','ARI'];line('West team early kickoff on road (bet against)',H&p.away_team.isin(W)&(p.gametime.fillna('20:00')<'15:00'),c)
print('TOTALS (over - under)')
line('Over, all',T,o)
for r in('WC','DIV','CON','SB'):line('Over, '+r,ro==r,o)
for a,b in((0,40),(40.5,44),(44.5,48),(48.5,70)):line(f'Over, total {a}-{b}',p.total_line.between(a,b),o)
dome=p.roof.isin(['dome','closed']);line('Over, dome',dome,o);line('Over, outdoor temp <=25',~dome&(p.temp<=25),o);line('Over, temp 26-40',~dome&p.temp.between(26,40),o);line('Over, outdoor wind<10',~dome&(p.wind<10),o)
line('Over, spread 7+',p.spread_line.abs()>=7,o);line('Over, spread <=3',p.spread_line.abs()<=3,o);line('Over, home bye',bye,o)
line('Over, rematch',p.meet>0,o);line('Over, earlier meeting went over line',p.mtot>p.total_line,o);line('Over, earlier meeting under line',p.mtot<p.total_line,o);line('Over, both QBs 0 playoff starts',(p.hqs==0)&(p.aqs==0),o);line('Over, either QB first start',(p.hqs==0)|(p.aqs==0),o)
line('Over, primetime (8pm)',p.gametime.fillna('')>='19:30',o);line('Over, both on over runs (3+ of 4)',(p.h_ov4>=.5)&(p.a_ov4>=.5),o);line('Over, both under runs',(p.h_ov4<=-.5)&(p.a_ov4<=-.5),o)
print('TEAM TOTALS (implied)')
p['hi']=(p.total_line+p.spread_line)/2;p['ai']=(p.total_line-p.spread_line)/2
ho=np.sign(p.home_score-p.hi);ao=np.sign(p.away_score-p.ai);fo=ho.where(p.spread_line>0,ao);do=ao.where(p.spread_line>0,ho)
line('Favorite team over',p.spread_line!=0,fo);line('Underdog team over',p.spread_line!=0,do);line('Fav 7+ team over',p.spread_line.abs()>=7,fo);line('Dog 7+ team over',p.spread_line.abs()>=7,do)
line('Home dog team over',H&hd,ho);line('Bye team over',bye,ho);line('Bye opponent over',bye,ao)
print('MONEYLINE 2006+')
m=p[p.home_moneyline.notna()];pay=lambda x:x/100 if x>0 else 100/-x
def ml(l,k,home):
    x=m[k.reindex(m.index)];u=[(pay(r.home_moneyline) if r.result>0 else -1) if h else (pay(r.away_moneyline) if r.result<0 else -1) for r,h in zip(x.itertuples(),home.reindex(x.index))];w=sum(v>0 for v in u);print(f"{l:30s} {w} of {len(u)} {sum(u):+.1f}u {100*np.mean(u):+.1f}% since17 {sum(v for v,s in zip(u,x.season) if s>=2017):+.1f}u")
dh=p.home_moneyline>p.away_moneyline
ml('Underdog, all',T,dh);ml('Underdog +100..+150',T&np.where(dh,p.home_moneyline,p.away_moneyline).__lt__(150),dh);ml('Underdog +150..250',T&pd.Series(np.where(dh,p.home_moneyline,p.away_moneyline),p.index).between(150,250),dh);ml('Underdog 251+',T&(pd.Series(np.where(dh,p.home_moneyline,p.away_moneyline),p.index)>250),dh);ml('Home dog',H&hd,pd.Series(True,p.index));ml('Favorite',T,~dh)
p.to_pickle('/tmp/po2/p.pkl')
