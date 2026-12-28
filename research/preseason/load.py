import subprocess,gzip,json,collections,sys
R='/home/claude/nbaprops'
def load(l,ys):
    out=[]
    for y in ys:
        b=subprocess.run(['git','-C',R,'show',f'origin/lines-history:main/{l}/{y}.jsonl.gz'],capture_output=True).stdout
        if b: out+=[json.loads(x) for x in gzip.decompress(b).decode().splitlines()]
    return out
if __name__=='__main__':
    for l,ys in(('nfl',range(2022,2027)),('nba',range(2023,2028)),('mlb',range(2023,2027)),('nhl',range(2023,2028)),('wnba',range(2022,2027))):
        G=[g for g in load(l,ys) if g['type']==1]; 
        c=collections.Counter(); b=collections.Counter()
        for g in G:
            c[(g['season'],'all')]+=1; ks=[k for k in g if k not in('id','comp','date','season','type','name','status','state','teams')]
            bk=g.get('books') or g.get('odds') or g.get('lines') or []
            c[(g['season'],'odds' if bk else 'none')]+=1
        print(l,len(G),sorted(c.items()))
        e=[g for g in G if (g.get('books') or g.get('odds') or g.get('lines'))]
        if e: print(json.dumps(e[len(e)//2])[:2200])
