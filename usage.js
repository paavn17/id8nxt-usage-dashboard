function optionalMetric(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function normalizeUsage(source) {
  const byKey = new Map();
  const issues = {
    normalizedNames: 0, duplicates: 0, conflicts: 0,
    invalidTraffic: 0, unavailableLatency: 0, unavailableCost: 0,
  };

  for (const raw of source) {
    const service = raw.service.trim().toLowerCase();
    if (raw.service !== service) issues.normalizedNames++;
    const row = {
      date: raw.date,
      service,
      region: raw.region,
      requests: raw.requests,
      errors: raw.errors,
      p95_ms: optionalMetric(raw.p95_ms),
      cost_usd: optionalMetric(raw.cost_usd),
    };
    const key = JSON.stringify([row.date, service, row.region]);
    const candidates = byKey.get(key) ?? new Map();
    const signature = JSON.stringify(row);
    if (candidates.has(signature)) issues.duplicates++;
    candidates.set(signature, row);
    byKey.set(key, candidates);
  }

  const rows = [];
  for (const candidates of byKey.values()) {
    if (candidates.size > 1) {
      issues.conflicts++;
      continue;
    }
    const [row] = candidates.values();
    if (!Number.isSafeInteger(row.requests) || !Number.isSafeInteger(row.errors) ||
        row.requests < 0 || row.errors < 0 || row.errors > row.requests) {
      issues.invalidTraffic++;
      continue;
    }
    if (row.p95_ms === null) issues.unavailableLatency++;
    if (row.cost_usd === null) issues.unavailableCost++;
    rows.push(row);
  }

  const dates = source.map(row => row.date).sort();
  const start = dates[0] ?? null;
  const end = dates.at(-1) ?? null;
  const series = new Map();
  for (const raw of source) {
    const service = raw.service.trim().toLowerCase();
    series.set(JSON.stringify([service, raw.region]), { service, region: raw.region });
  }
  return {
    rows,
    issues,
    start,
    end,
    series: [...series.values()].sort((a, b) => a.service.localeCompare(b.service)),
  };
}
