Q_=open("rest.py").read(); exec(Q_[:Q_.index("for s0 in")]); exec(Q_[Q_.index("def test"):Q_.index("test('now'")])
print('avg home margin',x.groupby('s').m.mean().round(1).to_dict(),'site',x.groupby('s').am.mean().round(1).to_dict(),'line',(-x.cs).groupby(x.s).mean().round(1).to_dict())
for h in(0,1,1.5,2): 
    for g in(1,1.15,1.25): test(f'home -{h} stretch {g}',g*x.am-h)
for c in('os','cs'):
    r=x.m+x[c]; k=(r!=0)&x[c].notna(); w=(r<0)[k]; print('blind road',c,len(w),round(w.mean()*100,1),{a:round((b.mean()*210/110-1)*100) for a,b in w.groupby(x.s[k])})
m=x.am*1.15-1.5
for c in('os',):
    for e in(2.5,3,3.5,4):
        z=m+x[c]; r=x.m+x[c]; j=(z.abs()>=e)&(r!=0)&x[c].notna(); w=(np.sign(z)==np.sign(r))[j]; print(e,'road side',round(w[z[j]<0].mean()*100,1),(z[j]<0).sum(),'home side',round(w[z[j]>0].mean()*100,1),(z[j]>0).sum())
