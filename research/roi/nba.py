from tune import *; import warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('/home/claude/hp/PRODBETS.pkl'); N=pd.read_pickle('/home/claude/hp/N_prod.pkl')[['gid','aid','rest','home','n','l1','tot','outpos','stp','ret']]; x=x[(x.e>.01)].merge(N,on=['gid','aid'],how='left'); print(len(x), x.duplicated(['gid','aid','mkt']).sum(), x.duplicated(['gid','aid']).sum(), 'rest',x.rest.describe().to_dict())
c=lambda s,b,l:pd.cut(s,b,labels=l).astype(str)
x['edge']=c(x.e,[0,.02,.03,.05,.08,1],['1-2','2-3','3-5','5-8','8+']); x['price']=c(x.u,[-1000,-140,-115,100.5,1000],['-140 or worse','-139..-115','-114..-100','plus']); 
x['ln']=np.where(x.mkt=='Blocks',np.where(x.line<1,'blk 0.5',np.where(x.line<2,'blk 1.5','blk 2.5+')),c(x.line,[0,3.6,5.6,8.6,40],['reb <=3.5','reb 4.5-5.5','reb 6.5-8.5','reb 9.5+']))
x['mins']=c(x.em,[0,20,26,32,50],['<20','20-26','26-32','32+']); x['spread']=c(x.spr.abs(),[-1,4,8,12,40],['0-4','4.5-8','8.5-12','12.5+']); x['fav']=np.where(x.spr>0,'one side','other side'); x['pos']=x.posn.astype(str); x['out']=c(x.outm,[-1,.1,25,60,400],['nobody','<25','25-60','60+']); x['b2b']=np.where(x.rest<=1,'b2b','rested'); x['steady']=c(x.cv,[-1,.12,.2,.35,9],['steady','ok','jumpy','wild']); x['ha']=x.home.astype(str); x['gtot']=c(x.tot,[0,222,230,238,400],['<222','222-230','230-238','238+']); x['mon']=pd.Series(x.mkt); 
x.to_pickle('NBA.pkl'); O=['2023-24','2024-25','2025-26','2026-27']; D=['edge','price','ln','mins','spread','fav','pos','out','b2b','steady','ha','gtot']
go('NBA rebound + block unders 1+ edge (openers)',x,D,O,1,250)
for m in('Rebounds','Blocks'): go('NBA '+m,x[x.mkt==m],D,O,1,200)
