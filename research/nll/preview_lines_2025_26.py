import json,subprocess,datetime,re
from zoneinfo import ZoneInfo
R='/home/claude/nbaprops'
sh=lambda p:subprocess.check_output(['git','-C',R,'show',p])
F={'OSH':'Oshawa FireWolves','BUF':'Buffalo Bandits','CGY':'Calgary Roughnecks','COL':'Colorado Mammoth','GA':'Georgia Swarm','HFX':'Halifax Thunderbirds','LV':'Las Vegas Desert Dogs','PHI':'Philadelphia Wings','ROC':'Rochester Knighthawks','SD':'San Diego Seals','SSK':'Saskatchewan Rush','TOR':'Toronto Rock','VAN':'Vancouver Warriors','OTT':'Ottawa Black Bears'}
# week, day, ET, away, home, aml, away spread, hml, total, book, {prices at that book}
L='''5 Sat 19:00 PHI OTT 100 1.5 -130 21.5 caesars hs=115
5 Sat 19:00 LV TOR 150 1.5 -185 22.5 betmgm as=105
5 Sat 21:00 GA COL -110 1.5 -110 21.5 fanduel un=-110
6 Sat 19:00 LV BUF 200 2.5 -265 23.5 betrivers as=-134
6 Sat 22:00 CGY SD 125 1.5 -155 23 caesars un=-115
7 Fri 19:00 ROC PHI -155 -1.5 130 25.5 betmgm un=-120
7 Fri 21:30 VAN CGY -135 -1.5 105 21.5 caesars as=115
7 Fri 22:30 TOR SD -125 -1.5 100 23.5 thescore as=120
8 Fri 19:30 OTT BUF 180 2.5 -235 21.5 betrivers
8 Fri 22:00 CGY GA -120 -1.5 100 21.5 betmgm
8 Sat 20:00 TOR ROC 140 1.5 -180 24.5 bet365
8 Sat 20:00 OSH SSK 185 1.5 -245 20.5 betrivers
8 Sat 22:30 PHI LV 115 1.5 -145 26.5 caesars
9 Sat 19:00 GA TOR 110 1.5 -134 22.5 fanduel un=-110
9 Sat 21:00 OSH COL 130 1.5 -160 20 caesars
10 Fri 21:00 SSK CGY -145 -1.5 120 21.5 ?
10 Sat 18:00 GA HFX 135 1.5 -170 21.5 bet365
10 Sat 19:00 VAN ROC 124 1.5 -160 22.5 draftkings
10 Sat 21:00 BUF COL -130 -1.5 110 21.5 betmgm as=110
10 Sat 22:00 OSH LV 118 1.5 -144 23.5 fanduel ov=-115
11 Sat 19:00 CGY OTT 114 1.5 -145 24.5 draftkings
11 Sat 19:00 OSH TOR 150 1.5 -190 22.5 bet365 ov=-110
11 Sat 19:30 LV GA 115 1.5 -140 23.5 betmgm un=-102
11 Sat 22:00 ROC VAN 122 1.5 -150 21.5 fanduel hs=100
12 Sat 18:30 BUF HFX -130 -1.5 100 21.5 draftkings
12 Sat 19:00 OTT ROC 125 1.5 -159 24.5 betrivers
12 Sat 20:00 VAN SSK 125 1.5 -159 21.5 betrivers
12 Sat 21:00 PHI CGY -110 1.5 -110 23.5 betmgm
14 Fri 19:00 GA PHI -220 -1.5 170 21.5 thescore
14 Fri 19:30 SSK BUF -130 -1.5 100 20.5 draftkings
14 Fri 22:30 VAN LV -162 -1.5 132 21.5 fanduel
14 Sat 19:00 OSH OTT 160 1.5 -200 22.5 caesars
14 Sat 19:00 SSK ROC -135 -1.5 110 22.5 betmgm
16 Sat 21:00 OTT CGY -134 -1.5 110 22.5 fanduel un=100
16 Sat 21:00 SD SSK 175 2.5 -235 20.5 betrivers as=-150
17 Sat 19:00 LV ROC -105 1.5 -115 25.5 fanduel un=100
17 Sat 21:00 CGY COL 155 1.5 -200 21.5 bet365
17 Sat 22:00 BUF SD -142 -1.5 116 20.5 thescore ov=-105
20 Fri 19:30 TOR OTT -135 -1.5 105 21.5 bet365
20 Fri 21:00 HFX VAN 140 1.5 -165 22.5 betmgm
QF Sat 19:30 BUF GA -110 1.5 -110 19.5 betmgm
QF Sat 21:00 SD COL 125 1.5 -160 21.5 bet365
QF Sat 21:00 TOR SSK 120 1.5 -157 21.5 betrivers
SF Sat 18:00 HFX GA -110 1.5 -120 20.5 caesars hs=130
F1 Fri 19:30 HFX TOR 115 1.5 -145 21.5 ?
F2 Sun 18:00 TOR HFX -135 -1.5 105 21.5 ?'''.split('\n')
feed=json.loads(sh('origin/nll-history:seasons/2025-26.json'))['games']
ET=ZoneInfo('America/New_York'); T=lambda s:datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone(ET)
snaps=[];res={};notes=[];rows=[]
for l in L:
    w,day,tm,a,h,aml,asp,hml,tot,bk,*x=l.split(); x=dict(p.split('=') for p in x); P=lambda k:int(x[k]) if k in x else None
    c=[g for g in feed if {g['home']['code'],g['away']['code']}=={a,h} and T(g['date']).strftime('%a')==day]
    if w.isdigit(): c=[g for g in c if g['phase']=='REG' and abs(g['week']-int(w))<=0] or [g for g in c if g['phase']=='REG']
    else: c=[g for g in c if g['phase']!='REG']
    if len(c)>1: c=[g for g in c if T(g['date']).strftime('%H:%M')==tm] or c
    if len(c)!=1: print('MATCH?',l,[(g['date'],g['week'],g['phase']) for g in c]); continue
    g=c[0]; t=T(g['date']); sw=g['home']['code']!=h
    if t.strftime('%H:%M')!=tm or sw or (w.isdigit() and g['week']!=int(w)): print('diff',l[:40],t,g['week'],'swapped' if sw else '')
    k=f"{F[a]} @ {F[h]}"; asp=float(asp); tot=float(tot); aml=int(aml);hml=int(hml)
    if sw: a,h,aml,hml,asp,sw=h,a,hml,aml,-asp,False; y=dict(x); x={k:v for k,v in x.items() if k not in('as','hs')}; x.update({'as':y['hs']} if 'hs' in y else {}); x.update({'hs':y['as']} if 'as' in y else {}); k=f"{F[a]} @ {F[h]}"
    s={"captured":None,"book":'betonlacrosse' if bk=='?' else bk,"game":k,"start":g['date'][:19]+'Z',"live":False,"spread":{"away":[asp,P('as')],"home":[-asp,P('hs')]},"total":{"line":tot,"over":P('ov'),"under":P('un')},"moneyline":{"away":aml,"home":hml},"week":g['week'],"via":"betonlacrosse.com preview"}
    snaps.append((s,g,sw)); A,H=(g['home']['score'],g['away']['score']) if sw else (g['away']['score'],g['home']['score'])
    rows.append((w,g['phase'],a,h,A,H,asp,P('as'),P('hs'),aml,hml,tot,P('ov'),P('un'),bk))
