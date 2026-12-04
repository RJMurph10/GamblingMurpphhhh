/** The Markets tab's switch between its model view and "All lines" (every book's lines). */
export function MarketsViewTabs({
  view,
  onChange,
  first,
}: {
  view: "model" | "lines";
  onChange: (v: "model" | "lines") => void;
  first: string;
}) {
  return (
    <div
      className="grid grid-cols-2 gap-1 rounded-lg border border-line/10 p-1"
      role="tablist"
      aria-label="Markets view"
    >
      {(
        [
          ["model", first],
          ["lines", "All lines"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-2 py-2.5 font-disp text-xs font-semibold uppercase tracking-wider transition-colors sm:text-sm ${view === v ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
