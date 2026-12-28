import gzip,json,glob,numpy as np,pandas as pd,unicodedata,re,sys
sys.path.insert(0,'/home/claude/rs')
b='/home/claude/ext/'
def nm(s): return re.sub('[^a-z]','',unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower().replace('jr.','').replace(' jr',''))
def am(a):
    try:a=float(str(a).replace('EVEN','100'))
    except:return np.nan
    return np.nan if abs(a)<100 else 1+(a/100 if a>0 else 100/-a)
def nd(o): 
    if not o: return np.nan
    return am(o.get('alternateDisplayValue') or o.get('american')) if (o.get('alternateDisplayValue') or o.get('american')) else (o.get('decimal') or np.nan)
# results
ev=pd.read_csv(b+'scrape_ufc_stats/ufc_event_details.csv'); ev.EVENT=ev.EVENT.str.strip(); ev['dt']=pd.to_datetime(ev.DATE)
f=pd.read_csv(b+'scrape_ufc_stats/ufc_fight_results.csv'); f.EVENT=f.EVENT.str.strip(); f=f.merge(ev[['EVENT','dt']],on='EVENT'); f=f[f.OUTCOME.str.strip().isin(['W/L','L/W'])]
f[['a','b']]=f.BOUT.str.split(' vs. ',n=1,expand=True); f['a']=f.a.str.strip();f['b']=f.b.str.strip(); f['na']=f.a.map(nm);f['nb']=f.b.map(nm); f['y']=(f.OUTCOME.str.strip()=='W/L').astype(int)
t=f.TIME.str.split(':',expand=True).astype(float); f['mins']=(f.ROUND-1)*5+t[0]+t[1]/60; f['rds']=f['TIME FORMAT'].str.extract(r'(\d) Rnd').astype(float); f['meth']=f.METHOD.str.strip()
f=f.sort_values('dt').reset_index(drop=True); print(len(f),f.dt.min(),f.dt.max(),f.meth.value_counts().to_dict())
tt=pd.read_csv(b+'scrape_ufc_stats/ufc_fighter_tott.csv').drop_duplicates('FIGHTER',keep=False); tt['n']=tt.FIGHTER.map(nm); tt['dob']=pd.to_datetime(tt.DOB,errors='coerce'); tt['reach']=pd.to_numeric(tt.REACH.str.replace('"',''),errors='coerce'); tt=tt.drop_duplicates('n').set_index('n')
# stats per fight
s=pd.read_csv(b+'scrape_ufc_stats/ufc_fight_stats.csv'); s.EVENT=s.EVENT.str.strip(); s['ss']=pd.to_numeric(s['SIG.STR.'].str.split(' of ').str[0],errors='coerce'); s['td']=pd.to_numeric(s['TD'].str.split(' of ').str[0],errors='coerce'); c=s.CTRL.str.split(':',expand=True); s['ct']=pd.to_numeric(c[0],errors='coerce')+pd.to_numeric(c[1],errors='coerce')/60
s=s.groupby(['EVENT','BOUT','FIGHTER'])[['ss','td','ct','KD']].sum().reset_index(); s['n']=s.FIGHTER.map(nm); SD={(r.EVENT,r.BOUT.strip(),r.n):(r.ss,r.td,r.ct,r.KD) for r in s.itertuples()}
# walk forward features
E={};H={};rows=[]
from collections import defaultdict
C=defaultdict(lambda:dict(n=0,min=0,ssf=0,ssa=0,tdf=0,tda=0,ctf=0,cta=0,kof=0,koa=0,last=None,w=[],fin=0,fm=[]))
for r in f.itertuples():
    A,B=C[r.na],C[r.nb]; ea,eb=E.get(r.na,1500),E.get(r.nb,1500)
    def ft(X,n,e):
        m=X['min']+15; z=tt.loc[n] if n in tt.index else None
        return dict(elo=e,n=X['n'],ssd=(X['ssf']-X['ssa'])/m,tdd=(X['tdf']-X['tda'])/m*15,ctd=(X['ctf']-X['cta'])/m,kd=(X['kof']-X['koa'])/m*15,lay=(r.dt-X['last']).days if X['last'] is not None else np.nan,lw=X['w'][-1] if X['w'] else np.nan,str_=sum(X['w'][-3:]) if X['w'] else np.nan,koL=X['koL'] if 'koL' in X else 0,age=(r.dt-z.dob).days/365.25 if z is not None and z.dob==z.dob else np.nan,reach=z.reach if z is not None else np.nan,avgm=np.mean(X['fm'][-5:]) if X['fm'] else np.nan)
    fa,fb=ft(A,r.na,ea),ft(B,r.nb,eb)
    rows.append({**{k+'_a':v for k,v in fa.items()},**{k+'_b':v for k,v in fb.items()}})
    p=1/(1+10**((eb-ea)/400)); fin=not r.meth.startswith('Decision'); K=(90 if min(A['n'],B['n'])<4 else 60)*(1.2 if fin else 1); d_=K*(r.y-p); E[r.na]=ea+d_;E[r.nb]=eb-d_
    sa,sb=SD.get((r.EVENT,r.BOUT.strip(),r.na)),SD.get((r.EVENT,r.BOUT.strip(),r.nb))
    for X,mine,op,w in((A,sa,sb,r.y),(B,sb,sa,1-r.y)):
        X['n']+=1;X['last']=r.dt;X['w'].append(w);X['fm'].append(r.mins/(r.rds*5) if r.rds==r.rds and r.rds else 1); X['koL']=1 if (not w and 'KO' in r.meth) else 0
        if mine and op: X['min']+=r.mins;X['ssf']+=np.nan_to_num(mine[0]);X['ssa']+=np.nan_to_num(op[0]);X['tdf']+=mine[1];X['tda']+=op[1];X['ctf']+=np.nan_to_num(mine[2]);X['cta']+=np.nan_to_num(op[2]);X['kof']+=mine[3];X['koa']+=op[3]
