// Run: node --test tests/time.test.js
// Also run with other time zones, e.g. TZ=America/New_York node --test tests/time.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { elapsed, calendarDiff, addMonths, wall, ymdText } = require("../time.js");

const D = (s) => new Date(s); // local time, "YYYY-MM-DDTHH:MM:SS"
const ymd = (a, b) => ymdText(elapsed(D(a), D(b)));
const clock = (a, b) => {
  const e = elapsed(D(a), D(b));
  const p = (n) => String(n).padStart(2, "0");
  return `${e.days} ${p(e.h)}:${p(e.m)}:${p(e.s)}`;
};

test("month ends: never negative (the bug that was found)", () => {
  assert.equal(ymd("2025-01-31T00:00:00", "2025-03-01T00:00:00"), "1 month 1 day");
  assert.equal(ymd("2025-01-31T00:00:00", "2025-03-02T00:00:00"), "1 month 2 days");
  assert.equal(ymd("2025-01-31T00:00:00", "2025-02-28T00:00:00"), "1 month 0 days");
  assert.equal(ymd("2025-01-31T00:00:00", "2025-03-31T00:00:00"), "2 months 0 days");
  assert.equal(ymd("2024-01-30T00:00:00", "2024-03-01T00:00:00"), "1 month 1 day");
  assert.equal(ymd("2025-03-31T10:00:00", "2025-04-30T10:00:00"), "1 month 0 days");
  assert.equal(ymd("2025-05-31T10:00:00", "2025-06-30T09:59:59"), "29 days");
});

test("leap years", () => {
  // Feb 29 start: in common years the anniversary falls on Feb 28
  assert.equal(ymd("2024-02-29T12:00:00", "2025-02-28T11:59:59"), "11 months 29 days");
  assert.equal(ymd("2024-02-29T12:00:00", "2025-02-28T12:00:00"), "1 year 0 months 0 days");
  assert.equal(ymd("2024-02-29T12:00:00", "2025-03-01T12:00:00"), "1 year 0 months 1 day");
  assert.equal(ymd("2024-02-29T12:00:00", "2028-02-29T12:00:00"), "4 years 0 months 0 days");
  // Day counts across Feb 29
  assert.equal(clock("2024-02-28T00:00:00", "2024-03-01T00:00:00"), "2 00:00:00");
  assert.equal(clock("2023-02-28T00:00:00", "2023-03-01T00:00:00"), "1 00:00:00");
  // A leap year has 366 days, a common year 365
  assert.equal(elapsed(D("2024-01-01T00:00:00"), D("2025-01-01T00:00:00")).days, 366);
  assert.equal(elapsed(D("2025-01-01T00:00:00"), D("2026-01-01T00:00:00")).days, 365);
  // 2100 is not a leap year, 2000 was
  assert.equal(elapsed(D("2100-02-28T00:00:00"), D("2100-03-01T00:00:00")).days, 1);
  assert.equal(elapsed(D("2000-02-28T00:00:00"), D("2000-03-01T00:00:00")).days, 2);
});

test("rollovers: second, day, year", () => {
  assert.equal(clock("2025-12-31T23:59:59", "2026-01-01T00:00:00"), "0 00:00:01");
  assert.equal(clock("2025-06-01T08:00:00", "2025-06-02T07:59:59"), "0 23:59:59");
  assert.equal(clock("2025-06-01T08:00:00", "2025-06-02T08:00:00"), "1 00:00:00");
  assert.equal(ymd("2025-01-01T20:00:00", "2025-02-01T19:59:59"), "30 days");
  assert.equal(ymd("2025-01-01T20:00:00", "2025-02-01T20:00:00"), "1 month 0 days");
  assert.equal(ymd("2019-04-12T19:30:00", "2026-12-06T13:00:00"), "7 years 7 months 23 days");
});

test("digit changes: 999 → 1,000 → 10,000 days", () => {
  const start = D("2020-01-01T00:00:00");
  const after = (days, sec = 0) =>
    elapsed(start, new Date(2020, 0, 1 + days, 0, 0, sec)).days;
  assert.equal(after(999), 999);
  assert.equal(after(1000, -1), 999);
  assert.equal(after(1000), 1000);
  assert.equal(after(9999), 9999);
  assert.equal(after(10000, -1), 9999);
  assert.equal(after(10000), 10000);
  assert.equal((1000).toLocaleString("en-US"), "1,000");
  assert.equal((10000).toLocaleString("en-US"), "10,000");
});

test("start moment and future dates", () => {
  assert.equal(clock("2026-12-06T10:00:00", "2026-12-06T10:00:00"), "0 00:00:00");
  assert.equal(ymd("2026-12-06T10:00:00", "2026-12-06T10:00:00"), "0 days");
  const e = elapsed(D("2027-01-01T00:00:00"), D("2026-12-31T23:59:58"));
  assert.equal(e.future, true);
  assert.equal(clock("2027-01-01T00:00:00", "2026-12-31T23:59:58"), "0 00:00:02");
});

test("singular / plural", () => {
  assert.equal(ymd("2025-01-01T00:00:00", "2026-02-02T00:00:00"), "1 year 1 month 1 day");
  assert.equal(ymd("2025-01-01T00:00:00", "2027-03-03T00:00:00"), "2 years 2 months 2 days");
});

test("200,000 random date pairs (1990–2100): always consistent", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const DAY = 86400000;
  const randomDate = () => {
    const d = new Date(1990 + Math.floor(rnd() * 110), Math.floor(rnd() * 12),
      1 + Math.floor(rnd() * 31), Math.floor(rnd() * 24),
      Math.floor(rnd() * 60), Math.floor(rnd() * 60));
    return d;
  };
  for (let i = 0; i < 200000; i++) {
    let a = randomDate(), b = randomDate();
    if (a > b) [a, b] = [b, a];
    if (rnd() < 0.3) b = new Date(a.getTime() + Math.floor(rnd() * 400) * DAY + Math.floor(rnd() * DAY));
    const e = elapsed(a, b);
    const ctx = `${a.toString()} → ${b.toString()}`;
    // Nothing negative, nothing out of range
    assert.ok(e.days >= 0 && e.h >= 0 && e.h < 24 && e.m >= 0 && e.m < 60 && e.s >= 0 && e.s < 60, ctx);
    assert.ok(e.years >= 0 && e.months >= 0 && e.months < 12 && e.mdays >= 0 && e.mdays < 31, ctx);
    // Days + h:m:s add back up to the exact elapsed wall-clock time
    assert.equal(e.days * 86400 + e.h * 3600 + e.m * 60 + e.s,
      Math.floor((wall(b) - wall(a)) / 1000), ctx);
    // Years/months: the largest whole number of months that fits
    const months = e.years * 12 + e.months;
    const anchor = addMonths(a, months);
    assert.ok(wall(anchor) <= wall(b), ctx);
    assert.ok(wall(addMonths(a, months + 1)) > wall(b), ctx);
    // Remaining days: whole days from that anniversary
    assert.ok(wall(anchor) + e.mdays * DAY <= wall(b), ctx);
    assert.ok(wall(anchor) + (e.mdays + 1) * DAY > wall(b), ctx);
  }
});
