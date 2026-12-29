"""mlb-pens-seed.json: every bullpen at the end of 2026 and career starts since 2010, from Retrosheet (box.py, pen2.py)."""
import pickle,json,glob,re,unicodedata,collections
X={'ANA':'LAA','CHA':'CHW','CHN':'CHC','KCA':'KC','LAN':'LAD','NYA':'NYY','NYN':'NYM','SDN':'SD','SFN':'SF','SLN':'STL','TBA':'TB','WAS':'WSH'}
T=pickle.load(open('penstate.pkl','rb')); A=[g for g in pickle.load(open('box.pkl','rb')) if g.get('gametype')!='playoff']
key=lambda s:re.sub(' ','',re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',re.sub('[^a-z ]','',unicodedata.normalize('NFD',s.lower()))))
now={t for g in A if g['s']==2026 for t in(g['visteam'],g['hometeam'])}; N={}
for y in range(2010,2027):
    for f in glob.glob(f'/home/claude/mb/retrosheet/seasons/{y}/*.ROS'):
        for l in open(f,encoding='latin-1'):
            p=l.strip().split(',')
            if len(p)>=6: N[p[0]]=p[2]+' '+p[1]
c=collections.Counter(); lasty={}
for g in A:
    for q in g['P']: lasty[q]=g['s']
    for q in g['st'].values(): c[q]+=1
S={}; dup=0
for q,n in c.items():
    if lasty[q]<2021: continue
    k=key(N[q]); dup+=k in S; S[k]=max(S.get(k,0),n)
print(len(now),len(S),'same names',dup,'still 10 or fewer',sum(v<=10 for v in S.values()))
json.dump(dict(season='2026',teams={X.get(t,t):[round(float(x),3) for x in T[t]] for t in sorted(now)},starts=dict(sorted(S.items())),done=[]),open('/home/claude/nbaprops/scripts/picks/mlb-pens-seed.json','w'),separators=(',',':'))
