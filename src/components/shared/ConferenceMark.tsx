/**
 * A college conference shown by its logo (the Big Ten's, the SEC's...) where ESPN has one, else its name.
 * ESPN keeps conference logos by its football group id, so a conference is matched by name (the same
 * names in football and basketball); the dark-background logo is tried first, then the standard one,
 * then the name in text.
 */
import { useState } from "react";

/** ESPN football group ids of the conferences with logos, by the names and short names sites use. */
const LOGO_IDS: [RegExp, string][] = [
  [/^(acc|atlantic coast)/, "1"],
  [/^(big ?12|big twelve)/, "4"],
  [/^(big ?10|big ten|b1g)/, "5"],
  [/^(sec|southeastern)/, "8"],
  [/^pac-?12/, "9"],
  [/^(c-?usa|conference usa)/, "12"],
  [/^(mac|mid-american)/, "15"],
  [/^(mwc|mountain west)/, "17"],
  [/^(sun ?belt)/, "37"],
  [/^(aac|american)/, "151"],
];

/** Logos kept in public/logos/conferences (ESPN's dark-background ones are missing or don't show). */
const OWN = new Set(["12", "17", "37"]);

export function conferenceLogoId(name: string | undefined): string | undefined {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return undefined;
  return LOGO_IDS.find(([re]) => re.test(n))?.[1];
}

export function ConferenceMark({
  name,
  full,
  className = "h-5",
}: {
  /** What's shown when there's no logo ("Big East"). */
  name: string;
  /** The full name, also tried for a match ("Southeastern Conference"). */
  full?: string;
  className?: string;
}) {
  const id = conferenceLogoId(name) ?? conferenceLogoId(full);
  const dark = id
    ? OWN.has(id)
      ? `/logos/conferences/${id}.png`
      : `https://a.espncdn.com/i/teamlogos/ncaa_conf/500-dark/${id}.png`
    : undefined;
  const light = id ? `https://a.espncdn.com/i/teamlogos/ncaa_conf/500/${id}.png` : undefined;
  const [src, setSrc] = useState(dark);
  if (!src) return <>{name}</>;
  return (
    <img
      src={src}
      alt={name}
      title={name}
      className={`inline-block w-auto max-w-[5rem] object-contain align-middle ${className}`}
      onError={() => setSrc(src === dark ? light : undefined)}
    />
  );
}
