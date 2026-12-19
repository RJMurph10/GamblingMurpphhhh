/**
 * "[Big 12 logo] Tournament" / "[Big 12 logo] Championship", centered over a conference tournament game's
 * score, like the football title games' banner. The conference's name stands in where there's no logo.
 */
import { ConferenceMark } from "@/components/shared/ConferenceMark";
import { conferenceTourney } from "@/lib/shared/conference-tourney";

export function ConferenceTourneyBanner({ note }: { note?: string }) {
  const t = conferenceTourney(note);
  if (!t) return null;
  return (
    <div className="mb-3 flex items-center justify-center gap-2" title={note}>
      <span className="font-disp text-base font-semibold uppercase tracking-wide text-ink sm:text-lg">
        <ConferenceMark
          key={t.conference}
          name={t.conference}
          className="h-7 max-w-[5.5rem] sm:h-8 sm:max-w-[6.5rem]"
        />
      </span>
      <span className="font-disp text-base font-semibold uppercase tracking-[0.15em] text-ink sm:text-lg">
        {t.championship ? "Championship" : "Tournament"}
      </span>
    </div>
  );
}
