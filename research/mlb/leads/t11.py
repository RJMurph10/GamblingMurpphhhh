import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t8.py').read())
def ln(q):
    if len(q)<20: return f'n{len(q)}'
    c=q[q.pc.notna()]; return f'{(q.p>0).sum()}-{(q.p<0).sum()} {q.p.sum():+.1f}u {100*q.p.mean():+.1f}% ('+' '.join(f'{100*v.p.mean():+.0f}%/{len(v)}' for y,v in q.groupby('s'))+f') cl {100*c.pc.mean():+.1f}%'
def cuts(n,B,F):
    print(f'\n{n}: {ln(B)}')
    for l,k in F.items(): k=np.asarray(k); print(f'  {l:34s} keep {ln(B[k]):70s} | drop {ln(B[~k])}')
# one bullpen grade: average of the three box-score measures, each scaled
a=E2.s<2026
for c in('bw','bf','bera'): E2['z'+c]=(E2[c]-E2[c][a].mean())/E2[c][a].std()
E2['pen']=E2[['zbw','zbf','zbera']].mean(axis=1); 
for q in(.15,.2,.25,.3,.35,.4,.5): c=np.nanquantile(E2.pen[a],q); print('pen grade best',q,'day',ln(E2[(E2.pen<=c)&(E2.night==0)]),'| night',ln(E2[(E2.pen<=c)&(E2.night==1)]))
c=np.nanquantile(E2.pen[a],.25); D=E2[(E2.night==0)&(E2.pen<=c)].copy(); med=lambda col,q=.5:np.nanquantile(E2[col][a],q)
def FF(B): return {'line 2.5+':B.line>=2.5,'line 1.5 only':B.line<2,'-150 or better':B.pr>=-150,'-130 or better':B.pr>=-130,'-115 or better':B.pr>=-115,'home':B.home_==1,'lefty':B.lefty==1,'usually 16+ outs deep':B.p_depth>=med('p_depth'),'above-med strikeouts':B.p_k>=med('p_k'),'HR-prone (top half)':B.p_hr>=med('p_hr'),'pen rested':B.pen_use<med('pen_use'),'game total 8.5+':B.tot>=8.5,'favorite':B.mlwin>=.5,'weak bats (low half)':B.o_woba<=med('o_woba'),'below 80F':B.temp*10+72<80,'his ER avg at/above line':B.gapu<=0,'line not raised':~(B.lm>=1),'Apr-Jul':B.mon<=7}
cuts('2 GOOD PEN, DAY (box grade best 25%)',D,FF(D))
h=X[(X.mkt=='Hits allowed')&(X.side=='under')]; hh=h[(h.ps_inefficient)&(h.pr>=-200)].copy(); medh=lambda col,q=.5:np.nanquantile(h[col][h.s<2026],q)
def FH(B): return {'line 5.5+':B.line>=5,'line 4.5+':B.line>=4,'-150 or better':B.pr>=-150,'-130 or better':B.pr>=-130,'road':B.home_==0,'day':B.night==0,'below-med strikeouts':B.p_k<medh('p_k'),'below 67th pct strikeouts':B.p_k<medh('p_k',.67),'lefty':B.lefty==1,'better pen half':B.pen_woba<=medh('pen_woba'),'underdog':B.mlwin<.5,'his H avg below line':B.gapu>0,'weak bats':B.o_woba<=medh('o_woba'),'below 80F':B.temp*10+72<80,'game total 8.5+':B.tot>=8.5,'Apr-Jul':B.mon<=7,'line not raised':~(B.lm>=1),'high walks (top half)':B.p_bb>=medh('p_bb')}
cuts('3 WASTEFUL STARTER HITS ALLOWED UNDER',hh,FH(hh))
hh.to_pickle('hh.pkl'); D.to_pickle('D.pkl')
