/* Shared archive dates for all four outlets, measured in Vietnam calendar days. */
(function (root) {
  'use strict';
  const defaultDays = 5;
  const outletDays = { bungalow: 15, bun_history: 15 };
  const dayMs = 86400000;
  const vietnamOffset = 7 * 3600000;

  function daysFor(outlet) {
    if (typeof outlet === 'number' && Number.isFinite(outlet) && outlet > 0) return outlet;
    if (typeof outlet === 'string' && outletDays[outlet]) return outletDays[outlet];
    return defaultDays;
  }

  function dateAt(time = Date.now()) {
    return new Date(time + vietnamOffset).toISOString().slice(0, 10);
  }

  function expiresAt(date, outlet) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const start = Date.parse(date + 'T00:00:00+07:00');
    return Number.isFinite(start) && dateAt(start) === date ? start + daysFor(outlet) * dayMs : NaN;
  }

  function firstDate(now = Date.now(), outlet) {
    return dateAt(now - (daysFor(outlet) - 1) * dayMs);
  }

  function includes(date, now = Date.now(), outlet) {
    if (typeof now === 'string') {
      outlet = now;
      now = Date.now();
    }
    return expiresAt(date, outlet) > now && date <= dateAt(now);
  }

  const policy = { dateAt, daysFor, expiresAt, firstDate, includes };
  if (typeof module !== 'undefined') module.exports = policy;
  else root.DolphinOrderHistory = policy;
})(typeof window === 'undefined' ? globalThis : window);
