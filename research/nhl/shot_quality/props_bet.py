from mod import *; import sys; NP,GP=sys.argv[1:3]; src=open('/tmp/nfl/w.py').read(); exec(src[src.index('import json'):src.index('def rep(')]); C=closed('nhl'); C=C.rename(columns={'k':'kk'})
N=pd.read_pickle(NP); G=pd.read_pickle(GP)
def tab(mk):
    X=(G if mk=='Saves' else N); ex=['em','gap','rest','prest','mp','ms','posn','oa_sog','of_sog','v_sog','sh1','sh3','tg','home','n3'] if mk!='Saves' else ['rest','prest','of','ta','backup','home','s1']; w=b[b.mkt==mk].merge(X[['tm','day','k','n_'+mk,'a_'+mk]+ex],on=['tm','day','k'],suffixes=('_b','')); w=w[((w.act-w['a_'+mk]).abs()<.6)&(w.act!=w.line)&w.o.between(-200,180)&w.u.between(-200,180)].copy(); w['proj']=w['n_'+mk]; w['beo'],w['beu']=imp(w.o),imp(w.u); w=w[(w.beo+w.beu)>1]; w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.08; w['mkt']=mk; w['kk']=w.pl.map(nm); w=w.merge(C,on=['gid','kk','mkt'],how='left',suffixes=('','_c')); return w
def cl(l,x):
    y=x[x.cl.notna()&x.cu.notna()&x.co.notna()].copy(); pr=np.where(y.side=='under',y.cu,y.co).astype(float); y=y[(np.abs(pr)>=100)&(np.abs(pr)<=300)]; pr=np.where(y.side=='under',y.cu,y.co).astype(float)
    if len(y)<40: return
    wn=np.where(y.act==y.cl,np.nan,np.where(y.side=='under',y.act<y.cl,y.act>y.cl)); p=np.where(np.isnan(wn),0,np.where(wn==1,pay(pr),-1)); mv=np.where(y.side=='under',y.line-y.cl,y.cl-y.line); print(f'      vs close {l}: n{len(y)} saved line {y.p.mean()*100:+.1f}% closing {p.mean()*100:+.1f}% ({p.sum():+.0f}u) moved our way {(mv>0).mean()*100:.0f}% against {(mv<0).mean()*100:.0f}%')
A={}
for mk in('Shots on goal','Blocked shots','Saves','Points','Assists','Goals'):
    w=tab(mk); print('=====',mk,w.groupby('s').size().to_dict()); S=[s for s in ORD if (w.s==s).sum()>500]; out=[]
    for s in S:   # weights from every other season (projection itself never sees season s or later)
        tr=w[(w.s!=s)&w.s.isin(S)]
        if len(tr)<500: continue
        al,t=weights(tr); te=w[w.s==s]; f=chance(te,al,t); print('  ',s,np.round(t,2),'book',round(ll(te.q,te.y),4),'ours',round(ll(f,te.y),4)); out.append(bets(te,f))
    z=pd.concat(out); A[mk]=z
    for sd in('under','over'):
        for a_,b_ in((.01,.03),(.03,1),(.01,1)): rep(f' {mk} {sd} {a_}-{b_}',z[(z.side==sd)&(z.e>a_)&(z.e<=b_)])
        cl(sd,z[(z.side==sd)&(z.e>.01)])
pd.to_pickle(A,'x/A_'+NP.replace('/','_')); sys.exit()
for mk in('Shots on goal','Blocked shots'):
    q=A[mk]; q=q[(q.side=='under')&(q.e>.01)]; print('--- splits',mk,'unders')
    for l,m in(('line 0.5-1.5',q.line<2),('line 2.5',q.line==2.5),('3.5+',q.line>3),('forward',q.posn==0),('defense',q.posn==1),('home',q.home==1),('road',q.home==0),('plus price',q.u>=100),('-110 to -150',q.u.between(-150,-110)),('-151 to -200',q.u<-150),('back-to-back',q.rest==1),('rested',q.rest>1),('Oct-Nov',pd.to_datetime(q.day).dt.month.isin([10,11])),('Dec',pd.to_datetime(q.day).dt.month==12),('Jan on',pd.to_datetime(q.day).dt.month<=6)): rep('   '+l,q[m])
    t=q.groupby('pl').p.sum().sort_values(ascending=False); print('   players',len(t),'without best 10',round(q[~q.pl.isin(t.index[:10])].p.mean()*100,1),'bets a day',round(len(q)/q.day.nunique(),1))
print('blind unders'); 
for mk in('Shots on goal','Blocked shots'): z=A[mk]; rep('  '+mk,z[z.side=='under']); rep('  '+mk+' over',z[z.side=='over'])
