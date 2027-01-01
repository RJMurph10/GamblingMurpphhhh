import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
p=pd.read_pickle('/tmp/po2/p.pkl');p['cov']=np.sign(p.result-p.spread_line);p['o']=np.sign(p.total-p.total_line)
G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False);fx={'OAK':'LV','SD':'LAC','STL':'LA'}
for c in('home_team','away_team'):G[c]=G[c].replace(fx)
R=G[(G.game_type=='REG')&G.result.notna()]
L=pd.concat([pd.DataFrame(dict(season=R.season,t=R.home_team,pf=R.home_score,pa=R.away_score,ou=np.sign(R.total-R.total_line),m=R.result)),pd.DataFrame(dict(season=R.season,t=R.away_team,pf=R.away_score,pa=R.home_score,ou=np.sign(R.total-R.total_line),m=-R.result))])
T=L.groupby(['season','t']).agg(pf=('pf','mean'),pa=('pa','mean'),ou=('ou','mean'),pd=('m','mean'),w=('m',lambda v:(v>0).mean())).reset_index()
T['dr']=T.groupby('season').pa.rank();T['or_']=T.groupby('season').pf.rank(ascending=False)
p=p.merge(T.add_prefix('H'),left_on=['season','home_team'],right_on=['Hseason','Ht']).merge(T.add_prefix('A'),left_on=['season','away_team'],right_on=['Aseason','At'])
dome=p.roof.isin(['dome','closed']);p['dome']=dome
def show(l,m,r):
    def rec(x):
        w,lo=(x>0).sum(),(x<0).sum();return f"{w}-{lo} {w*.909-lo:+.1f}u" if w+lo else '-'
    x=p[m];v=r[m];er=' '.join(rec(v[x.season.between(a,b)]).split()[0] for a,b in((1999,2007),(2008,2016),(2017,2025)))
    print(f"   {l:44s}{rec(v):16s} | {er}")
def split(t,base,r,cuts):
    print('==',t);show('ALL',base,r)
    for l,c in cuts:show(l,base&c,r);show('   not',base&~c,r)
hr=pd.to_numeric(p.gametime.fillna('20:00').str[:2])
sat=p.weekday.eq('Saturday');U=-p.o;wc=p.game_type=='WC';ab=p.spread_line.abs()
split('WILD CARD UNDER',wc,U,[('outdoors',~dome),('total 44+',p.total_line>=44),('total 47+',p.total_line>=47),('spread 7+',ab>=7),('spread <=3',ab<=3),('spread 3.5-6.5',ab.between(3.5,6.5)),('night 7pm+',hr>=19),('early <3pm',hr<15),('Saturday',sat),('wind 10+',p.wind>=10),('temp<=40',p.temp<=40),('rematch',p.meet>0),('division',p.div_game==1),('a QB in 1st playoff start',(p.hqs==0)|(p.aqs==0)),('both QBs experienced',(p.hqs>0)&(p.aqs>0)),('both top-12 defenses',(p.Hdr<=12)&(p.Adr<=12)),('neither top-10 D',(p.Hdr>10)&(p.Adr>10)),('both top-10 offenses',(p.Hor_<=10)&(p.Aor_<=10)),('combined avg pts over line',(p.Hpf+p.Hpa+p.Apf+p.Apa)/2>p.total_line),('both teams over in season',(p.Hou>0)&(p.Aou>0)),('visitor dome team outdoors',~dome&p.away_team.isin(['DET','MIN','NO','ATL','IND','LV','ARI','HOU','DAL','LA','LAC'])),('home favored',p.spread_line>0),('since 2020 (7 seeds)',p.season>=2020)])
print('avg pts vs line by where: ',p[wc].groupby('dome').apply(lambda x:(x.total-x.total_line).agg(['mean','median','size'])).round(1).to_string())
q=p[wc];print('fav pts vs implied',np.where(q.spread_line>0,q.home_score-(q.total_line+q.spread_line)/2,q.away_score-(q.total_line-q.spread_line)/2).mean().round(1),'dog',np.where(q.spread_line>0,q.away_score-(q.total_line-q.spread_line)/2,q.home_score-(q.total_line+q.spread_line)/2).mean().round(1))
D=-p['cov']*np.sign(p.spread_line);sd=ab.between(.5,2.9);hd=p.spread_line<0
dw=np.where(hd,p.Hw,p.Aw);fw=np.where(hd,p.Aw,p.Hw);dpd=np.where(hd,p.Hpd,p.Apd);fpd=np.where(hd,p.Apd,p.Hpd);ddr=np.where(hd,p.Hdr,p.Adr);fdr=np.where(hd,p.Adr,p.Hdr);dq=np.where(hd,p.hqs,p.aqs);fq=np.where(hd,p.aqs,p.hqs)
S=lambda a:pd.Series(a,p.index)
neu=p.location.eq('Neutral')
split('SHORT DOG <3',sd,D,[('home dog',hd&~neu),('road dog',~hd&~neu),('Super Bowl',neu),('wild card',wc),('DIV',p.game_type=='DIV'),('CON',p.game_type=='CON'),('line 2-2.5',ab>=2),('dog better/equal record',S(dw>=fw)),('dog better pt diff',S(dpd>=fpd)),('dog better defense',S(ddr<=fdr)),('dog QB 3+ playoff starts',S(dq>=3)),('fav QB first start',S(fq==0)),('dog QB more starts',S(dq>fq)),('rematch',p.meet>0),('total 45+',p.total_line>=45)])
split('DOG of 3',ab.eq(3),D,[('home',hd&~neu),('dog better pt diff',S(dpd>=fpd))])
split('DOG 1-3 + better pt diff',ab.between(.5,3)&S(dpd>=fpd),D,[('home',hd)])
pay=lambda x:x/100 if x>0 else 100/-x
m=p[sd&p.home_moneyline.notna()];u=[(pay(r.home_moneyline) if r.result>0 else -1) if r.spread_line<0 else (pay(r.away_moneyline) if r.result<0 else -1) for r in m.itertuples()]
print('ML',sum(x>0 for x in u),len(u),round(sum(u),1),'avg price',np.mean([r.home_moneyline if r.spread_line<0 else r.away_moneyline for r in m.itertuples()]).round(0),' won outright all',(D[sd]>0).sum(),'margins of covers w/o win',[(r.season,r.result,r.spread_line) for r in p[sd].itertuples() if (abs(r.result)<=abs(r.spread_line)) ][:12])
# same split in regular season: late games between playoff teams, dog better point diff to date
print('\n######## CHECKS')
def rc(v):
    w,l=(v>0).sum(),(v<0).sum();return f"{w}-{l} ({100*w/max(w+l,1):.0f}%)"
