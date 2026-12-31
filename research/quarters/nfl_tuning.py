from m7 import *
print('\n######## TUNE')
R['pr']=np.where(R.s_mixd=='o',R.o,R.u).astype(float);R['adv']=np.where(R.s_mixd=='o',R.p-R.b,R.b-R.p);R['cl']=np.where(R.s_mixd=='o',R.mix,1-R.mix);R['ld']=R.line
def show(nm,f,pre=True):
    o=[]
    for w in('op','cur'):
        for y in(2025,2026):
            z=R[(R.when==w)&(R.y4==y)]
            x=one(z[f(z)]);r=one(z);d=r[~f(r)]
            o.append(f"{w}{y%100} {(x.r_mixd>0).sum()}-{(x.r_mixd<0).sum()} {x.r_mixd.mean():+.1%} | dropped {len(d)} {d.r_mixd.mean():+.0%}" if len(x) else '-')
    print(f'{nm:26}','  '.join(o))
F={'as is':lambda z:z.line>-9,'price +120 or shorter':lambda z:z.pr<=120,'price -130..+120':lambda z:(z.pr<=120)&(z.pr>=-130),'our own side 50%+':lambda z:z.cl>.5,'passing':lambda z:z.s=='py','receiving':lambda z:z.s=='cy','rushing':lambda z:z.s=='ry','unders':lambda z:z.s_mixd=='u','overs':lambda z:z.s_mixd=='o','1Q':lambda z:z.per=='1','1H':lambda z:z.per=='h1','no 2Q':lambda z:z.per!='2','1Q+1H':lambda z:z.per.isin(['1','h1']),'gap to book <12 pts':lambda z:z.adv<.12,'line 5+':lambda z:z.line>=5,'line <5':lambda z:z.line<5,'passing under':lambda z:(z.s=='py')&(z.s_mixd=='u'),'receiving under':lambda z:(z.s=='cy')&(z.s_mixd=='u'),'rush under':lambda z:(z.s=='ry')&(z.s_mixd=='u'),'passing+receiving':lambda z:z.s.isin(['py','cy','pr'])}
for k,f in F.items(): show(k,f)
for wt in(.35,.5,.65):
    q=R.copy();l=1/(1+np.exp(-(wt*lg(q.p)+(1-wt)*lg(q.b))));eo,eu=l*dec(q.o)-1,(1-l)*dec(q.u)-1;q['e_mixd']=np.maximum(eo,eu);q['r_mixd']=np.where(eo>eu,np.where(q.y,dec(q.o)-1,-1),np.where(~q.y,dec(q.u)-1,-1))
    print('weight on ours',wt,{(w,y):f"{len(x)} {x.r_mixd.mean():+.1%}" for w in('op','cur') for y in(2025,2026) for x in[one(q[(q.when==w)&(q.y4==y)],.02)]})
# week-by-week and by player concentration
x=one(R[R.when=='op']);t=x.groupby('id').r_mixd.sum().sort_values();print('players',len(t),'without best five',round((t.sum()-t.tail(5).sum())/(len(x)-x.id.isin(t.tail(5).index).sum()),3))
