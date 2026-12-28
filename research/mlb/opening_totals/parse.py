"""Retrosheet 2010-2026 -> pa.parquet (one row per plate appearance, with pitch counts) and info.parquet."""
import glob,re,sys,pandas as pd,multiprocessing as mp
R='/home/claude/mb/retrosheet/seasons'; NON=re.compile(r'^(SB|CS|PO|POCS|WP|PB|BK|DI|OA|NP|FLE|OBS)')
def outcome(ev):
    e=ev.split('/')[0].split('.')[0]
    if NON.match(e): return None
    if e[0]=='K': return 'K'
    if e=='I' or e.startswith(('I+','IW')): return 'IBB'
    if e[0]=='W': return 'BB'
    if e.startswith('HP'): return 'HBP'
    if e[0]=='H': return 'HR'
    if e[0]=='D': return '2B'
    if e[0]=='T': return '3B'
    if e[0]=='S': return '1B'
    if e[0]=='E': return 'ROE'
    if e.startswith('FC'): return 'FC'
    if e[0]=='C': return 'CI'
    return 'OUT'
def one(season):
    rows=[];inf=[]
    for f in sorted(glob.glob(f'{R}/{season}/{season}???.EV[AN]')):
        g=None
        for line in open(f,encoding='latin-1'):
            p=line.rstrip('\n').split(','); t=p[0]
            if t=='id': g={'game_id':p[1]}; inf.append(g); pit={};st={}
            elif t=='info': 
                if p[1] in('visteam','hometeam','date','number','starttime','daynight','temp','winddir','windspeed','sky','precip','umphome','site'): g[p[1]]=p[2]
            elif t in('start','sub'):
                if p[-1]=='1': pit[int(p[3])]=p[1]; (t=='start') and st.__setitem__(int(p[3]),p[1])
            elif t=='play':
                o=outcome(p[6])
                if o is None: continue
                top=p[2]=='0'; fl=1 if top else 0; s=p[5]; mod=p[6].split('.')[0].split('/')[1:]; bt=''
                for m in mod:
                    if m and m[0] in 'GFLP' and not m.startswith(('GDP','FO','FL','GTP','FDP','LDP','PASS')): bt=m[0]; break
                    if m.startswith(('BG','BP')): bt='B'
                q=re.sub(r'[^A-Z]','',re.sub(r'[+*.>123]','',s)); sw=sum(q.count(c) for c in 'SMQ'); pn=sum(q.count(c) for c in 'BCFHIKLMOPQRSTUVXY')
                rows.append((p_id:=g['game_id'],season,int(p[1]),int(top),p[3],pit.get(fl),o,int(pit.get(fl)==st.get(fl)),bt,pn,sw))
    return rows,[dict(x,season=season) for x in inf]
if __name__=='__main__':
    with mp.Pool(2) as P: res=P.map(one,range(2010,2027),chunksize=1)
    pd.DataFrame([r for a,_ in res for r in a],columns='game_id season inning top batter pitcher outcome starter bt pn sw'.split()).to_parquet('/home/claude/mb/pa.parquet')
    d=pd.DataFrame([r for _,b in res for r in b]); 
    for c in('temp','windspeed'): d[c]=pd.to_numeric(d[c],errors='coerce')
    d.to_parquet('/home/claude/mb/info.parquet'); a=pd.read_parquet('/home/claude/mb/pa.parquet'); print(a.shape,d.shape); print(a.groupby('season').agg(n=('sw','size'),sw=('sw','sum'),pn=('pn','sum'),gb=('bt',lambda x:(x=='G').mean()),k=('outcome',lambda x:(x=='K').mean()))); print(d.groupby('season').agg(n=('temp','size'),t=('temp',lambda x:(x>0).mean()),w=('windspeed',lambda x:(x>=0).mean())))
