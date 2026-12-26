import subprocess,json,re,pandas as pd
exec(open('/home/claude/hp/lines.py').read().split("L={}")[0].replace("names=Counter(); out=[]","names=Counter(); out=[]")); L={}
ct=None; J=[]
for l in open('/tmp/raw.txt'):
    if l.startswith('C '): ct=int(l[2:])
    elif l.startswith(':'):
        a=l.split(); 
        if set(a[3])!={'0'}: J.append((ct,a[3],a[5]))
p=subprocess.Popen(['git','-C','/home/claude/lh/repo','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE); R=[]; seen=set(); miss=0
for ct,o,f in J:
    p.stdin.write((o+'\n').encode()); p.stdin.flush(); h=p.stdout.readline().split()
    if h[1]==b'missing': miss+=1; continue
    g=json.loads(p.stdout.read(int(h[2]))); p.stdout.read(1); pr=g.get('props') or {}
    for k in('open','latest','close'):
        z=pr.get(k)
        if not z or not z.get('rows') or (g['id'],z['at']) in seen: continue
        seen.add((g['id'],z['at']))
        if z['at'][:19]>=g['date'][:16]+':00': continue
        for (a,m),(bal,ln,ov,un) in main(z['rows'],'cur').items(): R.append((g['id'],g['date'],z['at'],int(a),m,ln,ov,un))
D=pd.DataFrame(R,columns='gid date at aid mkt line o u'.split()); D['s']='2026-27'; D.to_pickle('/home/claude/hp/HR.pkl'); print('missing',miss,'rows',len(D),'games',D.gid.nunique(),'snapshots per game',D.groupby('gid')['at'].nunique().describe().round(1).to_dict())
