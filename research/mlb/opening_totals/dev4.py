from dev2 import *
from scipy.stats import norm
import statsmodels.api as sm
D=g[g.season.between(2021,2025)&g.mk_a.notna()].copy(); po=lambda s:norm.ppf(s.clip(.12,.88))*4.3
# 1. moneyline at opener with market rating
def mlset(bk,w,F,ths,lab):
    d=D[D[f'{bk}_{w}_mlh'].notna()&(D.M!=0)].copy(); h,a=d[f'{bk}_{w}_mlh'],d[f'{bk}_{w}_mla']; q=imp(h)/(imp(h)+imp(a)); y=(d.M>0).values*1.; d['fm']=po(pd.Series(q,d.index)); X=np.column_stack([np.ones(len(d))]+[np.nan_to_num(np.asarray(f,float)) for f in F(d)]); s=d.season.values; p=np.zeros(len(d)); off=logit(q)
    for t in np.unique(s): tr=s!=t; p[s==t]=expit(off[s==t]+X[s==t]@fitlogit(X[tr],y[tr],off[tr]))
    eh=p*(1+pay(h))-1;ea=(1-p)*(1+pay(a))-1; o=eh>ea; ev=np.where(o,eh,ea); u=np.where(np.where(o,y==1,y==0),np.where(o,pay(h),pay(a)),-1)
    for t in ths: k=ev>t; show(u[k],s[k],f'{lab} EV>{t}')
sq=lambda s:norm.ppf  # placeholder
mlset('dk','o',lambda d:[d.mk_h-d.mk_a-d.fm],(0,.02,.04),'ML open, mkt rating')
mlset('dk','o',lambda d:[d.mk_h-d.mk_a-d.fm,d.rr_h-d.rr_a-d.fm,(d.as_w if 'as_w' in d else d.fm)*0+(d['as_w']-d['hs_w'])*100 if 'as_w' in d else d.fm*0],(0,.02,.04),'ML open, mkt+runs+starters')
mlset('dk','o',lambda d:[d.mk_h-d.mk_a-d.fm,(d.a_pen3-d.h_pen3)/20,d.a_dan-d.h_dan,d.a_rest-d.h_rest,(d.ap_w-d.hp_w)*100],(0,.02,.04),'ML open, + bullpen use, rest')
# 2. following the line move at the close
def cl(bk='dk'):
    d=D[D[f'{bk}_c_tot'].notna()&D.o_ft.notna()].copy(); L=d[f'{bk}_c_tot'];ov=d[f'{bk}_c_ov'];un=d[f'{bk}_c_un']; mv=d.c_ft-d.o_ft; print('--- closing total, follow the move')
    for t in(.25,.5,1,1.5):
        for n,o in(('up→over',1),('down→under',-1)):
            k=(mv*o>=t); r=(d['T']-L)*o; pr=pay(ov if o==1 else un); u=np.where(r>0,pr,np.where(r<0,-1,0)); show(u[k],d.season.values[k],f'move {t}+ {n}')
    d=D[D[f'{bk}_c_mlh'].notna()&D.o_ph.notna()].copy(); m=d.c_ph-d.o_ph; print('--- closing moneyline, follow the move')
    for t in(.02,.04,.06):
        k=m.abs()>=t; o=m>0; u=np.where(np.where(o,d.M>0,d.M<0),np.where(o,pay(d[f'{bk}_c_mlh']),pay(d[f'{bk}_c_mla'])),-1); show(u[k],d.season.values[k],f'move {100*t:.0f}+ pts follow'); u=np.where(np.where(~o,d.M>0,d.M<0),np.where(~o,pay(d[f'{bk}_c_mlh']),pay(d[f'{bk}_c_mla'])),-1); show(u[k],d.season.values[k],f'move {100*t:.0f}+ pts fade')
cl()
# 3. totals at the CLOSE with the new model
d=g[g.season.between(2021,2025)&g.dk_c_tot.notna()&g.dk_c_ov.notna()&g.mk_a.notna()&g.m_v3.notna()].copy(); d['L']=d.dk_c_tot;d['ov']=d.dk_c_ov;d['un']=d.dk_c_un; q=imp(d.ov)/(imp(d.ov)+imp(d.un)); d['q']=q; d['y']=np.where(d['T']>d.L,1.,np.where(d['T']<d.L,0.,np.nan)); d['ft']=d.L+(d.q-.5)*11
for n,F in (('close: mkt,wx,v3',SETS['mkt,wx,v3']),('close: + move',lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft,(d.c_ft-d.o_ft).fillna(0)]),('close: +ump',SETS['mkt,wx,v3,ump'])):
    p=loso(d,F)
    for t in(0,.02,.04): u,s,m,o=grade(d,p,t); show(u,s,f'{n} EV>{t}')
# 4. gradient boosting on everything, for the opener
from sklearn.ensemble import HistGradientBoostingRegressor as H
d=prep('dk',range(2021,2026)); cols=[c for c in d.columns if re.match(r'^[ah](s|o|o2|p)_|^[ah]_(pen|dan|rest|srest)|^(tc|wo|wi|wx|wwo|wwi|dome|pf|mk_a|mk_h|mk_w|rr_a|rr_h|rr_w|m_v3|ft|L|night)$',c)] if (re:=__import__('re')) else []; print(len(cols),'features')
Y=(d['T']-d.ft).values; s=d.season.values; P=np.zeros(len(d))
for t in np.unique(s):
    tr=s!=t; m=np.mean([H(max_iter=150,learning_rate=.03,max_leaf_nodes=8,min_samples_leaf=150,l2_regularization=20,random_state=r).fit(d[cols].astype(float)[tr],Y[tr]).predict(d[cols].astype(float)[~tr]) for r in range(3)],0); P[~tr]=m
d['gb']=P; print('gb corr with result',np.corrcoef(P,Y)[0,1].round(4)); 
for n,F in(('GB only',lambda d:[d.gb]),('mkt,wx,v3 + GB',lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft,d.gb])):
    p=loso(d,F)
    for t in(.02,.04,.06): u,ss,m,o=grade(d,p,t); show(u,ss,f'{n} EV>{t}')
