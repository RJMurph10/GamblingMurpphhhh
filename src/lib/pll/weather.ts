/**
 * PLL faceoff weather (scripts/pll/weather.mjs, Open-Meteo's archive) from props-site pll/weather.json:
 * game id → [°F, precipitation in, wind mph, gusts mph, WMO code, indoor flag].
 */
import { useQuery } from "@tanstack/react-query";
import { weatherText } from "@/lib/clax/clax";

const FILE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/pll/weather.json";

type Row = [number | null, number | null, number | null, number | null, number | null, number?];

export function usePllWeather() {
  return useQuery({
    queryKey: ["pll-weather"],
    queryFn: async (): Promise<Record<string, Row> | null> => {
      try {
        const r = await fetch(FILE);
        return r.ok ? ((await r.json()) as { games: Record<string, Row> }).games : null;
      } catch {
        return null;
      }
    },
    staleTime: 6 * 3_600_000,
  });
}

/** "84° · Clear · wind 9 mph, gusts 17" (or "Indoors"), or undefined when the game has no weather. */
export function pllWeatherLine(row: Row | undefined): string | undefined {
  if (!row) return undefined;
  if (row[5]) return "Indoors";
  const [t, precip, wind, gust, code] = row;
  if (t == null) return undefined;
  return [
    `${t}°`,
    weatherText(code),
    wind != null ? `wind ${wind} mph${gust != null && gust > wind ? `, gusts ${gust}` : ""}` : "",
    precip ? `${precip} in` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
