import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
d=pd.read_pickle('/tmp/po/d.pkl')
QB=d.position.eq('QB');RB=d.position.isin(['RB','FB','HB']);WR=d.position.eq('WR');TE=d.position.eq('TE')
DF=d.position.isin(['LB','ILB','MLB','OLB','S','FS','SS','SAF','CB','DB','DE','DT','DL','NT'])
# stat, who, min average of (usage col), label
S=[('passing_yards',QB,'attempts',20,'QB passing yards'),('attempts',QB,'attempts',20,'QB attempts'),('completions',QB,'attempts',20,'QB completions'),('passing_tds',QB,'attempts',20,'QB passing TDs'),('passing_interceptions',QB,'attempts',20,'QB interceptions'),
('carries',QB,'attempts',20,'QB carries (all)'),('carries',QB,'carries',4,'QB carries (4+ a game)'),('rushing_yards',QB,'carries',4,'QB rushing yards (4+ car)'),
('carries',RB,'carries',10,'RB carries (10+ a game)'),('rushing_yards',RB,'carries',10,'RB rushing yards (10+)'),('carries',RB,'carries',15,'Lead RB carries (15+)'),('rushing_yards',RB,'carries',15,'Lead RB rush yards (15+)'),('rr',RB,'carries',10,'RB rush+rec yards'),('receptions',RB,'receptions',2,'RB catches (2+)'),('receiving_yards',RB,'receptions',2,'RB receiving yards (2+)'),
('receptions',WR,'receptions',3,'WR catches (3+)'),('receiving_yards',WR,'receptions',3,'WR receiving yards (3+)'),('receptions',WR,'receptions',5,'Top WR catches (5+)'),('receiving_yards',WR,'receptions',5,'Top WR receiving yards (5+)'),('receptions',TE,'receptions',2.5,'TE catches (2.5+)'),('receiving_yards',TE,'receptions',2.5,'TE receiving yards (2.5+)'),
('tack',DF,'tack',4.5,'Tackles + assists (4.5+)'),('def_sacks',DF,'def_sacks',.5,'Sacks (0.5+ a game)'),('fg_made',d.position.eq('K'),'fg_att',1,'Field goals made')]
OUT={}
def build(stat,who,use,mn):
    x=d[who].copy();need=[stat,use]
    # a game he took part in: for the usage col, drop zero-touch QB/RB games
    if use in('attempts',):x=x[x.attempts>=10]
    elif use in('carries',) :x=x[x.carries>=1]
    g=x.groupby(['player_id','season']);x['gp']=g.cumcount()
    x['av']=(g[stat].cumsum()-x[stat])/x.gp.clip(lower=1);x['uav']=(g[use].cumsum()-x[use])/x.gp.clip(lower=1)
    x['l5']=g[stat].transform(lambda v:v.shift().rolling(5,min_periods=3).mean())
    # what this opponent has allowed to this group, relative to league, before the game
    t=x.groupby(['opp','season','week'])[stat].sum().reset_index().sort_values(['season','week']);tg=t.groupby(['opp','season'])
    t['al']=tg[stat].transform(lambda v:v.shift().expanding(4).mean());t['al']=t['al']-t.groupby('season').al.transform('mean')
    x=x.merge(t[['opp','season','week','al']],on=['opp','season','week'],how='left');x['al']=x.al.fillna(0)
    x=x[(x.gp>=6)&(x.uav>=mn)&x.l5.notna()&(x.week>=8)&~x.finweek].copy()
    X=lambda q:np.c_[np.ones(len(q)),q.av,q.l5,q.imp,q.spr,q.al,q.home,q.season-2012]
    x['era']=pd.cut(x.season,[1998,2007,2016,2025],labels=['99-07','08-16','17-25'])
    x['pred']=np.nan;x['line']=np.nan
    for e,q in x.groupby('era'):
        r=q[~q.post];b=np.linalg.lstsq(X(r),r[stat],rcond=None)[0];x.loc[q.index,'pred']=X(q)@b
        # book-like line: scale so half the regular season games land under it
        k=np.median(r[stat]/np.maximum(X(r)@b,.1)) if stat.endswith('yards') or stat=='rr' else 1
        x.loc[q.index,'line']=x.loc[q.index,'pred']*k
    x['res']=x[stat]-x.pred;x['under']=np.where(x[stat]<x.line,1.,0);return x
def cl(q,c):
    m=q[c].mean();s=(q[c]-m).groupby(q.game_id).sum();return m,np.sqrt((s**2).sum())/len(q)
if __name__=='__main__':
    R=[]
    for st,who,use,mn,l in S:
        x=build(st,who,use,mn);OUT[l]=x;r=x[~x.post];p=x[x.post]
        m,s=cl(p,'res');u,us=cl(p,'under');ur=r.under.mean();rc=p[p.season>=2017]
        R.append((l,len(p),round(p.pred.mean(),1),round(p[st].mean(),1),round(100*m/p.pred.mean(),1),round(m/s,1),round(100*ur,1),round(100*u,1),round((u-ur)/us,1),*[round(100*(q.under.mean()-r[r.era==e].under.mean()),1) for e,q in p.groupby('era')],round(100*p[p.home==1].under.mean(),1),round(100*p[p.spr<0].under.mean(),1),round(100*p[p.spr>0].under.mean(),1)))
    print(pd.DataFrame(R,columns='stat n expect actual pct t regU postU tU d99 d08 d17 homeU dogU favU'.split()).to_string(index=False));pd.to_pickle(OUT,'/tmp/po/out.pkl')
