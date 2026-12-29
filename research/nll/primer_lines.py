import json,subprocess,math,collections,datetime
R='/home/claude/nbaprops'; sh=lambda p:json.loads(subprocess.check_output(['git','-C',R,'show',p])); H=subprocess.check_output(['git','-C',R,'rev-parse','origin/nll-history'],text=True).strip()
# season, week, post date, away, home, favorite, number, favorite price, total   (Sticks In Lacrosse weekly primers)
T='''
2024-25 2 2024-12-05 COL LV COL 1.5 -105 22.5|CGY HFX HFX 1.5 -115 23.5|BUF ROC BUF 1.5 -115 24.5|ALB TOR TOR 1.5 -115 22.5|SD GA SD 1.5 105 22.5
2024-25 5 2024-12-26 ALB HFX ALB 1.5 110 23.5|ROC BUF BUF 2.5 x 22.5|OTT TOR TOR 1.5 124 21.5|PHI SSK SSK 1.5 100 24.5|VAN CGY CGY 1.5 105 22.5|GA COL GA 1.5 110 22.5
2024-25 10 2025-01-31 VAN HFX VAN 1.5 114 22.5|CGY OTT OTT 1.5 105 22.5|ALB BUF BUF 2.5 -130 23.5|ROC PHI PHI 1.5 -130 25.5|TOR COL COL 1.5 120 23.5|GA LV GA 2.5 100 22.5|SSK SD SD 1.5 110 21.5
2024-25 11 2025-02-06 COL GA GA 1.5 110 24.5|CGY VAN VAN 1.5 105 21.5|HFX PHI PHI 1.5 100 25.5|SD TOR TOR 1.5 -105 21.5
2024-25 12 2025-02-13 BUF TOR BUF 2.5 110 23.5|SSK CGY SSK 1.5 100 23.5|VAN LV VAN 1.5 -130 21.5|PHI HFX HFX 1.5 -120 26.5|OTT ALB ALB 1.5 110 21.5
2024-25 13 2025-02-20 HFX OTT OTT 1.5 124 21.5|SSK VAN SSK 1.5 -115 21.5
2024-25 14 2025-02-27 GA OTT GA 1.5 105 21.5|ALB ROC ROC 1.5 120 24.5|BUF SSK BUF 1.5 -125 24.5|CGY COL CGY 1.5 120 24.5|HFX LV HFX 1.5 -140 25.5
2024-25 15 2025-03-07 TOR HFX HFX 1.5 120 23.5|ROC LV ROC 1.5 -130 24.5|VAN SD SD 1.5 -110 20.5|CGY BUF BUF 2.5 -110 24.5|ALB PHI PHI 1.5 105 25.5|SSK GA SSK 1.5 114 22.5
2024-25 16 2025-03-14 SSK HFX SSK 1.5 100 23.5|TOR VAN TOR 1.5 124 21.5|COL PHI PHI 1.5 124 24.5|ROC OTT OTT 1.5 130 21.5|GA ALB GA 1.5 -105 22.5|BUF CGY BUF 1.5 -135 25.5|LV SD SD 2.5 -130 23.5
2025-26 1 2025-11-28 TOR OSH TOR 1.5 -105 23.5|SD OTT SD 1.5 120 22.5|GA BUF BUF 1.5 -130 23.5|COL VAN VAN 1.5 x 21.5
2025-26 2 2025-12-05 OSH HFX HFX 1.5 114 22.5|CGY SSK SSK 1.5 -135 21.5
2025-26 3 2025-12-12 SSK OTT SSK 1.5 -120 23.5|COL PHI COL 1.5 120 22.5|CGY TOR TOR 1.5 -140 22.5|HFX BUF BUF 1.5 100 23.5|OSH GA OSH 1.5 140 22.5|LV VAN VAN 1.5 -130 22.5|ROC SD ROC 1.5 135 23.5
2025-26 4 2025-12-19 VAN OSH VAN 1.5 -130 20.5|PHI ROC PHI 1.5 190 23.5|GA SSK SSK 1.5 -154 23.5|OTT LV OTT 1.5 124 22.5
2025-26 5 2025-12-24 SSK HFX HFX 1.5 105 22.5|PHI OTT OTT 1.5 114 21.5|LV TOR TOR 1.5 -125 22.5|GA COL COL 1.5 120 21.5|BUF CGY BUF 1.5 -160 22.5
2025-26 6 2026-01-02 OTT OSH OTT 1.5 110 20.5
2025-26 7 2026-01-09 HFX OTT HFX 1.5 120 22.5|ROC PHI ROC 1.5 110 25.5|VAN CGY VAN 1.5 114 20.5|SSK LV SSK 1.5 105 22.5|TOR SD TOR 1.5 114 23.5|COL GA GA 1.5 114 20.5
'''
D=lambda s:datetime.datetime.fromisoformat(s.replace('Z','+00:00')).date()
F={y:sh(f'{H}:seasons/{y}.json')['games'] for y in('2024-25','2025-26')}; P=[]
for ln in T.strip().splitlines():
    y,w,d,rest=ln.split(' ',3); d=datetime.date.fromisoformat(d)
    for g in rest.split('|'):
        a,h,f,n,p,t=g.split(); c=[x for x in F[y] if {x['away']['code'],x['home']['code']}=={a,h} and 0<=(D(x['date'])-d).days<=6]
        assert len(c)==1,(y,w,g,len(c)); x=c[0]
        if (x['away']['code'],x['home']['code'])!=(a,h): print('home/away per league feed differs:',y,w,a,h)
        P.append(dict(y=y,w=int(w),id=x['id'],start=x['date'],a=x['away']['code'],h=x['home']['code'],fav=f,n=float(n),fp=None if p=='x' else int(p),tot=float(t),A=x['away']['score'],H=x['home']['score']))
