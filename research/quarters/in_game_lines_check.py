import pandas as pd,numpy as np,t3
for lg in('nfl','ncaaf','nba','ncaab'):
    d=t3.load(lg);d['T']=d.h+d.a;print('==',lg,'does the line sit closer to the result than the opener did? slope of (result-opener) on (line-opener); pregame moves run about 0.3-1.0, in-game ones cut the miss sharply')
    for (p,s),g in d.groupby(['per','season']):
        o=[]
        for b in('dk','fd','co'):
            z=g[g[b+'_t'].notna()&g.op_t.notna()&g.dk_t.notna()];
            if len(z)<60: continue
            big=(z[b+'_t']-z.op_t).abs()>=2;o.append(f"{b}: miss {np.mean((z['T']-z[b+'_t']).abs()):.2f} vs open {np.mean((z['T']-z.op_t).abs()):.2f}, moved 2+ {big.mean():.0%} corr {np.corrcoef(z[b+'_t']-z.op_t,z['T']-z.op_t)[0,1]:+.2f}")
        print(' ',p,s,' | '.join(o))
