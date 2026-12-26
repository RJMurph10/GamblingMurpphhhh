from tune import *; import warnings; warnings.filterwarnings('ignore'); c=lambda s,b,l:pd.cut(s,b,labels=l).astype(str)
z=pd.read_pickle('/home/claude/nh/Z.pkl'); u=z[z.side=='under']; O=['2023-24','2024-25','2025-26','2026-27']
def nh(x):
    x=x.copy(); x['edge']=c(x.e,[0,.03,.05,.08,1],['1-3','3-5','5-8','8+']); x['price']=c(x.u,[-1000,-140,-115,100.5,1000],['-140 or worse','-139..-115','-114..-100','plus']); x['ln']=x.line.astype(str); x['toi']=c(x.em,[0,15,18,21,40],['<15','15-18','18-21','21+']); x['fav']=np.where(x.spr<0,'neg spread','pos spread'); x['gt']=x.tot.astype(str); x['ha']=(x.home==x.tm).astype(str); x['win']=c(x.wp,[0,.42,.5,.58,1],['big dog','dog','fav','big fav']); x['steady']=c(x.cv,[-1,.1,.15,9],['steady','ok','jumpy']); return x
D=['edge','price','ln','toi','gt','ha','win','steady']
s=u[(u.mkt=='Shots on goal')&(u.e>.03)&u.s.isin(O)]; b=u[(u.mkt=='Blocked shots')&(u.e>.01)&(u.s!='2024-25')&u.s.isin(O)]; print('dups',s.duplicated(['gid','k']).sum(),b.duplicated(['gid','k']).sum())
import tune
def cheap(n): return n
_go=go
src=open('tune.py').read().replace('len(tr)<300','len(tr)<200'); exec(src)
go('NHL shots unders 3+',nh(s),D,O,1,60); go('NHL blocked shots unders 1+',nh(b),D,['2023-24','2025-26','2026-27'],1,120)
w=pd.read_pickle('/home/claude/hp/WN_known.pkl'); w['s']=w.s.astype(str)
def wn(x):
    x=x.copy(); x['edge']=c(x.e,[0,.03,.05,.08,1],['1-3','3-5','5-8','8+']); x['price']=c(x.u,[-1000,-125,-110.5,1000],['-125 or worse','-124..-111','-110 or better']); x['ln']=c(x.line,[0,3.6,5.6,8.6,60],['<=3.5','4.5-5.5','6.5-8.5','9.5+']); x['mins']=c(x.em,[0,26,30,50],['<26','26-30','30+']); x['spread']=c(x.spr.abs(),[-1,4,8,40],['0-4','4.5-8','8.5+']); x['out']=c(x.outm,[-1,.1,30,400],['nobody','<30','30+']); x['steady']=c(x.cv,[-1,.12,.2,9],['steady','ok','jumpy']); return x
D=['edge','price','ln','mins','spread','out','steady','mkt']; W=['2024','2025','2026']; q=w[(w.side=='under')&(w.e>.01)]
for m in(['Rebounds'],['Reb+Ast'],['Rebounds','Reb+Ast'],['Pts+Reb+Ast','Pts+Reb','Pts+Ast','Points','Assists','3-pointers']): go('WNBA '+'/'.join(m),wn(q[q.mkt.isin(m)]),D,W,1,60)