f=pd.concat([f,pd.DataFrame(rows)],axis=1)
# odds: ESPN
key=lambda x,y:'|'.join(sorted((x,y)))
O={}
for g in sorted(glob.glob('/home/claude/lines/ufc/*.gz')):
    for l in gzip.open(g,'rt'):
        g_=json.loads(l)
        if len(g_['teams'])!=2 or not g_['books']: continue
        # awayAthleteOdds=? determined by check below
        T=[nm(q['name']) for q in g_['teams']]; W=[q['winner'] for q in g_['teams']]
        rec=dict(date=pd.Timestamp(g_['date']).tz_localize(None),T=T,W=W,B={})
        for bk in g_['books']:
            a,h=bk.get('awayAthleteOdds') or {},bk.get('homeAthleteOdds') or {}
            op=bk.get('open') or {}; cl=bk.get('close') or {}
            vm=lambda s_,w:{k:nd(v) for k,v in ((s_.get(w) or {}).get('victoryMethod') or {}).items()}
            dn=(bk.get('details') or '').rsplit(' ',1)[0]; ab=[q['abbr'] for q in g_['teams']]
            pa,ph_=am(a.get('moneyLine')),am(h.get('moneyLine'))
            if dn not in ab or ab[0]==ab[1] or not (pa==pa and ph_==ph_) or pa==ph_: continue
            fav=ab.index(dn); away0=(fav==0)==(pa<ph_)
            rec['B'][str(bk['id'])]=dict(aw0=away0,a=am(a.get('moneyLine')),h=am(h.get('moneyLine')),oa=nd((a.get('open') or {}).get('moneyLine')),oh=nd((h.get('open') or {}).get('moneyLine')),t=bk.get('overUnder'),ov=am(bk.get('overOdds')),un=am(bk.get('underOdds')),oov=nd(op.get('over')),oun=nd(op.get('under')),ot=(op.get('total') or {}).get('alternateDisplayValue'),va=vm(a,'close'),vh=vm(h,'close'))
        O.setdefault(key(*T),[]).append(rec)
m1=pd.read_csv(b+'ultimate_ufc_dataset/ufc-master.csv',low_memory=False); m1['dt']=pd.to_datetime(m1.date)
K={}
for r in m1.itertuples(): K.setdefault(key(nm(r.R_fighter),nm(r.B_fighter)),[]).append((r.dt,nm(r.R_fighter),am(r.R_odds),am(r.B_odds),am(r.r_dec_odds),am(r.b_dec_odds),am(r.r_sub_odds),am(r.b_sub_odds),am(r.r_ko_odds),am(r.b_ko_odds)))
out=[];mm=0
for r in f.itertuples():
    q={}
    for rec in O.get(key(r.na,r.nb),[]):
        if abs((rec['date']-r.dt).days)<=2:
            i=rec['T'].index(r.na); q['espn']=rec; q['i']=i
    for z in K.get(key(r.na,r.nb),[]):
        if abs((z[0]-r.dt).days)<=2:
            sw=z[1]!=r.na; g=lambda a,b_:(b_,a) if sw else (a,b_)
            q['ka'],q['kb']=g(z[2],z[3]); q['kda'],q['kdb']=g(z[4],z[5]); q['ksa'],q['ksb']=g(z[6],z[7]); q['kka'],q['kkb']=g(z[8],z[9]); q['red']=z[1]==r.na
    out.append(q)
f['q']=out
# side orientation: is teams[0] away or home?
from collections import Counter
cc=Counter()
for r in f.itertuples():
    q=r.q
    if 'espn' in q and q.get('ka',np.nan)==q.get('ka',np.nan):
        for i_,bk in q['espn']['B'].items():
            if bk['a']==bk['a'] and bk['h']==bk['h'] and abs(bk['a']-bk['h'])>.8 and abs(q['ka']-q['kb'])>.8:
                fav0=(bk['a']<bk['h'])==bk['aw0']; kf=(q['ka']<q['kb']) if q['i']==0 else (q['kb']<q['ka']); cc[fav0==kf]+=1
print('teams[0] is away side:',cc)
f.to_pickle('/home/claude/rs/ufc.pkl'); print(f.q.map(lambda q:'espn' in q).groupby(f.dt.dt.year).sum().tail(9).to_dict(),f.q.map(lambda q:q.get('ka',np.nan)==q.get('ka',np.nan)).groupby(f.dt.dt.year).sum().to_dict())
