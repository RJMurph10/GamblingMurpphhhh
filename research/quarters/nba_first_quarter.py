import json,gzip,pandas as pd,numpy as np,collections
from t3 import dec
p=pd.concat([pd.read_parquet(f'sc/np{y}.parquet') for y in(2026,2027)]);print([c for c in p.columns if 'athlete' in c or 'type' in c or 'period' in c or 'scor' in c][:20],p.game_id.nunique())
q=p.copy();per='period_number' if 'period_number' in p else 'period';q['g']=q.game_id.astype(str)
A,B2='athlete_id_1','athlete_id_2';ty=q.type_text.fillna('').str.lower();sc=q.scoring_play.astype(bool)
f=lambda s:s.astype('Int64').astype(str)
pts=q[sc].assign(a=f(q[sc][A]),v=q[sc].score_value.astype(float),k='Points')
ast=q[sc&q[B2].notna()&~ty.str.contains('free')];ast=ast.assign(a=f(ast[B2]),v=1.,k='Assists')
reb=q[ty.str.contains('rebound')&q[A].notna()&~ty.str.contains('team')];reb=reb.assign(a=f(reb[A]),v=1.,k='Rebounds')
Q=pd.concat([pts,ast,reb]).groupby(['g','a','k',per]).v.sum().unstack(fill_value=0);Q.columns=[int(c) for c in Q.columns];Q['tot']=Q.sum(axis=1);Q=Q.sort_index();Q1=Q[1].to_dict();games=set(q.g)
box={};R=[];ex=0
for l in gzip.open('ph/nba/2026-27.jsonl.gz','rt'):
    d=json.loads(l)
    if d['id'] not in games: continue
    pl={str(x.get('id') or x.get('a')):x for s in (d['box'].values() if isinstance(d['box'],dict) else [d['box']]) for x in (s if isinstance(s,list) else [])} if d.get('box') else {}
    if not ex: print(json.dumps(d['box'])[:400]);ex=1
    for b in d['books'].values():
        for r in b['rows']:
            if 'Milestones - 1st Quarter' in r['t'] and r.get('a'):
                k=r['t'].split()[0];c=r.get('cur') or r.get('op');px=r.get('px')
                if ex==1: print(r);ex=2
                R.append((d['id'],d['date'],str(r['a']),k,c[0],(px or [None,None])[1] or c[1],(px or [None])[0],Q1.get((d['id'],str(r['a']),k),0.)))
R=pd.DataFrame(R,columns='g date a k line pr op act'.split()).drop_duplicates(['g','a','k','line']);R=R[R.pr.notna()]
act=set((g,a) for g,a in Q.reset_index()[['g','a']].drop_duplicates().itertuples(index=False));R=R[[x in act for x in zip(R.g,R.a)]]
R['need']=np.ceil(R.line);R['w']=R.act>=R.need;R['u']=np.where(R.w,dec(R.pr)-1,-1);R['imp']=1/dec(R.pr);R.to_pickle('nba1q.pkl');Q.reset_index().to_pickle('nbaq.pkl')
print(len(R),R.g.nunique());print(R.groupby(['k','need']).agg(n=('u','size'),pr=('pr','median'),imp=('imp','mean'),win=('w','mean'),roi=('u','mean')).round(3).query('n>40').to_string());print(R.groupby(['k',pd.cut(R.imp,[0,.15,.3,.45,.6,.8,1])]).agg(n=('u','size'),imp=('imp','mean'),win=('w','mean'),roi=('u','mean')).round(3).to_string())
