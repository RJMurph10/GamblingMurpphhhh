# bullpen grade scored against the league's bullpens right now (sum of the 30 teams' own decayed lines): needs no history file
import pickle,numpy as np,pandas as pd
from collections import defaultdict
A=[g for g in pickle.load(open('box.pkl','rb')) if g.get('gametype')!='playoff']
def grade(decay=.98,carry=.5,prior=300,hbp=False):
    T={};seen={};R=[]; tot=np.zeros(6)
    for g in A:
        tm=(g['visteam'],g['hometeam']); y=g['s']
        for t in tm:
            if t not in T: T[t]=np.zeros(6)
            if seen.get(t)!=y:
                if t in seen: T[t]=T[t]*carry
                seen[t]=y
        LG=sum(T.values())
        if LG[0]>3000:
            L=LG/LG[0]
            for t in tm:
                v=T[t]; r=(v+prior*L)/(v[0]+prior); R.append((g['id'],t,y,(.89*(r[1]-r[3])+2.1*r[3]+.7*r[2])/(.89*(L[1]-L[3])+2.1*L[3]+.7*L[2])-1,(13*r[3]+3*r[2]-2*r[4])-(13*L[3]+3*L[2]-2*L[4]),r[5]/L[5]-1))
        for p,v in g['P'].items():
            if p in g['st'].values(): continue
            T[tm[v[0]]]=T[tm[v[0]]]+np.array([v[1]+v[2]+v[4],v[2],v[4],v[6],v[5],v[3]],float)
        for t in tm: T[t]=T[t]*decay
    return pd.DataFrame(R,columns='game_id tm s a b c'.split()),T
if __name__=='__main__':
    F=pd.read_pickle('F.pkl'); U=pd.read_pickle('U.pkl'); E=U[(U.mkt=='Earned runs allowed')].merge(F[['game_id','home','tm']].rename(columns={'home':'home_','tm':'rt'}),on=['game_id','home_'])
    def ln(q): c=q[q.pc.notna()]; return f'{(q.p>0).sum()}-{(q.p<0).sum()} {q.p.sum():+.1f}u {100*q.p.mean():+.1f}% ('+' '.join(f'{100*v.p.mean():+.0f}%/{len(v)}' for y,v in q.groupby('s'))+f') close {100*c.pc.mean():+.1f}%'
    for dc,cy,pr in((.98,.5,300),(.99,.5,300),(.97,.5,300),(.98,1,300),(.98,.25,300),(.98,.5,150),(.98,.5,600)):
        G,T=grade(dc,cy,pr); f=G[G.s.between(2012,2025)]; sd=f[['a','b','c']].std(); G['pen2']=(G[['a','b','c']]/sd).mean(axis=1); 
        e=E.merge(G[['game_id','tm','pen2']],left_on=['game_id','rt'],right_on=['game_id','tm'],suffixes=('','_g')); D=e[(e.night==0)&(e.tot<=8.5)]; print(dc,cy,pr,'share',(e.pen2<0).mean().round(2),'| better than average',ln(D[D.pen2<0]),'| worse',ln(D[D.pen2>=0]))
        if (dc,cy,pr)==(.98,.5,300): print('   sd',sd.round(4).to_dict()); G.to_pickle('G2.pkl'); D[D.pen2<0].to_pickle('penbets.pkl'); print('   ER by grade in older years', [ (l,round((lambda z:(z.er-z.aer)[(~z.night)&(z.pen2<0)].mean()-(z.er-z.aer)[(~z.night)&(z.pen2>=0)].mean())(F.merge(G[['game_id','tm','pen2']],on=['game_id','tm']).query('@a<=s<=@b')),3)) for l,a,b in(('11-17',2011,2017),('18-23',2018,2023),('24-26',2024,2026))]); pickle.dump(T,open('penstate.pkl','wb')); e.to_pickle('ER2.pkl')
