exec(open('mod.py').read().split("if __name__=='__main__':")[0])
W='/home/claude/xg/'
F=pd.concat([pd.read_pickle(W+f'F{y}.pkl') for y in range(2021,2028)]); Zx=pd.read_pickle(W+'Z.pkl'); F['date']=F.gid.map(Zx.date); F=F[F.date.notna()].sort_values(['date','gid']).reset_index(drop=True); F['on']=F.xf-F.xa
c=['ish','ix','ig','tpp','t','iso','on']; g=F.groupby('id')
for a,nm_ in((.12,'f'),(.03,'s')):
    q=g[c].apply(lambda d:d.ewm(alpha=a,min_periods=5).mean().shift()).reset_index(level=0,drop=True)
    for k in c: F[f'x{nm_}_{k}']=q[k]
F['fin']=(F.xs_ig-F.xs_ix); xc=[k for k in F.columns if k[:3] in('xf_','xs_')]+['fin']
F['g']=F.gid.astype(int); R=R.merge(F.rename(columns={'id':'pid'})[['g','pid']+xc],on=['g','pid'],how='left'); print('matched',R.xs_ix.notna().mean().round(3))
B2=pd.read_pickle(W+'B2.pkl').set_index('gid'); mu=pd.read_pickle(W+'mu.pkl').set_index('gid').mu; V,_=pd.read_pickle(W+'V.pkl'); wp_=pd.Series(V['base'].values,index=pd.read_pickle(W+'B2.pkl').gid.values)
T=[]
for me,op_,sd in(('h','a',1.),('a','h',0.)):
    T.append(pd.DataFrame(dict(g=Zx.index.astype(int),home=sd,t_x=Zx[f'{me}_x_0.04'],t_x5=Zx[f'{me}_x5a_0.03'],t_sog=Zx[f'{me}_sog_0.04'],t_f5=Zx[f'{me}_f5a_0.04'],t_xp=Zx[f'{me}_xp_0.02'],t_pen=Zx[f'{me}_pen_0.02'],o_x=Zx[f'{op_}_x_0.04'],o_sog=Zx[f'{op_}_sog_0.04'],o_f5=Zx[f'{op_}_f5a_0.04'],o_xp=Zx[f'{op_}_xp_0.02'],o_pen=Zx[f'{op_}_pen_0.02'],o_gk=Zx[f'{op_}_gke'],gkq=Zx[f'{me}_gke'],mu=Zx.index.map(mu).values,win=(lambda w:w if sd else 1-w)(np.array(Zx.index.map(wp_),float)))))
T=pd.concat(T); tc=[k for k in T.columns if k not in('g','home')]; R=R.merge(T,on=['g','home'],how='left'); Q=Q.merge(T,on=['g','home'],how='left')
X0=dict(SK); FM=FM+['xf_tpp','xs_tpp','xf_t','win']
SK={'Shots on goal':X0['Shots on goal']+['xf_ish','xs_ish','xf_iso','xs_iso','xf_tpp','xs_ix','t_sog','t_f5','t_pen','win'],'Points':X0['Points']+['xf_ix','xs_ix','xs_on','xf_tpp','xs_tpp','t_x','t_xp','t_pen','o_gk','win','mu'],'Assists':X0['Assists']+['xs_on','xf_tpp','xs_tpp','t_x','t_xp','t_pen','o_gk','win','mu'],'Goals':X0['Goals']+['xf_ix','xs_ix','fin','xf_ish','xf_tpp','t_x','t_xp','t_pen','o_gk'],'Hits':X0['Hits'],'Blocked shots':X0['Blocked shots']+['o_f5','o_sog','win','o_pen']}
FG=FG+['o_sog','o_f5','o_x','t_sog','win','gkq','o_pen','mu']
if __name__=='__main__':
    N,G=go(); N.to_pickle('x/N.pkl'); G.to_pickle('x/G.pkl'); O=pd.read_pickle('N.pkl'); OG=pd.read_pickle('G.pkl')
    j=N.merge(O[['g','pid']+['n_'+k for k in SK]],on=['g','pid'],suffixes=('','_old')); j=j[j.em>=14]
    for k in SK:
        dev=lambda m,a:2*np.mean(np.where(a>0,a*np.log(np.maximum(a,1e-9)/m),0)-(a-m))
        print(f'{k:15} miss old',round(dev(j['n_'+k+'_old'],j['a_'+k]),5),'new',round(dev(j['n_'+k],j['a_'+k]),5),{y:round(100*(dev(q['n_'+k+'_old'],q['a_'+k])/dev(q['n_'+k],q['a_'+k])-1),2) for y,q in j.groupby('s')},'% better')
    jj=G.merge(OG[['g','pid','n_Saves']],on=['g','pid'],suffixes=('','_old')); print('Saves rmse old',round(((jj.n_Saves_old-jj.a_Saves)**2).mean()**.5,3),'new',round(((jj.n_Saves-jj.a_Saves)**2).mean()**.5,3))
