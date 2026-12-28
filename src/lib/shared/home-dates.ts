/** The Eastern date of a time ("2026-12-20"): the day the leagues' schedules and picks files use. */
const EASTERN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
export const easternDayOf = (d: Date | string | number) => EASTERN.format(new Date(d));
