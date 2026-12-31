import sys;sys.path.insert(0,'/home/claude/nbaprops/scripts/bracket')
import numpy as np,bracket as K,math
from scipy.special import log_ndtr
from scipy.optimize import minimize
P=K.load_past();V=np.array(K.VALUE)[:,None]
def oos(lg,ys):
    """expected margins for each year from earlier years only"""
    o={}
    for y in ys:
        t=P.get(f'{lg}{y}')
        if t:
            w,_=K.margin_model(P,lg,y);A=np.array([K.parts(x,lg) for x in t['teams']]);o[y]=np.array([((A[a]-A[b])@w[:-1]+h*w[-1],m) for a,b,m,h in t['games']])
    return o
for lg in'mw':
    ys=[y for y in range(2010,2027) if f'{lg}{y}' in P];O=oos(lg,range(2006,2027))
    def fitsd(z): off=z[:,0]*np.sign(z[:,1]);return math.exp(-minimize(lambda k:-log_ndtr(off*math.exp(k[0])).sum(),[-2.3],method='Nelder-Mead').x[0])
    S={'now':{y:K.margin_model(P,lg,y)[1] for y in ys},'resid':{y:np.std(np.concatenate([O[q] for q in O if q<y])@[-1,1]) for y in ys},'oos fit':{y:fitsd(np.concatenate([O[q] for q in O if q<y])) for y in ys},'oos fit last 8':{y:fitsd(np.concatenate([O[q] for q in sorted(O) if q<y][-8:])) for y in ys}}
    for n,s in S.items():
        for L,C in((0,0),(.75,.25),(.75,.4)):
            K.LINE,K.CARRY=L,C;A=[];B=[];pts=[]
            for y in ys:
                t=P[f'{lg}{y}'];M=K.tournament_chances(t['teams'],(K.margin_model(P,lg,y)[0],s[y]),lg,y,t.get('lines') if L else None);e=[-np.log(M[int(i<48)][a,b] if m>0 else 1-M[int(i<48)][a,b]) for i,(a,b,m,h) in enumerate(t['games'])];A+=e
                if t.get('lines'): B+=e
                pts.append(int(K.points([K.best_bracket(V*K.reach(M))],[t['results']])[0,0]))
            print(lg,f'{n:15}',L,C,'all',round(np.mean(A),4),'line yrs',round(np.mean(B),4),'safe pts',round(np.mean(pts)),'sd now',round(s[2026],1))
