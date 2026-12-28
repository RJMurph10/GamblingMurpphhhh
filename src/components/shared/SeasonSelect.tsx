/** The full-width accent bar of the season picker, also the game pages' Game Model Bets. */
export const ACCENT_BAR =
  "h-8 w-full cursor-pointer rounded-lg border border-acc/60 bg-acc px-8 text-center font-mono text-[11px] font-semibold uppercase tracking-wider text-black shadow-[0_0_16px_-8px_var(--color-acc)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function BarArrow({ open }: { open?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-black transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M5 7.5l5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The team pages' season picker: a full-width accent bar ("2025 Season"), NFL and NBA. */
export function SeasonSelect({
  label = "Season",
  value,
  onChange,
  options,
}: {
  /** What it picks, for screen readers. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative mb-4 w-full">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`appearance-none [text-align-last:center] ${ACCENT_BAR}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-panel text-foreground">
            {o.label}
          </option>
        ))}
      </select>
      <BarArrow />
    </div>
  );
}
