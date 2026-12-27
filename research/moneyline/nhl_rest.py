exec(open('/tmp/ml/t.py').read().split("if __name__=='__main__':")[0])
import collections
def am(x):
    try: return float(str((x or {}).get('american') or (x or {}).get('alternateDisplayValue')).replace('+','').replace('EVEN','100'))
    except Exception: return np.nan
rows=[];cnt=collections.defaultdict(list)
for y in(2023,2024,2025,2026,2027):
    for l in gzip.open(f'/tmp/lh/main_nhl_{y}.jsonl.gz'):
        j=json.loads(l)
        if j.get('type')!=2 or j.get('status')!='STATUS_FINAL': continue
        h=next(t for t in j['teams'] if t['homeAway']=='home');a=next(t for t in j['teams'] if t['homeAway']=='away')
        r=dict(s=y,dt=pd.Timestamp(j['date']).tz_convert('America/New_York').tz_localize(None).normalize(),h=h['abbr'],a=a['abbr'],margin=h['score']-a['score'],z=0.)
        q={'open':[],'close':[]}
        for b in j.get('books',[]):
            H,A=b.get('homeTeamOdds',{}),b.get('awayTeamOdds',{})
            for w in q:
                u,v=am(H.get(w,{}).get('moneyLine')),am(A.get(w,{}).get('moneyLine'))
                if w=='close' and not(u==u and v==v): 
                    try:u,v=float(H.get('moneyLine')),float(A.get('moneyLine'))
                    except Exception: pass
                if u==u and v==v and abs(u)>=100 and abs(v)>=100:
                    I=float(im(np.array(u))+im(np.array(v))); cnt[(y,w,str(b.get('name') or b.get('id')))].append(I)
                    if 1.0<I<1.10: q[w].append((float(im(np.array(u)))/I,u,v,str(b.get('name') or b.get('id'))))
        for w in q:
            if q[w]:
                med=np.median([x[0] for x in q[w]]); g=[x for x in q[w] if abs(x[0]-med)<.05]; g.sort(key=lambda x:abs(x[0]-med)); r[f'home_{w}_ml'],r[f'away_{w}_ml']=(g or q[w])[0][1:3]; r['n'+w]=len(q[w])
        rows.append(r)
for k in sorted(cnt): 
    if len(cnt[k])>150: print(k,len(cnt[k]),'median implied',round(np.median(cnt[k]),3))
T=pd.DataFrame(rows).sort_values('dt').reset_index(drop=True)
n=pd.DataFrame(json.load(open('/tmp/ml/nhl.json'))); n['dt']=pd.to_datetime(n.date.astype(float).astype(int).astype(str),errors='coerce'); n=n.rename(columns={'home_team':'h','away_team':'a'}); n['s']=n.season+1; n['margin']=N(n.home_final)-N(n.away_final); n['z']=0.
A=pd.concat([n[['s','dt','h','a','margin','z','home_open_ml','away_open_ml','home_close_ml','away_close_ml']],T]).sort_values('dt').reset_index(drop=True)
la={};hr=[];ar=[]
for r in A.itertuples():
    for t,o in((r.h,hr),(r.a,ar)): p=la.get((r.s,t)); o.append((r.dt-p).days-1 if p is not None else np.nan)
    la[(r.s,r.h)]=la[(r.s,r.a)]=r.dt
A['hr']=hr;A['ar']=ar; A.to_pickle('/tmp/ml/NHL.pkl')
print(A.groupby('s').agg(n=('h','size'),o=('home_open_ml','count'),c=('home_close_ml','count')).T.to_string())
# blind check: betting every home / road team must lose ~2-5%
for w in('open','close'):
    for h,l in((1,'home'),(-1,'road')):
        D=side(A,h,f'home_{w}_ml',f'away_{w}_ml','z',s='s'); D=D[(D.ml.abs()>=100)&(D.oml.abs()>=100)]; I=im(D.ml)+im(D.oml); D=D[(I>1)&(I<1.14)]; D['u']=np.where(D.m>0,pay(D.ml),-1.); print('blind',w,l,D.groupby('s').u.mean().mul(100).round(1).to_dict())
HB=(A.hr==0);AB=(A.ar==0)
for nm,q,h in(('A rested home (1+) vs road b2b',A[AB&(A.hr>=1)],1),('B rested road (2+) vs home b2b',A[HB&(A.ar>=2)],-1),('C road 1+ rest vs home b2b',A[HB&(A.ar>=1)],-1),('D rested home 2+ vs road b2b',A[AB&(A.hr>=2)],1)):
    for w in('open','close'):
        D=rep(f'{nm} {w}',side(q,h,f'home_{w}_ml',f'away_{w}_ml','z',s='s')); g=D.groupby('s').u.agg(['size','sum']).round(1); print('   by season',' '.join(f'{int(i)}:{int(r["size"])},{r["sum"]:+.1f}' for i,r in g.iterrows())); 
        for a,b in((2012,2017),(2018,2022),(2023,2027)): x=D[D.s.between(a,b)]; print('   ',a,b,len(x),f'{x.u.sum():+.1f}u {100*x.u.mean():+.1f}%')
