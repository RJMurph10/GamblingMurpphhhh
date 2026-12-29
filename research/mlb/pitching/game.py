import io,contextlib,os; os.chdir('/home/claude/mb')
with contextlib.redirect_stdout(io.StringIO()): exec(open('t10.py').read())
wrig=(d.wwi>=.5).values&(mo>=6); l1=A_&(L>=8.5)
def row(k): k=k&has&(yr>=2021); print({int(y):f'{(u[k&(yr==y)]>0).sum()}-{(u[k&(yr==y)]<0).sum()} {u[k&(yr==y)].sum():+.1f}' for y in range(2021,2027)}); k&=yr>=2022; print('  last five',(u[k]>0).sum(),(u[k]<0).sum(),u[k].sum().round(1))
row(l1); row(wrig); k=(l1|wrig)&has&(yr>=2021); g3=pd.read_pickle('G3.pkl').set_index('game_id'); 
out=d[k][['game_id','date','season','home','away','T','dk_o_tot','dk_o_un']].copy(); out['l1']=l1[k]; out['wr']=wrig[k]; out['u']=u[k]; out['new']=new[k]; out['espn']=g3.espn.reindex(out.game_id).values; out['start']=g3.start.reindex(out.game_id).values; out['L']=L[k]; out['un']=un[k]
print(out.new.groupby(out.season).mean(),out.espn.notna().groupby(out.season).mean()); print(out.tail(3).T); out.to_pickle('/home/claude/mp/gamebets.pkl')
