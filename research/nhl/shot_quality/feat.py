import pandas as pd,numpy as np,collections,warnings; warnings.filterwarnings('ignore')
Y=range(2010,2028)
G=pd.concat([pd.read_pickle(f'G{y}.pkl') for y in Y]); K=pd.concat([pd.read_pickle(f'K{y}.pkl') for y in Y]); F=pd.concat([pd.read_pickle(f'F{y}.pkl') for y in Y])
G['date']=pd.to_datetime(G.date); fx={'PHX':'ARI','UTA':'ARI','ATL':'WPG'}
for c in 'ha': G[c]=G[c].replace(fx)
# score-adjusted 5v5: divide by how much more or less a team creates at that score (home and road apart, all seasons' habit)
for side in('home','away'):
    q=G.side==side
    for b in('x5','f5'):
        base=G.loc[q,b].sum()/G.loc[q,'t5'].sum(); adj=0
        for sc in range(-3,4):
            t=G.loc[q,f't5_{sc}'].sum(); r=G.loc[q,f'{b}_{sc}'].sum()/max(t,1); 
            # away rows: sd is home minus away for both, so each side has its own table
            adj=adj+G.loc[q,f'{b}_{sc}']*base/max(r,1e-9)
        G.loc[q,b+'a']=adj
H=G[G.side=='home'].set_index('gid'); A=G[G.side=='away'].set_index('gid'); H=H.sort_values(['date']); A=A.loc[H.index]
g5=lambda d:d.t5.clip(1200)/3600
ST={}
for k,num,den in(('x5a','x5a','t5'),('f5a','f5a','t5'),('g5','g5','t5'),('xp','xp','tp'),('x','x','tt'),('g','g','tt'),('sog','sog','tt'),('hd','hd','t5')):
    f=lambda d:(d[num]/(d[den].clip({'t5':1200,'tp':60,'tt':3000}[den]))*3600).values
    ST[k]=(f(H),f(A),{'tp':1}.get(den,0),H[den].values/3600,A[den].values/3600)
ST['pen']=((A.tp/60).values,(H.tp/60).values,0,None,None) # penalties taken: opponent's power-play minutes
hh,aa,ss=H.h.values,H.a.values,H.s.values; n=len(H); X={}
def rate(k,step,carry,hm=True):
    """Attack and defence ratings nudged after each game by the miss (opponent and home ice taken out)."""
    vh,va,pp,wh,wa=ST[k]; O=collections.defaultdict(float);D=collections.defaultdict(float); L=[np.nanmean(vh[:300]),np.nanmean(va[:300])]; last={}; ph=np.zeros(n);pa=np.zeros(n)
    for i in range(n):
        h,a,s=hh[i],aa[i],ss[i]
        for t in(h,a):
            if last.get(t)!=s: O[t]*=carry;D[t]*=carry;last[t]=s
        ph[i]=L[0]+O[h]+D[a]; pa[i]=L[1]+O[a]+D[h]
        for v,p,o,d,j,w in((vh[i],ph[i],h,a,0,wh),(va[i],pa[i],a,h,1,wa)):
            if v!=v: continue
            m=1. if not pp else min(1.5,w[i]*12)  # power-play rate counts by minutes played
            e=v-p; O[o]+=step*m*e; D[d]+=step*m*e; L[j]+=.003*e
    return ph,pa
for k,step,c in(('x5a',.03,.7),('x5a',.07,.6),('f5a',.04,.7),('g5',.02,.7),('xp',.02,.7),('x',.04,.7),('g',.025,.7),('g',.06,.6),('sog',.04,.7),('hd',.03,.7),('pen',.02,.7)):
    ph,pa=rate(k,step,c); X[f'h_{k}_{step}'],X[f'a_{k}_{step}']=ph,pa
# rest
la={}; R={x:np.full(n,5.) for x in('hr','ar','h3','a3')}; hist=collections.defaultdict(list); dt=H.date.values.astype('datetime64[D]').astype(int); gp=collections.Counter(); X['gn']=np.zeros(n)
for i in range(n):
    X['gn'][i]=min(gp[hh[i],ss[i]],gp[aa[i],ss[i]])
    for t,r,r3 in((hh[i],'hr','h3'),(aa[i],'ar','a3')):
        z=hist[t]; R[r][i]=min(5,dt[i]-z[-1]) if z else 5; R[r3][i]=sum(dt[i]-q<=5 for q in z[-4:]); z.append(dt[i]); gp[t,ss[i]]+=1
