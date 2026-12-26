import sys,os; sys.path.insert(0,'/home/claude/cb2'); os.chdir('/home/claude/cb2'); import gzip,json,collections; src=open('f2.py').read(); exec(src[:src.index("\nw=X[(X.lg=='w')")])
MINE={'40':'DraftKings','47':'BetMGM','58':'theScore Bet','52':'Caesars','45':'Caesars','57':'Caesars','48':'Fanatics'}
cnt=collections.Counter(); B={}
num=lambda v:None if v in(None,'','EVEN') and v!='EVEN' else (100. if str(v).upper()=='EVEN' else float(str(v).replace('+','').lstrip('ou')))
def f(x):
    try: return num(x)
    except Exception: return None
for l in gzip.open('/tmp/l24.gz','rt'):
    g=json.loads(l); R=[]
    for b in g.get('books') or []:
        cnt[b['id'],b.get('name')]+=1; h,a=b.get('homeTeamOdds') or {},b.get('awayTeamOdds') or {}; o=b.get('open') or {}
        ho=(h.get('open') or {}); ao=(a.get('open') or {}); sp=f((ho.get('pointSpread') or {}).get('american')); sh=f((ho.get('spread') or {}).get('american')); sa=f((ao.get('spread') or {}).get('american')); t=f((o.get('total') or {}).get('american')); ov=f((o.get('over') or {}).get('american')); un=f((o.get('under') or {}).get('american'))
        R.append((b['id'],sp,sh,sa,t,ov,un))
    B[g['id']]=R
print(cnt.most_common(20)); print('sample',[r for r in list(B.values())[3000]])
def pick(q,kind):
    med=np.median; rows=[]
    for r in q.itertuples():
        L=[x for x in B.get(str(r.id),[]) if x[0] in MINE]; i=1 if kind=='sp' else 4; V=[x for x in L if x[i] is not None]
        if len(V)<2: continue
        m=med([x[i] for x in V]); V=[x for x in V if abs(x[i]-m)<=1.5]
        if len(V)<2: continue
        up=r.e>0; res=r.mar if kind=='sp' else r.tt; C=[]
        for x in V:
            pr=(x[2] if up else x[3]) if kind=='sp' else (x[5] if up else x[6]); pr=pr if pr and 100<=abs(pr)<=150 else -110; ln=x[i]; adv=(ln if up else -ln) if kind=='sp' else (-ln if up else ln); C.append((adv,pr/100 if pr>0 else 100/-pr,MINE[x[0]],ln))
        def gr(c): v=((res+c[3]) if kind=='sp' else (res-c[3]))*(1 if up else -1); return c[1] if v>0 else -1. if v<0 else 0.
        dk=[c for c in C if c[2]=='DraftKings']; bst=max(C,key=lambda c:(c[0],c[1])); rows.append((gr(dk[0]) if dk else np.nan,gr(bst),bst[2],np.mean([gr(c) for c in C]),bst[0]-(dk[0][0] if dk else np.nan),len({c[2] for c in C})))
    return pd.DataFrame(rows,columns='dk best book avg gain n'.split())
rc=lambda s:f'{(s>0).sum()}-{(s<0).sum()} {s.sum():+.1f}u {100*s.mean():+.1f}%'
z=X[(X.lg=='m')&(X.s=='2023-24')&X.ot.notna()&~X.neu].copy(); z['bt']=pd.read_pickle('XC.pkl').query("lg=='m'").set_index('id').bt.reindex(z.id).values; z=z[z.bt.notna()]; q=z.copy(); q['e']=q.bt-q.ot; q=q[(q.e.abs()>=6)&(q.os.abs()<=20)]
s=X[(X.lg=='m')&(X.s=='2023-24')&X.bm.notna()&X.os.notna()&~X.neu].copy(); s['e']=s.bm+s.os; s=s[(s.e.abs()>=6)|((s.e.abs()>=5)&(s.os.abs()<=20))]
for n,d,k in(('men ★ totals',q,'tt'),('men ★ spreads',s,'sp'),('every total, one side',z.assign(e=1.),'tt'),('every spread, home',X[(X.lg=='m')&(X.s=='2023-24')&X.os.notna()].assign(e=1.),'sp')):
    r=pick(d,k); k2=r[r.dk.notna()]; print(f'{n}: with 2+ books {len(r)} of {len(d)} | average book {rc(r.avg)} | best {rc(r.best)} | DK games {len(k2)}: DK {rc(k2.dk)} best {rc(k2.best)} | avg points better {k2.gain.mean():.2f} | best book {r.book.value_counts(normalize=True).round(2).to_dict()}')
