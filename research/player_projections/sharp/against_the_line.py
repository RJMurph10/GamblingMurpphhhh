import sys;sys.path.insert(0,'/tmp/fill');from blend import *
from sklearn.ensemble import HistGradientBoostingRegressor as H
R=pd.read_pickle('/tmp/all_nfl.pkl').copy();x=pd.read_pickle('/home/claude/nfv/x.pkl')
nk=lambda s:s.str.lower().str.replace(r'\s+(jr|sr|ii|iii|iv|v)\.?$','',regex=True).str.replace('[^a-z]','',regex=True)
x['k']=nk(x.pl);x['dd']=pd.to_datetime(x.gameday);x=x.drop_duplicates(['k','game_id','mkt'])
R['k']=nk(R.n.astype(str));R['dd']=pd.to_datetime(R.d.astype(str),utc=True).dt.tz_localize(None).dt.normalize()
C=['rb_out','wr_out','te_out','ol_out','cb_out','last','prev3','snap_up','missed','imp','spr','total_line','pr_d','rr_o','pace_o','pace_t','rr_t','ishome','rest','position','gp']
g=x[['k','dd','game_id','gsis_id']+C].drop_duplicates(['k','dd'])
z=R.merge(g,on='k',suffixes=('','_x'));z=z[(z.dd-z.dd_x).abs()<=pd.Timedelta('1D')].drop_duplicates(['yr','d','n','m']);print('matched',len(z),'of',len(R))
z['rb']=(z.position=='RB')*1;z['wr']=(z.position=='WR')*1;z['ishome']=z.ishome.astype(float);N=[c for c in C if c!='position']+['rb','wr']
base=['mu','avg','l3','ng','sl','sm'];kw=dict(loss='absolute_error',max_iter=150,learning_rate=.04,max_leaf_nodes=6,min_samples_leaf=50,l2_regularization=10)
def fitp(F,tr,te):
    F=[c for c in F if tr[c].nunique()>1]
    return sum(H(**kw,random_state=s).fit(tr[F].astype(float),tr.act).predict(te[F].astype(float)) for s in range(5))/5
Z=[]
for m,q in z.groupby('m'):
    for y in(2025,2026):
        tr,te=q[q.yr<y],q[q.yr==y].copy()
        if len(tr)<300:continue
        ks=np.arange(.6,1.15,.01);k=ks[np.argmin([(tr.act-c*tr.mu).abs().mean() for c in ks])];te['cal']=k*te.mu
        te['b']=fitp(base,tr,te);te['new']=fitp(base+N,tr,te);te['newm']=(te.new+te.cal)/2;te['wl']=(te.newm+te.line)/2;Z.append(te)
Z=pd.concat(Z);e=lambda q,c:(q.act-q[c]).abs().mean()
for (m,y),q in Z.groupby(['m','yr']):
    d=(q.act-q.newm).abs()-(q.act-q.line).abs();print(f"{m:11s}{y} n {len(q):4d} now {e(q,'cal'):.2f} relearned {e(q,'b'):.2f} +who's out/snaps {e(q,'new'):.2f} averaged {e(q,'newm'):.2f} LINE {e(q,'line'):.2f} | behind: now {100*(e(q,'cal')/e(q,'line')-1):+.1f}% new {100*(e(q,'newm')/e(q,'line')-1):+.1f}% | halfway to line {100*(e(q,'wl')/e(q,'line')-1):+.1f}%")
for y in(2025,2026):
    q=Z[(Z.yr==y)&(Z.m!='Pass TDs')];r=lambda c:np.mean([e(v,c)/e(v,'line')-1 for _,v in q.groupby('m')])*100;print(y,'average behind the line: now %+.1f%%, new %+.1f%%'%(r('cal'),r('newm')))
q=Z[Z.m.isin(['Carries','Rush yds'])&(Z.rb==1)];print('backs, a teammate back out:',{bool(k):(len(v),round(100*(e(v,'cal')/e(v,'line')-1),1),round(100*(e(v,'newm')/e(v,'line')-1),1)) for k,v in q.groupby(q.rb_out>0)})
# does the sharper one bet better
Z['o']=Z.o.astype(float);Z['u']=Z.u.astype(float);B=Z[Z.o.abs().between(100,200)&Z.u.abs().between(100,200)&(Z.act!=Z.line)].copy();B['gid']=B.game_id;gp=(B.newm-B.line)/B.line.clip(1)
for t in(.1,.2,.3):
    for s,c in(('under',gp<=-t),('over',gp>=t)):
        v=B[c].copy();v['r']=np.where((v.act<v.line) if s=='under' else (v.act>v.line),pay(v.u if s=='under' else v.o),-1);print(f'{s} {t:.0%}+ away',rec(v[v.yr==2025]),'|',rec(v[v.yr==2026]))
Z.to_pickle('/tmp/fill/sharp2.pkl')
