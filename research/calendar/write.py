import pandas as pd,json,os,sys
b=pd.read_pickle('/home/claude/rs/past.pkl'); b=b[b.d>='2022-08-01']; out={}
for (l,d),g in b.groupby(['l','d']): out.setdefault(l,{})[d]=[int((g.v>0).sum()),int((g.v<0).sum()),int((g.v==0).sum()),round(float(g.u.sum()),2)]
F='/home/claude/nbaprops/src/data/shared/calendar-past.json'
if len(sys.argv)>1:
    for m in json.load(open(sys.argv[1])):
        if m['league'] in('mlb','wnba','clax','pll'): out.setdefault(m['league'],{}).update({d:[*r[:3],round(r[3],2)] for d,r in m['days'].items()})
out={l:dict(sorted(out[l].items())) for l in sorted(out)}
json.dump(dict(note="Backtest: today's star rules on past seasons at the lines saved then. [won, lost, pushed, units] by Eastern date. Built by research/calendar.",updated='2026-12-27',leagues=out),open(F,'w'),separators=(',',':')); print(os.path.getsize(F),{l:(len(v),min(v),max(v)) for l,v in out.items()})
