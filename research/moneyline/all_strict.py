exec(open('scan.py').read().split("if __name__=='__main__':")[0])
q=ALL['CBASE']; q.loc[:,['mlh_c','mla_c']]=np.nan; ALL['CBASE']=q[q.s>=2024]
FE={}
def prep(k,w):
    if (k,w) in FE: return FE[k,w]
    G=ALL[k].copy()
    if w=='o': G['sp']=np.nan   # the saved spread is the closing one
    G=G[G['mlh_'+w].notna()|True]; D=feats(G,k,w); FE[k,w]=(D,conds(D,k)); return FE[k,w]
if __name__=='__main__':
    print('STRICT: best rules by old seasons only, then graded once on the new ones (winning record required on old)')
    for k,w in(('NFL','c'),('CFB','c'),('NBA','c'),('NHL','o'),('NHL','c'),('MLB','c'),('MLB','o'),('MLBold','c'),('CBB','c'),('WCBB','c'),('WNBA','c'),('CLAX','c'),('CBASE','o')):
        D,C=prep(k,w); ss=sorted(D.s.unique()); sz=D.groupby('s').size(); cut=np.searchsorted(np.cumsum(sz[ss].values),.6*len(D)); cut=min(max(cut,1),len(ss)-2) if len(ss)>2 else 0; old=(D.s<=ss[cut]).values; ml=D.ml.values;u=D.u.values;wn=D.win.values; R=[]; n=list(C)
        for zn in('fav -300 to -150','near even -150 to +120','any -250 to +150','dog +100 to +180'):
            a,b=Z[zn]; z=(ml>=a)&(ml<=b)
            for i,x in enumerate(n):
                for y in [None]+n[i+1:]:
                    m=z&C[x]; m=m if y is None else m&C[y]; o=m&old; c=o.sum()
                    if c<60 or (m&~old).sum()<20: continue
                    uu=u[o]; 
                    if wn[o].mean()<=.5 or uu.mean()<.04: continue
                    R.append((uu.sum()/(uu.std()*c**.5),zn,x,y,m))
        R.sort(key=lambda r:-r[0]); kept=[]
        for r in R:
            if all((r[4]&q[4]).sum()/min(r[4].sum(),q[4].sum())<.5 for q in kept): kept.append(r)
            if len(kept)==15: break
        for top in(5,15):
            t=kept[:top]; al=np.concatenate([u[r[4]&~old] for r in t]) if t else np.array([0]); uni=np.zeros(len(u),bool)
            for r in t: uni|=r[4]&~old
            print(f"{k:6}{w} top {top:2}: new seasons {ss[cut+1]}+ {(u[uni]>0).sum()}-{(u[uni]<0).sum()} {u[uni].sum():+.1f}u {100*u[uni].mean():+.1f}% | rules that won again {sum(u[r[4]&~old].sum()>0 for r in t)}/{len(t)}")
