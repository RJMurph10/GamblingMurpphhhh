exec(open('qb2.py').read().split("if __name__")[0])
s=pd.concat([pd.read_parquet(f'stats_player_week_{y}.parquet') for y in(2024,2025,2026)])
s=s[s.position=='QB'][['player_id','season','week','carries','attempts']]
D={k:g.sort_values('week') for k,g in s.groupby(['player_id','season'])}
R=c[~c.ishome].copy()
for mn in(0,1,10,15):
    def a(t):
        g=D.get((t.gsis_id,t.season)); 
        if g is None: return np.nan
        g=g[(g.week<t.week)&(g.attempts>=mn)]; return g.carries.mean() if len(g) else np.nan
    v=pd.Series([a(t) for t in R.itertuples()],index=R.index); print('att>=',mn,'strong',st(R[R.line<=v]),'\n   rest',st(R[~(R.line<=v)]))
