from lib import *
g=pd.read_pickle('/home/claude/mb/G2.pkl'); rng=np.random.default_rng(7)
g['mk0']=g.mk_a+g.mk_h;g['wxm']=2*g.mk_w; g['dan']=g.a_dan+g.h_dan; g['pen']=(g.a_pen3+g.h_pen3-50)/20
def prep(bk,yrs):
    d=g[g.season.isin(yrs)&g[f'{bk}_o_tot'].notna()&g[f'{bk}_o_ov'].notna()&g.mk_a.notna()&g.m_v3.notna()&(g.outs>=27)].copy(); d['L']=d[f'{bk}_o_tot'];d['ov']=d[f'{bk}_o_ov'];d['un']=d[f'{bk}_o_un']; q=imp(d.ov)/(imp(d.ov)+imp(d.un)); d['q']=q; d['y']=np.where(d['T']>d.L,1.,np.where(d['T']<d.L,0.,np.nan)); d['ft']=d.L+(d.q-.5)*11; return d
SETS={'mkt rating':lambda d:[d.mk0+d.wxm-d.ft],'mkt no weather':lambda d:[d.mk0-d.ft],'mkt, weather':lambda d:[d.mk0-d.ft,d.wxm],'v2 plan model':lambda d:[d.m_v2-d.ft],'mkt,wx,v3':lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft],'mkt,wx,v3,ump':lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft,d.ump],'mkt,v3 (no wx term)':lambda d:[d.mk0-d.ft,d.m_v3-d.ft],'mkt,wx,v3,dan,pen':lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft,d.dan,d.pen]}
def loso(d,F):
    X=np.column_stack([np.ones(len(d))]+[f.values for f in F(d)]); p=np.full(len(d),np.nan); s=d.season.values; y=d.y.values; off=logit(d.q.values)
    for t in np.unique(s):
        tr=(s!=t)&~np.isnan(y); b=fitlogit(X[tr],y[tr],off[tr]); p[s==t]=expit(off[s==t]+X[s==t]@b)
    return p
def grade(d,p,th,side=None):
    eo=p*(1+pay(d.ov))-1; eu=(1-p)*(1+pay(d.un))-1; o=eo>eu; ev=np.where(o,eo,eu); w=np.where(o,d.y==1,d.y==0); pr=np.where(o,pay(d.ov),pay(d.un)); u=np.where(d.y.isna(),0,np.where(w,pr,-1)); m=ev>th
    if side: m&=(o if side=='over' else ~o)
    return u[m],d.season.values[m],m,o
if __name__=='__main__':
    for bk in('dk','fd'):
        d=prep(bk,range(2021,2026)); print('\n###',bk,len(d),'blind over/under'); show(np.where(d.y.isna(),0,np.where(d.y==1,pay(d.ov),-1)),d.season,'blind over'); show(np.where(d.y.isna(),0,np.where(d.y==0,pay(d.un),-1)),d.season,'blind under')
        for n,F in SETS.items():
            p=loso(d,F); 
            for th in(0,.02,.04,.06): 
                u,s,m,o=grade(d,p,th); cl=(d.c_ft-d.o_ft)*np.where(o,1,-1); show(u,s,f'{n} EV>{th}',f'over {100*o[m].mean():.0f}% clv {cl[m].mean():+.2f}')
