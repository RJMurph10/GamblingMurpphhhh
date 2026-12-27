import pandas as pd,numpy as np,itertools,warnings,sys; warnings.filterwarnings('ignore')
pay=lambda o:np.where(o>0,o/100,100/np.abs(o)); im=lambda o:np.where(o>0,100/(o+100),-o/(100-o)); logit=lambda p:np.log(p/(1-p)); sig=lambda x:1/(1+np.exp(-x))
ALL=pd.read_pickle('/tmp/ml/ALL.pkl')
CFG={'NFL':(20,.75),'CFB':(18,.6),'NBA':(6,.75),'NHL':(6,.75),'MLB':(6,.75),'MLBold':(6,.75),'CBB':(12,.7),'WCBB':(12,.7),'WNBA':(8,.7),'CBASE':(6,.6),'CLAX':(12,.7)}
def feats(G,k,w):
    G=G.copy(); m=(G.hs-G.as_).values; sd=np.nanstd(m); mh,ma=G['mlh_'+w].values,G['mla_'+w].values
    nv=im(mh)/(im(mh)+im(ma)); lg=logit(np.clip(nv,.02,.98))
    st={};mk={};el={};last_meet={}; rows=np.full((len(G),2,14),np.nan); K,carry=CFG[k]
    hfa=np.nanmedian(lg); 
    for i,(s,dt,h,a,mi,l,neu) in enumerate(zip(G.s,G.dt,G.h,G.a,m,lg,G.neu)):
        T=[]
        for t in(h,a):
            z=st.get(t)
            if z is None or z['s']!=s: z=st[t]=dict(s=s,d=None,str=0,lm=np.nan,home=0,rd=0,w=0,n=0,pw=0.,dog=0,fl=0,pm=0.); el[t]=el.get(t,0.)*carry; mk[t]=(mk.get(t,(0.,0))[0]*carry,0)
            T.append(z)
        e=el[h]-el[a]; q=mk[h][0]-mk[a][0]
        for j,(z,o,t) in enumerate(((T[0],T[1],h),(T[1],T[0],a))):
            sg=1 if j==0 else -1
            rest=(dt.normalize()-z['d']).days if z['d'] is not None else np.nan
            rows[i,j]=[rest,z['str'],z['lm'],z['home'],z['rd'],z['n'],z['w']/z['n'] if z['n'] else np.nan,(z['w']-z['pw'])/max(z['n'],1),z['dog'],z['fl'],sg*last_meet.get((s,h,a),last_meet.get((s,a,h),np.nan)*-1 if (s,a,h) in last_meet else np.nan),sg*(e+(0 if neu else hfa)),sg*(q+(0 if neu else hfa)) if min(mk[h][1],mk[a][1])>=3 else np.nan,z['pm']/max(z['n'],1)/sd]
        # updates
        if l==l: 
            r=l-(0 if neu else hfa)-q; a1=.12
            mk[h]=(mk[h][0]+a1*r,mk[h][1]+1); mk[a]=(mk[a][0]-a1*r,mk[a][1]+1)
        r=np.clip(mi/sd*1.3,-2.5,2.5)-e-(0 if neu else hfa); a2={'NFL':.09,'CFB':.1,'CLAX':.12,'CBB':.08,'WCBB':.08,'WNBA':.06}.get(k,.02); el[h]+=a2*r; el[a]-=a2*r
        for z,g1,p,isH in((T[0],mi,nv[i],1),(T[1],-mi,1-nv[i],0)):
            won=g1>0; z['str']=(max(z['str'],0)+1) if won else (min(z['str'],0)-1); z['lm']=g1/sd; z['rd']=0 if isH else z['rd']+1; z['home']=isH; z['d']=dt.normalize(); z['n']+=1; z['w']+=won; z['pw']+=p if p==p else won; z['dog']=int(won and p==p and p<.4); z['fl']=int((not won) and p==p and p>.6); z['pm']+=g1
        last_meet[(s,h,a)]=mi; last_meet.pop((s,a,h),None)
    c='rest str lm lhome road n wp luck dogw favl meet elo mkt pd'.split(); out=[]
    for j in(0,1):
        sg=1 if j==0 else -1; q=pd.DataFrame(rows[:,j],columns=c); o=pd.DataFrame(rows[:,1-j],columns=['o_'+x for x in c]); q=pd.concat([q,o],axis=1)
        q['s']=G.s.values;q['dt']=G.dt.values;q['mo']=G.dt.dt.month.values;q['dow']=G.dt.dt.dayofweek.values;q['home']=(j==0)&~G.neu.values;q['away']=(j==1)&~G.neu.values;q['neu']=G.neu.values;q['conf']=G.conf.values;q['post']=G.post.values;q['m']=sg*m;q['ml']=mh if j==0 else ma;q['oml']=ma if j==0 else mh;q['nv']=nv if j==0 else 1-nv;q['sp']=sg*G.sp.values;q['gi']=np.arange(len(G)); q['me']=(G.h if j==0 else G.a).values;q['opp']=(G.a if j==0 else G.h).values; out.append(q)
    D=pd.concat(out,ignore_index=True); D=D[D.ml.notna()&(D.m!=0)].copy(); D['u']=np.where(D.m>0,pay(D.ml),-1.); D['win']=D.m>0
    D['ed_elo']=sig(D.elo)-D.nv; D['ed_mkt']=sig(D.mkt)-D.nv
    # price cheap against the spread: fair chance at this spread from all games before this season
    D['ed_sp']=np.nan
    for s in sorted(D.s.unique())[1:]:
        p=D[(D.s<s)&D.sp.notna()]; q=(D.s==s)&D.sp.notna()
        if len(p)<800: continue
        b=np.round(p.sp*2)/2; y=p.win.astype(float); x=p.sp.values; # logistic by IRLS
        be=np.zeros(2); X=np.c_[np.ones(len(x)),x]
        for _ in range(15): pr=sig(X@be); W=pr*(1-pr); be+=np.linalg.solve((X*W[:,None]).T@X,X.T@(y.values-pr))
        D.loc[q,'ed_sp']=sig(be[0]+be[1]*D.sp[q])-D.nv[q]
    return D