X.update(R); gidx={g:i for i,g in enumerate(H.index)}
# goalies: goals saved above expected per shot, faded and shrunk; expected starter from recent starts and last night
K['so1']=K.so+1e-9; Kb=collections.defaultdict(list)
for r in K.itertuples(): Kb[r.gid].append(r)
GS=collections.defaultdict(lambda:[0.,0.,0]); starts=collections.defaultdict(list); act={}; exp={}
lgx=1.
for g,i in gidx.items():
    for side,t in(('home',hh[i]),('away',aa[i])):
        ks=sorted([r for r in Kb[g] if r.side==side],key=lambda r:-r.toi)
        val=lambda id:GS[id][0]/(GS[id][1]+70)   # saved above expected per expected goal faced
        z=[q for q in starts[t] if dt[i]-q[1]<200][-15:]
        if ks: act[g,side]=(val(ks[0].id),ks[0].id)
        if z:
            w=collections.Counter()
            for j,(id,d0) in enumerate(z): w[id]+=.93**(len(z)-j)
            if dt[i]-z[-1][1]==1 and len(w)>1: w[z[-1][0]]*=.25
            tot=sum(w.values()); exp[g,side]=sum(v*val(id) for id,v in w.items())/tot
        else: exp[g,side]=0.
    for r in Kb[g]:
        q=GS[r.id]; f=.985 if r.toi>1200 else 1; q[0]=q[0]*f+(r.x-r.g); q[1]=q[1]*f+r.x; q[2]+=1
    for side,t in(('home',hh[i]),('away',aa[i])):
        ks=sorted([r for r in Kb[g] if r.side==side],key=lambda r:-r.toi)
        if ks: starts[t].append((ks[0].id,dt[i]))
for s,p in(('home','h'),('away','a')):
    X[p+'_gk']=np.array([act.get((g,s),(0,0))[0] for g in H.index]); X[p+'_gke']=np.array([exp[g,s] for g in H.index])
# skaters: each player's on-ice shot quality share vs what his team does without him being singled out, plus own shot creation
Fb=collections.defaultdict(list)
F['xf']=F.xf.astype(float)
for r in F[['gid','side','id','t','xf','xa','ix','ish','tpp']].itertuples(index=False): Fb[r.gid].append(r)
P=collections.defaultdict(lambda:np.zeros(6)); LU={}; LUt={}
def pv(q): 
    m=q[0]+300*60; return ((q[1]-q[2])/m*3600,(q[1])/m*3600,q[2]/m*3600,(q[3]+300*60*.00018)/m*3600)
OUT={k:np.zeros(n) for k in('h_pk','a_pk','h_pa','a_pa','h_ix','a_ix','h_miss','a_miss')}
for g,i in gidx.items():
    for side,t,p in(('home',hh[i],'h'),('away',aa[i],'a')):
        now=[r for r in Fb[g] if r.side==side]; T0=LU.get(t)
        for nm_,L_ in(('pk',T0),('pa',{r.id:r.t for r in now})):
            if L_: tt=sum(L_.values()); OUT[f'{p}_{nm_}'][i]=sum(m*pv(P[a])[0] for a,m in L_.items())/tt*5
        if T0:
            OUT[p+'_ix'][i]=sum(m*pv(P[a])[3] for a,m in T0.items())/sum(T0.values())*5
            ids={r.id for r in now}; OUT[p+'_miss'][i]=sum(m*pv(P[a])[3] for a,m in LUt[t].items() if a not in ids)/3600 if t in LUt else 0
    for side,t in(('home',hh[i]),('away',aa[i])):
        now=[r for r in Fb[g] if r.side==side]
        for r in now: q=P[r.id]; q*=.985; q[0]+=r.t; q[1]+=r.xf; q[2]+=r.xa; q[3]+=r.ix; q[4]+=r.tpp
        LU[t]={r.id:r.t for r in now}; o=LUt.get(t,{}); LUt[t]={a:.85*o.get(a,0)+.15*LU[t].get(a,0) for a in set(o)|set(LU[t])}; LUt[t]={a:v for a,v in LUt[t].items() if v>90}
X.update(OUT)
Z=pd.DataFrame(X,index=H.index); Z['s']=ss; Z['date']=H.date; Z['h']=hh; Z['a']=aa; Z['hg']=H.ga; Z['ag']=A.ga; Z['po']=H.index.str[4:6]=='03'
for c in('x','g','x5','xp','te'): Z['r_h_'+c]=H[c]; Z['r_a_'+c]=A[c]
Z['t_all']=H.tt
Z.to_pickle('Z.pkl'); print(Z.shape); print(Z[(Z.gn>=20)].drop(columns=['date','h','a']).describe().T[['mean','std']].round(3).to_string())
