import pandas as pd,numpy as np,json
rg=np.random.default_rng(7)
f=lambda u:f"{(u>0).sum()}-{(u<0).sum()} {100*(u>0).sum()/max(1,(u!=0).sum()):.0f}% {u.sum():+.1f}u ({100*u.mean():+.0f}%)" if len(u) else '-'
def test(nm,d,sig):
    d=d.copy(); d['t']=d['t'].astype(str)
    try: d['q']=pd.qcut(d[sig[0]].rank(method='first'),3,labels=['low','mid','high'])
    except Exception as e: print(e)
    print(f'## {nm}: {f(d.u)}'); 
    for s in sig:
        d['q']=pd.qcut(d[s].rank(method='first'),3,labels=['low','mid','high']); print(f'   {s} thirds:',' | '.join(f'{k} {f(g.u)}' for k,g in d.groupby('q',observed=True)))
    n=d.groupby('day').size(); m=d[d.day.isin(n[n>1].index)]
    if not len(m): return
    top=lambda c:m.sort_values(['day',*c,'t'],ascending=[True,*[False]*len(c),True]).groupby('day').head(1)
    r=[]
    for i in range(400): m=m.assign(rnd=rg.random(len(m))); a=m.sort_values(['day','rnd']).groupby('day').head(1); r.append(a.u.sum())
    r=np.array(r); print(f'   tied days {m.day.nunique()}: by start {f(top([]).u)} | random avg {r.mean():+.1f}u')
    for s in sig:
        a=top([s]); print(f'      by {s}: {f(a.u)} beats {100*(r<a.u.sum()).mean():.0f}% of random |',' '.join(f"{str(y)[-5:]}:{g.u.sum():+.0f}" for y,g in a.groupby('s')),'| start by season',' '.join(f"{str(y)[-5:]}:{g.u.sum():+.0f}" for y,g in top([]).groupby('s')))
D=pd.read_pickle('/tmp/ed_cb.pkl'); D['t']=pd.to_datetime(D.date,utc=True,format='mixed'); D['day']=(D.t-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); D['edge']=D.e.abs()
for r in('wcbb-total','cbb-total-strong','cbb-spread-strong','wcbb-short-strong','wcbb-short-strong (ratings gap)'): test(r,D[D.rule==r],['edge'])
W=pd.DataFrame(json.load(open('/tmp/ed_wnba.json')),columns='edge date v'.split()); W['t']=pd.to_datetime(W.date,utc=True,format='mixed'); W['day']=(W.t-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); W['s']=W.day.str[:4]; W['u']=np.where(W.v>0,1/1.1,W.v); test('wnba-total',W,['edge'])
M=pd.read_pickle('/home/claude/mp/tot.pkl'); dy=~M.night.astype(bool); M=M[(M.evl>.02)&(dy|(M.n16>=.56))].copy(); M['s']=M.season; M['day']=pd.to_datetime(M.date.astype(str)).dt.strftime('%Y-%m-%d'); first=M.groupby('season').date.transform('min'); M['return']=M.evl; M['chance']=1-M.p2; M['both']=M.n16+M.evl/2; M['day game']=(~M.night.astype(bool)).astype(int)+M.evl; ts=M.starttime.astype(str); M['t']=[('0'+x if len(x.split(':')[0])==1 else x) for x in ts]; print(M.starttime.head(3).tolist()); test('mlb-under',M,['return','chance','n16','both','day game'])
print('\n======== PROPS')
def cal(d):
    print('   chance → hit:',' | '.join(f"{a:.0%}-{b:.0%}: {f(g.u)}" for a,b in((0,.5),(.5,.55),(.55,.6),(.6,.65),(.65,.7),(.7,1)) for g in [d[(d.chance>=a)&(d.chance<b)]] if len(g)))
def props(path,mk,lo):
    d=pd.read_pickle(path); d=d[(d.mkt.isin(mk))&(d.side=='under')&(d.e>lo)&d.u.between(-160,200)&(d.act!=d.line)].copy(); d['chance']=d.e+d.be; d['edge']=d.e; d['u']=d.p; return d
for mk,lo,nm,pa in((['Blocked shots'],.01,'nhl-blocks','/home/claude/roi/nhl_Blocked.pkl'),(['Shots on goal'],.03,'nhl-shots','/home/claude/roi/nhl_Shots.pkl')):
    d=props(pa,mk,lo).drop_duplicates(['gid','pl']); d['t']=pd.to_datetime(d.date,utc=True,format='mixed'); d['day']=(d.t-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); test(nm,d,['chance','edge']); cal(d)
wb=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet',columns=['game_id','game_date_time']) for y in(2024,2025,2026)]).drop_duplicates('game_id'); gd=dict(zip(wb.game_id.astype(str),wb.game_date_time.astype(str)))
d=props('/home/claude/hp/WN_known.pkl',['Rebounds','Reb+Ast'],.01).sort_values('e',ascending=False).drop_duplicates(['gid','aid']); d['t']=pd.to_datetime(d.gid.astype(str).map(gd),utc=True,format='mixed'); d['day']=(d.t-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); test('wnba-reb',d[d.t.notna()],['chance','edge']); cal(d)
r=[]
for y in(2024,2025,2026):
    for p in json.load(open(f'/home/claude/ps/nfl/qb-stars-{y}.json'))['picks']:
        if p[8] in('win','loss') and p[6]/p[4]-1>=.12: r.append((str(y),p[0],p[6]/p[4]-1,(100/-p[5] if p[5]<0 else p[5]/100) if p[8]=='win' else -1))
d=pd.DataFrame(r,columns='s t edge u'.split()); d['day']=(pd.to_datetime(d.t,utc=True)-pd.Timedelta('5h')).dt.strftime('%Y-%m-%d'); test('nfl-qb-over 12%+',d,['edge'])
