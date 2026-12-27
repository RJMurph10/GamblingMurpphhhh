exec(open('scan.py').read().split("if __name__=='__main__':")[0])
q=ALL['CBASE']; q.loc[:,['mlh_c','mla_c']]=np.nan; ALL['CBASE']=q[q.s>=2024]
FE={}
def prep(k,w):
    if (k,w) in FE: return FE[k,w]
    G=ALL[k].copy()
    if w=='o': G['sp']=np.nan   # the saved spread is the closing one
    G=G[G['mlh_'+w].notna()|True]; D=feats(G,k,w); FE[k,w]=(D,conds(D,k)); return FE[k,w]
