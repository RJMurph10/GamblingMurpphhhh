"""Retrosheet 2010-2026 -> per game, per team: starter line, bullpen line, batting line, using only things a box score has."""
import glob,re,pickle,multiprocessing as mp,collections
import sys; sys.path.insert(0,'/home/claude/mb'); from parse import outcome
R='/home/claude/mb/retrosheet/seasons'
def outs_of(ev):
    ev=ev.replace('!','').replace('#','').replace('?',''); b,_,adv=ev.partition('.'); main=b.split('/')[0]; mods=b.split('/')[1:]; n=0
    if main[0]=='K': n+=0 if ('B-' in adv and 'BX' not in adv) else 1; r=main[1:]; n+=r.count('CS')+('PO' in r and 'POCS' not in r) if 'E' not in r else 0
    elif main.startswith(('CS','POCS')): n+=sum('E' not in x for x in main.split(';') if x.startswith(('CS','POCS')))
    elif main.startswith('PO'): n+='E' not in main
    elif main[0] in '123456789':
        k=main.count('('); n+=max(1,k+(0 if main.endswith(')') else 1)) if k else 1
        if 'E' in main: n=max(0,n-1)
        if any(m.startswith(('GTP','LTP','TP')) for m in mods): n=3
    elif main.startswith('W') or main.startswith('I'): n+=main.count('CS') if 'E' not in main else 0
    for a in adv.split(';'):
        if 'X' in a and not re.search(r'\(\d*E\d',a): n+=1
    if main[0]=='K' and 'BX' in adv: n-=0 if n<1 else 1 if n>1 else 0
    return n
def one(season):
    out=[]
    for f in sorted(glob.glob(f'{R}/{season}/{season}???.EV[AN]')):
        g=None
        def close():
            if g: out.append(g)
        for line in open(f,encoding='latin-1'):
            p=line.rstrip('\n').split(','); t=p[0]
            if t=='id': close(); g=dict(id=p[1],s=season,P=collections.OrderedDict(),B=[[0]*6,[0]*6],st={}); pit={}
            elif t=='info': 
                if p[1] in('visteam','hometeam','date','daynight','starttime','number','gametype','temp','winddir','windspeed'): g[p[1]]=p[2]
            elif t in('start','sub') and p[-1]=='1':
                pit[int(p[3])]=p[1]; g['P'].setdefault(p[1],[int(p[3]),0,0,0,0,0,0,0,0]); (t=='start') and g['st'].__setitem__(int(p[3]),p[1])
            elif t=='play':
                top=p[2]=='0'; q=pit.get(1 if top else 0); v=g['P'][q]; v[1]+=outs_of(p[6]); s=re.sub(r'[+*.>123]','',p[5]); v[7]+=sum(s.count(c) for c in 'BCFHIKLMOPQRSTUVXY') if not p[6].startswith('NP') and outcome(p[6]) else 0
                o=outcome(p[6]); 
                if o:
                    b=g['B'][0 if top else 1]; b[0]+=1; v[8]+=1; h=o in('1B','2B','3B','HR'); w=o in('BB','IBB'); 
                    v[2]+=h; v[4]+=w; v[5]+=o=='K'; v[6]+=o=='HR'; b[1]+=h; b[2]+=w; b[3]+=o=='K'; b[4]+=o=='HR'
            elif t=='data' and p[1]=='er' and p[2] in g['P']: g['P'][p[2]][3]+=int(p[3])
        close()
    return out
if __name__=='__main__':
    with mp.Pool(2) as pool: A=sum(pool.map(one,range(2010,2027)),[])
    A=[g for g in A if g['P']]; A.sort(key=lambda g:(g['date'],g.get('number','0'))); pickle.dump(A,open('box.pkl','wb')); print(len(A)); 
    import numpy as np
    S=[g['P'][q] for g in A for q in g['st'].values()]; S=np.array(S); print('starter outs',S[:,1].mean().round(2),'H',S[:,2].mean().round(2),'ER',S[:,3].mean().round(2),'BB',S[:,4].mean().round(2),'K',S[:,5].mean().round(2),'pitches',S[:,7].mean().round(1)); T=np.array([[sum(v[1] for v in g['P'].values() if v[0]==i) for i in(0,1)] for g in A]); print('team outs per game (away pitch, home pitch)',T.mean(0).round(2), 'share exactly 27',np.mean(T[:,1]==27).round(2))
