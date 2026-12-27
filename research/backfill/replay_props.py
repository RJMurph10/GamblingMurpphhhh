"""Fills days the live model-props job missed by running that same job as of each hour its lines were saved.

  python replay_props.py nba|nhl <props-site clone with history> <line-history clone> <from> <to> out.json
Only box scores from finished days, injury reports saved by then and that hour's lines are visible to the model.
"""
import glob, importlib.util, json, os, shutil, subprocess, sys, tempfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
JOB = os.path.join(HERE, "..", "..", "scripts", "model-props")
sys.path.insert(0, JOB)
league, site, lines, start, end, out = sys.argv[1:]
git = lambda *a: subprocess.run(["git", "-C", site, *a], capture_output=True, text=True, check=True).stdout
spec = importlib.util.spec_from_file_location("job", os.path.join(JOB, league + ".py"))
job = importlib.util.module_from_spec(spec)
spec.loader.exec_module(job)
if league == "nba":
    fit, kept = job.e.fit, []
    job.e.fit = lambda train: kept[0] if kept else kept.append(fit(train)) or kept[0]  # earlier seasons only: same every hour
    job.boxes = (lambda f, m={}: lambda *a: m.setdefault(0, None) or m.update({0: f(*a)}) or m[0])(job.boxes)
    load, box = job.e.load, []
    job.e.load = lambda p: (box[0] if box else box.append(load(p)) or box[0]).copy()

    hist, days = job.e.history, {}

    def history(box, **k):  # the same finished games all day
        d = str(box.dt.max())
        if d not in days:
            days.clear()
            days[d] = hist(box, **k)
        return days[d]

    job.e.history = history

    def listed_out(data, now):
        for f in sorted(glob.glob(os.path.join(data, "injuries", "nba", "*.json")), reverse=True):
            snaps = [s for s in (job.read(f) or {}).get("snapshots") or [] if job.when(s["at"]) <= now]
            if snaps:
                if (now - job.when(snaps[-1]["at"])).days >= 2:
                    return set()
                return {(job.e.norm(p[0]), p[1]) for p in snaps[-1]["players"].values() if p[3] == "Out"}
        return set()

    job.listed_out = listed_out
tmp = tempfile.mkdtemp()
os.makedirs(os.path.join(tmp, league))
shutil.copytree(os.path.join(site, league, "2026-27"), os.path.join(tmp, league, "2026-27"))
hours = [l.split() for l in git("log", "--reverse", "--format=%H %cI", "--", f"{league}/upcoming.json").splitlines()]
for sha, at in hours:
    t = datetime.fromisoformat(at).astimezone(timezone.utc)
    if not start <= t.strftime("%Y-%m-%dT%H:%M") <= end:
        continue
    with open(os.path.join(tmp, league, "upcoming.json"), "w") as f:
        f.write(git("show", f"{sha}:{league}/upcoming.json"))
    sys.argv = ["job", "--site", tmp, "--cache", os.path.join("/tmp", "boxes-" + league), "--now", t.strftime("%Y-%m-%dT%H:%M:%SZ")]
    if league == "nba":
        sys.argv += ["--data", os.path.join(lines, "data")]
    print(t, flush=True)
    job.main()
shutil.copy(os.path.join(tmp, league, "model-props.json"), out)
