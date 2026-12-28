import sys; sys.path.insert(0,'/home/claude/pre')
from load import *; import pandas as pd,numpy as np
def am(x):
    if x is None: return np.nan
    if isinstance(x,dict): x=x.get('american') or x.get('alternateDisplayValue') or x.get('value')
    s=str(x).upper().replace('−','-').lstrip('OU')
    if s=='EVEN': return 100.
    try: return float(s)
    except: return np.nan
def px(v): return v if v==v and 100<=abs(v)<=2000 else np.nan
LIVE={'59','200','1002','1003'}
RNG={'nfl':(25,55),'nba':(180,260),'mlb':(5,20),'nhl':(4.5,8)}
def det(b,h,a):
    m=str(b.get('details') or '').strip().upper()
    if m in('EVEN','PK','PICK'): return 0.
    p=m.split()
    if len(p)!=2: return np.nan
    v=am(p[1]); 
    if v!=v or abs(v)>40: return np.nan
    return v if p[0]==h.upper() else -v if p[0]==a.upper() else np.nan
def row(g,sport):
    T={t['homeAway']:t for t in g['teams']}; h,a=T['home'],T['away']
    if g['status']!='STATUS_FINAL' or h['score'] is None: return None
    d=dict(id=g['id'],date=g['date'],s=g['season'],h=h['abbr'],a=a['abbr'],hs=float(h['score']),as_=float(a['score']),neu=g.get('neutral'),venue=str(g.get('venue') or ''))
    B=[]
    for b in g.get('books') or []:
        if str(b['id']) in LIVE or 'live' in str(b.get('name','')).lower(): continue
        H,A=b.get('homeTeamOdds') or {},b.get('awayTeamOdds') or {}; o={}
        c=lambda S,w,k:am(((S.get(w) or {}).get(k)))
        o['sp']=c(H,'close','pointSpread'); 
        if sport in('nfl','nba'):
            v=det(b,h['abbr'],a['abbr']); s0=am(b.get('spread')); o['chk']=(v==v and s0==s0 and abs(v-s0)<.01); o['sp']=v if v==v else s0
        lim={'nfl':20,'nba':30,'mlb':3,'nhl':3}[sport]
        if not abs(o['sp'])<=lim: o['sp']=np.nan
        o['spo']=c(H,'open','pointSpread'); o['spo']=o['spo'] if abs(o['spo'])<=lim else np.nan; o['tot']=am(b.get('overUnder')) or np.nan
        T_=lambda w,k:am((b.get(w) or {}).get(k)); 
        t=T_('close','total'); o['tot']=t if t==t and t>0 else o['tot']; o['toto']=T_('open','total'); lo,hi=RNG[sport]; ou=am(b.get('overUnder')); o['tot']=o['tot'] if lo<=o['tot']<=hi else ou if lo<=ou<=hi else np.nan; o['toto']=o['toto'] if lo<=o['toto']<=hi else np.nan
        o['ov']=px(T_('close','over')); o['ov']=o['ov'] if o['ov']==o['ov'] else px(am(b.get('overOdds'))); o['un']=px(T_('close','under')); o['un']=o['un'] if o['un']==o['un'] else px(am(b.get('underOdds'))); o['ovo']=px(T_('open','over'));o['uno']=px(T_('open','under'))
        for k,S in(('h',H),('a',A)):
            v=px(c(S,'close','moneyLine')); o['ml'+k]=v if v==v else px(am(S.get('moneyLine'))); o['mlo'+k]=px(c(S,'open','moneyLine')); v=px(c(S,'close','spread')); o['sp'+k]=v if v==v else px(am(S.get('spreadOdds'))); o['spo'+k]=px(c(S,'open','spread'))
        o['bk']=str(b['id']); B.append(o)
    if not B: return d
    rank={'100':0,'58':1,'41':2,'45':3,'38':4,'52':5,'50':9}; B.sort(key=lambda o:rank.get(o['bk'],6)); best=B[0]
    d.update(best); d['nb']=len(B)
    for k in('tot','sp'): 
        v=[o[k] for o in B if o[k]==o[k] ]
        if v and d[k]!=d[k]: d[k]=v[0]
        if v: d[k+'m']=float(np.median(v))
    return d
def frame(l,ys):
    r=[x for x in(row(g,l) for g in load(l,ys) if g['type']==1) if x]; d=pd.DataFrame(r); d['T']=d.hs+d.as_; d['M']=d.hs-d.as_; d['dt']=pd.to_datetime(d.date,utc=True); d['et']=d['dt'].dt.tz_convert('America/New_York'); d['day']=d.et.dt.date; return d.sort_values('dt').reset_index(drop=True)
pay=lambda o:np.where(o<0,100/-o,o/100)
def show(u,s,l,mn=15):
    u=np.asarray(u,float); s=np.asarray(s); k=~np.isnan(u); u,s=u[k],s[k]
    if len(u)<mn: print(f'{l:58s} n{len(u)}'); return
    se=u.std()/len(u)**.5; print(f'{l:58s} {(u>0).sum()}-{(u<0).sum()}-{(u==0).sum()} {u.sum():+6.1f}u {100*u.mean():+5.1f}% z{u.mean()/se if se else 0:4.1f} |',' '.join(f'{int(y)%100}:{(u[s==y]>0).sum()}-{(u[s==y]<0).sum()}' for y in sorted(set(s))))
def bet(d,kind,w=''):
    "w '' = close, 'o' = open"
    if kind in('over','under'):
        L=d['tot'+w]; p=d[('ov' if kind=='over' else 'un')+w].fillna(-110); x=(d['T']-L)*(1 if kind=='over' else -1); return np.where(L.isna()|~(L>0),np.nan,np.where(x>0,pay(p),np.where(x<0,-1,0)))
    if kind in('home','away'):
        L=d['sp'+w]; p=d['sp'+w+kind[0]].fillna(-110); x=(d.M+L)*(1 if kind=='home' else -1); return np.where(L.isna(),np.nan,np.where(x>0,pay(p),np.where(x<0,-1,0)))
    k=kind[-1]; p=d['ml'+w+k]; x=d.M*(1 if k=='h' else -1); return np.where(p.isna(),np.nan,np.where(x>0,pay(p),np.where(x<0,-1,0)))
if __name__=='__main__':
    for l,ys in(('nfl',range(2022,2027)),('nba',range(2023,2028)),('mlb',range(2023,2027)),('nhl',range(2023,2028))):
        d=frame(l,ys); d.to_pickle(f'{l}.pkl'); print('\n##',l,len(d)); print(d.groupby('s')[['tot','toto','sp','spo','mlh','ov','spah' if 'spah' in d else 'sph']].count().to_string()); print('bk',d.bk.value_counts().to_dict() if 'bk' in d else ''); print(d[['tot','toto','sp','spo','T','M']].describe().loc[['mean','min','max']].round(1).to_string()); print('close vs margin corr',np.corrcoef(d[d.sp.notna()].sp,-d[d.sp.notna()].M)[0,1].round(2),'neutral',d.neu.sum() if d.neu.notna().any() else None); print(d.iloc[3].to_dict())
