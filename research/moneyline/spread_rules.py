import pandas as pd,numpy as np,json,gzip,sys,glob
sys.path.insert(0,'/home/claude/nbaprops/research/schedule_bounce')
N=lambda c:pd.to_numeric(c,errors='coerce').astype(float)
pay=lambda o:np.where(o>0,o/100,100/np.abs(o)); im=lambda o:np.where(o>0,100/(o+100),-o/(100-o))
def rep(name,D,last=None):
    """D: s, m(margin for our side), ml, oml(other side), sp(our spread), spu(units on the spread)"""
    D=D[(D.ml.abs()>=100)&(D.oml.abs()>=100)&D.m.notna()].copy(); I=im(D.ml)+im(D.oml); D=D[(I>1.0)&(I<1.14)]
    D['u']=np.where(D.m>0,pay(D.ml),np.where(D.m<0,-1.,0.)); D['nv']=im(D.ml)/(im(D.ml)+im(D.oml))
    D['v']=np.where(D.m+D.sp>0,1/1.1,np.where(D.m+D.sp<0,-1.,0.))
    print('\n##',name)
    for lab,q in(('all',D),('underdog',D[D.ml>0]),('  dog +100..+200',D[(D.ml>0)&(D.ml<=200)]),('  dog longer',D[D.ml>200]),('favorite',D[D.ml<0]),('  fav to -250',D[(D.ml<0)&(D.ml>=-250)]),('  fav bigger',D[D.ml<-250])):
        if not len(q): continue
        g=q.groupby('s').u.agg(['size','sum']); se=q.u.std()/np.sqrt(len(q)) if len(q)>1 else 9
        rec=g.tail(5)
        print(f"{lab:17}{(q.m>0).sum()}-{(q.m<0).sum()} {q.u.sum():+6.1f}u {100*q.u.mean():+5.1f}% (lo {100*(q.u.mean()-1.96*se):+.0f}%) win {100*(q.m>0).mean():.0f} vs {100*q.nv.mean():.0f} | spread {(q.v>0).sum()}-{(q.v<0).sum()} {q.v.sum():+.1f}u {100*q.v.mean():+.1f}% | up {(rec['sum']>0).sum()}/{len(rec)} last5, {(g['sum']>0).sum()}/{len(g)} | "+' '.join(f"{str(s)[-5:]}:{r['size']:.0f},{r['sum']:+.1f}" for s,r in rec.iterrows()))
    return D
def side(d,h,hm='ml_home',am='ml_away',sp='spread_close',mar='margin',s='season'):
    """h: +1 home, -1 away"""
    h=pd.Series(h,index=d.index).astype(float); a,b=N(d[hm]),N(d[am])
    return pd.DataFrame(dict(s=d[s],m=h*N(d[mar]),ml=np.where(h>0,a,b),oml=np.where(h>0,b,a),sp=h*N(d[sp])),index=d.index)
