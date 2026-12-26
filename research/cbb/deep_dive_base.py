import gzip,json,sys,os,numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore'); from datetime import datetime,timedelta
os.chdir('/home/claude/cb2/rs'); sys.path.insert(0,'/home/claude/cb2/rs/research/cbb'); import model_v2 as m
def day(d): return (datetime.fromisoformat(d.replace('Z','+00:00'))-timedelta(hours=5)).strftime('%Y-%m-%d')
def data(lg):
    b='cbb' if lg=='m' else 'wcbb'; D={}
    for s in m.SEASONS:
        f=f'/home/claude/cb2/{b}-history/{s}.jsonl.gz'
        if not os.path.exists(f): D[s]=None; continue
        R=[]
        for l in gzip.open(f,'rt'):
            r=json.loads(l)
            if r['h'][1] is None or r['a'][1] is None or r['h'][1]+r['a'][1]<=0: continue
            c=r.get('close')
            if c and str(c[8]).lower() in m.BAD_BOOKS: r.pop('close'); r.pop('open',None)
            r['day']=day(r['date']); R.append(r)
        R.sort(key=lambda r:r['date']); D[s]=R
    j=json.load(open(f'/tmp/{b}-27.json')); R=[]; d1={t for t,v in j['teams'].items() if v[6]}
    for g in j['games']:
        i,d,h,hp,a,ap,neu,conf,st,line,note,loc,ps,op=g
        if hp is None or ap is None or hp+ap<=0: continue
        r=dict(id=i,date=d,type=st,neutral=bool(neu),conf=bool(conf),h=[h,hp],a=[a,ap],day=day(d),ps=ps,note=note)
        if line and line[1] is not None or (line and line[0] is not None): r['close']=list(line)+['DK']
        if op and (op[0] is not None or op[1] is not None): r['open']=op
        R.append(r)
    R.sort(key=lambda r:r['date']); D['2026-27']=R; return D,d1
g0=m.game_poss
m.game_poss=lambda r: r['ps'] if r.get('ps') else g0(r)
def market(rows,S,hl=30):
    n=len(rows); f=lambda k,i:np.array([r[k][i] if r.get(k) and r[k][i] is not None else np.nan for r in rows],float); sp=-f('close',0); tt=f('close',1); out=np.full((n,3),np.nan); i=0
    def fit(ok,y,sg,hc,k):
        H,A=S.H[:k][ok],S.A[:k][ok]; y=y[:k][ok]-hc; w=.5**((S.dayn[k-1]-S.dayn[:k][ok])/hl); nn=np.bincount(H,w,S.T)+np.bincount(A,w,S.T); r=np.zeros(S.T)
        for _ in range(30): r=(np.bincount(H,w*(y-sg*r[A]),S.T)+np.bincount(A,w*(sg*y+(-sg if False else 0)*0-(sg*r[H] if sg==1 else -r[H]) if False else (w*0+ (y-r[H]) if sg==1 else (-y+r[H]))),S.T))/(nn+2) if False else (np.bincount(H,w*(y-r[A]) if sg==1 else w*(y+r[A]),S.T)+np.bincount(A,w*(y-r[H]) if sg==1 else w*(-y+r[H]),S.T))/(nn+2)
        return r
    while i<n:
        j=i
        while j<n and S.days[j]==S.days[i]: j+=1
        k=i; ok=~np.isnan(sp[:k]); okt=~np.isnan(tt[:k]); r=np.zeros(S.T); t=np.zeros(S.T); mu=np.nanmean(tt[:k]) if okt.any() else 145.
        if ok.sum()>50: r=fit(ok,sp,-1,np.where(S.NEU[:k][ok],0,2.8),k)
        if okt.sum()>50: t=fit(okt,tt,1,mu,k)
        have=np.bincount(S.H[:k],minlength=S.T)+np.bincount(S.A[:k],minlength=S.T)
        for g in range(i,j): out[g]=(r[S.H[g]]-r[S.A[g]]+(0 if S.NEU[g] else 2.8),mu+t[S.H[g]]+t[S.A[g]],min(have[S.H[g]],have[S.A[g]]))
        i=j
    return out
def run(lg):
    D,d1=data(lg); m.DATA=D; S0=m.Season
    class SS(S0):
        def __init__(s,rows): super().__init__(rows,d1 if rows is D['2026-27'] else None)
    m.Season=SS; out=m.run_all(dict(m.BASE,shrink=.75,half_life=30),m.SEASONS+['2026-27']); R=[]
    for s,p in out.items():
        rows=D[s]; mk=market(rows,SS(rows))
        for (r,mm,tt,k,nd),q in zip(p,mk):
            o,c=r.get('open') or [None,None],r.get('close') or [None]*9
            R.append((lg,s,str(r['id']),r['date'],r['day'],r['type'],r['neutral'],r['conf'],r['h'][0],r['a'][0],r['h'][1],r['a'][1],nd,mm,tt,*q,o[0],o[1],c[0],c[1],c[4] if len(c)>4 else None,c[5] if len(c)>5 else None,c[6] if len(c)>6 else None,c[7] if len(c)>7 else None,c[8]))
    m.Season=S0; X=pd.DataFrame(R,columns='lg s id date day type neu conf h a hs as_ nd em et mm mt ng os ot cs ct cph cpa cpo cpu book'.split())
    for c in('os','ot','cs','ct'): X[c]=pd.to_numeric(X[c],errors='coerce')
    w=np.where(X.ng<=8,.7,.5); X['bm']=w*X.mm+(1-w)*X.em; X['bt']=w*X.mt+(1-w)*X.et; ok=X.ng>=3; X.loc[~ok,['bm','bt']]=np.nan; X['mar']=X.hs-X.as_; X['tt']=X.hs+X.as_; return X
if __name__=='__main__':
    X=pd.concat([run('m'),run('w')]); X.to_pickle('/home/claude/cb2/X.pkl')
    def rec(x,e,line,res): 
        s=np.sign(e); v=res*s; w,l=(v>0).sum(),(v<0).sum(); return f'{w}-{l} {100*w/max(w+l,1):.1f}% {w/1.1-l:+.0f}u'
    for lg in'mw':
        for s,q in X[(X.lg==lg)&~X.nd].groupby('s'):
            t=q[q.ot.notna()&q.bt.notna()]; e=t.bt-t.ot; th=6 if lg=='m' else 4; k=(e.abs()>=th); kh=k&~t.neu
            sp=q[q.os.notna()&q.bm.notna()&~q.neu]; es=sp.bm+sp.os; ks=es.abs()>=6
            if len(t): print(lg,s,'games',len(q),'openers',len(t),'| ★ total',rec(t[k],e[k],0,(t.tt-t.ot)[k]),'home only',rec(t[kh],e[kh],0,(t.tt-t.ot)[kh]),'at close',rec(t[k],e[k],0,(t.tt-t.ct)[k]),'| spread home 6+',rec(sp[ks],es[ks],0,(sp.mar+sp.os)[ks]),'close',rec(sp[ks],es[ks],0,(sp.mar+sp.cs)[ks]),'| open=close tot',round((t.ot==t.ct).mean(),2),'sp',round((t.os==t.cs).mean(),2))
