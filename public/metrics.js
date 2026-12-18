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
