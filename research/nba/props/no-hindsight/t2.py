from grade import *; T=pd.read_pickle('T1.pkl'); K=T['K']; C=T['C']; LS=pd.read_pickle('LS.pkl'); N=pd.read_pickle('N_known.pkl'); LN=pd.read_pickle('LN.pkl')
print('STEALS / BLOCKS / TURNOVERS, opening lines, no hindsight'); 
for mk in('Steals','Blocks','Turnovers','Stl+Blk'):
    try: x=walk(LS,N,[mk],('2023-24','2024-25','2025-26','2026-27'))
    except Exception as e: print(mk,e); continue
    for sd in('under','over'):
        for e in(.01,.03,.05): rep(f'  {mk} {sd} {e}',x[(x.side==sd)&(x.e>e)])
print('\nREBOUNDS / ASSISTS extra earlier season (2023-24 graded on 2022-23)')
x=walk(LS,N,['Rebounds','Assists'],('2023-24',)); [rep(f'  {m} {s} 1%+',g) for (m,s),g in x[x.e>.01].groupby(['mkt','side'])]
print('\nSAME PICKS, opener vs last line before tip (this season)')
o=one(C); cl=LN[(LN.s=='2026-27')&(LN.when=='close')][['gid','aid','mkt','line','o','u']].rename(columns={'line':'l2','o':'o2','u':'u2'}); m=o.merge(cl,on=['gid','aid','mkt']); un=m.side=='under'
w2=np.where(un,m.act<m.l2,m.act>m.l2); push=m.act==m.l2; pr=np.where(un,m.u2,m.o2); p2=np.where(push,0,np.where(w2,pay(pr),-1)); ok=(pr>-250)&(pr<250); mv=np.where(un,m.line-m.l2,m.l2-m.line)
print('n',ok.sum(),'opener ROI',round(m.p[ok].mean()*100,1),'units',round(m.p[ok].sum(),1),'| same side at last line',round(p2[ok].mean()*100,1),'units',round(p2[ok].sum(),1)); print('line moved our way',round((mv>0).mean()*100),'% against',round((mv<0).mean()*100),'% same',round((mv==0).mean()*100),'%'); be1=m.be; be2=imp(pr); print('at the same line, price got worse',round(((be2>be1)&(mv==0)).sum()/(mv==0).sum()*100),'%')
print('\nBEST PRICE, 2023-24 openers, same line across books'); L=LN[(LN.s=='2023-24')&(LN.when=='open')&LN.book.isin(['40','41','45','47','58'])]; c=x[(x.e>.01)].drop_duplicates(['gid','aid','mkt']).merge(L[['gid','aid','mkt','book','line','o','u']].rename(columns={'o':'o3','u':'u3'}),on=['gid','aid','mkt','line']); c['pr3']=np.where(c.side=='under',c.u3,c.o3); c=c[c.pr3.between(-250,250)]; g=c.groupby(['gid','aid','mkt']); b=g.agg(p=('p','first'),win=('win','first'),best=('pr3','max'),avg=('pr3',lambda z:np.mean(np.where(z.to_numpy(float)<0,100/-z.to_numpy(float),z.to_numpy(float)/100))),n=('book','nunique')); b=b[b.n>=3]; print('n',len(b),'average price ROI',round(np.where(b.win==1,b.avg,-1).mean()*100,1),'best price ROI',round(np.where(b.win==1,pay(b.best.to_numpy(float)),-1).mean()*100,1))
