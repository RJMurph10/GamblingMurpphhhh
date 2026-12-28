from new import *
f=lambda s,k:float(str(s.get(k,'0')).split('-')[0] or 0)
TOP={2018:['Deandre Ayton','Marvin Bagley III','Jaren Jackson Jr.','Trae Young','Mo Bamba'],2019:['Zion Williamson','RJ Barrett','De\'Andre Hunter','Darius Garland','Jarrett Culver'],2022:['Paolo Banchero','Chet Holmgren','Jabari Smith Jr.','Keegan Murray','Jaden Ivey'],2023:['Victor Wembanyama','Brandon Miller','Scoot Henderson','Amen Thompson','Ausar Thompson'],2024:['Zaccharie Risacher','Alex Sarr','Reed Sheppard','Stephon Castle','Ron Holland II'],2025:['Cooper Flagg','Dylan Harper','VJ Edgecombe','Kon Knueppel','Ace Bailey'],2026:['AJ Dybantsa','Darryn Peterson','Cameron Boozer','Caleb Wilson']}
R=[]
for y in(2018,2019,2022,2023,2024,2025,2026):
    n={}
    for g in L('nba-summer',y):
        for a,x in g['box'].items():
            if x.get('s') and f(x['s'],'MIN'):
                n[a]=n.get(a,0)+1; R.append(dict(y=y,a=a,n=x['n'],k=n[a],d=g['date'][:10],p=f(x['s'],'PTS'),m=f(x['s'],'MIN'),fga=float(str(x['s'].get('FG','0-0')).split('-')[1]),st=a in g['starters'],top=x['n'] in TOP[y]))