imp=lambda p:-p/(100-p) if p<0 else 100/(100+p)
am=lambda q:round(-100*q/(1-q)) if q>=.5 else round(100*(1-q)/q)
for r in P:
    r['dog']=r['h'] if r['fav']==r['a'] else r['a']; r['dp']=am(1.06-imp(r['fp'])) if r['fp'] else None
    m=(r['A']-r['H'])*(1 if r['dog']==r['a'] else -1)+r['n']; r['ok']=m>0; r['road']=r['dog']==r['a']
pay=lambda p:100/-p if p<0 else p/100
def rec(q,pr):
    u=[pay(pr(r)) if r['ok'] else -1 for r in q]; n=len(u); mu=sum(u)/n; sd=(sum((v-mu)**2 for v in u)/n)**.5
    return f"{sum(v>0 for v in u)}-{sum(v<0 for v in u)} {sum(u):+.1f}u {100*mu:+.1f}% +-{196*sd/n**.5:.0f}"
if __name__=='__main__':
    print(len(P),'games'); 
    for nm,k in(('road dogs',True),('home dogs',False)):
        q=[r for r in P if r['road']==k]; dp=[r['dp'] for r in q if r['dp']]; print(nm,'real',rec(q,lambda r:r['dp'] or -150),'| at -125',rec(q,lambda r:-125),{y:rec([r for r in q if r['y']==y],lambda r:r['dp'] or -150) for y in F},'avg implied',round(sum(map(imp,dp))/len(dp),3),am(sum(map(imp,dp))/len(dp)))
        print('    dog -150 or cheaper',rec([r for r in q if (r['dp'] or -150)>=-150],lambda r:r['dp'] or -150),'| dearer',rec([r for r in q if (r['dp'] or -150)<-150],lambda r:r['dp'] or -150))
    fv=[dict(r,ok=not r['ok']) for r in P if r['fp']]; print('favorites laying it: road',rec([r for r in fv if not r['road']],lambda r:r['fp']),'home',rec([r for r in fv if r['road']],lambda r:r['fp']))
    print('overs',sum(r['A']+r['H']>r['tot'] for r in P),'unders',sum(r['A']+r['H']<r['tot'] for r in P))
    # rule's old bets in these seasons
    FULL={'Buffalo Bandits':'BUF','Calgary Roughnecks':'CGY','Colorado Mammoth':'COL','Georgia Swarm':'GA','Halifax Thunderbirds':'HFX','Las Vegas Desert Dogs':'LV','Philadelphia Wings':'PHI','Rochester Knighthawks':'ROC','San Diego Seals':'SD','Saskatchewan Rush':'SSK','Toronto Rock':'TOR','Vancouver Warriors':'VAN','Ottawa Black Bears':'OTT','Oshawa FireWolves':'OSH','Albany FireWolves':'ALB'}
    have={}
    for y in F:
        for s in sh(f'origin/props-site:nll/lines-{y}.json')['snapshots']:
            a,h=[FULL[x] for x in s['game'].split(' @ ')]; c=[x for x in F[y] if (x['away']['code'],x['home']['code'])==(a,h) and abs((D(x['date'])-D(s['start'])).days)<=1]
            if c and s.get('spread'): have[c[0]['id']]=s['spread']['away'][0]
    new=[r for r in P if r['id'] not in have]; old=[r for r in P if r['id'] in have]; print('new games',len(new),'already had',len(old),'same favorite',sum((have[r['id']]>0)==r['road'] for r in old if have[r['id']]))
    print('road dogs on games never graded before: real',rec([r for r in new if r['road']],lambda r:r['dp'] or -150),'| -125',rec([r for r in new if r['road']],lambda r:-125)); print('road dogs we had, now at real price',rec([r for r in old if r['road']],lambda r:r['dp'] or -150),'| -125',rec([r for r in old if r['road']],lambda r:-125))
