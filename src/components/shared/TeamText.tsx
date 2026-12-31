/**
 * Teams show as logos, never as their abbreviation, on every page. Use TeamIcon where there's a team, and
 * AbbrLogo / PickText / MatchupText where there's only text. The abbreviation is only the fallback for a
 * logo that doesn't load, and what screen readers hear.
 */
import { cloneElement, isValidElement, useState, type ReactNode } from "react";
import { isTeam, teamLogo } from "@/data/shared/teams";
import { logoTeam, splitMatchup, splitPick, type LogoLeague } from "@/lib/shared/team-logos";

const SIZE = "size-5";

/** Some panels carry their team's logo already drawn, or a function that draws it. */
export interface IconTeam {
  abbr: string;
  name?: string;
  logo?: ReactNode | ((className: string) => ReactNode);
}

export function TeamIcon({
  team,
  className = SIZE,
}: {
  team: IconTeam | null | undefined;
  className?: string;
}) {
  const [bad, setBad] = useState<string[]>([]);
  if (!team) return null;
  if (typeof team.logo === "function")
    return <>{team.logo(`inline-block align-middle ${className}`)}</>;
  // drawn for another spot on the page (a pregame donut's is 48px): give it this spot's size
  if (isValidElement<{ className?: string }>(team.logo))
    return cloneElement(team.logo, {
      className: `inline-block shrink-0 object-contain align-middle ${className}`,
    });
  const main = isTeam(team)
    ? teamLogo(team)
    : typeof team.logo === "string"
      ? team.logo
      : undefined;
  // a school with no dark-background logo has a standard one
  const src = [main, main?.replace("/500-dark/", "/500/")].find((s) => s && !bad.includes(s));
  if (!src) return <span className="font-mono text-[10px] uppercase">{team.abbr}</span>;
  return (
    <img
      src={src}
      alt={team.abbr}
      title={team.name ?? team.abbr}
      loading="lazy"
      className={`inline-block shrink-0 object-contain align-middle ${className}`}
      onError={() => setBad((b) => [...b, src])}
    />
  );
}

export function AbbrLogo({
  league,
  abbr,
  className,
}: {
  league: LogoLeague;
  abbr: string;
  className?: string;
}) {
  return <TeamIcon team={logoTeam(league, abbr) ?? { abbr }} className={className} />;
}

/** A pick's text with its team as a logo: "LAC +7.5". */
export function PickText({
  league,
  text,
  className,
}: {
  league: LogoLeague;
  text: string;
  className?: string;
}) {
  const p = splitPick(text);
  if (!p) return <>{text}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <AbbrLogo league={league} abbr={p[0]} className={className} />
      {p[1]}
    </span>
  );
}

/** "KC @ LAC" as two logos. */
export function MatchupText({
  league,
  text,
  className,
}: {
  league: LogoLeague;
  text: string;
  className?: string;
}) {
  const m = splitMatchup(text);
  if (!m) return <>{text}</>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <AbbrLogo league={league} abbr={m[0]} className={className} />
      <span className="text-faint">{m[1]}</span>
      <AbbrLogo league={league} abbr={m[2]} className={className} />
    </span>
  );
}
