/** The Eastern date of a time ("2026-12-20"): the day the leagues' schedules and picks files use. */
export const easternDayOf = (d: Date | string | number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(d));