d=pd.DataFrame(R); t=d[d.top]; print(sorted(set(sum(TOP.values(),[]))-set(t.n)))
print(t[['y','n','k','p','m','fga']].to_string())
print(t.groupby('k').agg(n=('p','size'),p=('p','mean'),med=('p','median'),m=('m','mean'),o20=('p',lambda x:(x>=20).mean())).round(2).head(6)); print(t.groupby('y').agg(n=('p','size'),p=('p','mean'),m=('m','mean'),o20=('p',lambda x:(x>=20).mean())).round(2))
# does the last game's scoring carry? minutes / shots vs points
d=d.sort_values(['y','a','k']); d['lp']=d.groupby(['y','a']).p.shift(); d['lm']=d.groupby(['y','a']).m.shift(); d['ls']=d.groupby(['y','a']).fga.shift(); d['lst']=d.groupby(['y','a']).st.shift()
q=d[(d.lm>=15)].dropna(); print('corr next pts with last pts / shots / minutes',q[['p','lp','ls','lm']].corr().p.round(2).to_dict(),len(q))
import numpy.linalg as la
for y in(None,): X=np.c_[np.ones(len(q)),q.lp,q.ls,q.lm]; print('fit',la.lstsq(X,q.p,rcond=None)[0].round(2))
h=q[q.lp>=20]; print('after 20+:',len(h),'next avg',h.p.mean().round(1),'20+ again',(h.p>=20).mean().round(2),'min',h.m.mean().round(1)); h=q[(q.ls>=15)&(q.lp<15)]; print('15+ shots but <15 pts:',len(h),'before',h.lp.mean().round(1),'next',h.p.mean().round(1),'higher',(h.p>h.lp).mean().round(2)); h=q[(q.ls<=9)&(q.lp>=15)]; print('<=9 shots, 15+ pts:',len(h),'before',h.lp.mean().round(1),'next',h.p.mean().round(1),'lower',(h.p<h.lp).mean().round(2))
nx=d.copy(); nx['last']=nx.groupby(['y','a']).k.transform('max'); s=nx[(nx.st)&(nx.p>=18)&(nx.k>=1)]; print('scored 18+: played again',(s.k<s['last']).mean().round(2))
print('\n### Arizona unders, 6 springs'); z=fr('mlb',range(2020,2026)); z=z[z.h.isin(AZ)]; u=bet(z,'under'); show(u,z.s,'close'); print(' 95%',ci(u),'no price',z[z.tot.notna()].un.isna().mean().round(2)); show(bet(z,'under','o'),z.s,'open'); show(bet(z,'over'),z.s,'overs')
mo=pd.to_datetime(z.day)
for l,m in(('Feb',mo.dt.month==2),('Mar 1-10',(mo.dt.month==3)&(mo.dt.day<=10)),('Mar 11-20',(mo.dt.month==3)&(mo.dt.day>10)&(mo.dt.day<=20)),('Mar 21+',(mo.dt.month==3)&(mo.dt.day>20))): show(u[m],z.s[m],l)
hr=z.et.dt.hour
for l,m in(('day',hr<19),('night',hr>=20)): show(u[m],z.s[m],l)
for lo,hi in((7,9),(9.5,9.5),(10,10),(10.5,10.5),(11,11.5),(12,16)): m=(z.tot>=lo)&(z.tot<=hi); show(u[m],z.s[m],f'total {lo}-{hi}')
for lo,hi in((-140,-116),(-115,-105),(-104,140)): m=z.un.between(lo,hi); show(u[m],z.s[m],f'price {lo}..{hi}')
fl=fr('mlb',range(2020,2026)); fl=fl[~fl.h.isin(AZ)]; show(bet(fl,'under'),fl.s,'Florida under'); show(bet(fl,'over'),fl.s,'Florida over')
z=fr('mlb',range(2020,2026)); m=z.tot>=11; show(bet(z,'under')[m],z.s[m],'11+ under both'); print(ci(bet(z,'under')[m]))
print('\n### NFL all 8'); z=fr('nfl',[2018,2019,2021,2022,2023,2024,2025,2026]); a=z.sp.abs(); m=(a>=.5)&(a<=3); u=side(z,z.sp>0); wk=np.maximum(z.hn,z.an); last=(z.s.isin([2018,2019])&(wk>=4))|(~z.s.isin([2018,2019])&(wk>=3)); show(u[m],z.s[m],'dogs +3'); print(ci(u[m])); show(u[m&~last],z.s[m&~last],' before final game'); show(u[m&last],z.s[m&last],' final game'); show(ml(z,z.sp>0)[m],z.s[m],' moneyline'); print(ci(ml(z,z.sp>0)[m])); m2=(z.tot>=37); show(bet(z,'under')[m2],z.s[m2],'under 37+')
z=fr('nba',range(2021,2027)); a=z.sp.abs(); m=(a>0)&(a<=6.5); u=side(z,z.sp>0);show(u[m],z.s[m],'NBA dogs'); print(ci(u[m]))
z=pd.read_pickle('sl.pkl'); a=z.sp.abs(); m=(a>=3)&(a<=6.5); u=side(z,z.sp>0); show(u[m],z.s[m],'SL dogs +3 to +6.5'); print(ci(u[m])); v=ml(z,z.sp>0); show(v[m],z.s[m],' ML'); print(ci(v[m])); ao=z.spo.abs(); m=(ao>=3)&(ao<=6.5); show(side(z,z.spo>0,'o')[m],z.s[m],' open')
print('\n### period lines, one season each')
for l,y,H,per in(('nfl',2026,'1st Half Total',2),('nfl',2026,'1st Quarter Total',1),('nhl',2025,'1st Period Total Goals',1)):
    r=[]
    for g in L(l,y):
        t=[x['ls'] for x in g['teams']]
        for b in g['props'].values():
            v=[x['cur'][0] for x in b['rows'] if x['t']==H and x.get('cur') and x['cur'][0]]
            if v and all(len(q)>=per for q in t): r.append(sum(sum(q[:per]) for q in t)-v[0])
    r=np.array(r); print(l,H,'over',(r>0).sum(),'under',(r<0).sum(),'push',(r==0).sum(),'avg diff',r.mean().round(2))
for l,y,H in(('nfl',2026,'Team Total Points'),('nba',2026,'Team Total Points'),('nhl',2025,'Team Total Goals (Excl OT)')):
    r=[]
    for g in L(l,y):
        for b in g['props'].values():
            for t in g['teams']:
                v=[x['cur'][0] for x in b['rows'] if x['t']==H and x.get('tm')==t['id'] and x.get('cur') and x['cur'][0]]
                if v: r.append(t['score']-v[0])
    r=np.array(r); print(l,H,'over',(r>0).sum(),'under',(r<0).sum(),'push',(r==0).sum())
