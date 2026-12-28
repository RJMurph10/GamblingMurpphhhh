/**
 * Live record (owner, Dec 28): every rule's picks made before their games, next to the backtest that earned its
 * stars, so a rule that only worked on paper shows up.
 */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import {
  liveRows,
  liveTotal,
  STATUS_TEXT,
  type LiveRow,
  type LiveStatus,
} from "@/lib/shared/live-check";
import { getLiveFile } from "@/lib/shared/review.functions";
import { LIVE_BETS, returnOf } from "@/lib/shared/star-tiers";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "Live record: picks made before the games" },
      {
        name: "description",
        content: "Every rule's live picks next to the backtest that earned its stars.",
      },
    ],
  }),
  component: LivePage,
});

const signed = (n: number) => `${n >= 0.05 ? "+" : n <= -0.05 ? "−" : ""}${Math.abs(n).toFixed(1)}`;
const tone = (n: number) => (n >= 0.05 ? "text-win" : n <= -0.05 ? "text-loss" : "text-mute");
const TONES: Record<LiveStatus, string> = {
  losing: "text-loss",
  behind: "text-loss",
  early: "text-mute",
  ok: "text-win",
  none: "text-faint",
};
const ORDER: LiveStatus[] = ["losing", "behind", "ok", "early"];

function Tile({ label, value, note, cls }: Record<"label" | "value" | "note" | "cls", string>) {
  return (
    <Panel padded={false} className="px-3 py-3">
      <div className="font-mono text-[9px] uppercase text-faint">{label}</div>
      <div className={`mt-1 font-disp text-2xl font-bold tabular-nums ${cls}`}>{value}</div>
      <div className="font-mono text-[11px] text-mute">{note}</div>
    </Panel>
  );
}

function Row({ r }: { r: LiveRow }) {
  const n = r.won + r.lost;
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm">
          {r.stars ? <span className="mr-1 font-mono text-acc">{"★".repeat(r.stars)}</span> : null}
          {r.rule.name}
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-faint">
          {r.rule.league} · backtest {signed(100 * returnOf(r.rule))}%
        </p>
        <p className="mt-0.5 text-[11px]">
          <span className={TONES[r.status]}>{STATUS_TEXT[r.status]}</span>
          {r.clv ? (
            <span className="text-mute">
              {" "}
              · line moved our way {r.clv[0]}, against {r.clv[1]}
            </span>
          ) : null}
        </p>
      </div>
      <p className="shrink-0 text-right font-mono text-[12px] tabular-nums">
        {r.won}-{r.lost}
        <span className={`block text-[11px] ${tone(r.units)}`}>
          {signed(r.units)}u · {signed((100 * r.units) / n)}%
        </span>
      </p>
    </li>
  );
}

function List({ title, rows }: { title: string; rows: LiveRow[] }) {
  if (!rows.length) return null;
  const sorted = [...rows].sort(
    (a, b) =>
      ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.won + b.lost - (a.won + a.lost),
  );
  return (
    <Panel padded={false} className="mb-4">
      <PanelHeader title={title} aside={<span className="label-mono">{rows.length} rules</span>} />
      <ul className="divide-y divide-line/5">
        {sorted.map((r) => (
          <Row key={r.id} r={r} />
        ))}
      </ul>
    </Panel>
  );
}

function LivePage() {
  const q = useQuery({
    queryKey: ["live-file"],
    queryFn: () => getLiveFile(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const rows = liveRows(q.data);
  const stars = rows.filter((r) => r.stars && r.status !== "none");
  const tracked = rows.filter((r) => !r.stars && r.status !== "none");
  const waiting = rows.filter((r) => r.stars && r.status === "none");
  const t = liveTotal(stars);
  const n = t.won + t.lost;
  const shop = q.data?.shop;
  if (!n)
    return (
      <>
        <PageTitle eyebrow="Best bets" title="Live record" />
        <Panel>
          <p className="py-4 text-center text-sm text-mute">
            {q.isLoading
              ? "Loading…"
              : "The live record couldn't be loaded. Try again in a minute."}
          </p>
        </Panel>
      </>
    );
  return (
    <>
      <PageTitle eyebrow="Best bets" title="Live record" />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Tile
          label="★ live"
          value={`${signed(t.units)}u`}
          note={`${t.won}-${t.lost} · ${signed((100 * t.units) / n)}%`}
          cls={tone(t.units)}
        />
        <Tile
          label="Backtest pace"
          value={`${signed(t.expected)}u`}
          note={`same bets · ${signed((100 * t.expected) / n)}%`}
          cls="text-mute"
        />
        <Tile
          label="Line moved our way"
          value={t.moves ? `${Math.round((100 * t.toward) / t.moves)}%` : "—"}
          note={t.moves ? `${t.toward} toward, ${t.against} against` : "no closing lines yet"}
          cls={!t.moves ? "text-mute" : t.toward > t.against ? "text-win" : "text-loss"}
        />
        <Tile
          label="Best price is worth"
          value={shop?.bets ? `${signed(shop.best - shop.dk)}u` : "—"}
          note={shop?.bets ? `on ${shop.bets} ★ picks, vs DraftKings` : "counting from Dec 28"}
          cls={shop?.bets ? tone(shop.best - shop.dk) : "text-mute"}
        />
      </div>
      <p className="mb-4 text-xs leading-relaxed text-faint">
        Games played after each rule was set, 1 unit each. Game picks were saved beforehand. NBA and
        men&apos;s college picks logged before December 28 count at the opener, which was often gone
        by then, so those records are a little generous. Later ones count at the number still there.
        Some NFL prop picks from November were worked out from saved lines, not posted. Game lines
        without a saved price count at −110. A rule can be in for the season or just a few days.
        Under {LIVE_BETS} bets says little either way. After {LIVE_BETS}, a rule that&apos;s losing
        by more than bad luck explains loses a star by itself. Two rules can pick the same bet, so
        the total counts a few twice.{" "}
        <Link to="/stars" className="text-acc hover:underline">
          How stars work →
        </Link>
      </p>
      <List title="★ rules" rows={stars} />
      <List title="Tracked, no star" rows={tracked} />
      {waiting.length ? (
        <Panel padded={false} className="mb-4">
          <PanelHeader
            title="★ on a backtest only"
            aside={<span className="label-mono">{waiting.length} rules</span>}
          />
          <p className="px-4 pt-3 text-sm text-mute">
            No live picks yet: out of season, new, or not logged before now.
          </p>
          <ul className="px-4 py-3 text-[12px] text-mute">
            {waiting.map((r) => (
              <li key={r.id} className="py-0.5">
                <span className="text-faint">{r.rule.league}</span> · {r.rule.name}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}
