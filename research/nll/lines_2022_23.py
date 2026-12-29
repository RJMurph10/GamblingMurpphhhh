import json,math
G=json.load(open('/tmp/n23.json'))['games']
# week, away, home, home spread, dog price quoted at that number, total
L=[(1,'PHI','HFX',-1.5,-125,22.5),(1,'SD','NY',1.5,-130,23.5),(1,'ROC','GA',-2.5,-120,23.5),
(3,'PCL','LV',1.5,-105,23.5),(3,'ROC','ALB',-1.5,None,23.5),(3,'PHI','GA',-1.5,None,22.5),(3,'HFX','NY',1.5,-110,23.5),(3,'COL','PCL',1.5,None,None),
(5,'HFX','BUF',-1.5,None,24.5),(6,'BUF','GA',1.5,None,23.5),(6,'PCL','ROC',-1.5,110,22.5),(6,'TOR','NY',1.5,105,24.5),(6,'CGY','COL',-1.5,None,23.5),(6,'VAN','SD',-1.5,None,24.5),
(7,'ALB','HFX',-2.5,None,24.5),(8,'BUF','ROC',1.5,None,24.5),(8,'VAN','LV',1.5,None,22.5),(8,'TOR','PHI',1.5,None,22.5),(8,'NY','ALB',-1.5,None,24.5),
(9,'ROC','HFX',-1.5,None,23.5),(9,'BUF','PHI',2.5,None,None),(9,'BUF','NY',2.5,-125,23.5),(9,'TOR','CGY',1.5,None,23.5),(9,'SD','COL',1.5,None,23.5),(9,'PCL','VAN',1.5,None,22.5),
(10,'CGY','HFX',-1.5,105,24.5),(10,'ALB','PHI',-1.5,None,23.5),(10,'ROC','BUF',-1.5,None,23.5),(10,'SSK','VAN',2.5,None,24.5),(10,'COL','LV',2.5,-120,23.5),
(12,'CGY','VAN',1.5,None,None),(12,'SSK','SD',-1.5,None,None),(12,'LV','ALB',-1.5,None,23.5),(13,'ALB','GA',1.5,None,24.5),(13,'VAN','SSK',-2.5,None,25.5),
(15,'ALB','TOR',-2.5,None,23.5),(15,'PHI','NY',1.5,None,24.5),(15,'SD','SSK',1.5,None,24.5),(15,'VAN','LV',-1.5,None,24.5),(16,'SD','VAN',3.5,-125,24.5),
(18,'GA','HFX',-1.5,None,23.5),(18,'ROC','PHI',1.5,None,24.5),(21,'COL','SSK',1.5,None,22.5),(21,'PHI','ALB',1.5,None,21.5),(23,'ROC','BUF',-1.5,None,21.5),(23,'PCL','CGY',-1.5,None,21.5)]
R=[]
for w,a,h,s,p,t in L:
    c=[g for g in G if g['week']==w and g['away']['code']==a and g['home']['code']==h]
    assert len(c)==1,(w,a,h,len(c)); g=c[0]; A,H=g['away']['score'],g['home']['score']; dog='road' if s<0 else 'home'; m=(H-A+s)*(1 if s>0 else -1); R.append((w,a,h,s,p,t,A,H,dog,m>0))
def rec(q,D):
    u=[((100/-(p or D) if (p or D)<0 else p/100) if ok else -1) for *_,p,ok in q]; n=len(u); mu=sum(u)/n; sd=math.sqrt(sum((x-mu)**2 for x in u)/n)
    return f"{sum(x>0 for x in u)}-{sum(x<0 for x in u)} {sum(u):+.1f}u {100*mu:+.1f}% +-{196*sd/n**.5:.0f}"
print(len(R),'games')
for d in('road','home'):
    q=[(r[4],r[9]) for r in R if r[8]==d]; print(d,'dogs',rec(q,-125),'| at -150',rec(q,-150),'| at -140',rec(q,-140))
print('road by half',rec([(r[4],r[9]) for r in R if r[8]=='road' and r[0]<=9],-125),rec([(r[4],r[9]) for r in R if r[8]=='road' and r[0]>9],-125)); print([(r[0],f'{r[1]}+{-r[3]}@{r[2]}',f'{r[6]}-{r[7]}',r[9]) for r in R if r[8]=='road'])
o=[(r[6]+r[7],r[5]) for r in R if r[5]]; print('overs',sum(a>b for a,b in o),'unders',sum(a<b for a,b in o))
# whole rule with it
imp=lambda w,l:100*w/(w+l)
q=[(r[4],r[9]) for r in R if r[8]=='road']; w=sum(x[1] for x in q); print('rule 92-54 +19.5 ->',92+w,54+len(q)-w)
json.dump([dict(week=r[0],away=r[1],home=r[2],homeSpread=r[3],dogPrice=r[4],total=r[5]) for r in R],open('/home/claude/an/nll/lines-2022-23.json','w'))
