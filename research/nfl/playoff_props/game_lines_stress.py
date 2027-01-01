import pandas as pd,numpy as np,json,glob,os,warnings;warnings.filterwarnings('ignore')
p=pd.read_pickle('p.pkl');p['cov']=np.sign(p.result-p.spread_line);p['o']=np.sign(p.total-p.total_line)
def seas(l,m,r):
    x=p[m].assign(r=r[m]);t=x.groupby('season').r.agg(w=lambda v:(v>0).sum(),l=lambda v:(v<0).sum());t['u']=t.w*.909-t.l
    w,lo=t.w.sum(),t.l.sum();z=t[t.index>=2021];print(f"{l}: {w}-{lo} {w*.909-lo:+.1f}u {100*(w*.909-lo)/(w+lo):+.0f}% | seasons up {(t.u>0).sum()} of {len(t)} | last five "+' '.join(f"{s}:{a.w}-{a.l}" for s,a in z.iterrows()))
    return t
H=p.location!='Neutral';ab=p.spread_line.abs();dog=-p['cov']*np.sign(p.spread_line)
ho=np.sign(p.home_score-(p.total_line+p.spread_line)/2);ao=np.sign(p.away_score-(p.total_line-p.spread_line)/2);do=ao.where(p.spread_line>0,ho)
seas('WC under',p.game_type=='WC',-p.o);seas('Dog <3',ab.between(.5,2.5),dog);seas('Dog <=3',ab.between(.5,3),dog);seas('Dog 7+ team over',ab>=7,do);seas('Home dog (real home)',H&(p.spread_line<0),p['cov']);seas('Home dog 7+ real home',H&(p.spread_line<=-7),p['cov']);seas('SB nominal home dog',~H&(p.spread_line<0),p['cov'])
seas('WC under, no 15+ wind',(p.game_type=='WC')&~(p.wind>=15),-p.o);seas('WC under dome',(p.game_type=='WC')&p.roof.isin(['dome','closed']),-p.o);seas('WC under outdoors',(p.game_type=='WC')&~p.roof.isin(['dome','closed']),-p.o);seas('WC under total 44+',(p.game_type=='WC')&(p.total_line>=44),-p.o);seas('WC under total <44',(p.game_type=='WC')&(p.total_line<44),-p.o)
w=p[p.game_type=='WC'];print('WC avg total vs line',(w.total-w.total_line).mean(),'median',(w.total-w.total_line).median());u=w[w.under_odds.notna()];pay=lambda x:x/100 if x>0 else 100/-x;print('WC under at real prices',sum(pay(r.under_odds) if r.o<0 else -1 if r.o>0 else 0 for r in u.itertuples()),len(u))
# by quarter/half for WC using scores? skip. dog ML
m=p[p.home_moneyline.notna()&ab.between(.5,2.5)];mm=[(pay(r.away_moneyline) if r.result<0 else -1) if r.spread_line>0 else (pay(r.home_moneyline) if r.result>0 else -1) for r in m.itertuples()];print('short dog ML',sum(x>0 for x in mm),len(mm),round(sum(mm),1))
# regular season comparison
G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False);r=G[(G.game_type=='REG')&G.result.notna()&G.spread_line.notna()];c=np.sign(r.result-r.spread_line);a=r.spread_line.abs();x=-c*np.sign(r.spread_line)
for lo,hi in((.5,2.5),(7,40)):
    q=x[a.between(lo,hi)];print('reg dog',lo,(q>0).sum(),(q<0).sum())
l=r[r.week>=15];pt=set(map(tuple,pd.concat([G[G.game_type!='REG'][['season','home_team']].set_axis(['s','t'],axis=1),G[G.game_type!='REG'][['season','away_team']].set_axis(['s','t'],axis=1)]).values))
b=r[[((s,h) in pt) and ((s,a_) in pt) for s,h,a_ in zip(r.season,r.home_team,r.away_team)]];bb=np.sign(b.total-b.total_line);print('reg both playoff teams under',(bb<0).sum(),(bb>0).sum());bx=(-np.sign(b.result-b.spread_line)*np.sign(b.spread_line))[b.spread_line.abs().between(.5,2.5)];print('  short dog',(bx>0).sum(),(bx<0).sum())
# openers
j='/home/claude/research/football/nfl_archive_10Y.json'
for f in [j]+glob.glob('/home/claude/**/nfl_archive_10Y.json',recursive=True):
    if os.path.exists(f):
        d=pd.DataFrame(json.load(open(f)));print(f,len(d),d.columns.tolist());break
else:print('no opener archive here')
# honest test: pick on early seasons, bet the later ones
dome=p.roof.isin(['dome','closed']);R={}
for n,mk in dict(all=p.season>0,WC=p.game_type=='WC',DIV=p.game_type=='DIV',CON=p.game_type=='CON',SB=p.game_type=='SB',d1=ab<3,d3=ab==3,d4=ab.between(3.5,6.5),d7=ab>=7,homedog=H&(p.spread_line<0),roaddog=H&(p.spread_line>0),t40=p.total_line<=40,t44=p.total_line.between(40.5,44),t48=p.total_line.between(44.5,48),t49=p.total_line>48,dome=dome,cold=~dome&(p.temp<=32),bye=H&(p.home_rest>=12),rematch=p.meet>0,swept=p.meet>=2,firstqb=(p.hqs==0)|(p.aqs==0),prime=p.gametime.fillna('')>='19:30').items():
    for s,v in dict(over=p.o,under=-p.o,dog=dog,fav=-dog,home=p['cov'],road=-p['cov'],dogTT=do).items():R[(n,s)]=(mk,v)
for cut in(2008,2012,2016):
    W=L=n=0;nm=[]
    for k,(mk,v) in R.items():
        e=v[mk&(p.season<=cut)];a_,b_=(e>0).sum(),(e<0).sum()
        if a_+b_>=15 and a_/(a_+b_)>=.58:
            f=v[mk&(p.season>cut)];W+=(f>0).sum();L+=(f<0).sum();n+=1;nm.append(f"{k[0]}/{k[1]} {(f>0).sum()}-{(f<0).sum()}")
    print(f"picked through {cut}: {n} spots of {len(R)}, later {W}-{L} {100*W/max(W+L,1):.1f}%",nm)
