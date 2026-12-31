import pandas as pd,numpy as np,pickle,collections,sys
sys.path.insert(0,'/tmp/bk');from feat import load
F=pickle.load(open('F2.pkl','rb'))
def ridge(H,A,y,w,n,lam,hc=None):
    """y = r_H - r_A (+hc)"""
    M=np.zeros((n,n));np.add.at(M,(H,H),w);np.add.at(M,(A,A),w);np.add.at(M,(H,A),-w);np.add.at(M,(A,H),-w);M[np.diag_indices(n)]+=lam
    r=np.linalg.solve(M,np.bincount(H,w*y,n)-np.bincount(A,w*y,n));return r-np.mean(np.sort(r)[-360:])
def od(T,O,y,w,n,lam):
    """y = mu + off_T + def_O; returns off, def (def: points allowed above avg)"""
    mu=np.average(y,weights=w);M=np.zeros((2*n,2*n));D=O+n;np.add.at(M,(T,T),w);np.add.at(M,(D,D),w);np.add.at(M,(T,D),w);np.add.at(M,(D,T),w);M[np.diag_indices(2*n)]+=lam
    b=np.bincount(T,w*(y-mu),2*n)+np.bincount(D,w*(y-mu),2*n);r=np.linalg.solve(M,b);return r[:n],r[n:],mu
