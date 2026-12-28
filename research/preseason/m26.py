from new import *
import collections
F0=json.load(open('mlb_2026_totals.json'))['games']; idx=collections.defaultdict(list); st={}
for y in range(2020,2027):
    for g in L('mlb',y): st[str(g['id'])]=(g['state'],g['city'])
for g in L('mlb',2026):
    t={q['homeAway']:q for q in g['teams']}
    if t['home']['score'] is None: continue
    d=pd.Timestamp(g['date']).tz_convert('America/New_York').strftime('%m-%d'); idx[(d,t['away']['abbr'],int(t['away']['score']),t['home']['abbr'],int(t['home']['score']))].append(g)
R=[];bad=0
for d,a,x,h,y,ln in F0:
    c=idx.get((d,a,x,h,y),[])
    if len(c)!=1: bad+=1; print('mismatch',d,a,x,h,y); continue
    R.append((d,ln,x+y,c[0]['state']))
r=pd.DataFrame(R,columns=['d','l','t','st']); print(len(r),'bad',bad)
def sh(q,n): w,l,p=(q.t<q.l).sum(),(q.t>q.l).sum(),(q.t==q.l).sum(); print(n,f'{w}-{l}-{p}',round(w/1.1-l,1),'avg line',q.l.mean().round(2),'runs',q.t.mean().round(2))
sh(r,'2026 all'); sh(r[r.st=='Arizona'],'2026 in Arizona'); sh(r[r.l>=11],'11+'); sh(r[r.l<11],'<11'); 
for a,b in(('03-01','03-07'),('03-08','03-15'),('03-16','03-22')): sh(r[(r.d>=a)&(r.d<=b)],a)
s=open('t9.py').read(); import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(s[:s.index("two(az,u,z.s,'BASE")])
M=az&~feb; s_=z.id.map(lambda i:st.get(str(i),('',''))[0]); print(s_[M].value_counts().to_dict())
for n,k in(('all home AZ clubs',M),('really in Arizona',M&s_.isin(['Arizona','AZ'])),('elsewhere',M&~s_.isin(['Arizona','AZ']))): show(np.asarray(u,float)[k],z.s[k],n)
