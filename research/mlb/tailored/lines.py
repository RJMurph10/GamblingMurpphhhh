import json,re,collections
import pandas as pd
num=lambda s:None if s in(None,'','OFF') else (100. if str(s).upper() in('EVEN','EV') else float(re.sub('[^0-9.+-]','',str(s)) or 'nan'))
def pt(o,k):
    v=(o or {}).get(k) or {}; return num(v.get('alternateDisplayValue') or v.get('american'))
R=[]
for y in range(2022,2027):
    for l in open(f'l{y}.jsonl'):
        g=json.loads(l); T={t['homeAway']:t for t in g['teams']}; H,A=T.get('home'),T.get('away')
        if not H or not A or g['type'] not in(2,3) or g['state']!='post' or 'FINAL' not in g['status']: continue
        B={b.get('name') or '':b for b in g['books']}; b=next((B[n] for n in('DraftKings','DraftKings (old)','ESPN BET','Caesars Sportsbook (New Jersey)','MGM','Bet365') if n in B),None); row=dict(s=y,gid=g['id'],date=g['date'],type=g['type'],h=H['abbr'],a=A['abbr'],hid=H['id'],aid=A['id'],hs=H.get('score'),as_=A.get('score'),book=b and b['name'])
        if b:
            h,a=b['homeTeamOdds'],b['awayTeamOdds']; o,c=b.get('open') or {},b.get('close') or {}
            row|=dict(ct=num(c.get('total',{}).get('alternateDisplayValue')) or b.get('overUnder'),ot=pt(o,'total'),co=pt(c,'over') or b.get('overOdds'),cu=pt(c,'under') or b.get('underOdds'),oo=pt(o,'over'),ou=pt(o,'under'),cmh=h.get('moneyLine'),cma=a.get('moneyLine'),omh=pt(h.get('open'),'moneyLine'),oma=pt(a.get('open'),'moneyLine'),cs=b.get('spread'),csh=pt(h.get('close'),'spread') or h.get('spreadOdds'),csa=pt(a.get('close'),'spread') or a.get('spreadOdds'),os=pt(h.get('open'),'pointSpread'),osh=pt(h.get('open'),'spread'),osa=pt(a.get('open'),'spread'))
        R.append(row)
d=pd.DataFrame(R).sort_values('date'); 
for c in d.columns[8:]:
    if c!='book': d[c]=pd.to_numeric(d[c],errors='coerce')
d.to_pickle('L.pkl'); print(d.groupby('s').agg(n=('gid','size'),ct=('ct','count'),ot=('ot','count'),oo=('oo','count'),omh=('omh','count'),cmh=('cmh','count'),csh=('csh','count'),osh=('osh','count'),avg=('ct','mean'),avo=('ot','mean'))); print(d.sample(4,random_state=1).T)
