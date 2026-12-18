import assert from 'node:assert/strict';
import test from 'node:test';
import { daysBetween, largestIncrease, total } from '../public/metrics.js';

test('includes both endpoints and weights error rate by requests', () => {
  assert.deepEqual(daysBetween('2026-10-30', '2026-11-01'),
    ['2026-10-30', '2026-10-31', '2026-11-01']);
  assert.deepEqual(total([{ requests: 10, errors: 5 }, { requests: 90, errors: 5 }]),
    { requests: 100, errors: 10, rate: 10 });
  assert.equal(total([{ requests: 0, errors: 0 }]).rate, null);
});

test('compares adjacent full weeks and skips a higher increase with incomplete data', () => {
  const days = daysBetween('2026-10-01', '2026-10-14');
  const series = [{ service: 'complete', region: 'a' }, { service: 'incomplete', region: 'a' }];
  const complete = days.map((date, i) => ({ date, service: 'complete', region: 'a', requests: 100, errors: i < 7 ? 1 : 3 }));
  const incomplete = days.slice(1).map((date, i) => ({ date, service: 'incomplete', region: 'a', requests: 100, errors: i < 6 ? 0 : 10 }));
  const increase = largestIncrease([...complete, ...incomplete], days, series);
  assert.equal(increase.service, 'complete');
  assert.equal(increase.previous, 1);
  assert.equal(increase.current, 3);
  assert.equal(increase.change, 2);
  assert.equal(largestIncrease(complete, days.slice(1), series), null);
});
