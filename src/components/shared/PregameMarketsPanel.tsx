/**
 * The Markets tab's pregame model panel, shared by the NFL and NBA pages (data:
 * src/components/nfl/PregameModelPanel.tsx, src/components/nba/NbaPregamePanel.tsx): who wins (the
 * donut), and how likely every final margin and total is around the spread and the total (bars,
 * alternate lines). Presentational only.
 */
import { BookLogo } from "@/components/shared/BookLogo";
import { useState, type ReactNode } from "react";
import { Panel, PredictorDonut } from "@/components/shared/booth";
import { split, type Outcome, type PregameView } from "@/lib/shared/pregame";

/** One team as the panel shows it. */
export interface PregameSide {
  abbr: string;
  /** Brand color, #rrggbb. */
  color: string;
  logo: ReactNode;
}

/** The league's footnotes. */
export interface PregameNotes {
  /** Under the donut when the win chance comes from the moneyline. */
  moneyline: string;
  /** Under the donut when no line is posted (projected spread). */
  projected: string;
  /** Under the donut when only a spread is posted. */
  spreadOnly: string;
  /** Under the bars: how the tables were built. */
  outcomes: (kind: "margin" | "total") => string;
  /** Added in front when the bars use a projected line. */
  projectedLine: string;
}

type Market = "moneyline" | "spread" | "total";

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const signed = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "PK");
const americanText = (ml: number | null) =>
  ml == null ? "—" : ml > 0 ? `+${ml}` : `−${Math.abs(ml)}`;

/**
 * A team color light enough to read as a bar on the dark panel: dark brand colors (navy, brown) are
 * lifted to 55% lightness with their hue kept. Identity is also in every label.
 */
function readableOnDark(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (l >= 0.45) return hex;
  const d = max - min;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return hslHex((h * 60 + 360) % 360, Math.max(sat, 0.35), 0.55);
}

/** #rrggbb for a hue (degrees), saturation and lightness (0-1). */
function hslHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return `#${[r, g, b]
    .map((v) =>
      Math.round((v + m) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Whether two brand colors are too alike to tell apart as bars (RGB distance under ~60 of 441). */
function closeColors(a: string, b: string): boolean {
  const rgb = (hex: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return false;
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 60;
}

export function PregameMarketsPanel({
  view,
  loading,
  away,
  home,
  notes,
  source,
}: {
  view: PregameView | null;
  loading: boolean;
  away: PregameSide;
  home: PregameSide;
  notes: PregameNotes;
  /** Where the posted line came from, e.g. "DraftKings via ESPN" (shown under the lines). */
  source?: string;
}) {
  // the donut in colors that read on the dark panel and never alike: dark brand colors are lifted, and
  // two teams in near-identical colors (or with no saved color) get the away side in light grey
  const donutHome = { ...home, color: readableOnDark(home.color) };
  const donutAway = {
    ...away,
    color: closeColors(readableOnDark(home.color), readableOnDark(away.color))
      ? "var(--ink)"
      : readableOnDark(away.color),
  };
  const [market, setMarket] = useState<Market>("moneyline");
  const homeLine = view?.homeFavoredBy != null ? -view.homeFavoredBy : null;

  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/15 pb-3">
        <h2 className="font-disp text-xl font-bold uppercase tracking-tight">Pregame model</h2>
        {view ? (
          <div className="text-right text-xs text-mute">
            <div>
              Spread:{" "}
              <span className="font-mono font-semibold text-foreground">
                {homeLine == null
                  ? "—"
                  : homeLine <= 0
                    ? `${home.abbr} ${signed(homeLine)}`
                    : `${away.abbr} ${signed(-homeLine)}`}
              </span>
            </div>
            {view.homeMoneyline != null || view.awayMoneyline != null ? (
              <div className="mt-1">
                ML:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {away.abbr} {americanText(view.awayMoneyline)} / {home.abbr}{" "}
                  {americanText(view.homeMoneyline)}
                </span>
              </div>
            ) : null}
            <div className="mt-1">
              Total:{" "}
              <span className="font-mono font-semibold text-foreground">{view.total ?? "—"}</span>
            </div>
            {view.source === "projected" ? (
              <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-faint">
                Projected · no line posted yet
              </div>
            ) : source ? (
              <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-faint">
                Lines: <BookLogo book={source} textFallback={false} size={12} className="mx-1" />
                {source}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-line/10 p-1"
        role="tablist"
        aria-label="Market"
      >
        {(
          [
            ["moneyline", "Moneyline"],
            ["spread", "Spread"],
            ["total", "Total"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={market === k}
            onClick={() => setMarket(k)}
            className={`rounded-md px-2 py-2.5 font-disp text-xs font-semibold uppercase tracking-wider transition-colors sm:text-sm ${market === k ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
          Loading the model…
        </p>
      ) : !view ? (
        <p className="py-10 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
          The model has no line for this game yet
        </p>
      ) : market === "moneyline" ? (
        <>
          <PredictorDonut
            bare
            predictor={
              view.homeWin == null
                ? undefined
                : { home: view.homeWin * 100, away: (1 - view.homeWin) * 100 }
            }
            away={donutAway}
            home={donutHome}
            empty="No moneyline or spread for this game yet"
          />
          <p className="mt-4 text-xs text-mute">
            {view.winFrom === "moneyline"
              ? notes.moneyline
              : view.source === "projected"
                ? notes.projected
                : notes.spreadOnly}
          </p>
        </>
      ) : market === "spread" ? (
        <OutcomeChart
          kind="margin"
          rows={view.margins}
          line={view.homeFavoredBy}
          away={away}
          home={home}
          projected={view.source === "projected"}
          notes={notes}
        />
      ) : (
        <OutcomeChart
          kind="total"
          rows={view.totals}
          line={view.total}
          away={away}
          home={home}
          projected={view.source === "projected"}
          notes={notes}
        />
      )}
    </Panel>
  );
}

