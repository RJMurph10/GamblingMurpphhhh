import sys,math,pickle,numpy as np;sys.path.insert(0,'/tmp/bk');import br;from ev2 import *
from scipy.stats import norm
F=pickle.load(open('F2.pkl','rb'));SE=lambda y:f'{y-1}-{str(y)[2:]}'
for lg,bk,ys in(('m','cbb',range(2021,2027)),('w','wcbb',range(2022,2027))):
    c=['cur','prev','seed','home'] if lg=='m' else ['cur','win','prev','seed','home'];X,Y,M=D[lg];j=[FE.index(q) for q in c];O=[]
    for y in ys:
        t=T[f'{lg}{y}'];
        a=Y<y;P,b=marg(X[a][:,j],M[a]);
        # margin scale model
        s=np.r_[X[a][:,j],-X[a][:,j]];
        G=br.load(bk,SE(y));L={}
        for g in G:
            c_=g.get('close') or [None];h,aw,sp=g['h'][0],g['a'][0],c_[0]
            if g['date'][5:7] not in('03','04'): continue
            if sp is not None: L[frozenset((str(h),str(aw)))]=(str(h),sp)
        k=0
        for (aa,bb,m,h),x in zip(t['games'],X[Y==y]):
            i,q=t['teams'][aa][0],t['teams'][bb][0];z=L.get(frozenset((i,q)));rd=0 if k<32 else 1 if k<48 else 2;k+=1
            sp=np.nan if z is None else (-z[1] if z[0]==i else z[1]);O.append((y,rd,i,q,float(x[j]@b),sp,m))
    O=np.array([(o[0],o[1],o[4],o[5],o[6]) for o in O]),[(o[2],o[3]) for o in O];A,N=O
    ok=~np.isnan(A[:,3]);print(lg,'games with a spread',ok.sum(),'of',len(A),'corr',np.corrcoef(A[ok,2],A[ok,3])[0,1].round(3))
    w=A[:,4]>0;sc=10.5 if lg=='m' else 11.
    LL=lambda p,k:-np.mean(np.log(np.where(w[k],p[k],1-p[k]).clip(.003)))
    for nm,k in(('round 1',ok&(A[:,1]==0)),('round 2',ok&(A[:,1]==1)),('later',ok&(A[:,1]==2)),('all',ok)):
        r={wt:min(LL(norm.cdf(((1-wt)*A[:,2]*f+wt*A[:,3])/s),k) for s in(9,10,11,12) for f in(1,)) for wt in(0,.25,.5,.75,1)};print('  ',nm,k.sum(),{a:round(float(v),4) for a,v in r.items()})
    # does the first-round line's disagreement with us carry to later rounds?
    adj={}
    for (y,rd,p,sp,m),(i,q) in zip(A,N):
        if rd==0 and sp==sp: d=sp-p;adj[(y,i)]=d;adj[(y,q)]=-d
    Z=[];
    for (y,rd,p,sp,m),(i,q) in zip(A,N):
        if rd>=1 and (y,i) in adj and (y,q) in adj: Z.append((p,adj[(y,i)]-adj[(y,q)],m,sp))
    Z=np.array(Z);W=Z[:,2]>0
    print('   later rounds n',len(Z),{f:round(min(-np.mean(np.log(np.where(W,norm.cdf((Z[:,0]+f*Z[:,1])/s),1-norm.cdf((Z[:,0]+f*Z[:,1])/s)))) for s in(9,10,11,12)),4) for f in(0,.15,.25,.35,.5,.75)},'corr of carry with margin left over',np.corrcoef(Z[:,1],Z[:,2]-Z[:,0])[0,1].round(3))
