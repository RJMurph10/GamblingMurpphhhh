import json,gzip,pandas as pd,numpy as np
N=lambda s:pd.to_numeric(s,errors='coerce')
NM=dict(NYIslanders='NYI',Arizonas='ARI',Phoenix='ARI',Tampa='TBL',TampaBay='TBL',SeattleKraken='SEA',WinnipegJets='WPG',Ducks='ANA',Coyotes='ARI',Bruins='BOS',Sabres='BUF',Flames='CGY',Hurricanes='CAR',Blackhawks='CHI',Avalanche='COL',BlueJackets='CBJ',Stars='DAL',RedWings='DET',Oilers='EDM',Panthers='FLA',Kings='LAK',Wild='MIN',Canadiens='MTL',Predators='NSH',Devils='NJD',Islanders='NYI',Rangers='NYR',Senators='OTT',Flyers='PHI',Penguins='PIT',Sharks='SJS',Blues='STL',Lightning='TBL',MapleLeafs='TOR',Canucks='VAN',Capitals='WSH',Jets='WPG',GoldenKnights='VGK',Kraken='SEA',Thrashers='WPG')
n=pd.DataFrame(json.load(open('nhl.json'))); n['date']=pd.to_datetime(n.date.astype(float).astype(int).astype(str)); k=lambda s:s.str.replace(' ','')
n=n[n.home_team.notna()&n.away_team.notna()]; print(set(k(n.home_team))-set(NM))
NM['St.Louis']='STL'
o=pd.DataFrame(dict(date=n.date,h=k(n.home_team).map(NM),a=k(n.away_team).map(NM),ohm=N(n.home_open_ml),oam=N(n.away_open_ml),chm=N(n.home_close_ml),cam=N(n.away_close_ml),ot=N(n.open_over_under),oto=N(n.open_over_under_odds),ct=N(n.close_over_under),cto=N(n.close_over_under_odds),cs=N(n.home_close_spread),cso=N(n.home_close_spread_odds),csa=N(n.away_close_spread_odds)))
o['src']='sbr'; o['mg']=N(n.home_final).values-N(n.away_final).values
E={'TB':'TBL','LA':'LAK','SJ':'SJS','NJ':'NJD','UTAH':'ARI','UTA':'ARI','PHX':'ARI','WAS':'WSH','MON':'MTL'}
def am(x):
    x=x or {}
    try: return float(str(x.get('american') or x.get('alternateDisplayValue')).replace('+','').replace('EVEN','100'))
    except Exception: return np.nan
def f(x):
    try: return float(x)
    except Exception: return np.nan
R=[];show=1
for y in(2023,2024,2025,2026,2027):
    for l in gzip.open(f'main_nhl_{y}.jsonl.gz'):
        j=json.loads(l)
        if j.get('type') not in(2,3) or j.get('status')!='STATUS_FINAL': continue
        t={q['homeAway']:q for q in j['teams']}; d=pd.Timestamp(j['date']).tz_convert('America/New_York').tz_localize(None).normalize()
        for b in j.get('books',[]):
            Ho,Aw=b.get('homeTeamOdds') or {},b.get('awayTeamOdds') or {}
            if y==2026 and show: print(json.dumps(b)[:2600]); show=0
            r=dict(date=d,h=t['home']['abbr'],a=t['away']['abbr'],src=str(b.get('id')),y=y,mg=float(t['home']['score'])-float(t['away']['score']))
            for w,p in(('open','o'),('close','c')):
                r[p+'hm']=am((Ho.get(w) or {}).get('moneyLine')); r[p+'am']=am((Aw.get(w) or {}).get('moneyLine'))
                r[p+'hs']=am((Ho.get(w) or {}).get('pointSpread')); r[p+'hso']=am((Ho.get(w) or {}).get('spread')); r[p+'aso']=am((Aw.get(w) or {}).get('spread'))
                q=b.get(w) or {}; r[p+'t']=am(q.get('total')); r[p+'to']=am(q.get('over')); r[p+'tu']=am(q.get('under'))
            r['nhm'],r['nam']=f(Ho.get('moneyLine')),f(Aw.get('moneyLine')); r['nt'],r['nto'],r['ntu']=f(b.get('overUnder')),f(b.get('overOdds')),f(b.get('underOdds'))
            R.append(r)
e=pd.DataFrame(R); 
for c in 'ha': e[c]=e[c].replace(E)
e.to_pickle('espn.pkl'); o.to_pickle('sbr.pkl'); print(e.groupby(['y','src'])[['ohm','chm','nhm','ot','oto','ct','cto','nt','ohs','ohso']].count().to_string())