OUT={};carry={'m':{},'w':{}};cov=[]
for lg in'mw':
    elo=collections.defaultdict(lambda:0.)
    for y in range(2003,2027):
        d=load(lg,y);v=F.get((lg,y));cut=v['cut'] if v else '2020-04-01';q=d[(d.day<cut)&~d.ncaa]
        ids=sorted(set(q.h)|set(q.a));I={t:i for i,t in enumerate(ids)};n=len(ids);H=q.h.map(I).values;A=q.a.map(I).values;hc=np.where(q.neu,0,3.5);m=(q.home_score-q.away_score).values.astype(float);w=np.ones(len(q));age=(pd.Timestamp(cut)-pd.to_datetime(q.day)).dt.days.values
        R={}
        R['cap25']=ridge(H,A,np.clip(m-hc,-25,25),w,n,2);R['cap15']=ridge(H,A,np.clip(m-hc,-15,15),w,n,2);R['log']=ridge(H,A,np.sign(m-hc)*np.log1p(np.abs(m-hc))*5,w,n,2);R['win']=ridge(H,A,np.where(m>0,8.,-8.)-hc,w,n,2);R['r60']=ridge(H,A,np.clip(m-hc,-25,25),.5**(age/60),n,2)
        T=np.r_[H,A];O=np.r_[A,H];yy=np.r_[q.home_score-hc/2,q.away_score+hc/2].astype(float);o,de,mu=od(T,O,yy,np.r_[w,w],n,3);R['off']=o;R['dfn']=-de
        # Elo with memory across seasons
        for t in list(elo): elo[t]*=.65
        for hh,aa,mm,x in zip(q.h,q.a,m,hc):
            e=mm-x-(elo[hh]-elo[aa]);k=.09*np.clip(e,-25,25);elo[hh]+=k;elo[aa]-=k
        R['elo']=np.array([elo[t] for t in ids])
        # box scores
        try:
            b=pd.read_parquet(f'bx/{lg}_team_box_{y}.parquet');b['g']=b.game_id.astype(str);b['t']=b.team_id.astype(str)
        except Exception: b=None
        ok=0
        if b is not None:
            q2=q.assign(g=q.id.astype(str));C={'fga':'field_goals_attempted','fgm':'field_goals_made','f3':'three_point_field_goals_made','a3':'three_point_field_goals_attempted','orb':'offensive_rebounds','drb':'defensive_rebounds','to':'total_turnovers','fta':'free_throws_attempted','ftm':'free_throws_made'}
            b=b[['g','t']+list(C.values())].rename(columns={z:k for k,z in C.items()}).drop_duplicates(['g','t']);b[list(C)]=b[list(C)].apply(pd.to_numeric,errors='coerce')
            z=q2.merge(b,left_on=['g','h'],right_on=['g','t']).merge(b,left_on=['g','a'],right_on=['g','t'],suffixes=('_h','_a'));z=z[(z.fga_h>30)&(z.fga_a>30)&(z.orb_h+z.drb_h>10)&(z.orb_a+z.drb_a>10)];ok=len(z)/len(q)
        cov.append((lg,y,round(ok,2)))
        if ok>.8:
            HH=z.h.map(I).values;AA=z.a.map(I).values;neu=z.neu.values
            P=lambda s:z['fga_'+s]-z['orb_'+s]+z['to_'+s]+.475*z['fta_'+s];ps=((P('h')+P('a'))/2).values
            t2=np.r_[HH,AA];o2=np.r_[AA,HH];S=lambda c:np.r_[z[c+'_h'].values,z[c+'_a'].values].astype(float);X=lambda c:np.r_[z[c+'_a'].values,z[c+'_h'].values].astype(float);pp=np.r_[ps,ps];sgn=np.where(np.r_[neu,neu],0,np.r_[np.ones(len(z)),-np.ones(len(z))])
            pts=np.r_[z.home_score,z.away_score].astype(float);eff=100*pts/pp;wt=pp/70
            q3=lambda y0,h,lam,wq=wt:od(t2,o2,np.asarray(y0)-sgn*h,wq,n,lam)
            a,b1,_=q3(eff,2.4,4);R['eo'],R['ed']=a,-b1;R['net']=a-b1
            efg=100*(S('fgm')+.5*S('f3'))/S('fga');a,b1,_=q3(efg,.9,5);R['efg_o'],R['efg_d']=a,-b1
            a,b1,_=q3(100*S('to')/pp,-.3,5);R['to_o'],R['to_d']=-a,b1
            a,b1,_=q3(100*S('orb')/(S('orb')+X('drb')),.8,5);R['or_o'],R['or_d']=a,-b1
            a,b1,_=q3(100*S('fta')/S('fga'),1.5,5);R['ft_o'],R['ft_d']=a,-b1
            # three-point luck taken out: made threes at a shrunk rate
            lg3=S('f3').sum()/S('a3').sum();g3=pd.Series(S('f3')).groupby(t2).transform('sum');n3=pd.Series(S('a3')).groupby(t2).transform('sum');rate=((g3+lg3*150)/(n3+150)).values;xp=pts-3*S('f3')+3*S('a3')*(.5*rate+.5*lg3);a,b1,_=q3(100*xp/pp,2.4,4);R['nolk']=a-b1
            a,b1,_=q3(pp,0,5);R['tempo']=a+b1;a,_,_=q3(100*S('a3')/S('fga'),0,5);R['r3']=a
            ftp=pd.Series(S('ftm')).groupby(t2).sum()/pd.Series(S('fta')).groupby(t2).sum();R['ftp']=np.array([100*ftp.get(i,.7) for i in range(n)])
        # who has been playing lately: share of the team's season production from players in its last 2 games
        try: p=pd.read_parquet(f'bx/{lg}_player_box_{y}.parquet')
        except Exception: p=None
        if p is not None and p.game_id.nunique()>.8*len(q):
            p['g']=p.game_id.astype(str);p['t']=p.team_id.astype(str);dy=dict(zip(q.id.astype(str),q.day));p=p[p.g.isin(dy)];p['day']=p.g.map(dy)
            nz=lambda c:pd.to_numeric(p[c],errors='coerce').fillna(0);p['val']=nz('points')+.7*nz('rebounds')+nz('assists')+1.5*nz('steals')+nz('blocks')-nz('turnovers')-.4*(nz('field_goals_attempted')-nz('field_goals_made'));mn=pd.to_numeric(p.minutes,errors='coerce');p['pl']=(mn.fillna(0)>0)|(nz('field_goals_attempted')+nz('points')+nz('rebounds')+nz('assists')+nz('fouls')>0);p=p[p.pl]
            res=np.zeros(n);dep=np.zeros(n)
            for t,x in p.groupby('t'):
                if t not in I: continue
                gd=x.drop_duplicates('g').sort_values('day').g.tolist();G=len(gd)
                if G<12: continue
                s=x.groupby('athlete_id').val.agg(['sum','size']);avg=(s['sum']/s['size']).clip(lower=0);reg=s['size']>=.35*G;last=set(x[x.g.isin(gd[-2:])].athlete_id)
                out=avg[reg&~s.index.isin(last)].sum();res[I[t]]=out;sh=np.sort((s['sum'].clip(lower=0)/s['sum'].clip(lower=0).sum()).values)[::-1];dep[I[t]]=sh[:2].sum()
            R['out']=res;R['star']=dep
        OUT[(lg,y)]={k:dict(zip(ids,np.asarray(x,float))) for k,x in R.items()}
    print(lg,'done',flush=True)
pickle.dump(OUT,open('R2.pkl','wb'));print(cov)
