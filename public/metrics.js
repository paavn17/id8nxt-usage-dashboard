const DAY_MS = 86_400_000;

export function daysBetween(start, end) {
  const days = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

export function total(rows) {
  let requests = 0;
  let errors = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
  }
  return { requests, errors, rate: requests ? errors / requests * 100 : null };
}

export function largestIncrease(rows, days, series) {
  if (days.length < 14) return null;
  const recent = days.slice(-7);
  const prior = days.slice(-14, -7);
  const services = [...new Set(series.map(item => item.service))];
  let largest = null;

  for (const service of services) {
    const serviceRows = rows.filter(row => row.service === service);
    const expected = series.filter(item => item.service === service).length * 7;
    const before = serviceRows.filter(row => prior.includes(row.date));
    const after = serviceRows.filter(row => recent.includes(row.date));
    if (before.length !== expected || after.length !== expected) continue;
    const previous = total(before).rate;
    const current = total(after).rate;
    if (previous === null || current === null) continue;
    const change = current - previous;
    if (change > 0 && (!largest || change > largest.change)) {
      largest = { service, previous, current, change, prior, recent };
    }
  }
  return largest;
}
