import { daysBetween, total } from './metrics.js';

const byId = id => document.getElementById(id);
const serviceFilter = byId('service');
const count = new Intl.NumberFormat('en-US');
const dateShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dateFull = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const formatRate = rate => rate === null ? '—' : `${rate.toFixed(2)}%`;
const shortDay = day => dateShort.format(new Date(day));
const coverageLabel = (actual, expected) => `${count.format(actual)} of ${count.format(expected)}`;

function renderChart(days, rows, expectedPerDay) {
  const chart = byId('chart');
  const points = days.map(day => {
    const dailyRows = rows.filter(row => row.date === day);
    return { day, rate: total(dailyRows).rate, partial: dailyRows.length < expectedPerDay };
  });
  const observed = points.filter(point => point.rate !== null);
  if (!observed.length) {
    chart.replaceChildren(Object.assign(document.createElement('p'), {
      className: 'empty', textContent: 'No error rate is available for this selection.',
    }));
    return;
  }

  const width = Math.max(300, Math.floor(chart.clientWidth));
  const height = 210;
  const left = 48;
  const right = width - 22;
  const baseline = 176;
  const max = Math.max(0.2, ...observed.map(point => point.rate));
  const step = Math.ceil(max / 4 * 100) / 100;
  const x = index => days.length === 1 ? (left + right) / 2 : left + (right - left) * index / (days.length - 1);
  const y = rate => baseline - rate / (step * 4) * 162;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Daily error rate. ${points.map(point => {
    const rate = point.rate === null ? 'unavailable' : formatRate(point.rate);
    return `${shortDay(point.day)} ${rate}${point.partial ? ', incomplete coverage' : ''}`;
  }).join('; ')}.`);

  const grid = Array.from({ length: 5 }, (_, index) => {
    const rate = step * index;
    const at = y(rate);
    return `<line class="grid" x1="${left}" y1="${at}" x2="${right}" y2="${at}"/>
      <text x="${left - 9}" y="${at + 4}" text-anchor="end">${+(rate.toFixed(2))}%</text>`;
  }).join('');
  const labelCount = Math.min(days.length, width < 550 ? 4 : 7);
  const ticks = Array.from({ length: labelCount }, (_, index) => {
    const position = labelCount === 1 ? 0 : Math.round(index * (days.length - 1) / (labelCount - 1));
    return `<text x="${x(position)}" y="199" text-anchor="middle">${shortDay(days[position])}</text>`;
  }).join('');

  const segments = [];
  let segment = [];
  points.forEach((point, index) => {
    if (point.rate === null) {
      if (segment.length) segments.push(segment);
      segment = [];
      return;
    }
    segment.push({ ...point, x: x(index), y: y(point.rate) });
  });
  if (segment.length) segments.push(segment);

  const areas = segments.filter(part => part.length > 1).map(part =>
    `<path d="M ${part[0].x} ${baseline} ${part.map(point => `L ${point.x} ${point.y}`).join(' ')} L ${part.at(-1).x} ${baseline} Z" fill="url(#area-fill)"/>`
  ).join('');
  const lines = segments.map(part =>
    `<polyline class="chart-line" points="${part.map(point => `${point.x},${point.y}`).join(' ')}"/>`
  ).join('');
  const dots = segments.flat().map(point =>
    `<circle class="${point.partial ? 'point partial' : 'point'}" cx="${point.x}" cy="${point.y}" r="${point.partial ? 4.5 : 3}">
      <title>${shortDay(point.day)} · ${formatRate(point.rate)}${point.partial ? ' · incomplete coverage' : ''}</title>
    </circle>`
  ).join('');

  svg.innerHTML = `<defs><linearGradient id="area-fill" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#32967c" stop-opacity=".20"/>
    <stop offset="100%" stop-color="#32967c" stop-opacity=".02"/>
    </linearGradient></defs>${grid}${areas}${lines}${dots}${ticks}`;
  chart.replaceChildren(svg);
}

function addCell(row, content, label = '') {
  const cell = row.insertCell();
  cell.textContent = content;
  if (label) cell.dataset.label = label;
  return cell;
}

function renderTable(services, days, rows, selectService) {
  const body = byId('services');
  const ranked = services.map(service => {
    const matching = rows.filter(row => row.service === service);
    return { service, ...total(matching), days: new Set(matching.map(row => row.date)).size,
      regions: [...new Set(matching.map(row => row.region))] };
  }).sort((a, b) => b.errors - a.errors || a.service.localeCompare(b.service));

  body.replaceChildren();
  for (const item of ranked) {
    const row = body.insertRow();
    const cell = document.createElement('th');
    cell.scope = 'row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'service-link';
    button.textContent = item.service;
    button.addEventListener('click', () => {
      selectService(item.service);
      serviceFilter.focus();
    });
    cell.append(button);
    const region = document.createElement('small');
    region.textContent = item.regions.join(', ');
    cell.append(region);
    row.append(cell);
    addCell(row, item.days ? count.format(item.requests) : '—', 'Requests');
    addCell(row, item.days ? count.format(item.errors) : '—', 'Failed requests');
    addCell(row, formatRate(item.rate), 'Error rate');
    const coverage = addCell(row, coverageLabel(item.days, days.length), 'Days reported');
    if (item.days < days.length) coverage.classList.add('incomplete');
  }
}

async function init() {
  const response = await fetch('/api/usage');
  if (!response.ok) throw new Error(`API returned ${response.status}`);
  const data = await response.json();
  const services = [...new Set(data.series.map(item => item.service))];
  for (const service of services) serviceFilter.add(new Option(service, service));
  serviceFilter.disabled = false;
  byId('snapshot').textContent = `Data through ${dateFull.format(new Date(data.end))}`;
  byId('status').hidden = true;
  byId('dashboard').hidden = false;

  function selectService(service) {
    serviceFilter.value = service;
    render();
  }

  function render() {
    const days = daysBetween(data.start, data.end);
    const service = serviceFilter.value;
    const rows = data.rows.filter(row => !service || row.service === service);
    const selected = service ? [service] : services;
    const series = data.series.filter(item => selected.includes(item.service));
    const stats = total(rows);
    byId('requests').textContent = rows.length ? count.format(stats.requests) : '—';
    byId('errors').textContent = rows.length ? count.format(stats.errors) : '—';
    byId('rate').textContent = formatRate(stats.rate);
    byId('period').textContent = `${shortDay(days[0])} – ${shortDay(days.at(-1))}`;
    renderChart(days, rows, series.length);
    renderTable(selected, days, rows, selectService);

    const expected = days.length * series.length;
    byId('coverage').textContent = `Data coverage · ${coverageLabel(rows.length, expected)} expected daily records`;
    byId('quality-notes').textContent = rows.length < expected
      ? 'Totals use the available records. On October 19, payments-api had two conflicting rows and web-gateway had no row. Both service-days are excluded from totals. Amber chart points indicate incomplete coverage.'
      : 'All expected daily records are available for this selection.';
  }

  serviceFilter.addEventListener('change', render);
  window.addEventListener('resize', render);
  render();
}

init().catch(error => {
  console.error(error);
  byId('status').textContent = 'Usage data could not be loaded. Refresh the page to try again.';
});