json.dump(rows,open('rows.json','w')); json.dump([(s,g['id'],sw) for s,g,sw in snaps],open('snaps.json','w'))
print(len(rows))
pay=lambda p:(100/-p if p<0 else p/100)
def tally(name,it):
    w=l=0;u=0
    for r in it:
        if r is None: continue
        ok,p=r; w+=ok; l+=not ok; u+=pay(p) if ok else -1
    print(f'{name:28}{w}-{l} {u:+.1f}u {100*u/max(1,w+l):+.1f}%')
def dog(r,only=None):
    w,ph,a,h,A,H,asp,pa,phs,aml,hml,tot,ov,un,bk=r; m=A+asp-H
    away=asp>0; 
    if only=='road' and not away or only=='home' and away: return None
    return ((m>0) if away else (m<0), (pa if away else phs) or -135)
tally('dog ATS (no price -135)',[dog(r) for r in rows]); tally('road dog',[dog(r,'road') for r in rows]); tally('home dog',[dog(r,'home') for r in rows])
tally('dog ML',[((r[4]>r[5]),r[9]) if r[9]>r[10] else ((r[5]>r[4]),r[10]) for r in rows if r[9]!=r[10]])
tally('under -110',[(r[4]+r[5]<r[11],r[13] or -110) for r in rows if r[4]+r[5]!=r[11]])
tally('under 23+',[(r[4]+r[5]<r[11],r[13] or -110) for r in rows if r[4]+r[5]!=r[11] and r[11]>=23])

out={"league":"NLL","season":"2025-26","source":"betonlacrosse.com previews, read Dec 26 2026. One book per game, as named on the page; 'betonlacrosse' where the book wasn't read. Preview lines, not closing: 'captured' is null. Spread and total prices only where the preview quoted them.","notes":["46 of 138 games: the preview only lists games it bets on.","Calgary at Georgia (week 8) was a neutral-site game in Edmonton.","Semifinal Game 2: the preview's heading has Halifax at Georgia; the league feed has it in Halifax, and this file follows the feed."],"snapshots":[s for s,g,_ in sorted(snaps,key=lambda x:x[0]['start'])]}
json.dump(out,open('lines-2025-26.json','w'),indent=1)
