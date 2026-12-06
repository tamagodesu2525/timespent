// Time math for Our Time. No DOM here, so it can be tested on its own.
//
// Everything is computed on "wall-clock" time (the date and time as shown on
// the phone), so an anniversary always ticks over at the same clock time,
// even in time zones with daylight saving.
(function (root) {
  const DAY = 86400000;

  // Wall-clock fields of a Date, as a UTC timestamp (removes DST jumps)
  function wall(d) {
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(),
      d.getHours(), d.getMinutes(), d.getSeconds());
  }

  // Same day-of-month n months later; clamps to the month's last day
  // (Jan 31 + 1 month = Feb 28/29).
  function addMonths(from, n) {
    const y = from.getFullYear();
    const m = from.getMonth() + n;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(from.getDate(), last),
      from.getHours(), from.getMinutes(), from.getSeconds());
  }

  // Whole years / months / days from `from` to `to` (from <= to)
  function calendarDiff(from, to) {
    let months = (to.getFullYear() - from.getFullYear()) * 12 +
      (to.getMonth() - from.getMonth());
    while (months > 0 && wall(addMonths(from, months)) > wall(to)) months--;
    const anchor = addMonths(from, months);
    const d = Math.floor((wall(to) - wall(anchor)) / DAY);
    return { y: Math.floor(months / 12), m: months % 12, d };
  }

  // Everything one clock face needs
  function elapsed(start, now) {
    const future = start > now;
    const [a, b] = future ? [now, start] : [start, now];
    const totalSec = Math.max(0, Math.floor((wall(b) - wall(a)) / 1000));
    const rest = totalSec % 86400;
    return {
      future,
      days: Math.floor(totalSec / 86400),
      h: Math.floor(rest / 3600),
      m: Math.floor((rest % 3600) / 60),
      s: rest % 60,
      ...(({ y, m, d }) => ({ years: y, months: m, mdays: d }))(calendarDiff(a, b)),
    };
  }

  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  function ymdText(e) {
    return [e.years && plural(e.years, "year"),
      (e.years || e.months) && plural(e.months, "month"),
      plural(e.mdays, "day")].filter(Boolean).join(" ");
  }

  root.TimeCalc = { wall, addMonths, calendarDiff, elapsed, ymdText };
  if (typeof module !== "undefined") module.exports = root.TimeCalc;
})(typeof window !== "undefined" ? window : globalThis);
