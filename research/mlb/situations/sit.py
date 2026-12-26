import json,pandas as pd,numpy as np,sys,warnings; warnings.filterwarnings('ignore'); sys.path.insert(0,'/home/claude/hp'); from hoops import nm
from collections import defaultdict
outs=lambda x:(lambda a:int(a[0] or 0)*3+int((a[2] or 0)))(str(x).partition('.')); I=lambda s,k:int(float(s.get(k) or 0)) if str(s.get(k) or 0).replace('.','').lstrip('-').isdigit() else 0
G=[(y,json.loads(l)) for y in(2024,2025,2026) for l in open(f'h{y}.jsonl')]; G.sort(key=lambda z:z[1]['date'])
WEST={'SEA','SF','LAD','LAA','SD','OAK','ATH','ARI','AZ'}; EAST={'NYY','NYM','BOS','TOR','BAL','PHI','WSH','WAS','TB','MIA','ATL','DET','CLE','CIN','PIT'}
pl={}; tg=defaultdict(list); pen=defaultdict(list); tk=defaultdict(lambda:[0.,0.,0.,0.]); PR=[];BR=[]
for y,g in G:
    H,A=g['home']['abbr'],g['away']['abbr']; dt=pd.Timestamp(g['date']); et=dt-pd.Timedelta(hours=4); sp={v['tm']:(i,v) for i,v in g['box'].items() if v['pos']=='SP' and 'IP' in v['s']}; lk=tk['L']; lgk=(lk[1]+1)/(lk[0]+4); lgb=(lk[2]+1)/(lk[0]+12)
    rel=defaultdict(int)
    for i,v in g['box'].items():
        if 'IP' in v['s'] and v['pos']!='SP': rel[v['tm']]+=I(v['s'],'PC')
    for i,v in g['box'].items():
        s,tm=v['s'],v['tm']
        if tm not in(H,A): continue
        op=A if tm==H else H; hm=tm==H; hist=tg[(tm,y)]; last=hist[-1] if hist else None; dan=bool(last and (et.date()-last[1].date()).days==1 and last[1].hour>=18 and et.hour<16); dh=bool(last and last[1].date()==et.date()); early=tm in WEST and not hm and H in EAST and et.hour<=14
        p=pl.setdefault(i,dict(st=[],g=[],tm=None,tms=set(),y=y)); 
        if i in[z[0] for z in sp.values()] and 'IP' in s:
            st=[z for z in p['st'] if z['y']==y]; q=st[-1] if st else None; gap=(dt-q['d']).days if q else None; w=[(t_,x) for t_,x in pen[tm] if 0<(dt-t_).total_seconds()/86400<=3.3]; o_=tk[(op,y)]
            f=dict(ps_layoff=q is not None and gap>=12,ps_second_back=len(st)>=2 and (q['d']-st[-2]['d']).days>=12 and gap<9,ps_100pit=q is not None and q['pc']>=102,ps_short_last=q is not None and q['pc']<65,ps_10k=q is not None and q['k']>=10,ps_blown=q is not None and q['er']>=6,ps_gem=q is not None and q['o']>=21 and q['er']<=1,ps_4days=gap in(4,),ps_6plus=gap is not None and 6<=gap<=9,ps_rematch=any(z['op']==op and (dt-z['d']).days<=20 for z in st),ps_new=len(p['st'])<=8,ps_inefficient=len(st)>=4 and sum(z['pc'] for z in st[-5:])/max(sum(z['o'] for z in st[-5:]),1)>=6.0,ps_efficient=len(st)>=4 and sum(z['pc'] for z in st[-5:])/max(sum(z['o'] for z in st[-5:]),1)<=5.0,pen_tired=sum(x for _,x in w)>=230,pen_rested=bool(w) and sum(x for _,x in w)<=110,opp_walks=o_[0]>800 and o_[2]/o_[0]>lgb*1.1,opp_lowwalk=o_[0]>800 and o_[2]/o_[0]<lgb*.9,opp_lowk=o_[0]>800 and o_[1]/o_[0]<lgk*.93,opp_highk=o_[0]>800 and o_[1]/o_[0]>lgk*1.07,coors=H=='COL',sept=et.month>=9,april=et.month<=4,dan=dan,early_west=early,home=hm,road=not hm,former=tm!=op and op in p['tms'])
            PR.append((g['id'],nm(v['n']),y,f))
        if 'H-AB' in s:
            gm=[z for z in p['g'] if z['y']==y]; q=gm[-1] if gm else None; miss=0
            if q:
                for h in reversed(hist):
                    if h[0]==q['id']: break
                    miss+=1
            run=0
            for h,z in zip(reversed(hist),reversed(gm)):
                if h[0]!=z['id']: break
                run+=1
            os=sp.get(op); oz=pl.get(os[0]) if os else None; trip=0
            for h in reversed(hist):
                if h[2]==hm: break
                trip+=1
            os3=[z for z in oz['st'][-8:]] if oz else []; bf=sum(z['bf'] for z in os3); 
            f=dict(back_long=q is not None and miss>=10,back_short=q is not None and 1<=miss<=3,three_hits=q is not None and q['h']>=3,hr_last=q is not None and q['hr']>=1,hr_two=len(gm)>=2 and q['hr']>=1 and gm[-2]['hr']>=1,hitless3=len(gm)>=3 and all(z['h']==0 and z['ab']>=2 for z in gm[-3:]),hit_streak=len(gm)>=7 and all(z['h']>0 for z in gm[-7:]),dan=dan,catcher_dan=dan and v['pos']=='C',early_west=early,home_after_trip=hm and trip>=7,road_after_homestand=not hm and trip>=7,visitor_coors=H=='COL' and not hm,coors_hangover=tm=='COL' and not hm and trip<=2 and False or (tm=='COL' and not hm and bool(last) and last[2]),vs_newpitcher=oz is None or len(oz['st'])<3,vs_highk=bf>=100 and sum(z['k'] for z in os3)/bf>=.28,vs_lowk=bf>=100 and sum(z['k'] for z in os3)/bf<=.17,ironman=run>=12,dh2=dh,coors=H=='COL',sept=et.month>=9,april=et.month<=4,home=hm,road=not hm,former=op in p['tms'],catcher=v['pos']=='C',dhpos=v['pos']=='DH')
            BR.append((g['id'],nm(v['n']),y,f))
    ev=(g.get('ev') or {}).get('bat') or {}
    for i,v in g['box'].items():
        s,tm=v['s'],v['tm']
        if tm not in(H,A): continue
        op=A if tm==H else H; p=pl[i]; p['tms'].add(tm)
        if 'IP' in s and v['pos']=='SP': o=outs(s['IP']); p['st'].append(dict(y=y,d=dt,pc=I(s,'PC'),k=I(s,'K'),er=I(s,'ER'),o=o,op=op,bf=o+I(s,'H')+I(s,'BB')))
        if 'H-AB' in s:
            ab,k,bb=I(s,'AB'),I(s,'K'),I(s,'BB'); p['g'].append(dict(id=g['id'],y=y,h=I(s,'H'),hr=I(s,'HR'),ab=ab)); 
            for z in(tk[(tm,y)],tk['L']): z[0]+=ab+bb; z[1]+=k; z[2]+=bb
    for t,h_ in((H,True),(A,False)): tg[(t,y)].append((g['id'],et,h_)); pen[t]=(pen[t]+[(dt,rel[t])])[-6:]
mk=lambda R:pd.concat([pd.DataFrame([r[:3] for r in R],columns=['gid','k','y']),pd.DataFrame([r[3] for r in R]).fillna(False).astype(bool)],axis=1).drop_duplicates(['gid','k'])
P=mk(PR); B=mk(BR); P.to_pickle('SP.pkl'); B.to_pickle('SB.pkl'); print(len(P),len(B)); print(P.iloc[:,3:].mean().round(3).to_dict()); print(B.iloc[:,3:].mean().round(3).to_dict())
