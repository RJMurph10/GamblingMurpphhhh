import pandas as pd,numpy as np,sys;sys.path.insert(0,'/tmp/fill');from blend import *
q=pd.read_pickle('/tmp/sharp/q_report.pkl');q['o']=q.o.astype(float);q['u']=q.u.astype(float);q=q[q.o.abs().between(100,200)&q.u.abs().between(100,200)&(q.act!=q.line)].copy()
im=lambda o:np.where(o<0,-o/(-o+100),100/(o+100));a,b=im(q.o),im(q.u);q['pov']=a/(a+b);q['y']=(q.act>q.line)*1.;q['gid']=q.game_id
q['sd']=q.groupby('m').act.transform('std');q['g']=(q.nw-q.line)/np.sqrt(q.line.clip(1)*q.groupby('m').act.transform('mean')/q.groupby('m').act.transform('mean').pow(2)*q.sd**2).clip(.5);q['gc']=(q.cal-q.line)/((q.nw-q.line)/q.g).abs().replace(0,1)
out=[]
for m,v in q.groupby('m'):
    for y in(2025,2026):
        tr,te=v[v.yr<y],v[v.yr==y].copy();X=lambda z:np.c_[np.ones(len(z)),z.g.fillna(0)]
        w=fit(X(tr),tr.y.values,logit(tr.pov.values),np.array([5,5.]));te['p']=expit(logit(te.pov)+X(te)@w)
        ll=lambda p:-(te.y*np.log(p)+(1-te.y)*np.log(1-p)).mean()
        print(f"{m:12s}{y} weight {w[1]:+.2f} logloss line {ll(te.pov):.4f} with ours {ll(te.p):.4f} closer head to head {((te.act-te.nw).abs()<(te.act-te.line).abs()).mean():.3f}");out.append(te)
B=pd.concat(out);B['eo']=B.p*(1+pay(B.o))-1;B['eu']=(1-B.p)*(1+pay(B.u))-1
for t in(.02,.05,.08):
    for s in('o','u'):
        v=B[(B['e'+s]>=t)].copy();v['r']=np.where((v.y==1)==(s=='o'),pay(v[s]),-1);print('edge',t,{'o':'over','u':'under'}[s],[rec(v[v.yr==y]) for y in(2025,2026)])
v=B.copy();v['x']=(v.nw-v.line)/v.line.clip(1)
for m,z in v.groupby('m'):
    for s,c in(('under',z.x<=-.1),('over',z.x>=.1)):
        k=z[c].copy();k['r']=np.where((k.y==1)==(s=='over'),pay(k.o if s=='over' else k.u),-1);print(f'{m:12s}{s} 10%+',[rec(k[k.yr==y]) for y in(2025,2026)])
print('--- real book prices since Nov 15, 2026')
v['dt']=v.dd
for m,sd in(('Carries','under'),('Receptions','under'),('Rec yds','over'),('Pass TDs','over')):
    z=v[v.m==m]
    for t in(.05,.1,.15,.2):
        k=z[(z.x<=-t) if sd=='under' else (z.x>=t)].copy();k['r']=np.where((k.y==1)==(sd=='over'),pay(k.o if sd=='over' else k.u),-1)
        c=z.copy();c['r']=np.where((c.y==1)==(sd=='over'),pay(c.o if sd=='over' else c.u),-1)
        print(m,sd,t,'2025',rec(k[k.yr==2025]),'| to Nov14',rec(k[(k.yr==2026)&(k.dt<'2026-11-15')]),'| since',rec(k[(k.yr==2026)&(k.dt>='2026-11-15')]),'| all since (blind)',rec(c[(c.yr==2026)&(c.dt>='2026-11-15')]))
