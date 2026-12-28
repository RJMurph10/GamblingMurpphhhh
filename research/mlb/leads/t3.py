# situations on game lines at the OPENING price: found on 2021-23, judged on 2024-26
from lib import *
g=pd.read_pickle('/home/claude/mb/G4.pkl' if __import__('os').path.exists('/home/claude/mb/G4.pkl') else '/home/claude/mb/G3.pkl').sort_values(['date','num']).reset_index(drop=True)
g['T']=g.ar+g.hr; g['mk0']=g.mk_a+g.mk_h
# run line opening prices from the six-book file
o=pd.read_csv('mlb-reference-data/odds_flat.csv',low_memory=False); print(o.columns.tolist())
FX={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SFG':'SFN','SD':'SDN','SDP':'SDN','STL':'SLN','KC':'KCA','KCR':'KCA','TB':'TBA','TBR':'TBA','LAA':'ANA','WSH':'WAS','WSN':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:FX.get(t,t)
r=o[(o.market=='pointspread')&(o.sportsbook=='draftkings')].copy(); r['home']=r.home.map(fx);r['away']=r.away.map(fx); r['d']=pd.to_datetime(r.date); r=r[['d','home','away','home_score','away_score','opening_home_spread','opening_home_odds','opening_away_odds']].drop_duplicates(['d','home','away','home_score','away_score'])
g['hh']=g.home.map(fx);g['aa']=g.away.map(fx); g=g.merge(r.rename(columns={'home':'hh','away':'aa','home_score':'hr','away_score':'ar','d':'date','opening_home_spread':'rs','opening_home_odds':'rh','opening_away_odds':'ra_'}),on=['date','hh','aa','hr','ar'],how='left'); bad=~(pd.Series(imp(g.rh)+imp(g.ra_)).between(1,1.12))|g.rs.abs().ne(1.5); g.loc[bad,['rs','rh','ra_']]=np.nan
# team histories known before the game
from collections import defaultdict
LON={'NYA':-74,'NYN':-74,'BOS':-71,'TOR':-79,'BAL':-77,'PHI':-75,'WAS':-77,'TBA':-83,'MIA':-80,'ATL':-84,'DET':-83,'CLE':-82,'CIN':-84,'PIT':-80,'CHA':-88,'CHN':-88,'MIL':-88,'SLN':-90,'KCA':-94,'MIN':-93,'TEX':-97,'HOU':-95,'COL':-105,'ARI':-112,'SEA':-122,'SFN':-122,'ATH':-121,'LAN':-118,'ANA':-118,'SDN':-117}
H=defaultdict(list);SP=defaultdict(list);F=[]
for r in g.itertuples():
    f={}
    for s,t,op,pid in(('a',r.aa,r.hh,r.asp),('h',r.hh,r.aa,r.hsp)):
        q=[x for x in H[t] if x['y']==r.season]; l=q[-1] if q else None; st=0
        for x in reversed(q):
            if x['w']!=q[-1]['w']: break
            st+=1
        f[s+'streak']=st*(1 if l and l['w'] else -1) if l else 0; f[s+'lastR']=l['rf'] if l else np.nan; f[s+'lastA']=l['ra'] if l else np.nan; f[s+'blow']=(l['rf']-l['ra']) if l else np.nan
        n=0
        for x in reversed(q):
            if x['op']!=op or x['home']!=(s=='h'): break
            n+=1
        f[s+'gm']=n+1; f[s+'form']=np.mean([x['w'] for x in q[-10:]]) if len(q)>=10 else np.nan; f[s+'r5']=np.mean([x['rf'] for x in q[-5:]]) if len(q)>=5 else np.nan; f[s+'a5']=np.mean([x['ra'] for x in q[-5:]]) if len(q)>=5 else np.nan; f[s+'long']=l['outs'] if l else np.nan; f[s+'off']=min((r.date-l['d']).days,5) if l else np.nan
        here=LON.get(r.hh,-90); f[s+'trav']=here-l['lon'] if l else 0.; k=0
        for x in reversed(q):
            if x['home']!=(s=='h'): break
            k+=1
        f[s+'stand']=k; f[s+'ou5']=np.nanmean([x['ou'] for x in q[-10:]]) if len(q)>=10 else np.nan; f[s+'g']=len(q); z=[x for x in SP[pid] if x[0]==r.season]; f[s+'sp_starts']=len(z); f[s+'sp_l3']=np.mean([x[1] for x in z[-3:]]) if len(z)>=3 else np.nan; f[s+'sp_ou']=np.nanmean([x[2] for x in z[-5:]]) if len(z)>=5 else np.nan
    F.append(f); ou=(r.ar+r.hr-r.c_ft)
    for s,t,op,rf,ra in(('a',r.aa,r.hh,r.ar,r.hr),('h',r.hh,r.aa,r.hr,r.ar)): H[t].append(dict(y=r.season,d=r.date,rf=rf,ra=ra,w=rf>ra,op=op,home=s=='h',lon=LON.get(r.hh,-90),outs=r.outs,ou=ou)); SP[r.asp if s=='a' else r.hsp].append((r.season,ra,ou))
F=pd.DataFrame(F,index=g.index); g=pd.concat([g,F],axis=1); d=g[g.season.between(2021,2026)].copy(); yr=d.season.values; a=yr<=2023; mo=d.date.dt.month.values; dow=d.date.dt.dayofweek.values
FE={}
for c in ['streak','lastR','lastA','blow','form','r5','a5','off','trav','stand','ou5','sp_starts','sp_l3','sp_ou','gm']: FE['a '+c]=d['a'+c];FE['h '+c]=d['h'+c]
for c in ['s_w','s_k','s_bb','s_h','s_gb','s_dep','s_n','o_w','o_k','p_w','_pen3','_srest','_rest']: FE['a'+c]=d['a'+c];FE['h'+c]=d['h'+c]
FE['sum lastruns']=d.alastR+d.hlastR+d.alastA+d.hlastA;FE['sum r5']=d.ar5+d.hr5+d.aa5+d.ha5;FE['sum gb']=d.as_gb+d.hs_gb;FE['sum k']=d.as_k+d.hs_k;FE['sum pen']=d.a_pen3+d.h_pen3;FE['sum bb']=d.as_bb+d.hs_bb;FE['sum hr']=d.as_h+d.hs_h
FE|={'temp':d.tc,'windout':d.wo,'windin':d.wi,'cross':d.wx,'park':d.pf,'open total':d.dk_o_tot,'home ml':d.o_ph,'rating gap':d.mk0-d.o_ft,'ml gap':(d.mk_h-d.mk_a)}
BI={'day':~d.night.values,'night':d.night.values,'dome':d.dome.values==1,'both day after night':(d.a_dan+d.h_dan).values==2,'road day after night':d.a_dan.values==1,'home day after night':d.h_dan.values==1,'april':mo<=4,'may':mo==5,'june':mo==6,'july':mo==7,'august':mo==8,'sept':mo>=9,'sunday':dow==6,'monday':dow==0,'thursday':dow==3,'friday':dow==4,'series opener':(d.agm==1).values,'finale (3+)':(d.agm>=3).values}
Ms={}
for k,v in FE.items():
    v=np.asarray(v,float); lo,hi=np.nanquantile(v[a],[.2,.8]); 
    if (v<=lo).mean()<.6: Ms[k+' LOW']=v<=lo
    if (v>=hi).mean()<.6 and hi>lo: Ms[k+' HIGH']=v>=hi
Ms|=BI; N=list(Ms); A=np.array([Ms[k] for k in N],np.float32); print(len(d),len(N),'conditions')
def tot(w,o_): 
    L=d[f'dk_{w}_tot'];p=d[f'dk_{w}_{"ov" if o_ else "un"}'];x=(d['T']-L)*(1 if o_ else -1); return np.where(L.isna()|p.isna(),np.nan,np.where(x>0,pay(p),np.where(x<0,-1,0)))
M_=d.hr-d.ar
def ml(w,h): p=d[f'dk_{w}_ml{"h" if h else "a"}']; return np.where(p.isna()|(M_==0),np.nan,np.where((M_>0)==h,pay(p),-1))
def rl(h): p=d.rh if h else d.ra_; x=(M_+d.rs)*(1 if h else -1); return np.where(p.isna(),np.nan,np.where(x>0,pay(p),-1))
B={'over':(tot('o',1),tot('c',1)),'under':(tot('o',0),tot('c',0)),'home ML':(ml('o',True),ml('c',True)),'road ML':(ml('o',False),ml('c',False)),'home RL':(rl(True),None),'road RL':(rl(False),None)}
R=[]
for m,(u,c) in B.items():
    ok=~np.isnan(u); U=np.where(ok,u,0); sd=np.nanstd(u); print(m,'blind',int(ok.sum()),round(100*np.nanmean(u),1)); a1=a&ok;a2=~a&ok
    n1=(A*a1)@A.T;s1=(A*(U*a1).astype(np.float32))@A.T;n2=(A*a2)@A.T;s2=(A*(U*a2).astype(np.float32))@A.T
    for i in range(len(N)):
        for j in range(i,len(N)):
            if n1[i,j]>=120 and n2[i,j]>=80: R.append((m,N[i],N[j] if i!=j else '',n1[i,j],s1[i,j]/n1[i,j],s1[i,j]/n1[i,j]/sd*n1[i,j]**.5,n2[i,j],s2[i,j]/n2[i,j],s2[i,j]/n2[i,j]/sd*n2[i,j]**.5))
R=pd.DataFrame(R,columns='mkt a b n1 r1 t1 n2 r2 t2'.split()); R.to_pickle('R_open.pkl'); print(len(R),'rules, 2024-26 average',round(100*np.average(R.r2,weights=R.n2),1))
for m in B:
    q=R[R.mkt==m]
    for t in(1.5,2,2.5,3): k=q[q.t1>t]; print(f'{m} t>{t}: {len(k)} rules, later avg {100*np.average(k.r2,weights=k.n2):+.1f}% won {(k.r2>0).mean()*100:.0f}%') if len(k)>2 else 0
print(R[(R.b=='')&(R.t1>0)&(R.t2>0)].assign(t=lambda x:(x.t1+x.t2)).round(3).sort_values('t',ascending=False).head(30).to_string()); print(R[(R.t1>2)&(R.t2>1.6)].assign(t=lambda x:(x.t1+x.t2)).round(3).sort_values('t',ascending=False).head(50).to_string())
pd.to_pickle((d,Ms,B),'t3.pkl')