/** How a final result reads: "KC by 3", "Tie", "44 points". */
function resultText(kind: "margin" | "total", v: number, away: PregameSide, home: PregameSide) {
  if (kind === "total") return `${v} points`;
  return v === 0 ? "Tie" : v > 0 ? `${home.abbr} by ${v}` : `${away.abbr} by ${-v}`;
}

/**
 * Bars for every final home margin (or total) with its chance, colored by which side of the line it
 * lands on, the line marked, and the cover / push / other-side split above.
 */
function OutcomeChart({
  kind,
  rows,
  line,
  away,
  home,
  projected,
  notes,
}: {
  kind: "margin" | "total";
  rows: Outcome[];
  line: number | null;
  away: PregameSide;
  home: PregameSide;
  projected: boolean;
  notes: PregameNotes;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (line == null || !rows.length)
    return (
      <p className="py-10 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
        No {kind === "margin" ? "spread" : "total"} for this game yet
      </p>
    );
  // the outcomes worth drawing: chances of 0.2%+, within 40 points of the line
  // how spread out the results are (NFL margins ~13 points, NHL ~2.5 goals) sets the chart's minimum
  // width and the alternate lines' steps
  const mean = rows.reduce((a, r) => a + r.value * r.p, 0);
  const sd = Math.sqrt(rows.reduce((a, r) => a + (r.value - mean) ** 2 * r.p, 0));
  const reach = Math.max(3, Math.ceil(0.8 * sd));
  const visible = rows.filter((r) => r.p >= 0.002 && Math.abs(r.value - line) <= 40);
  const lo = Math.min(Math.ceil(line) - reach, ...visible.map((r) => r.value));
  const hi = Math.max(Math.floor(line) + reach, ...visible.map((r) => r.value));
  const shown = rows.filter((r) => r.value >= lo && r.value <= hi);
  const max = Math.max(...shown.map((r) => r.p));
  const s = split(rows, line);
  const homeLine = -line;
  const isMargin = kind === "margin";
  // colors carry identity only; every number is in text beside a label
  const aboveColor = isMargin ? readableOnDark(home.color) : "var(--win)";
  // two teams in near-identical colors (crimson vs crimson): the away side goes grey
  const belowColor = isMargin
    ? closeColors(home.color, away.color)
      ? "var(--mute)"
      : readableOnDark(away.color)
    : "var(--loss)";
  const half = line % 1 !== 0;
  const labels = isMargin
    ? {
        above: `${home.abbr} ${signed(homeLine)} covers`,
        below: `${away.abbr} ${signed(-homeLine)} covers`,
      }
    : { above: `Over ${line}`, below: `Under ${line}` };

  const W = 600;
  const H = 180;
  const pad = 16;
  const n = hi - lo + 1;
  const step = W / n;
  const x = (v: number) => (v - lo) * step;
  const y = (p: number) => H - pad - (p / max) * (H - pad * 2);
  const hovered = hover == null ? null : shown.find((r) => r.value === hover);

  // alternate lines around the posted one (table view of the same numbers)
  const alts = (sd < 5 ? [-2, -1, 0, 1, 2] : [-7, -3, 0, 3, 7]).map((d) => line + d);
  // no Push column when none of these lines can push (all half points)
  const altPush = alts.some((a) => a % 1 === 0);

  return (
    <div className="mt-4">
      {/* a half-point line can't push, so it's just the two sides; whole numbers can land on the line */}
      <div className={`grid gap-2 text-center ${half ? "grid-cols-2" : "grid-cols-3"}`}>
        <Stat label={labels.below} value={pct(s.below)} color={belowColor} />
        {half ? null : <Stat label="Push" value={pct(s.on)} color="var(--ink)" />}
        <Stat label={labels.above} value={pct(s.above)} color={aboveColor} />
      </div>

      <div className="relative mt-4">
        <svg
          viewBox={`0 0 ${W} ${H + 18}`}
          className="h-48 w-full sm:h-56"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Chance of each final ${isMargin ? "margin" : "total"}`}
          onMouseLeave={() => setHover(null)}
        >
          <line
            x1={0}
            x2={W}
            y1={H - pad}
            y2={H - pad}
            stroke="currentColor"
            strokeOpacity={0.15}
          />
          {shown.map((r) => {
            const top = y(r.p);
            const color = r.value > line ? aboveColor : r.value < line ? belowColor : undefined;
            const bw = Math.max(1, step - 2);
            return (
              <g
                key={r.value}
                onMouseEnter={() => setHover(r.value)}
                onClick={() => setHover(r.value)}
              >
                {/* hit target: the whole column */}
                <rect x={x(r.value)} y={0} width={step} height={H} fill="transparent" />
                <rect
                  x={x(r.value) + 1}
                  y={top}
                  width={bw}
                  height={Math.max(0.5, H - pad - top)}
                  rx={Math.min(2, bw / 2)}
                  fill={color ?? "var(--ink)"}
                  fillOpacity={hover == null || hover === r.value ? 0.9 : 0.35}
                />
              </g>
            );
          })}
          {/* the line */}
          <line
            x1={x(line) + step / 2}
            x2={x(line) + step / 2}
            y1={pad / 2}
            y2={H - pad}
            stroke="currentColor"
            strokeOpacity={0.6}
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          {isMargin && lo <= 0 && hi >= 0 ? (
            <line
              x1={x(0) + step / 2}
              x2={x(0) + step / 2}
              y1={H - pad}
              y2={H - pad + 6}
              stroke="currentColor"
              strokeOpacity={0.5}
            />
          ) : null}
        </svg>
        {hovered ? (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-line/15 bg-panel2 px-2 py-1 text-xs shadow"
            style={{ left: `${((x(hovered.value) + step / 2) / W) * 100}%` }}
          >
            <div className="font-semibold text-foreground">
              {resultText(kind, hovered.value, away, home)}
            </div>
            <div className="font-mono text-mute">{pct(hovered.p)}</div>
          </div>
        ) : null}
        <div className="mt-1 flex justify-between font-mono text-[10px] uppercase tracking-wider text-faint">
          <span>{resultText(kind, lo, away, home)}</span>
          <span>{isMargin ? `${home.abbr} ${signed(homeLine)}` : `Total ${line}`}</span>
          <span>{resultText(kind, hi, away, home)}</span>
        </div>
      </div>

      <table className="mt-4 w-full text-xs">
        <caption className="label-mono mb-1 text-left">Alternate lines</caption>
        <thead className="text-mute">
          <tr>
            <th className="py-1 text-left font-normal">
              {isMargin ? `${home.abbr} line` : "Total"}
            </th>
            <th className="py-1 text-right font-normal">
              {isMargin ? `${home.abbr} covers` : "Over"}
            </th>
            {altPush ? <th className="py-1 text-right font-normal">Push</th> : null}
            <th className="py-1 text-right font-normal">
              {isMargin ? `${away.abbr} covers` : "Under"}
            </th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {alts.map((a) => {
            const t = split(rows, a);
            return (
              <tr
                key={a}
                className={`border-t border-line/10 ${a === line ? "text-foreground" : "text-mute"}`}
              >
                <td className="py-1">{isMargin ? signed(-a) : a}</td>
                <td className="py-1 text-right">{pct(t.above)}</td>
                {altPush ? <td className="py-1 text-right">{t.on ? pct(t.on) : "—"}</td> : null}
                <td className="py-1 text-right">{pct(t.below)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="mt-3 text-xs text-mute">
        {projected ? `${notes.projectedLine} ` : ""}
        {notes.outcomes(kind)}
      </p>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg bg-panel2 px-2 py-2">
      <div className="font-disp text-xl font-bold tabular-nums sm:text-2xl">{value}</div>
      <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-mute">
        {color ? (
          <span
            className="inline-block size-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: color }}
          />
        ) : null}
        <span className="truncate">{label}</span>
      </div>
    </div>
  );
}
