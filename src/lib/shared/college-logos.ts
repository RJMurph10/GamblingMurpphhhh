import darkLogos from "../../data/cfb/dark-logos.json";

/**
 * The site is dark, so some college logos use ESPN's dark-background version (".../ncaa/500-dark/<id>.png"):
 * the teams in src/data/cfb/dark-logos.json, whose standard logo is black or too dark (Iowa's Tigerhawk turns
 * gold, Wake Forest gold, Cincinnati a white C). Everyone else keeps the standard logo in team colors (ESPN's
 * dark version of Alabama, Michigan State or Tennessee is all white). A dark logo that fails to load falls
 * back to the standard one (`lightCollegeLogo`).
 * ESPN uses the same school ids in every college sport, so basketball uses the same list.
 */
const DARK_LOGO_IDS = new Set<string>(darkLogos.ids);
export const darkCollegeLogo = (url: string | undefined): string | undefined => {
  const id = url?.match(/\/teamlogos\/ncaa\/500\/(\d+)\.png/)?.[1];
  return id && DARK_LOGO_IDS.has(id) ? url!.replace("/ncaa/500/", "/ncaa/500-dark/") : url;
};
export const lightCollegeLogo = (url: string): string =>
  url.replace(/\/teamlogos\/ncaa\/500-dark\//, "/teamlogos/ncaa/500/");

/** A school logo URL as the site shows it: the dark-background version for the teams in the list. */
export const collegeLogo = (url: string): string => darkCollegeLogo(url) ?? url;