def conds(D,k):
    b={}; f=k in('NFL','CFB','CLAX')
    b['home']=D.home;b['road']=D.away;b['neutral']=D.neu;b['conference/division']=D.conf;b['non-conference']=~D.conf if D.conf.any() else D.conf;b['playoffs']=D.post;b['regular season']=~D.post if D.post.any() else D.post
    if f: b['rested more by 3+ days']=D.rest-D.o_rest>=3;b['rested less by 3+ days']=D.rest-D.o_rest<=-3
    else:
        b['on a back-to-back']=D.rest==1;b['opponent on a back-to-back']=D.o_rest==1;b['rested vs back-to-back']=(D.rest>=2)&(D.o_rest==1);b['2+ more days rest']=D.rest-D.o_rest>=2;b['2+ fewer days rest']=D.rest-D.o_rest<=-2
        b['3rd+ straight road game']=D.away&(D.road>=2);b['opponent 3rd+ straight road game']=D.home&(D.o_road>=2);b['first home game after road']=D.home&(D.lhome==0)
    for n in(2,3,5): b[f'won {n}+ straight']=D.str>=n;b[f'lost {n}+ straight']=D.str<=-n;b[f'opponent won {n}+ straight']=D.o_str>=n;b[f'opponent lost {n}+ straight']=D.o_str<=-n
    for n,t in((1,'big'),(1.7,'huge')): b[f'off a {t} win']=D.lm>=n;b[f'off a {t} loss']=D.lm<=-n;b[f'opponent off a {t} win']=D.o_lm>=n;b[f'opponent off a {t} loss']=D.o_lm<=-n
    b['off an upset win']=D.dogw==1;b['opponent off an upset win']=D.o_dogw==1;b['off an upset loss']=D.favl==1;b['opponent off an upset loss']=D.o_favl==1
    b['lost to them last time']=D.meet<0;b['beat them last time']=D.meet>0;b['lost big to them last time']=D.meet<=-D.m.std();
    b['winning team vs losing team']=(D.n>=5)&(D.o_n>=5)&(D.wp>.55)&(D.o_wp<.45);b['better record']=(D.n>=5)&(D.o_n>=5)&(D.wp-D.o_wp>.15);b['worse record']=(D.n>=5)&(D.o_n>=5)&(D.wp-D.o_wp<-.15)
    b['beating expectations']=(D.n>=6)&(D.luck>=.1);b['below expectations']=(D.n>=6)&(D.luck<=-.1);b['opponent beating expectations']=(D.o_n>=6)&(D.o_luck>=.1);b['opponent below expectations']=(D.o_n>=6)&(D.o_luck<=-.1)
    b['first 3 games']=(D.n<3)&(D.o_n<3);b['late season']=D.n>=D.groupby('s').n.transform('max')*.7
    for c,t in(('ed_elo','results rating'),('ed_mkt','past prices'),('ed_sp','the spread')):
        for e in((.03,.06,.1) if c!='ed_sp' else (.01,.02,.03)): b[f'{t} {int(e*100)}+ pts better than the price']=D[c]>=e
        for e in((.03,.06,.1) if c!='ed_sp' else (.01,.02,.03)): b[f'{t} {int(e*100)}+ pts worse than the price']=D[c]<=-e
    b['ratings agree 3+']=(D.ed_elo>=.03)&(D.ed_mkt>=.03)
    b={n:np.asarray(v.fillna(False) if hasattr(v,'fillna') else v,bool) for n,v in b.items()}
    return {n:v for n,v in b.items() if v.sum()>=30}
Z={'fav -300 to -150':(-300,-150),'near even -150 to +120':(-150,120),'any -250 to +150':(-250,150),'dog +100 to +180':(100,180),'fav bigger than -300':(-5000,-301),'any price':(-5000,5000)}
def run(D,k,U,W,sel,minb):
    """matrix scan: returns list of rules passing discovery & confirmation"""
