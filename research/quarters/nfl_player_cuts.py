import pandas as pd,numpy as np,itertools
A=pd.read_pickle('/tmp/q/nfr.pkl');A=A[(A.season==2025)&(A.book=='ESPN BET')];B=pd.read_pickle('/tmp/q/nfr26.pkl');U=pd.read_pickle('/tmp/q/nfr.pkl');U=U[U.season==2026]
S=pd.read_pickle('/tmp/q/nfs.pkl');S['q1']=S.y1;S['h1']=S.y1+S.y2;S['g']=S.y1+S.y2+S.y3+S.y4;S['t']=S.at1+S.at2+S.at3+S.at4
S=S.sort_values(['season','week'])
# season/career to date before the game, per player-kind
g=S.groupby(['id','k']);
for c in('q1','h1','g','at1','t'): S['c_'+c]=g[c].cumsum()-S[c]
S['cn']=g.cumcount();g2=S.groupby(['id','k','season'])
for c in('q1','h1','g'): S['s_'+c]=g2[c].cumsum()-S[c]
S['sn']=g2.cumcount()
G=pd.read_csv('/home/claude/nfv/games.csv').set_index('game_id')
F=S.set_index(['game_id','id','k'])[['posteam','defteam','c_q1','c_h1','c_g','c_at1','c_t','cn','s_q1','s_h1','s_g','sn']]
def prep(X):
    X=X.join(F,on=['game','id','k']);X=X[X.cn>=6].copy();lg=S.groupby('k')[['q1','h1','g']].sum();
    X['home']=X.posteam==X.game.map(G.home_team);sp=X.game.map(G.spread_line);X['fav']=np.where(X.home,sp,-sp);X['tot']=X.game.map(G.total_line)
    for p in('q1','h1'):
        i=X.per==p; sh=lg[p]/lg.g; base=X.loc[i,'k'].map(sh);k0={'rush':120,'rec':150,'pass':900}
        w=X.loc[i,'k'].map(k0);X.loc[i,'early']=((X.loc[i,'c_'+p]+w*base)/(X.loc[i,'c_g']+w))/base
        X.loc[i,'avg']=(X.loc[i,'s_'+p]+3*X.loc[i,'c_'+p]/X.loc[i,'cn'])/(X.loc[i,'sn']+3)
    X['rat']=X.avg/X.line.clip(lower=.5);return X
pay=lambda p:np.where(p>0,p/100,100/np.abs(p))
def roi(X,side):
    p=X[side].astype(float);X=X[p.notna()];p=p[p.notna()];win=(X.act>X.line) if side=='o' else (X.act<X.line);push=X.act==X.line
    r=np.where(push,0,np.where(win,pay(p),-1));return len(r),win.sum(),(~win&~push).sum(),r.sum(),r.mean() if len(r) else np.nan
A=prep(A[A.when=='cur']);
def one(b): return prep(b)
Bd=B[(B.when=='cur')&B.o.notna()&B.u.notna()];Bd=Bd[Bd.book.isin(['draftkings','fanduel','espnbet'])];Bd=Bd.sort_values('book').drop_duplicates(['game','id','k','per']);B1=prep(Bd)
UU=U[(U.when=='cur')&(U.nl==1)].copy();UU['o']=UU.u=-115;UU=prep(UU)
CU={'all':lambda x:x.line>-1,'early 1.15+':lambda x:x.early>1.15,'early <.87':lambda x:x.early<.87,'avg/line>1.3':lambda x:x.rat>1.3,'avg/line<.8':lambda x:x.rat<.8,'home':lambda x:x.home==1,'road':lambda x:x.home==0,'fav 3+':lambda x:x.fav>=3,'dog 3+':lambda x:x.fav<=-3,'tot 47+':lambda x:x.tot>=47,'tot<43':lambda x:x.tot<43}
for per in('q1','h1'):
  for k in('rush','rec','pass'):
    for nm,f in CU.items():
        out=[]
        for D in(A,B1,UU):
            X=D[(D.per==per)&(D.k==k)];X=X[f(X)]
            for s in('o','u'): n,w,l,u,r=roi(X,s);out.append(f'{s} {w}-{l} {r:+.0%}')
        print(per,k,f'{nm:13}','| 2025',*out[:2],'| 2026 priced',*out[2:4],'| 2026 all@-115',*out[4:])
A.to_pickle('/tmp/q/A.pkl');B1.to_pickle('/tmp/q/B1.pkl')
# does a fast-start tendency last? odd vs even games, players with 300+ yards
for k in('rush','rec','pass'):
    x=S[S.k==k].copy();x['odd']=x.groupby(['id','season']).cumcount()%2;z=x.groupby(['id','season','odd'])[['q1','h1','g']].sum().unstack();z=z[(z['g']>(150 if k!='pass' else 900)).all(axis=1)]
    print(k,'share of yards in Q1, odd vs even games corr',round(np.corrcoef(z['q1'][0]/z['g'][0],z['q1'][1]/z['g'][1])[0,1],2),'1st half',round(np.corrcoef(z['h1'][0]/z['g'][0],z['h1'][1]/z['g'][1])[0,1],2),len(z))
p=pd.concat([pd.read_parquet(f'/home/claude/nfv/play_by_play_{y}.parquet',columns=['game_id','play_id','qtr','rusher_player_id','rushing_yards','qb_kneel','score_differential','down','ydstogo','yardline_100']) for y in(2023,2024,2025,2026)])
pos=pd.read_parquet('/home/claude/nfv/players.parquet').set_index('gsis_id').position;p=p[p.rusher_player_id.notna()&(p.qb_kneel!=1)&p.rushing_yards.notna()];p=p[p.rusher_player_id.map(pos)=='RB'].sort_values(['game_id','play_id']);p['n']=p.groupby(['game_id','rusher_player_id']).cumcount()+1;tot=p.groupby(['game_id','rusher_player_id']).n.transform('max');q=p[tot>=12]
print('RB with 12+ carries, yards per carry by carry number',q.groupby(pd.cut(q.n,[0,3,5,8,12,16,40])).rushing_yards.agg(['mean','size']).round(2).to_string());print('by quarter',q.groupby('qtr').rushing_yards.mean().round(2).to_dict())
q=q.assign(late=q.n>5);z=q.groupby(['rusher_player_id','late']).rushing_yards.agg(['mean','size']).unstack();z=z[(z['size']>100).all(axis=1)];d=(z['mean'][True]-z['mean'][False]);se=np.sqrt(36/z['size'][True]+36/z['size'][False]);print('backs',len(z),'gap late-early mean',d.mean().round(2),'sd',d.std().round(2),'expected from luck alone',se.mean().round(2));
nm=pd.read_parquet('/home/claude/nfv/players.parquet').set_index('gsis_id').display_name;d.index=d.index.map(nm);print(d.sort_values().round(1).tail(6).to_dict(),d.sort_values().round(1).head(6).to_dict())
