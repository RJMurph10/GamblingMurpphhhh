import json,gzip,glob,sys,pandas as pd,numpy as np
PER={'nba':{'firstquarter':[0],'secondquarter':[1],'thirdquarter':[2],'fourthquarter':[3],'firsthalf':[0,1]},'nhl':{'firstperiod':[0],'secondperiod':[1],'thirdperiod':[2]},'mlb':{'firstfiveinnings':[0,1,2,3,4],'firstinning':[0]},'ncaab':{'firsthalf':[0]},'ncaaw':{'firsthalf':[0,1]}}
for x in('wnba','nfl','ncaaf'): PER[x]=PER['nba']
import collections;BAD=collections.Counter()
def side(v,s,tid=None):
    z=[(b,c) for a,b,c,t in v if a==s and (tid is None or t==tid)];return z[0] if z else (None,None)
def build(lg):
    R=[];seen=set()
    for f in sorted(glob.glob(f'/tmp/q/an/{lg}/*.gz')):
        try: D=json.load(gzip.open(f))
        except Exception: continue
        for g in D:
            if g['id'] in seen or g['st']!='complete' or not g['ls']: continue
            seen.add(g['id']);base=dict(id=g['id'],t=g['t'],season=g['season'],ty=g['ty'],hm=g['hm'],aw=g['aw'],hn=next((x[2] for x in g['teams'] if x[0]==g['hm']),''),an=next((x[2] for x in g['teams'] if x[0]==g['aw']),''))
            ls=g['ls'];fin=g['fin'];
            if fin[0] is None: continue
            ls=[(a or 0,b or 0) for a,b in ls]
            if sum(a for a,b in ls)!=fin[0] or sum(b for a,b in ls)!=fin[1]: BAD[lg]+=1;continue
            base.update(fa=fin[0],fh=fin[1])
            full={}
            for bk in('68','30','69','15'):
                e=g['m'].get(bk,{}).get('event',{});full[bk]=(side(e.get('spread',[]),'home')[0],side(e.get('total',[]),'over')[0])
            fs,ft=next(((a,b) for a,b in(full['68'],full['15'],full['69'],full['30']) if a is not None and b is not None),(None,None));os_,ot=full['30']
            base.update(fs=fs,ft=ft,os=os_,ot=ot)
            for p,ix in PER[lg].items():
                if len(ls)<=max(ix) or any(ls[i][0] is None or ls[i][1] is None for i in ix): continue
                a=sum(ls[i][0] for i in ix);h=sum(ls[i][1] for i in ix);r=dict(base,per=p,a=a,h=h);any_=0
                for bk,nm in(('68','dk'),('69','fd'),('30','op'),('15','co')):
                    e=g['m'].get(bk,{}).get(p,{})
                    r[nm+'_s'],r[nm+'_sh']=side(e.get('spread',[]),'home');x,r[nm+'_sa']=side(e.get('spread',[]),'away')
                    if x is not None and r[nm+'_s'] is not None and x!=-r[nm+'_s']: r[nm+'_s']=None
                    r[nm+'_t'],r[nm+'_to']=side(e.get('total',[]),'over');x,r[nm+'_tu']=side(e.get('total',[]),'under')
                    if x!=r[nm+'_t']: r[nm+'_t']=None
                    r[nm+'_mh']=side(e.get('moneyline',[]),'home')[1];r[nm+'_ma']=side(e.get('moneyline',[]),'away')[1]
                    k='core_bet_type_6_team_score'
                    for s,tid in(('h',g['hm']),('a',g['aw'])):
                        l1,o=side(e.get(k,[]),'over',tid);l2,u=side(e.get(k,[]),'under',tid);r[f'{nm}_{s}t'],r[f'{nm}_{s}to'],r[f'{nm}_{s}tu']=(l1,o,u) if l1==l2 else (None,None,None)
                    any_+=r[nm+'_s'] is not None or r[nm+'_t'] is not None
                if any_: R.append(r)
    d=pd.DataFrame(R);d.to_pickle(f'/tmp/q/{lg}.pkl');return d
if __name__=='__main__':
    for lg in sys.argv[1:]:
        d=build(lg);print(lg,len(d),'scores that do not add up',BAD[lg]);print(d.groupby(['season','per']).agg(n=('id','size'),dk_s=('dk_s','count'),dk_t=('dk_t','count'),op_t=('op_t','count'),fd_t=('fd_t','count'),dk_ht=('dk_ht','count'),t=('dk_t','median'),act=('h',lambda s:(s+d.loc[s.index,'a']).mean())).round(1).to_string())
