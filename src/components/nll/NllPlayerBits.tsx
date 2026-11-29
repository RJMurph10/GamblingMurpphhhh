import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { NllLogo } from "@/components/nll/NllBits";
import type { NllTeam } from "@/lib/nll/nll";
import { nllTeamByCode } from "@/lib/nll/nll-players";

/** A player's headshot from the league, or his initials. */
export function NllHeadshot({
  src,
  name,
  className = "size-8",
}: {
  src?: string | null;
  name?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = (name ?? "")
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("");
  if (!src || failed)
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-line/10 font-mono text-[10px] font-bold text-mute ${className}`}
      >
        {initials}
      </span>
    );
  return (
    <img
      src={src}
      alt={name ?? ""}
      className={`shrink-0 rounded-full bg-line/10 object-cover object-top ${className}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

/** A team's logo from its feed code; a code badge for a team that's gone. */
export function NllCodeLogo({
  teams,
  code,
  className = "size-5",
}: {
  teams?: NllTeam[];
  code: string | null | undefined;
  className?: string;
}) {
  const t = nllTeamByCode(teams, code);
  if (t) return <NllLogo team={t} className={className} />;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-line/10 font-mono text-[8px] font-bold ${className}`}
      title={code ?? ""}
    >
      {code ?? ""}
    </span>
  );
}

/** A player's name linking to his page. */
export function NllPlayerLink({
  id,
  name,
  className = "",
}: {
  id: number | null | undefined;
  name: string | null | undefined;
  className?: string;
}) {
  if (!id) return <span className={className}>{name}</span>;
  return (
    <Link
      to="/nll/players/$playerId"
      params={{ playerId: String(id) }}
      className={`hover:text-acc ${className}`}
    >
      {name}
    </Link>
  );
}
