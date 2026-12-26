"""Player features for NBA props, built game by game in date order so each row only knows earlier games.
Who is expected to play is passed in as a mode, so the same code runs with hindsight, with only last game's
information, or with a saved injury report."""
import numpy as np, pandas as pd, unicodedata, re
from collections import defaultdict
ST = ['m2a','m2m','m3a','m3m','fta','ftm','orb','drb','ast','stl','blk','tov','pf']
RAW = ['minutes','field_goals_attempted','field_goals_made','three_point_field_goals_attempted','three_point_field_goals_made','free_throws_attempted','free_throws_made','offensive_rebounds','defensive_rebounds','rebounds','assists','steals','blocks','turnovers','fouls','points']
LG0 = np.array([54,29,35,12.6,22,17.2,10.5,33,26,8,5,13.5,19.])
def nm(s): return re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',re.sub(r'[^a-z ]','',unicodedata.normalize('NFD',str(s).lower()))).replace(' ','')
def load(paths):
    P=pd.concat([pd.read_parquet(p,columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_id','team_abbreviation','opponent_team_id','starter','home_away','athlete_position_abbreviation']+RAW) for p in paths]); P=P[P.season_type.isin([2,3])].copy()
    for c in RAW: P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0.)
    P=P[P.minutes>0]; P['aid']=pd.to_numeric(P.athlete_id).astype(int); P['gid']=P.game_id.astype(str); P['dt']=pd.to_datetime(P.game_date)
    P['m2a']=P.field_goals_attempted-P.three_point_field_goals_attempted; P['m2m']=P.field_goals_made-P.three_point_field_goals_made; P['m3a']=P.three_point_field_goals_attempted; P['m3m']=P.three_point_field_goals_made; P['fta']=P.free_throws_attempted; P['ftm']=P.free_throws_made; P['orb']=P.offensive_rebounds; P['drb']=P.rebounds-P.offensive_rebounds; P['ast']=P.assists; P['stl']=P.steals; P['blk']=P.blocks; P['tov']=P.turnovers; P['pf']=P.fouls
    P['posn']=P.athlete_position_abbreviation.map({'C':0,'PF':1,'F':1,'SF':2,'G':4,'SG':3,'PG':4}).fillna(2)
    return P.sort_values(['dt','game_id'])
def assists(paths):
    A=pd.concat([pd.read_parquet(p,columns=['game_id','assist_player_id','shooter_player_id','athlete_id_1','athlete_id_2','text']) for p in paths]); A=A[A.text.fillna('').str.contains(r' assists\)')]; n=lambda c:pd.to_numeric(A[c],errors='coerce')
    A['sh']=n('shooter_player_id').fillna(n('athlete_id_1')); A['pa']=n('assist_player_id').fillna(n('athlete_id_2')); A=A[A.sh.notna()&A.pa.notna()]; E=defaultdict(list)
    for g,p,h in zip(A.game_id.astype(str),A.pa.astype(int),A.sh.astype(int)): E[g].append((p,h))
    return E
class Walk:
    def __init__(s): s.S={}; s.L=[np.zeros(13),0.]; s.OPP=defaultdict(lambda:[np.zeros(13),0.]); s.TM=defaultdict(lambda:[np.zeros(13),0.]); s.H=defaultdict(list); s.LK=defaultdict(dict); s.last={}; s.day={}
    def lg(s): return s.L[0]/s.L[1] if s.L[1]>20 else LG0
    def roster(s,t,sea):
        """Rotation over the last 10 games: id -> (average minutes, points, rebounds, assists, games since he last played)."""
        q=s.H[(t,sea)][-10:]; al=defaultdict(list)
        for i,g in enumerate(q):
            for p,v in g.items(): al[p].append((i,v))
        return len(q),{p:(*np.mean([z[1] for z in v],axis=0),len(q)-1-v[-1][0],len(v)) for p,v in al.items()}
    def absent(s,t,sea,mode,here=None,out=None):
        """Regulars expected to miss: 'actual' (hindsight), 'known' (missed the last game too), 'report' (listed out)."""
        n,r=s.roster(t,sea); res={}
        if n<3: return res,r
        for p,v in r.items():
            if v[4]>5 or v[5]<.3*n or v[0]<15: continue
            miss = (p not in here) if mode=='actual' else (v[4]>=1) if mode=='known' else (v[4]>=1 or p in out) if mode=='live' else (p in out)
            if miss: res[p]=v
        return res,r
    def avail(s,t,sea,mode,here=None,out=None):
        if mode=='actual': return set(here)
        n,r=s.roster(t,sea)
        if mode in('known','live'): return {p for p,v in r.items() if v[4]==0 and not(out and p in out)}
        return {p for p,v in r.items() if p not in out and v[4]<=9}
    def rows(s,gd,ids,t,op,sea,home,mode,here=None,out=None):
        lg=s.lg(); p2,p3,pf=lg[1]/lg[0],lg[3]/lg[2],lg[5]/lg[4]; ab,r=s.absent(t,sea,mode,here,out); av=s.avail(t,sea,mode,here,out); S=s.S; R=[]
        oa=np.sum([v[:4] for v in ab.values()],axis=0) if ab else np.zeros(4)
        pos=lambda p:S[p]['pos'] if p in S else 2
        mk=lambda a:(S[a]['v'][1]+S[a]['v'][3]+(lg[1]+lg[3])/(lg[0]+lg[2])*150)/(S[a]['v'][0]+S[a]['v'][2]+150)
        vol={a:(S[a]['v'][0]+S[a]['v'][2])/S[a]['m']*S[a]['mm1'] for a in av if a in S}; fga=sum(vol.values()); fgp=sum(mk(a)*v for a,v in vol.items())/max(fga,1e-6)
        prev=s.last.get(t,set()); back=0. if mode in('known','live') else sum(S[a]['mm1'] for a in av if a in S and a not in prev and S[a]['mm1']>=15 and S[a]['t']==t)
        O=s.OPP[op]; of=(O[0]+lg*10)/(O[1]+10)/lg; T=s.TM[t]; tf=(T[0]+lg*5)/(T[1]+5)/lg; OT=s.TM[op]; otf=(OT[0]+lg*5)/(OT[1]+5)/lg
        for a in ids:
            q=S.get(a)
            if not q or q['n']<5: continue
            v,m,rr,rm=q['v'],q['m'],q['r'],q['rm']; f2=(v[1]+p2*120)/(v[0]+120); f3=(v[3]+p3*220)/(v[2]+220); ff=(v[5]+pf*60)/(v[4]+60); em=q['mw']/q['w']
            lk=s.LK[a]; tot=sum(lk.values()); gone=sum(z for h,z in lk.items() if h not in av)/tot if tot>5 else 0.; top=float(max(lk,key=lk.get) not in av) if tot>5 else 0.
            xp=2*rr[0]*f2+3*rr[2]*f3+rr[4]*ff; h=q['h']; sp=sum(z[0] for p,z in ab.items() if abs(pos(p)-q['pos'])<=1 and p!=a)
            R.append((a,em,max(.5,q['m2']/q['w']-em*em)**.5,h[-1][0],np.mean([z[0] for z in h[-3:]]),(gd-q['d']).days,q['n'],q['stp'],q['ret'],q['pos'],*(v/m),*(rr/rm),f2,f3,ff,(2*rr[1]+3*rr[3]+rr[5]-xp)/rm*30,(rr[3]-rr[2]*f3)/rm*30,q['sa'][0]/max(q['sa'][1],1),q['sr'][0]/max(q['sr'][1],1),q['sr'][2]/max(q['sr'][3],1),np.std([z[1] for z in h[-15:]]),np.mean([z[1] for z in h[-3:]]),np.std([z[2] for z in h[-15:]]),np.std([z[3] for z in h[-15:]]),*oa,sp,gone,top,fga,fgp,back,*of,*tf,otf[0],otf[2],otf[11],float(home)))
        return R
    def add(s,gd,ids,B,mn,pts,st,pos,t,op,sea,oB,ev):
        S=s.S; f=mn/48; tot=B.sum(0); ot=oB.sum(0); miss=(tot[0]+tot[2])-(tot[1]+tot[3]); omiss=(ot[0]+ot[2])-(ot[1]+ot[3]); prev=s.H[(t,sea)][-1] if s.H[(t,sea)] else {}
        for i,a in enumerate(ids):
            q=S.setdefault(a,dict(n=0,v=np.zeros(13),m=1e-9,r=np.zeros(13),rm=1e-9,w=0.,mw=0.,m2=0.,h=[],stp=0.,ret=20,sa=np.zeros(2),sr=np.zeros(4),t=t,mm1=mn[i],pos=pos[i],d=gd)); gap=0
            for g in reversed(s.H[(t,sea)][-6:]):
                if a in g: break
                gap+=1
            q['ret']=0 if gap>=3 and q['n']>=5 else min(q['ret']+1,20)
            q['n']+=1; q['v']=q['v']*.985+B[i]; q['m']=q['m']*.985+mn[i]; q['r']=q['r']*.82+B[i]; q['rm']=q['rm']*.82+mn[i]; q['w']=q['w']*.88+1; q['mw']=q['mw']*.88+mn[i]; q['m2']=q['m2']*.88+mn[i]**2; q['stp']=q['stp']*.7+.3*st[i]; q['mm1']=q['mm1']*.88+.12*mn[i]; q['t']=t; q['pos']=pos[i]; q['d']=gd
            mates=max((tot[1]+tot[3]-B[i,1]-B[i,3])*f[i],.1); q['sa']=q['sa']*.98+[B[i,8],mates]; q['sr']=q['sr']*.98+[B[i,6],max(miss*f[i],.1),B[i,7],max(omiss*f[i],.1)]; q['h']=(q['h']+[(mn[i],pts[i],B[i,6]+B[i,7],B[i,8])])[-20:]
            d=s.LK[a]
            for h in list(d):
                d[h]*=.96
                if d[h]<.05: del d[h]
        for p,h in ev:
            if p in S: s.LK[p][h]=s.LK[p].get(h,0)+1
        for z in(s.OPP[op],s.TM[t]): z[0]=z[0]*.96+tot; z[1]=z[1]*.96+1
        s.L[0]=s.L[0]*.998+tot; s.L[1]=s.L[1]*.998+1; s.H[(t,sea)].append({a:np.array([mn[i],pts[i],B[i,6]+B[i,7],B[i,8]]) for i,a in enumerate(ids)}); s.last[t]=set(ids)
NAMES=['aid','em','ms','l1','l3','rest','n','stp','ret','posn']+['v_'+c for c in ST]+['r_'+c for c in ST]+['f2','f3','ff','luck','luck3','ashare','orshare','drshare','psd','p3g','rsd','asd','outm','outp','outr','outa','outpos','gone','topout','tfga','tfgp','back']+['o_'+c for c in ST]+['t_'+c for c in ST]+['ot2','ot3','otov','home']
def split(x):
    """One game's box rows per team."""
    d={}
    for t,y in x.groupby('team_id',sort=False): d[t]=dict(ids=y.aid.to_numpy(),B=y[ST].to_numpy(float),mn=y.minutes.to_numpy(float),pts=y.points.to_numpy(float),st=y.starter.fillna(False).to_numpy(float),pos=y.posn.to_numpy(float),op=y.opponent_team_id.iloc[0],home=y.home_away.iloc[0]=='home')
    return d
def play(W,gd,g,sea,d,E):
    for t,z in d.items():
        me=set(z['ids'].tolist()); o=d.get(z['op']); W.add(gd,z['ids'],z['B'],z['mn'],z['pts'],z['st'],z['pos'],t,z['op'],sea,o['B'] if o else np.zeros((1,13)),[e for e in E.get(g,[]) if e[0] in me])
