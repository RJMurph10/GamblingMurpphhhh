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
  [/^(mwc?|mountain west)\b/, "17"],
  [/^(sun ?belt)/, "37"],
  [/^(aac|american)\b(?! east)/, "151"],
  // FCS football conferences that also play lacrosse and basketball (ESPN's FCS group ids)
  [/^(ivy|ivy league|the ivy league)\b/, "ivy"],
  [/^(nec|northeast)\b/, "25"],
  [/^(patriot)\b/, "patriot"],
  [/^(caa|coastal athletic|colonial athletic)\b/, "48"],
  [/^(big sky)\b/, "20"],
  [/^(mvfc|missouri valley football)\b/, "21"],
  [/^(socon|southern)\b/, "29"],
  [/^(southland)\b/, "30"],
  [/^(swac|southwestern athletic)\b/, "31"],
  [/^(meac|mid-eastern)\b/, "24"],
  [/^(ovc|ohio valley)\b/, "26"],
  [/^(big south)\b/, "40"],
  // conferences without football, by our own copies in public/logos/conferences/<name>.png (the owner's)
  [/^(big east)\b/, "big-east"],
  [/^(america east)\b/, "america-east"],
  [/^(a-?10|atlantic 10)\b/, "atlantic-10"],
  [/^(maac|metro|metro atlantic)\b/, "maac"],
  [/^(asun|atlantic sun)\b/, "asun"],
];

/** Our own logo copies with no ESPN version: tried as /logos/conferences/<name>.png, else the name. */
const OWN_ONLY = new Set([
  "big-east",
  "ivy",
  "patriot",
  "america-east",
  "atlantic-10",
  "maac",
  "asun",
]);

/** Logos kept in public/logos/conferences (ESPN's dark-background ones are missing or don't show). */
const OWN = new Set(["12", "17", "37"]);

/** No conference: an independent ("IND", "FBS Independents", "DI Independent") or none at all. */
export const isIndependent = (conf: string | undefined) =>
  !conf || /^((fbs|fcs|d-?i|division i)\s+)?(ind\.?|independents?)$/i.test(conf.trim());

export function conferenceLogoId(name: string | undefined): string | undefined {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return undefined;
  return LOGO_IDS.find(([re]) => re.test(n))?.[1];
}

function logoUrl(id: string | undefined, dark: boolean): string | undefined {
  if (!id) return undefined;
  if (OWN_ONLY.has(id)) return dark ? `/logos/conferences/${id}.png` : undefined;
  if (dark && OWN.has(id)) return `/logos/conferences/${id}.png`;
  return `https://a.espncdn.com/i/teamlogos/ncaa_conf/${dark ? "500-dark" : "500"}/${id}.png`;
}

export function ConferenceMark({
  name,
  full,
  id: knownId,
  className = "h-5",
}: {
  /** ESPN's id for the conference, when known (college football teams carry it): matched first. */
  id?: string;
  /** What's shown when there's no logo ("Big East"). */
  name: string;
  /** The full name, also tried for a match ("Southeastern Conference"). */
  full?: string;
  className?: string;
}) {
  const id =
    (knownId && LOGO_IDS.some(([, v]) => v === knownId) ? knownId : undefined) ??
    conferenceLogoId(name) ??
    conferenceLogoId(full);
  const [src, setSrc] = useState(() => logoUrl(id, true));
  // an independent (Notre Dame in football) has no conference to show
  if (isIndependent(name) && isIndependent(full ?? "")) return null;
  const dark = logoUrl(id, true);
  const light = logoUrl(id, false);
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
