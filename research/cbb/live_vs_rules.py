import json,glob,subprocess,collections,re
R=json.load(open('/tmp/cbbrows.json')); by={r['id']:r for r in R}; print(len(R),'finals', sum(r['ot'] is not None for r in R),'with opener')
def rec(v):
    v=[x for x in v if x is not None]; w=sum(x>0 for x in v);l=sum(x<0 for x in v); n=max(1,w+l); return f'{w}-{l} {w/1.1-l:+.1f}u {100*(w/1.1-l)/n:+.1f}%'
S=[];T=[]
for r in R:
    m=r['h']-r['a']; t=r['h']+r['a']
    if r['sp']:
        s=1 if r['sp']['pick']=='home' else -1; f=lambda L:None if L is None else s*(m+L)
        S.append(dict(r=r,strong=r['sp']['stars']==3,o=f(r['sp']['line']),c=f(r['cs']),mv=None if r['cs'] is None else s*(r['sp']['line']-r['cs']),fav=s*r['sp']['line']<0))
    if r['best'] and r['best']['rule']=='edge':
        s=1 if r['best']['pick']=='over' else -1; T.append(dict(r=r,strong=r['best']['stars']==3,o=s*(t-r['best']['line']),c=None if r['ct'] is None else s*(t-r['ct']),mv=None if r['ct'] is None else s*(r['ct']-r['best']['line']),over=s>0))
def tab(nm,X,extra=()):
    print('##',nm,'open',rec([x['o'] for x in X]),'| close',rec([x['c'] for x in X]))
    cuts=[('strong',lambda x:x['strong']),('not strong',lambda x:not x['strong']),('conf',lambda x:x['r']['conf']),('non-conf',lambda x:not x['r']['conf']),('Nov',lambda x:x['r']['day']<'2026-12'),('Dec 1-13',lambda x:'2026-12'<=x['r']['day']<'2026-12-14'),('Dec 14+',lambda x:x['r']['day']>='2026-12-14')]+list(extra)
    for n,f in cuts:
        y=[x for x in X if f(x)]
        if y: mv=[x['mv'] for x in y if x['mv'] is not None]; print(f'   {n:12s}',rec([x['o'] for x in y]),'| close',rec([x['c'] for x in y]),'| move',round(sum(mv)/max(1,len(mv)),2),f"toward {sum(a>0 for a in mv)} against {sum(a<0 for a in mv)}")
tab('SPREADS today rules',S,[('favorite',lambda x:x['fav']),('underdog',lambda x:not x['fav'])]); tab('TOTALS today rules',T,[('over',lambda x:x['over']),('under',lambda x:not x['over'])])
# logged
log=[]
for f in sorted(glob.glob('/home/claude/bk/pw/picks/cbb/2026-*.json')):
    for p in json.load(open(f))['picks']:
        if p.get('score') and p.get('best'): log.append(p)
print('logged',len(log), 'first', min(p['firstSeen'] for p in log))
def g(p,L=None):
    a,h=p['score']; L=p['line'] if L is None else L
    if p['market']=='total': return (a+h-L)*(1 if p['pick'].startswith('Over') else -1)
    return (h-a+L)*(1 if p['pick'].split(' ')[0]==p['game'].split(' @ ')[1] else -1)
import datetime as D
for mk in('spread','total'):
    P=[p for p in log if p['market']==mk]; X=S if mk=='spread' else T; now={x['r']['id']:x for x in X}
    st=[];gone=[];
    for p in P:
        i=p['id'].split('-')[0]; (st if i in now else gone).append(p)
    lg={p['id'].split('-')[0] for p in P}; days={p['tip'][:10] for p in P}; lo=min(p['tip'] for p in P); never=[x for i,x in now.items() if i not in lg and x['r']['date']>=lo]
    print(mk,'| logged & still a pick today',rec([g(p) for p in st]),'| logged, not a pick now',rec([g(p) for p in gone]),'| today a pick, never logged',rec([x['o'] for x in never]))
    d=[abs(p['line']-(by[p['id'].split('-')[0]]['os' if mk=='spread' else 'ot'] or 99)) for p in P if p['id'].split('-')[0] in by]; print('   logged line = site opener:',sum(x<.01 for x in d),'of',len(d),'; off by',[round(x,1) for x in sorted(d) if x>=.01][-12:])
    lat=[]; 
    for p in P: lat.append(p)
    # line available at logging time = p.latest at first? unavailable; use line-history open capture time
json.dump(dict(log=[p for p in log]),open('/tmp/cbblog.json','w'))
