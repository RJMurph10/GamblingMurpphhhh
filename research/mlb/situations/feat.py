# Walk-forward player features from box scores (only games before each date)
import json,pandas as pd,numpy as np
from collections import defaultdict
def outs(x): a,_,b=str(x).partition('.'); return int(a or 0)*3+int(b or 0)
I=lambda s,k:int(float(s.get(k) or 0)) if str(s.get(k) or 0).replace('.','').lstrip('-').isdigit() else 0
G=[]
for y in(2024,2025,2026):
    for l in open(f'h{y}.jsonl'): G.append((y,json.loads(l)))
G.sort(key=lambda z:z[1]['date']); BS=['H','HR','BB','K','R','RBI','TB','1B','AB']; PS=['K','BB','H','ER','HR']
B=defaultdict(lambda:dict(n=0,pa=0.,w=0.,x=np.zeros(len(BS)),xp=0.,l=[],s=None)); P=defaultdict(lambda:dict(n=0,bf=0.,x=np.zeros(len(PS)),xb=0.,o=0.,w=0.,b=0.,pc=0.,l=[],last=None,s=None))
TP=defaultdict(lambda:[np.zeros(len(PS)),0.]); TB=defaultdict(lambda:[np.zeros(len(BS)),0.]); PK=defaultdict(lambda:[np.zeros(len(BS)),0.]); LB=[np.zeros(len(BS)),1e-9]; LP=[np.zeros(len(PS)),1e-9]; bo=[];po=[]
for y,g in G:
    H,A=g['home']['abbr'],g['away']['abbr']; ev=(g.get('ev') or {}).get('bat') or {}; bx=g['box']; dt=pd.Timestamp(g['date']); bat=[];pit=[]
    for i,v in bx.items():
        s=v['s']; tm=v['tm']
        if tm not in(H,A): continue
        if 'IP' in s: pit.append((i,v['n'],tm,v['pos'],outs(s['IP']),np.array([I(s,k) for k in PS],float),I(s,'PC')))
        if 'H-AB' in s:
            e=ev.get(i,{}); h=I(s,'H'); hr=I(s,'HR'); d2=e.get('2B',0); d3=e.get('3B',0); ab=I(s,'AB'); bat.append((i,v['n'],tm,v['pos'],np.array([h,hr,I(s,'BB'),I(s,'K'),I(s,'R'),I(s,'RBI'),h+d2+2*d3+3*hr,h-d2-d3-hr,ab],float),ab+I(s,'BB')))
    sp={}
    for z in pit:
        if z[3]=='SP': sp[z[2]]=z
    lb=LB[0]/max(LB[1],1); lp=LP[0]/max(LP[1],1); ok=LB[1]>20000
    def prate(i):
        p=P[i]; return (p['x']+lp*150)/(p['xb']+150)
    if ok:
        for z in pit:
            if z[3]!='SP': continue
            i,n,tm,_,o,x,pc=z; p=P[i]; op=A if tm==H else H
            if p['n']<3: continue
            q=TB[op]; pk=PK[H]; r=prate(i); tr=(q[0]+lb*400)/(q[1]+400)/lb; pf=(pk[0]+lb*3000)/(pk[1]+3000)/lb
            po.append((g['id'],y,i,n,tm,op,H==tm,p['n'],p['b']/p['w'],p['o']/p['w'],p['pc']/p['w'],p['l'][-1],np.mean(p['l'][-3:]),(dt-p['last']).days,*r,tr[3],tr[2],tr[0],tr[1],pf[0],pf[1],pf[3],o,o+x[2]+x[1],*x))
        for z in bat:
            i,n,tm,pos,x,pa=z; b=B[i]; op=A if tm==H else H
            if b['n']<5: continue
            r=(b['x']+lb*120)/(b['xp']+120); S=sp.get(op); sr=prate(S[0])/lp if S else np.ones(len(PS)); t=TP[op]; pr=(t[0]+lp*600)/(t[1]+600)/lp; pk=PK[H]; pf=(pk[0]+lb*3000)/(pk[1]+3000)/lb; q=TB[tm]; tr=(q[0]+lb*400)/(q[1]+400)/lb
            bo.append((g['id'],y,i,n,tm,op,H==tm,b['n'],b['pa']/b['w'],b['l'][-1],np.mean(b['l'][-5:]),*r,*sr,*pr,pf[0],pf[1],pf[6],tr[4],tr[0],pa,*x))
    # update
    for z in bat:
        i,_,tm,_,x,pa=z; b=B[i]; op=A if tm==H else H
        if pa<=0: continue
        if b['s']!=y: b['s']=y; b['pa']*=.5; b['w']*=.5; b['x']*=.7; b['xp']*=.7
        b['n']+=1; b['pa']=b['pa']*.93+pa; b['w']=b['w']*.93+1; b['x']=b['x']*.995+x; b['xp']=b['xp']*.995+pa; b['l']=(b['l']+[pa])[-10:]
        q=TB[tm]; q[0]=q[0]*.9985+x; q[1]=q[1]*.9985+pa; pk=PK[H]; pk[0]=pk[0]*.9999+x; pk[1]=pk[1]*.9999+pa; LB[0]=LB[0]*.99999+x; LB[1]=LB[1]*.99999+pa
    for z in pit:
        i,_,tm,pos,o,x,pc=z; p=P[i]; bf=o+x[2]+x[1]
        if bf<=0: continue
        if p['s']!=y:
            p['s']=y
            for k in('b','o','w','pc'): p[k]*=.5
            p['x']=p['x']*.6; p['xb']*=.6
        p['x']=p['x']*.985+x; p['xb']=p['xb']*.985+bf
        if pos=='SP': p['n']+=1; p['b']=p['b']*.85+bf; p['o']=p['o']*.85+o; p['w']=p['w']*.85+1; p['pc']=p['pc']*.85+pc; p['l']=(p['l']+[bf])[-5:]; p['last']=dt
        q=TP[tm]; q[0]=q[0]*.9985+x; q[1]=q[1]*.9985+bf; LP[0]=LP[0]*.99999+x; LP[1]=LP[1]*.99999+bf
pc_=['gid','s','pid','pl','tm','op','home','n','ebf','eo','epc','l1','l3','rest']+['r_'+k for k in PS]+['tK','tBB','tH','tHR','pfH','pfHR','pfK','o','bf']+['a_'+k for k in PS]
bc=['gid','s','pid','pl','tm','op','home','n','epa','l1','l5']+['r_'+k for k in BS]+['s_'+k for k in PS]+['p_'+k for k in PS]+['pfH','pfHR','pfTB','trR','trH','pa']+['a_'+k for k in BS]
pd.DataFrame(po,columns=pc_).to_pickle('P.pkl'); pd.DataFrame(bo,columns=bc).to_pickle('B.pkl'); print(len(po),len(bo)); print(pd.DataFrame(po,columns=pc_).groupby('s').size())
