/* Shared archive dates for all four outlets, measured in Vietnam calendar days. */
(function (root) {
  'use strict';
  const days = 5;
  const dayMs = 86400000;
  const vietnamOffset = 7 * 3600000;

  function dateAt(time = Date.now()) {
    return new Date(time + vietnamOffset).toISOString().slice(0, 10);
  }

  function expiresAt(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const start = Date.parse(date + 'T00:00:00+07:00');
    return Number.isFinite(start) && dateAt(start) === date ? start + days * dayMs : NaN;
  }

  function firstDate(now = Date.now()) {
    return dateAt(now - (days - 1) * dayMs);
  }

  function includes(date, now = Date.now()) {
    return expiresAt(date) > now && date <= dateAt(now);
  }

  const policy = { dateAt, expiresAt, firstDate, includes };
  if (typeof module !== 'undefined') module.exports = policy;
  else root.DolphinOrderHistory = policy;
})(typeof window === 'undefined' ? globalThis : window);
