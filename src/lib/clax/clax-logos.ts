import ESPN_TEAMS from "@/data/clax/espn-teams.json";
import { collegeLogo } from "@/lib/shared/college-logos";
import { ncaaLogo } from "./clax";

const BY_SEO = ESPN_TEAMS as unknown as Record<string, [string, string, string?]>;

/** A school's logo by the NCAA's name for it: ESPN's where we know the school's id, else ncaa.com's. */
export const claxLogo = (seo: string) =>
  BY_SEO[seo]?.[0]
    ? collegeLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500/${BY_SEO[seo][0]}.png`)
    : ncaaLogo(seo);
