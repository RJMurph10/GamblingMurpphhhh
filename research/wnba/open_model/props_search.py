exec(open('/tmp/wx/load.py').read())
for m in MK:
    for s in(2025,2026):
        q=X[(X.mkt==m)&(X.s==s)&X.opn.notna()]; z=q[q.opn!=q.line]
        print(m,s,'moved',f'{len(z)}/{len(q)}','corr',round(np.corrcoef(z.line-z.opn,z.act-z.opn)[0,1],2),'mean abs move',round((z.line-z.opn).abs().mean(),2),'line miss vs opener miss',round((z.line-z.act).abs().mean(),2),round((z.opn-z.act).abs().mean(),2))
import collections
print('\n=== search on 2025 (and 2024), check on 2026')
X['b2b']=X.rest<1.6; X['aspr']=X.cs.abs(); X['fr']=X.l5/X.avg-1; X['mt']=X.l5_m-X.av_m; X['sh3']=X.av_a3
al={'3-pointers':'al_a3','Rebounds':'al_Rebounds','Assists':'al_Assists'}
X['opp']=np.nan
for m,c in al.items(): i=X.mkt==m; X.loc[i,'opp']=X.loc[i,c]
med=X.groupby(['mkt','s']).opp.transform('median'); X['oppr']=X.opp/med-1
Fs={'all':X.line>-1,'avg 10%+ below line':X.gap>=.10,'avg 20%+ below':X.gap>=.20,'avg 30%+ below':X.gap>=.30,'avg 10%+ above':X.gap<=-.10,'avg 20%+ above':X.gap<=-.20,
 'last5 20%+ above avg':X.fr>=.2,'last5 20%+ below avg':X.fr<=-.2,'minutes up 3+':X.mt>=3,'minutes down 3+':X.mt<=-3,'soft opp':X.oppr>=.04,'tough opp':X.oppr<=-.04,'home':X.home,'road':~X.home,'back to back':X.b2b,
 'spread 8+':X.aspr>=8,'spread <4':X.aspr<4,'total 168+':X.ct>=168,'total <160':X.ct<160,'plus money u':X.u>=100,'plus money o':X.o>=100,'starter':X.st==1,'bench':X.st==0,'line moved up':X.line>X.opn,'line moved down':X.line<X.opn,'30+ min':X.av_m>=30,'<24 min':X.av_m<24}
for l in(.5,1.5,2.5,3.5): Fs[f'line {l}']=X.line==l
ok=X.n>=5; R=[]; K=list(Fs)
for m in MK:
    for sd in('pu','po'):
        for i,a in enumerate(K):
            for b in K[i:]:
                q=X[(X.mkt==m)&ok&Fs[a]&Fs[b]]; 
                if a==b=='all': pass
                e=q[q.s<2026][sd]; t=q[q.s==2026][sd]
                if len(e)<60 or len(t)<30: continue
                R.append((m,sd,a if a==b else a+' & '+b,len(e),e.mean()*100,e.mean()/e.std()*len(e)**.5,len(t),t.mean()*100,t.mean()/t.std()*len(t)**.5))
R=pd.DataFrame(R,columns='mkt side rule n25 r25 t25 n26 r26 t26'.split()); R.to_pickle('R.pkl'); print(len(R),'rules')
for (m,s),q in R.groupby(['mkt','side']): 
    w=q[(q.r25>=8)&(q.t25>=1.5)]; print(f'{m:12}{s} passed 2025: {len(w)}, of those up in 2026: {(w.r26>0).sum()}, avg 2026 {w.r26.mean():+.1f}% vs all {q.r26.mean():+.1f}%')
print(R[(R.r25>=8)&(R.t25>=1.5)&(R.r26>=5)].sort_values('t26',ascending=False).head(25).round(1).to_string(index=False))
print('\n3s'); print(R[(R.mkt=='3-pointers')&(R.side=='pu')&~R.rule.str.contains('&')].round(1).to_string(index=False))
