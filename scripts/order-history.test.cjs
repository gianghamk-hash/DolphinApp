'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../order-history.js');

test('the archive window advances at midnight Vietnam time', () => {
  const midnight = Date.parse('2026-12-03T00:00:00+07:00');
  assert.equal(policy.firstDate(midnight - 1), '2026-11-28');
  assert.equal(policy.firstDate(midnight), '2026-11-29');
  assert.equal(policy.expiresAt('2026-11-28'), midnight);
  assert.equal(policy.includes('2026-11-28', midnight - 1), true);
  assert.equal(policy.includes('2026-11-28', midnight), false);
  assert.equal(policy.includes('2026-11-29', midnight), true);
  assert.equal(policy.includes('2026-12-03', midnight), true);
  assert.equal(policy.includes('2026-12-04', midnight), false);
  assert.equal(policy.includes('2026-11-31', midnight), false);
});

test('bungalow archive window retains 15 days while other outlets stay at 5 days', () => {
  const midnight = Date.parse('2026-12-03T00:00:00+07:00');
  assert.equal(policy.daysFor('bungalow'), 15);
  assert.equal(policy.daysFor('bun_history'), 15);
  assert.equal(policy.daysFor('lounge'), 5);
  assert.equal(policy.firstDate(midnight - 1, 'bungalow'), '2026-11-18');
  assert.equal(policy.firstDate(midnight, 'bungalow'), '2026-11-19');
  assert.equal(policy.expiresAt('2026-11-18', 'bungalow'), midnight);
  assert.equal(policy.includes('2026-11-18', midnight - 1, 'bungalow'), true);
  assert.equal(policy.includes('2026-11-18', midnight, 'bungalow'), false);
  assert.equal(policy.includes('2026-11-19', midnight, 'bungalow'), true);
  assert.equal(policy.includes('2026-11-19', midnight, 'lounge'), false);
});

test('all four archive writers and all five history screens use the shared policy', () => {
  for (const file of ['bungalow', 'lounge', 'restaurant', 'show'].map(area => 'dolphin-' + area + '.html').concat('manager/dashboard.html')) {
    const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.match(html, /order-history\.js/);
    assert.match(html, /DolphinOrderHistory\.includes/);
    if (!file.startsWith('manager/')) {
      assert.match(html, /expireAt:\s*Timestamp\.fromMillis\(DolphinOrderHistory\.expiresAt\(/);
      assert.equal(html.match(/DolphinOrderHistory\.includes/g)?.length, 2, file);
    }
    if (file === 'dolphin-bungalow.html') {
      assert.match(html, /DolphinOrderHistory\.expiresAt\([^)]*'bungalow'/);
      assert.match(html, /DolphinOrderHistory\.includes\([^)]*'bungalow'/);
    }
  }
});
