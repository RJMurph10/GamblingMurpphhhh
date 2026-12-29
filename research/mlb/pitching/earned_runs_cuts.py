exec(open('/tmp/ermore.py').read().split("med=B.p_k")[0])
print(ln(B)); a=B[(B.pr>=-150)&(B.cst>10)]; print('price -150 or better + 11 or more starts',ln(a)); print('dropped',ln(B[~((B.pr>=-150)&(B.cst>10))])); 
for p in(-130,-140,-150,-160): print(p,ln(B[B.pr>=p]))
for c in(5,10,15,20,30): print('starts >',c,ln(B[B.cst>c]),'| dropped',ln(B[B.cst<=c]))
