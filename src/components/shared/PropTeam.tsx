/** Team logos on the prop tables: beside a player's name, and as the All / away / home team tabs. */
import { useState } from "react";
import { TeamLogo } from "@/components/shared/booth";
import { teamByAbbr } from "@/data/shared/teams";
import type { PropLeague } from "@/lib/shared/prop-history.server";

/** The player's team as a small logo (ESPN's CDN), falling back to the abbreviation. */
export function PropTeam({
  league,
  abbr,
  logo,
  className = "size-4",
}: {
  league: PropLeague;
  abbr: string;
  logo?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const nfl = league === "nfl" ? teamByAbbr(abbr) : undefined;
  if (nfl) return <TeamLogo team={nfl} className={className} />;
  // college abbreviations don't find a logo by themselves: the game passes the school's logo
  if (failed || !abbr || ((league === "cbb" || league === "cfb") && !logo))
    return <span className="font-mono text-[10px] text-faint">{abbr}</span>;
  return (
    <img
      src={logo ?? `https://a.espncdn.com/i/teamlogos/${league}/500/${abbr.toLowerCase()}.png`}
      alt={abbr}
      title={abbr}
      className={`inline-block shrink-0 object-contain ${className}`}
      loading="lazy"
      onError={(e) => {
        // a school with no dark-background logo has a standard one
        const img = e.currentTarget;
        if (img.src.includes("/500-dark/")) img.src = img.src.replace("/500-dark/", "/500/");
        else setFailed(true);
      }}
    />
  );
}

/** The team filter: "All", then each team's logo (its abbreviation when there's no logo). */
export function PropTeamTabs({
  league,
  teams,
  value,
  onChange,
  logoOf,
}: {
  league: PropLeague;
  /** Abbreviations, away then home. */
  teams: [away: string, home: string];
  /** "All" or a team's abbreviation. */
  value: string;
  onChange: (team: string) => void;
  /** College: the school's logo, which its abbreviation can't find. */
  logoOf?: (abbr: string) => string | undefined;
}) {
  return (
    <>
      {["All", ...teams].map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          aria-pressed={value === t}
          aria-label={t === "All" ? "Both teams" : `${t} players`}
          title={t === "All" ? undefined : t}
          className={`inline-flex h-8 shrink-0 items-center rounded-lg px-3 font-mono text-xs ring-1 ${
            value === t
              ? "bg-acc/10 text-acc ring-acc/30"
              : "bg-panel2/40 text-mute ring-line/10 hover:text-acc"
          }`}
        >
          {t === "All" ? (
            t
          ) : (
            <PropTeam league={league} abbr={t} logo={logoOf?.(t)} className="size-5" />
          )}
        </button>
      ))}
    </>
  );
}
