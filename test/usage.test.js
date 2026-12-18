import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeUsage } from '../usage.js';

const row = {
  date: '2026-10-01', service: 'payments-api', region: 'ap-south-1',
  requests: 100, errors: 5, p95_ms: null, cost_usd: -10,
};

test('collapses normalized duplicates and keeps traffic when optional metrics are unavailable', () => {
  const result = normalizeUsage([row, { ...row, service: ' Payments-API ' }]);
  assert.deepEqual(result.rows, [{ ...row, cost_usd: null }]);
  assert.equal(result.issues.duplicates, 1);
  assert.equal(result.issues.normalizedNames, 1);
  assert.equal(result.issues.unavailableLatency, 1);
  assert.equal(result.issues.unavailableCost, 1);
});

test('quarantines conflicts regardless of input order', () => {
  const conflict = { ...row, service: 'Payments-API', requests: 200 };
  for (const source of [[row, conflict], [conflict, row]]) {
    const result = normalizeUsage(source);
    assert.deepEqual(result.rows, []);
    assert.equal(result.issues.conflicts, 1);
    assert.deepEqual(result.series, [{ service: 'payments-api', region: 'ap-south-1' }]);
  }
});

test('detects the supplied dataset’s conflict, duplicate and two service-day gaps', () => {
  const source = JSON.parse(readFileSync(new URL('../service-usage.json', import.meta.url)));
  const result = normalizeUsage(source);
  assert.equal(result.rows.length, 238);
  assert.equal(result.series.length, 8);
  assert.equal(result.issues.conflicts, 1);
  assert.equal(result.issues.duplicates, 1);
  const servicesOnOct19 = result.rows.filter(row => row.date === '2026-10-19').map(row => row.service);
  assert.deepEqual(result.series.map(item => item.service).filter(name => !servicesOnOct19.includes(name)),
    ['payments-api', 'web-gateway']);
});
