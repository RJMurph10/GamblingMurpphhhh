import pandas as pd,numpy as np,json
g=pd.read_pickle('/home/claude/mb/G3.pkl'); g=g[(g.season==2026)&g.espn.notna()&g.c_ft.notna()&g.c_ph.notna()].copy()
H={}
for l in open('/home/claude/ml/h2026.jsonl'):
    j=json.loads(l); sp={v['tm']:i for i,v in j['box'].items() if v['pos']=='SP' and 'IP' in v['s']}; H[str(j['id'])]=(j['away']['abbr'],j['home']['abbr'],sp,j['date'])
R={'NYA':'NYY','NYN':'NYM','CHA':'CHW','CHN':'CHC','LAN':'LAD','SFN':'SF','SDN':'SD','SLN':'STL','KCA':'KC','TBA':'TB','ANA':'LAA','WAS':'WSH','OAK':'ATH'}; G0=g; g=g[~g.park.isin(['LAS02','MEX02','DYE01','WIL02'])]
rows=[];chk=[];miss=0
for r in g.sort_values('start').itertuples():
    e=str(r.espn); h=H.get(e)
    if not h: h=(R.get(r.away,r.away),R.get(r.home,r.home),{},None); miss+=1
    w=[r.tc,r.wo,r.wi,r.wx,r.wwo,r.wwi]
    rows.append([e,r.start,h[0],h[1],h[2].get(h[0],''),h[2].get(h[1],''),round(r.c_ft,3),round(r.c_ph,3)]+[round(float(x),3) for x in w])
    chk.append(dict(id=e,date=r.start,base=r.mk_a+r.mk_h,wx=2*r.mk_w,line=r.dk_o_tot,ov=r.dk_o_ov,un=r.dk_o_un,T=r.ar+r.hr))
print(len(rows),'missed',miss,G0.park.value_counts().tail(4).to_dict()); open('/home/claude/nbaprops/scripts/picks/mlb-totals-seed.json','w').write('{"rows":[\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in rows)+'\n],"open":[]}\n'); json.dump([{k:(None if isinstance(v,float) and np.isnan(v) else v) for k,v in c.items()} for c in chk],open('/tmp/chk.json','w'),default=float)