if __name__=='__main__':
    rng=np.random.default_rng(1); out=[]
    for k in(sys.argv[1:] or ALL):
        for w in('c','o'):
            G=ALL[k]
            if G['mlh_'+w].notna().sum()<500: continue
            D=feats(G,k,w); C=conds(D,k); n=list(C); ss=sorted(D.s.unique()); sizes=D.groupby('s').size(); 
            cut=np.searchsorted(np.cumsum(sizes[ss].values),.6*len(D)); cut=min(max(cut,1),len(ss)-2) if len(ss)>=3 else 0
            disc=(D.s<=ss[cut]).values; ml=D.ml.values
            zs=[(ml>=a)&(ml<=b) for a,b in Z.values()]
            names=[];M=[]
            for (zi,z),zn in zip(enumerate(zs),Z):
                for i,a in enumerate(n):
                    x=C[a]&z
                    if (x&disc).sum()>=40 and (x&~disc).sum()>=25: names.append((zn,a));M.append(np.packbits(x))
                    for b in n[i+1:]:
                        y=x&C[b]
                        if (y&disc).sum()>=40 and (y&~disc).sum()>=25: names.append((zn,a+' + '+b));M.append(np.packbits(y))
            M=np.array(M); print(f'\n######## {k} {"open" if w=="o" else "close"}: seasons {ss[0]}-{ss[-1]}, picked on <= {ss[cut]}; {len(D)} team-games, {len(M)} rules',flush=True)
            if not len(M): continue
            N_=len(D); B=np.unpackbits(M,axis=1)[:,:N_].astype(np.float32); 
            sea=np.array([D.s.values==s for s in ss]).astype(np.float32); cnt=B@sea.T
            def score(win):
                u=np.where(win,pay(ml),-1.).astype(np.float32); us=B@(sea*u).T; ws=B@(sea*win).T
                i=np.array(ss)<=ss[cut]; nd,nc=cnt[:,i].sum(1),cnt[:,~i].sum(1); ud,uc=us[:,i].sum(1),us[:,~i].sum(1); wd,wc=ws[:,i].sum(1),ws[:,~i].sum(1)
                D_=(ud/nd>=.04)&(wd>nd/2); act=cnt>=5; up=((us>0)&act).sum(1); of=act.sum(1); steady=up>=np.ceil(.7*of)
                sd=np.sqrt(np.maximum((B@(u*u))/cnt.sum(1),1e-6)); z=(ud+uc)/(sd*np.sqrt(cnt.sum(1)))
                C_=D_&(uc/nc>=.03)&(wc>nc/2)
                return dict(D=D_,C=C_,S=C_&steady,z=z,ud=ud,uc=uc,nd=nd,nc=nc,wd=wd,wc=wc,us=us,ws=ws,up=up,of=of)
            r=score(D.win.values); 
            # placebo: outcomes redrawn from the no-vig price, both sides of a game together
            pl=[]
            H=D.gi.values; first=~pd.Series(H).duplicated().values; p=D.nv.values; order=pd.Series(np.arange(N_)).groupby(H).first()
            for _ in range(25):
                dr=rng.random(G.shape[0]); isfirst=first; w1=np.where(isfirst,dr[H]<p,False); base=pd.Series(w1[isfirst],index=H[isfirst]); win=np.where(isfirst,w1,~base.reindex(H).values.astype(bool)); q=score(win); pl.append((q['D'].sum(),q['C'].sum(),q['S'].sum(),(q['z'][q['S']].max() if q['S'].any() else 0)))
            pl=np.array(pl); print(f"  passed on old seasons {r['D'].sum()} (luck {pl[:,0].mean():.0f}); also on new {r['C'].sum()} (luck {pl[:,1].mean():.0f}); and steady {r['S'].sum()} (luck {pl[:,2].mean():.0f}, 95th {np.quantile(pl[:,2],.95):.0f}); best z {r['z'][r['S']].max() if r['S'].any() else 0:.2f} (luck's best 95th {np.quantile(pl[:,3],.95):.2f})")
            ix=np.where(r['S'])[0]; ix=ix[np.argsort(-r['z'][ix])]; kept=[]
            for i in ix:
                if any((B[i]*B[j]).sum()/min(B[i].sum(),B[j].sum())>.6 for j in kept): continue
                kept.append(i)
                if len(kept)>8: break
            for i in kept:
                a,b=names[i]; nn=r['nd'][i]+r['nc'][i]; ww=r['wd'][i]+r['wc'][i]; uu=r['ud'][i]+r['uc'][i]
                print(f"  z{r['z'][i]:.2f} [{a}] {b}: {ww:.0f}-{nn-ww:.0f} {uu:+.1f}u {100*uu/nn:+.1f}% | old {r['wd'][i]:.0f}-{r['nd'][i]-r['wd'][i]:.0f} {r['ud'][i]:+.1f} new {r['wc'][i]:.0f}-{r['nc'][i]-r['wc'][i]:.0f} {r['uc'][i]:+.1f} | up {r['up'][i]}/{r['of'][i]}: "+' '.join(f"{str(s)[-2:]}:{cnt[i,j]:.0f},{r['us'][i,j]:+.1f}" for j,s in enumerate(ss) if cnt[i,j]))
