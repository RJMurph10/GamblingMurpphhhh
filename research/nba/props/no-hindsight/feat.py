from hoops import *; import json,glob,bisect
P=load([f'p{y}.parquet' for y in range(2023,2028)]); E=assists([f'pb{y}.parquet' for y in range(2023,2028)]); W=Walk(); RO=defaultdict(list); print('through',P.dt.max())
# saved injury reports: list of (time, set of players listed out)
N2=defaultdict(set)
for a,p in P[['aid','athlete_display_name']].drop_duplicates().itertuples(index=False): N2[nm(p)].add(a)
REP=[]
for f in sorted(glob.glob('/home/claude/lh/repo/data/injuries/nba/*.json')):
    for s in json.load(open(f))['snapshots']: REP.append((pd.Timestamp(s['at']),{i for v in s['players'].values() if v[3]=='Out' for i in N2.get(nm(v[0]),())}))
REP.sort(key=lambda z:z[0]); RT=[z[0] for z in REP]
LH={}
for f in glob.glob('/home/claude/lh/repo/data/nba/2026-27/*.json'):
    g=json.load(open(f)); p=g.get('props') or {}; LH[g['id']]={k:pd.Timestamp(p[k]['at']) for k in('open','close') if p.get(k) and p[k].get('at')}
for (gd,g),x in P.groupby(['dt','gid'],sort=False):
    sea=x.season.iloc[0]; d=split(x)
    for t,z in d.items():
        for mode in('actual','known'):
            for r in W.rows(gd,z['ids'],t,z['op'],sea,z['home'],mode,here=set(z['ids'].tolist())): RO[mode].append((g,sea,t)+r)
        if sea==2027 and g in LH:
            for k,at in LH[g].items():
                i=bisect.bisect_right(RT,at)-1
                if i>=0 and (at-RT[i]).days<=2:
                    for r in W.rows(gd,z['ids'],t,z['op'],sea,z['home'],'report',out=REP[i][1]): RO['rep_'+k].append((g,sea,t)+r)
    play(W,gd,g,sea,d,E)
Y=P[['gid','aid','athlete_display_name','team_abbreviation','minutes','points','rebounds','assists','steals','blocks','turnovers','three_point_field_goals_made']].rename(columns={'athlete_display_name':'pl','team_abbreviation':'tm','minutes':'min','points':'a_Points','rebounds':'a_Rebounds','assists':'a_Assists','steals':'a_Steals','blocks':'a_Blocks','turnovers':'a_Turnovers','three_point_field_goals_made':'a_3-pointers'})
gi=pd.read_pickle('GL.pkl').drop_duplicates(['gid','tm'])
for m,r in RO.items():
    D=pd.DataFrame(r,columns=['gid','sea','team_id']+NAMES).merge(Y,on=['gid','aid']).merge(gi,on=['gid','tm'],how='left'); early=m in('known','rep_open'); D['spr']=D.so if early else D.sc; D['tot']=D.to if early else D.tc; D['k']=D.pl.map(nm); D['imp']=D.tot/2+D.spr/2; D['aspr']=D.spr.abs(); D.to_pickle(f'F_{m}.pkl'); print(m,D.shape,D[['outm','outa','gone','back']].mean().round(2).to_dict())
