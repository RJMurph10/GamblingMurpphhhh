import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('x.pkl'); c=x[(x.mkt=='Carries')&(x.position=='QB')&(x.side=='under')&(x.line>=4)&x.pr.between(-200,200)].copy()
q=pd.read_pickle('qb.pkl').rename(columns={'id':'gsis_id'})
cols=['a_car','a_kn','a_sc','a_des','l3_car','n','last','lastsk','leg','leg4','legS','inj4','outS','out4','injNow','legNow','inj','kn','sc','des','car','report_status']
c=c.drop(columns=[k for k in cols if k in c.columns]).merge(q[['game_id','gsis_id']+cols],on=['game_id','gsis_id'],how='left')
print('rows',len(c),'matched',c.car.notna().sum(),'act=pbp',(c.act==c.car).mean())
c['p']=np.where(c.act<c.line,np.where(c.pr<0,100/-c.pr,c.pr/100),np.where(c.act==c.line,0,-1))
def st(z):
    if len(z)<5: return f'{len(z)} bets'
    w=(z.p>0).sum(); l=(z.p<0).sum(); t=z.p.mean()/(z.p.std()/np.sqrt(len(z)))
    return f'{w}-{l} {z.p.sum():+.1f}u {100*z.p.mean():+.1f}% t{t:+.1f} | '+' '.join(f"{s}:{(g.p>0).sum()}-{(g.p<0).sum()} {100*g.p.mean():+.0f}%" for s,g in z.groupby('season'))
R=c[~c.ishome].copy(); H=c[c.ishome]
if __name__=='__main__':
    print('ROAD',st(R)); print('HOME',st(H)); print('ALL ',st(c))
    for n,z in(('road',R),('home',H)): print(n,'line',z.line.mean().round(2),'season avg',z.a_car.mean().round(2),'actual',z.act.mean().round(2),'kneels',z.kn.mean().round(2),'scr',z.sc.mean().round(2),'des',z.des.mean().round(2),'implied',(np.where(z.pr<0,-z.pr/(100-z.pr),100/(100+z.pr))).mean().round(3))
    for tag,z in(('R',R),('H',H),('A',c)):
        print('-----',tag); S={
        'leg injury on report now':z.legNow==True,'any injury on report now':z.injNow==True,'no injury on report':z.injNow==False,'leg injury last 4 wks':z.leg4==True,'any injury last 4 wks':z.inj4==True,'missed a game this season':z.outS==True,'never missed':z.outS==False,'leg injury this season':z.legS==True,
        'line above season avg':z.line>z.a_car,'line below season avg':z.line<=z.a_car,'line 1+ above avg':z.line>=z.a_car+1,'last game 8+':z['last']>=8,'last game under line':z['last']<z.line,'last game over line':z['last']>z.line,'l3 over line':z.l3_car>z.line,
        'mostly designed':z.a_des/(z.a_car-z.a_kn)>=.5,'mostly scrambles':z.a_des/(z.a_car-z.a_kn)<.5,'favored 3+':z.spr>=3,'within 3':z.spr.abs()<3,'dog 3+':z.spr<=-3,'dog 7+':z.spr<=-7,'total 47+':z.total_line>=47,'total <43':z.total_line<43,'dome':z.roof.isin(['dome','closed']),'division':z.div_game==1,'age 30+':z.age>=30,'rookie/2nd':z.age<24.5,'starter OL out':z.ol_out>0,'own RB out':z.rb_out>0,'own WR out':z.wr_out>0,'line 4-5.5':z.line<6,'line 6-8.5':z.line.between(6,8.9),'line 9+':z.line>=9,'plus money':z.pr>=100,'-150 or worse':z.pr<=-150,'line rose 1+ from last? sacks 4+ last':z.lastsk>=4,'short rest':z.rest<=5,'week 1-6':z.week<=6,'week 13+':z.week>=13,'playoffs':z.week>=19}
        for k,m in S.items(): print(f'{k:32}',st(z[m]))
    print(R.groupby('pl').p.agg(['size','sum']).sort_values('size',ascending=False).round(1).head(25).to_string())
    print('injuries now, road',R[R.injNow==True].groupby('inj').p.agg(['size','sum']).round(1).to_string())