if __name__=='__main__':
    # ---------- football
    d=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); print([c for c in d.columns])
    d=d[d.home_pts.notna()]; d['margin']=d.home_pts-d.away_pts
    n=d[d.league=='nfl']; g=pd.read_csv('/tmp/jcm/g.csv',low_memory=False); g=g[(g.season==2026)&g.result.notna()]
    print('sanity nfl blind fav home'); 
    x=n[(n.spread_close>=7)&~(n.away_last_margin<=-28)]; rep('NFL home underdog 7+',side(x,1))
    x=n[(n.spread_close>=7)&~(n.away_last_margin<=-28)&n.season.ge(2006)]; x2=x[x.spread_close<10]; rep('  7 to 9.5 only',side(x2,1))
    x=n[(n.away_last_margin<=-28)&~(n.spread_close>=7)]; rep('NFL road team off a 28+ loss',side(x,-1))
    import re; from pathlib import Path
    RIV={frozenset((float(a),float(b))) for a,b in re.findall(r"\[(\d+), (\d+)\]",Path('/home/claude/nbaprops/src/data/cfb/cfb-rivalries.ts').read_text())}
    c=d[d.league=='cfb']; hid='home_id' if 'home_id' in c else None
    riv=(~c.neutral.astype(bool))&pd.Series([frozenset((a,b)) in RIV for a,b in zip(c.home_id,c.away_id)],index=c.index)&(c.travel_miles<800)
    bo=(c.away_last_margin<=-28)&(c.week>=2); tr=(~c.neutral.astype(bool))&(c.travel_miles>=2000)
    rep('CFB road team in a rivalry',side(c[riv],-1)); rep('CFB road bounce-back',side(c[~riv&bo&~tr],-1)); rep('CFB cross-country, home',side(c[~riv&tr&~bo],1))
    # ---------- WNBA
    f=pd.read_pickle('/home/claude/wn/F18.pkl'); f['margin']=N(f.hs)-N(f.as_); hh=f.hstr<=-6; aa=f.astr<=-6; x=f[hh^aa]; h=np.where(x.hstr<=-6,1,-1)
    rep('WNBA losing 6+ (close)',side(x,h,'cmh','cma','cs',s='s')); rep('WNBA losing 6+ (open)',side(x,h,'omh','oma','os',s='s'))
    # ---------- college hoops
    X=pd.read_pickle('/home/claude/cb2/XS.pkl')
    w=X[(X.lg=='w')&X.d.notna()&X.cs.notna()&(X.d.abs()>=35)&(X.cs.abs()<=14)]; sg=np.sign(w.d); ag=sg*(w.em+w.cs)
    rep('WCBB short-handed opponent (all that show)',side(w[ag>-4],sg[ag>-4],'mlh','mla','cs','mar','s')); rep('  ratings agree',side(w[ag>0],sg[ag>0],'mlh','mla','cs','mar','s'))
    am=lambda x:float(str((x or {}).get('american') or (x or {}).get('alternateDisplayValue') or 'nan').replace('+','').replace('EVEN','100').replace('OFF','nan').replace('PK','0'))
    L={}
    for y in(2024,2025,2026,2027):
        for l in gzip.open(f'/tmp/lh/main_mens-college-basketball_{y}.jsonl.gz'):
            j=json.loads(l)
            if not j.get('books'): continue
            for b in j['books']:
                ho,ao=b.get('homeTeamOdds',{}),b.get('awayTeamOdds',{})
                try: o=(am(ho.get('open',{}).get('moneyLine')),am(ao.get('open',{}).get('moneyLine')))
                except Exception: continue
                if o[0]==o[0] and o[1]==o[1]: L[str(j['id'])]=o; break
    m=X[(X.lg=='m')&X.bm.notna()&X.os.notna()&~X.neu.astype(bool)&(X.s>='2023-24')].copy(); m['omh']=[L.get(str(i),(np.nan,)*2)[0] for i in m.id]; m['oma']=[L.get(str(i),(np.nan,)*2)[1] for i in m.id]
    e=m.bm+m.os; k=np.where(m.os.abs()<=20,e.abs()>=5,e.abs()>=6); k6=(e.abs()>=6)&(m.os.abs()<=20); print('men opener ML have',m.omh.notna().mean())
    rep("Men's spreads that show (open ML)",side(m[k],np.sign(e[k]),'omh','oma','os','mar','s')); rep("  6+ off, line 20 or less (open ML)",side(m[k6],np.sign(e[k6]),'omh','oma','os','mar','s')); rep("  same, closing ML",side(m[k6],np.sign(e[k6]),'mlh','mla','os','mar','s'))
    # ---------- college lacrosse
    R=[]
    G=json.load(open('/tmp/ml/mod.json'))['games'] if False else None
    # ---------- NHL
    import load
    try:
        load.from_sbr
        T=load.table('nhl'); T['margin']=T.hs-T.as_; T['s']=T.season
        T=T[T.margin.notna()]; T['z']=0.
        a=T[(T.a_rest>=2)&(T.h_rest==0)]; rep('NHL rested road team vs home b2b (close)',side(a,-1,'h_ml_c','a_ml_c','z',s='s')); rep(' open',side(a,-1,'h_ml_o','a_ml_o','z',s='s'))
        a=T[(T.a_rest==0)&(T.h_rest>=1)]; rep('NHL rested home vs road b2b (close)',side(a,1,'h_ml_c','a_ml_c','z',s='s')); rep(' open',side(a,1,'h_ml_o','a_ml_o','z',s='s'))
    except Exception as ex: print('nhl',repr(ex))
