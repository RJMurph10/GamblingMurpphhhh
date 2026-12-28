# every logged NBA and men's college pick: the line on the board when it was logged (the first saved version's `latest`)
import json,subprocess,glob,os,re
H='/home/claude/bk/psh'; W='/home/claude/bk/pw'
G=lambda *a,c=H:subprocess.run(['git',*a],capture_output=True,text=True,cwd=c).stdout
subprocess.run(['git','fetch','-q'],cwd=W);subprocess.run(['git','reset','-q','--hard','origin/props-site'],cwd=W);subprocess.run(['git','pull','-q'],cwd=H); subprocess.run(['git','fetch','-q'],cwd=H)
sg=lambda n:'PK' if n==0 else (f'+{n:g}' if n>0 else f'{n:g}')
tot=0
for lg in('nba','cbb'):
    for f in sorted(glob.glob(f'{W}/picks/{lg}/20??-??-??.json')):
        d=json.load(open(f)); need={p['id']:p for p in d['picks'] if p['market'] in('total','spread') and p.get('tag') not in('steam','news') and 'opener' not in p}
        rel=f'picks/{lg}/'+os.path.basename(f); left=set(need); ch=0
        for h in G('log','--reverse','--format=%H','origin/props-site','--',rel).split():
            if not left: break
            try: v=json.loads(G('show',f'{h}:{rel}'))
            except Exception: continue
            for q in v['picks']:
                if q['id'] not in left: continue
                left.discard(q['id']); p=need[q['id']]; now=q.get('latest')
                if q.get('latestAt')!=q.get('firstSeen') or now is None or now==p['line']: continue
                home=p['pick'].split(' ')[0]==p['game'].split(' @ ')[1]
                p['opener']=p['line']; p['line']=now
                p['pick']=(f"{p['pick'].split(' ')[0]} {now:g}" if p['market']=='total' else f"{p['pick'].split(' ')[0]} {sg(now if home else -now)}")
                ch+=1
        if ch: open(f,'w').write(json.dumps(d,indent=1,ensure_ascii=False)); tot+=ch
print('picks moved to the number that was there',tot)
