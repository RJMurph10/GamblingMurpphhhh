import sys,warnings;warnings.filterwarnings('ignore');sys.path.insert(0,'/tmp/po')
import pandas as pd,numpy as np
from m import cl
O=pd.read_pickle('/tmp/po/out.pkl')
def line(l,x,c):
    r=x[~x.post&c];p=x[x.post&c]
    if len(p)<25:return
    m,s=cl(p,'res');u,us=cl(p,'under')
    z=(u-r.under.mean())/max(us,1e-6)
    er=' '.join(f"{100*p[p.season.between(a,b)].under.mean():.0f}" for a,b in((1999,2007),(2008,2016),(2017,2025)))
    print(f"{l:62s} n {len(p):4d} {100*m/p.pred.mean():+6.1f}% under reg {100*r.under.mean():.0f} post {100*u:.0f} z {z:+.1f} eras {er}")
K=['QB passing yards','QB attempts','QB completions','QB passing TDs','QB interceptions','QB carries (all)','RB rushing yards (10+)','RB carries (10+ a game)','RB receiving yards (2+)','RB catches (2+)','WR receiving yards (3+)','WR catches (3+)','Top WR receiving yards (5+)','TE receiving yards (2.5+)','TE catches (2.5+)','Tackles + assists (4.5+)','Field goals made','Sacks (0.5+ a game)']
for k in K:
    x=O[k];print('==',k)
    for l,c in(('fav',x.spr>0),('dog',x.spr<0),('dog 6+',x.spr<=-6),('fav 6+',x.spr>=6),('home',x.home==1),('road',x.home==0),('WC',(x.game_type=='WC')|~x.post),('DIV',(x.game_type=='DIV')|~x.post),('CON/SB',x.game_type.isin(['CON','SB'])|~x.post),('off bye',x.rest>=12),('total 47+',x.total_line>=47),('total <=42',x.total_line<=42)):line(k+', '+l,x,c)
