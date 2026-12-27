import pandas as pd,numpy as np,json,subprocess,itertools,warnings; warnings.filterwarnings('ignore')
g=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False); g=g[(g.game_type=='REG')&g.home_score.notna()&g.spread_line.notna()&g.total_line.notna()].copy()
kw=json.loads(subprocess.run('git -C /home/claude/nbaprops show origin/props-site:nfl/kickoff-wind.json',shell=True,capture_output=True,text=True).stdout)['games']; W={v['game']:v for v in kw.values()}
o=g.roof.isin(['outdoors','open']); g['wind']=np.where(o,g.wind.fillna(g.game_id.map(lambda x:W.get(x,{}).get('wind'))),np.nan); g['temp']=g.temp.fillna(g.game_id.map(lambda x:W.get(x,{}).get('temp')))
g['sp']=-g.spread_line; g['mar']=g.home_score-g.away_score; g['pts']=g.home_score+g.away_score; g=g.sort_values(['season','week'])
L=pd.concat([g[['season','week','game_id','home_team','mar']].rename(columns={'home_team':'t'}),g.assign(mar=-g.mar)[['season','week','game_id','away_team','mar']].rename(columns={'away_team':'t'})]).sort_values(['season','week']); L['lm']=L.groupby(['season','t']).mar.shift(); L['w']=(L.mar>0).astype(float); k=L.groupby(['season','t']); L['n']=k.cumcount(); L['wp']=(k.w.cumsum()-L.w)/L.n.clip(lower=1)
for s in('home','away'): m=L.rename(columns={'t':s+'_team'}); g=g.merge(m[['game_id',s+'_team','lm','wp','n']].rename(columns={'lm':s+'_lm','wp':s+'_wp','n':s+'_n'}),on=['game_id',s+'_team'],how='left')
g['mean']=g.groupby('season').total_line.transform('mean'); P=lambda v:np.where(v>0,1/1.1,np.where(v<0,-1.,0))
def rep(n,q):
    a,b=q[q.season<2022],q[q.season>=2022]; f=lambda x:f"{(x.p>0).sum()}-{(x.p<0).sum()} {100*x.p.mean():+.1f}%"; y=b.groupby('season').p.agg(['sum',lambda x:f"{(x>0).sum()}-{(x<0).sum()}"]); z=b.p.mean()/(b.p.std()/max(1,len(b))**.5) if len(b)>2 else 0
    return f"{n:44s} old {f(a):18s}| new {f(b):18s} {b.p.sum():+.1f}u z={z:.1f} up {(y['sum']>0).sum()}/{len(y)} "+' '.join(f"{i%100}:{r.iloc[1]}" for i,r in y.iterrows())
def scan(name,q,S,mn=100):
    print('\n##',name); print(rep('all',q)); R=[]
    for r in(1,2):
        for c in itertools.combinations(S,r):
            if r==2 and c[0].split(' ')[0]==c[1].split(' ')[0]: continue
            m=np.logical_and.reduce([S[x] for x in c]); x=q[m]; a=x[x.season<2022]
            if len(a)<mn: continue
            t=a.p.mean()/(a.p.std()/len(a)**.5); R.append((t,a.p.mean(),' & '.join(c),x))
    R.sort(key=lambda x:-x[0]); print(len(R),'slices; best 6 on 1999-2021:')
    for t,_,n,x in R[:6]: print(f"t={t:.1f}",rep(n,x))
    ok=[(n,x) for t,_,n,x in R if t>1.5]; print('all chosen t>1.5: n',len(ok),'avg new ROI %.1f%%'%(100*np.mean([x[x.season>=2022].p.mean() for n,x in ok])) if ok else '')
w=g[(g.wind>=10)].copy(); w['p']=P(w.total_line-w.pts)
scan('NFL wind 10+ unders',w,{'wind 12+':w.wind>=12,'wind 15+':w.wind>=15,'total 44+':w.total_line>=44,'total <44':w.total_line<44,'total above avg':w.total_line>w['mean'],'spread <=3':w.sp.abs()<=3,'spread 3.5+':w.sp.abs()>3,'spread 7+':w.sp.abs()>=7,'div':w.div_game==1,'nondiv':w.div_game==0,'temp <50':w.temp<50,'temp 50+':w.temp>=50,'weeks 1-8':w.week<=8,'weeks 9+':w.week>=9,'home fav':w.sp<0,'home dog':w.sp>0})
h=g[(g.sp>=7)&~(g.away_lm<=-28)].copy(); h['p']=P(h.mar+h.sp)
scan('NFL home dogs 7+',h,{'sp 7-9.5':h.sp<10,'sp 10+':h.sp>=10,'weeks 1-8':h.week<=8,'weeks 9+':h.week>=9,'weeks 13+':h.week>=13,'div':h.div_game==1,'nondiv':h.div_game==0,'total <44':h.total_line<44,'total 44+':h.total_line>=44,'fav won last':h.away_lm>0,'fav won last14':h.away_lm>=14,'dog lost last':h.home_lm<0,'dogwp <.35':h.home_wp<.35,'dogwp .35+':h.home_wp>=.35},50)
h=g[(g.sp>=3)&~(g.away_lm<=-28)].copy(); h['p']=P(h.mar+h.sp); print('\nhome dog cutoffs'); [print(rep(f'home dog {c}+',h[h.sp>=c])) for c in(3,4,5,6,6.5,7,8)]
b=g[(g.away_lm<=-14)&~(g.sp>=7)].copy(); b['p']=P(-(b.mar+b.sp)); [print(rep(f'road off {c}+ loss',b[b.away_lm<=-c])) for c in(14,17,21,24,28)]
A=pd.concat([w[['season','game_id','p']],h[h.sp>=7][['season','game_id','p']],b[b.away_lm<=-28][['season','game_id','p']]]); print(rep('three rules together',A))
print('\n#### wind detail')
for a in(10,12,13,15,18): print(rep(f'wind {a}+',w[w.wind>=a])); print(rep(f'wind {a}+ weeks 9+',w[(w.wind>=a)&(w.week>=9)])); 
for wk in(7,8,9,10,11,12): print(rep(f'wind 15+ weeks {wk}+',w[(w.wind>=15)&(w.week>=wk)]))
print(rep('wind 15+ weeks 1-8',w[(w.wind>=15)&(w.week<=8)]))
x=w[(w.wind>=15)&(w.week>=9)].copy(); 
for a,b in((1999,2004),(2005,2010),(2011,2016),(2017,2021)): q=x[x.season.between(a,b)]; print(a,b,(q.p>0).sum(),(q.p<0).sum(),round(100*q.p.mean(),1))
y=x.groupby('season').p.sum(); print('seasons up',(y>0).sum(),'of',len(y)); print('all',(x.p>0).sum(),(x.p<0).sum(),round(x.p.sum(),1),round(100*x.p.mean(),1),'z',x.p.mean()/(x.p.std()/len(x)**.5)); print('exclusions vs rest',rep('other wind 10+',w[~((w.wind>=15)&(w.week>=9))]))
u=g[(g.season>=2022)&o.reindex(g.index).fillna(False)] if False else None
s=x[x.season==2026][['week','away_team','home_team','wind','total_line','pts']]; print(s.to_string())
