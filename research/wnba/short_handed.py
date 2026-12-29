import pandas as pd,numpy as np,collections
P=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet').assign(s=y) for y in range(2018,2027)]); P['minutes']=pd.to_numeric(P.minutes,errors='coerce').fillna(0); print([c for c in P.columns if 'team' in c][:12], P.season_type.unique() if 'season_type' in P else '')
L=pd.read_pickle('/home/claude/wn/L18.pkl'); L=L.dropna(subset=['hs']); L['gid']=L.gid.astype(str)
P['gid']=P.game_id.astype(str); ab='team_abbreviation'; P=P.sort_values(['game_date','game_id'])
miss={}; 
for (s,t),g in P.groupby(['s',ab]):
    gs=list(dict.fromkeys(g.gid)); M={k:dict(zip(v.athlete_id,v.minutes)) for k,v in g.groupby('gid')}
    for i,k in enumerate(gs):
        if i<5: continue
        last=gs[max(0,i-10):i]; tot=collections.defaultdict(float); n=collections.Counter()
        for x in last:
            for a,m in M[x].items():
                if m>0: tot[a]+=m; n[a]+=1
        reg={a:tot[a]/n[a] for a in tot if n[a]>=3 and tot[a]/n[a]>=15}
        now=M[k]; out=[a for a in reg if now.get(a,0)==0]
        known=[a for a in out if M[gs[i-1]].get(a,0)==0]
        miss[k,t]=(sum(reg[a] for a in known),sum(reg[a] for a in out))
r=[]
for x in L.itertuples():
    h,a=miss.get((x.gid,x.h)),miss.get((x.gid,x.a))
    if not h or not a: continue
    r.append((x.s,x.gid,h[0]-a[0],h[1]-a[1],x.hs-x.as_,x.os,x.cs,x.hs+x.as_,x.ot,x.ct,h[0]+a[0]))
R=pd.DataFrame(r,columns='s gid dk do mar os cs tt ot ct both'.split()); print(len(R),'games matched of',len(L))
g=lambda d:1/1.1 if d>0 else -1. if d<0 else 0.
def show(l,u,s): 
    u=pd.Series(u,dtype=float); s=np.array(s); se=u.std()/max(1,len(u))**.5; print(f'{l:52} {(u>0).sum()}-{(u<0).sum()} {u.sum():+.1f}u {100*u.mean():+.1f}% t{u.mean()/se:+.1f}',{str(k)[2:]:round(u[s==k].sum(),1) for k in sorted(set(s))})
for c,nm in(('dk','known out (missed last game)'),('do','everyone out today')):
    for th in(20,35,50):
        for ln in('cs','os'):
            q=R[(R[c].abs()>=th)&R[ln].notna()]; sg=np.where(q[c]>0,-1,1) # home shorter-handed -> bet away
            show(f'{nm} {th}+ against, {"close" if ln=="cs" else "open"}',[g((m+l)*z) for m,l,z in zip(q.mar,q[ln],sg)],q.s)
for th in(35,60): 
    q=R[(R.both>=th)&R.ct.notna()]; show(f'under, both teams missing {th}+ close',[g(c-t) for t,c in zip(q.tt,q.ct)],q.s)
