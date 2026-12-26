from grade import *; LS=pd.read_pickle('LS.pkl'); K=pd.read_pickle('N_known.pkl'); HR=pd.read_pickle('HR.pkl'); LN=pd.read_pickle('LN.pkl'); g=set(HR.gid); G=set(pd.read_pickle('N_hr_known.pkl').gid)
F=HR.sort_values('at').drop_duplicates(['gid','aid','mkt']); F=F[F.gid.isin(G)]; N=K[K.gid.isin(G)]; MK=['Rebounds','Assists','Blocks']
for l,x in(('site saved opener',LS[(LS.s=='2026-27')&LS.gid.isin(G)]),("snapshot's own 'open' field",LN[(LN.s=='2026-27')&(LN.when=='open')&LN.gid.isin(G)]),('first line our log saw',F)):
    y=walk(LS,K,MK,('2026-27',),N,x); y=y[(y.e>.01)&(y.side=='under')]; print(l); [rep('  '+m,q) for m,q in y.groupby('mkt')]
a=LS[(LS.s=='2026-27')].merge(F,on=['gid','aid','mkt'],suffixes=('','_f')); a=a[a.mkt.isin(MK)]; 
for m,q in a.groupby('mkt'): print(m,len(q),'same line',round((q.line==q.line_f).mean()*100),'% line lower by first look',round((q.line_f<q.line).mean()*100),'higher',round((q.line_f>q.line).mean()*100),'under price same',round((q.u==q.u_f)[q.line==q.line_f].mean()*100),'% change in under chance',round((imp(q.u_f)-imp(q.u))[q.line==q.line_f].mean()*100,2))
print('games by season start: site games not in hourly',LS[(LS.s=='2026-27')&~LS.gid.isin(G)].gid.nunique()); y=walk(LS,K,MK,('2026-27',),K[~K.gid.isin(G)],LS[(LS.s=='2026-27')&~LS.gid.isin(G)]); y=y[(y.e>.01)&(y.side=='under')]; [rep('  other games '+m,q) for m,q in y.groupby('mkt')]
