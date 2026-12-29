exec(open('bet.py').read().split("if __name__")[0]); import collections
B=B.sort_values(['date','gid']); 
# what the market has thought of each team lately: a rating built from past closing prices only
def mkt(step,carry):
    O=collections.defaultdict(float);last={};hf=.2;out=[]
    for h,a,s,pc,po in zip(B.h,B.a,B.s,B.pc_,B.b2h-B.b2a):
        for t in(h,a):
            if last.get(t)!=s: O[t]*=carry; last[t]=s
        m=hf+O[h]-O[a]-.12*po; out.append(m)
        if pc==pc and .05<pc<.95: e=np.log(pc/(1-pc))-m; O[h]+=step*e;O[a]-=step*e;hf+=.002*e
    return np.array(out)
for st in(.08,.15,.25): B[f'mk{st}']=mkt(st,.8)
q=B[B.po_.notna()]; print('market rating vs opener corr',{st:round(np.corrcoef(q[f'mk{st}'],lg(q.po_))[0,1],3) for st in(.08,.15,.25)})
B.to_pickle('B2.pkl')
base=['d_x5a_0.03','d_x5a_0.07','d_f5a_0.04','d_g5_0.02','d_xp_0.02','d_pen_0.02','d_g_0.025','d_g_0.06','d_hd_0.03','d_gke','d_pk','d_ix','b2h','b2a','r3h','r3a','pog']
from sklearn.ensemble import GradientBoostingClassifier
def pred(c,C=.05,since=2011,first=2013,gb=False):
    p=pd.Series(np.nan,B.index); K=B.y.notna()&B[c].notna().all(axis=1)
    for s in range(first,2028):
        tr=B[(B.s<s)&(B.s>=max(since,s-12))&(B.gn>=5)&K]; te=B[(B.s==s)&K]
        m=(GradientBoostingClassifier(n_estimators=120,max_depth=3,learning_rate=.04,subsample=.5,min_samples_leaf=80,random_state=0) if gb else make_pipeline(StandardScaler(),LogisticRegression(C=C))).fit(tr[c],tr.y); p[te.index]=m.predict_proba(te[c])[:,1]
    return p
V={'base':pred(base),'C=.005':pred(base,.005),'no ix/pk':pred([x for x in base if x not in('d_pk','d_ix')]),'no goals':pred([x for x in base if x not in('d_g_0.025','d_g_0.06','d_g5_0.02')]),'trees':pred(base,gb=True)}
V['base+trees']=(V['base']+V['trees'])/2
def blend(cols,w='po_',first=2015):
    out=pd.Series(np.nan,B.index); K=B[w].notna()&B.y.notna()
    for c in cols: K&=c.notna()
    f=lambda i:np.c_[tuple([lg(B[w][i])]+[lg(c[i])-lg(B[w][i]) for c in cols])]
    for s in range(first,2028):
        tr=B.index[K&(B.s<s)&(B.s>=2013)]; te=B.index[K&(B.s==s)]
        if len(te): out[te]=LogisticRegression(C=100).fit(f(tr),B.y[tr]).predict_proba(f(te))[:,1]
    return out
mk=sg(B['mk0.15'])
V2={k:blend([v]) for k,v in V.items()}; V2['base + market memory']=blend([V['base'],mk]); V2['base+trees + market memory']=blend([V['base+trees'],mk]); V2['market memory only']=blend([mk])
print('\nchoose on 2015-2019, check on 2020-2027 (log loss of the blend; opener for reference)')
a=B.po_.notna()&(B.s.between(2015,2019))&V2['base'].notna(); b=B.po_.notna()&(B.s>=2020)&V2['base'].notna(); print('opener',round(ll(B.po_[a],B.y[a]),5),round(ll(B.po_[b],B.y[b]),5))
for k,v in V2.items():
    x=bets(v,'ohm','oam'); e=x[x.e>.04]; r=lambda q:f'{len(q)} bets {q.r.sum():+.0f}u {100*q.r.mean():+.1f}%'
    print(f'{k:30}',round(ll(v[a],B.y[a]),5),round(ll(v[b],B.y[b]),5),'|',r(e[e.s<=2019]),'|',r(e[e.s>=2020]),'| 2024+',r(e[e.s>=2024]))
pd.to_pickle((V,V2),'V.pkl')