nr=p.meet==0
for r in('WC','DIV','CON','SB'):print(r,'under: first meeting',rc(U[(p.game_type==r)&nr]),' rematch',rc(U[(p.game_type==r)&~nr]))
print('rematch: same division',rc(U[wc&~nr&(p.div_game==1)]),'other',rc(U[wc&~nr&(p.div_game!=1)]));
print('first meeting outdoors',rc(U[wc&nr&~dome]),'dome',rc(U[wc&nr&dome]),' spread<7',rc(U[wc&nr&(ab<7)]),'7+',rc(U[wc&nr&(ab>=7)]),'no 15+wind',rc(U[wc&nr&~(p.wind>=15)]))
for c in(5.5,6,6.5,7,7.5,8.5,9.5,10):print('WC under spread <',c,rc(U[wc&(ab<c)]),' rest',rc(U[wc&(ab>=c)]))
for a,b in((2021,2021),(2022,2022),(2023,2023),(2024,2024),(2025,2025)):print(a,'first meeting',rc(U[wc&nr&(p.season==a)]),'rematch',rc(U[wc&~nr&(p.season==a)]),'| short dog WC',rc(D[wc&sd&(p.season==a)]))
# regular season: weeks 10+ first meeting vs second meeting this season
Rg=R.sort_values(['season','week']).copy();Rg['pair']=[tuple(sorted(t)) for t in zip(Rg.home_team,Rg.away_team)];Rg['mt']=Rg.groupby(['season','pair']).cumcount();y=-np.sign(Rg.total-Rg.total_line);late=Rg.week>=10
print('regular season wk10+: first meeting under',rc(y[late&(Rg.mt==0)]),'second',rc(y[late&(Rg.mt>0)]),' interconf',rc(y[late&(Rg.mt==0)&(Rg.div_game==0)]))
fm=p[wc];print('WC avg vs line: first',(fm.total-fm.total_line)[fm.meet==0].mean().round(1),'rematch',(fm.total-fm.total_line)[fm.meet>0].mean().round(1))
for hi in(1.5,2,2.5,3,3.5,4.5,6.5):print('WC dog <=',hi,rc(D[wc&ab.between(.5,hi)]),' other rounds',rc(D[~wc&ab.between(.5,hi)]))
print('WC dog <=3 home',rc(D[wc&ab.between(.5,3)&hd]),'road',rc(D[wc&ab.between(.5,3)&~hd]))
print('fav QB first start: dog <=3',rc(D[ab.between(.5,3)&S(fq==0)]),'dog<=6.5',rc(D[ab.between(.5,6.5)&S(fq==0)]),'all',rc(D[S(fq==0)]),'all WC',rc(D[wc&S(fq==0)]))
print('WC short dog: dog QB more starts',rc(D[wc&sd&S(dq>fq)]),'not',rc(D[wc&sd&~S(dq>fq)]))
# luck test: shuffle results within base, best of the splits tried
rng=np.random.default_rng(1)
def luck(base,r,cuts,w0,n0):
    v=(r[base]>0).astype(float).where(r[base]!=0).dropna();M=[c.reindex(v.index).fillna(False).values for c in cuts];M=[m for m in M]+[~m for m in M];M=[m for m in M if m.sum()>=n0*.6]
    obs=w0/n0;zo=(obs-v.mean())*np.sqrt(n0);k=0
    for _ in range(4000):
        s=rng.permutation(v.values);k+=max((s[m].mean()-s.mean())*np.sqrt(m.sum()) for m in M)>=zo
    return k/4000
cW=[~dome,p.total_line>=44,p.total_line>=47,ab>=7,ab<=3,hr>=19,hr<15,sat,p.wind>=10,p.temp<=40,p.meet>0,p.div_game==1,(p.hqs==0)|(p.aqs==0),(p.Hdr<=12)&(p.Adr<=12),(p.Hor_<=10)&(p.Aor_<=10),(p.Hou>0)&(p.Aou>0),p.spread_line>0,p.season>=2020]
print('chance a split this good (36-11) comes from luck among those tried:',luck(wc,U,cW,36,47))
cS=[hd&~neu,~hd&~neu,wc,p.game_type=='DIV',ab>=2,S(dw>=fw),S(dpd>=fpd),S(ddr<=fdr),S(dq>=3),S(fq==0),S(dq>fq),p.meet>0,p.total_line>=45]
print('same for 21-4:',luck(sd,D,cS,21,25))
