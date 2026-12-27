exec(open('t.py').read().split("if __name__=='__main__':")[0])
def sens(D,nm):
    u=D.u.sort_values(ascending=False); print(f'  {nm}: n {len(u)} total {u.sum():+.1f}; without best 3 {u.iloc[3:].sum():+.1f}, best 5 {u.iloc[5:].sum():+.1f}, best 10 {u.iloc[10:].sum():+.1f}; biggest {u.head(5).round(1).tolist()}')
    r=np.random.default_rng(0); p=D.nv.values; w=pay(D.ml.values); sim=(np.where(r.random((20000,len(D)))<p,w,-1.)).sum(1); print('   chance of this by luck if the no-vig price were right:',np.mean(sim>=D.u.sum()))
X=pd.read_pickle('/home/claude/cb2/XS.pkl')
w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()&(X.d.abs()>=35)&(X.cs.abs()<=14)]; sg=np.sign(w.d); ag=sg*(w.em+w.cs); k=ag>0
D=rep('WCBB agree',side(w[k],sg[k],'mlh','mla','cs','mar','s')); D['book']=w.book; D['day']=w.day; sens(D,'all'); q=D[D.ml>0]; sens(q,'dogs')
# is the moneyline consistent with the saved spread? (in-game or swapped prices)
exp=lambda sp:1/(1+10**(sp/14.5)); D['gap']=D.nv-exp(D.sp); print(D.gap.describe().round(3).to_dict())
for g in(.08,.12): 
    c=D[D.gap.abs()<=g]; rep(f'WCBB agree, ML within {g} of the spread',c.drop(columns=['u','nv','v'])); 
c=D[D.gap.abs()<=.08]; sens(c,'clean all'); sens(c[c.ml>0],'clean dogs')
print(D.groupby(['s','book']).agg(n=('u','size'),u=('u','sum'),v=('v','sum'),gap=('gap',lambda x:x.abs().mean())).round(2).to_string())
blind=X[(X.lg=='w')&X.cs.notna()&(X.cs.abs()<=14)]
for bk in('BetfairSportsbook','ESPN BET','DraftKings'):
    b=blind[blind.book==bk]; 
    for h,l in((1,'home'),(-1,'away')):
        z=side(b,h,'mlh','mla','cs','mar','s'); z=z[(z.ml.abs()>=100)&(z.oml.abs()>=100)]; I=im(z.ml)+im(z.oml); z=z[(I>1)&(I<1.14)]; uu=np.where(z.m>0,pay(z.ml),-1.); dog=z.ml.values>0; print(bk,l,len(z),'blind',round(100*uu.mean(),1),'% dogs',round(100*uu[dog].mean(),1),'% favs',round(100*uu[~dog].mean(),1))
# ---- NFL bounce through this week
g=pd.read_csv('/tmp/jcm/g.csv',low_memory=False); g=g[(g.season>=2006)&g.result.notna()].sort_values(['gameday','gametime'])
last={};R=[]
for r in g.itertuples():
    lm=last.get((r.season,r.away_team))
    if r.game_type=='REG' and lm is not None and lm<=-28 and not r.spread_line<=-7: R.append((r.season,-r.result,r.away_moneyline,r.home_moneyline,-(-r.spread_line) ,r.game_id))
    last[(r.season,r.away_team)]=-r.result; last[(r.season,r.home_team)]=r.result
B=pd.DataFrame(R,columns='s m ml oml sp id'.split()); B=rep('NFL bounce, rebuilt to today',B); sens(B,'bounce'); print(B[B.s>=2022].to_string())
for a,b in((2006,2012),(2013,2018),(2019,2026)): q=B[B.s.between(a,b)]; print(a,b,len(q),round(q.u.sum(),1),'spread',round(q.v.sum(),1))
# ---- lacrosse
R=[]
for y in(2023,2024,2025,2026):
    l=json.load(open(f'cl{y}.json'))['games']; G=json.load(open(f'nc{y}.json')); gs=G['games']; 
    if y==2026: print('ncaa row',str(gs[0] if isinstance(gs,list) else list(gs.items())[0])[:400])
    it=gs if isinstance(gs,list) else gs.values()
    for j in it:
        i=str(j.get('id') if isinstance(j,dict) else j[0]); L=l.get(i)
        if not L: continue
        try: hs,as_=(j['home']['score'],j['away']['score'])
        except Exception:
            try: hs,as_=j['hs'],j['as']
            except Exception: hs=as_=None
        if hs is None or as_ is None or L[0] is None: continue
        R.append((y,float(hs)-float(as_),L[2],L[3],L[0]))
if R:
    C=pd.DataFrame(R,columns='s m ml oml sp'.split()); C['ml']=N(C.ml);C['oml']=N(C.oml); print(len(C),'median implied',(im(C.ml)+im(C.oml)).median()); rep('Lacrosse home underdog',C[C.sp>0]); 
    Q=C[C.sp<0].rename(columns={'ml':'oml','oml':'ml'}); Q=Q.assign(m=-Q.m,sp=-Q.sp); rep('Lacrosse road underdog',Q)
# ---- NLL
R=[]
import subprocess
for y in('2024-25','2025-26','2026-27'):
    d=json.loads(subprocess.run(['git','-C','/home/claude/nbaprops','show',f'origin/props-site:nll/lines-{y}.json'],capture_output=True,text=True).stdout); print(y,str(d.get('results'))[:200],len(d['snapshots']))
# ---- NHL
import load
T=load.from_lh('nhl',[2025,2026,2027]); T['margin']=T.hs-T.as_; T['z']=0.; T['s']=T.season; T['dt']=pd.to_datetime(T.date,utc=True,format='ISO8601').dt.tz_convert('America/New_York').dt.tz_localize(None).dt.normalize(); T=T.sort_values('dt').reset_index(drop=True); la={}; hr=[];ar=[]
for r in T.itertuples():
    for t,o in((r.h,hr),(r.a,ar)): p=la.get((r.s,t)); o.append((r.dt-p).days-1 if p is not None else np.nan)
    la[(r.s,r.h)]=la[(r.s,r.a)]=r.dt
T['hr']=hr;T['ar']=ar
for nm,q,h in(('NHL rested road team at a home back-to-back',T[(T.ar>=2)&(T.hr==0)],-1),('NHL rested home team vs road back-to-back',T[(T.ar==0)&(T.hr>=1)],1)):
    rep(nm+' OPEN',side(q,h,'h_ml_o','a_ml_o','z',s='s')); rep(nm+' CLOSE',side(q,h,'h_ml_c','a_ml_c','z',s='s'))
