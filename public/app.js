import { daysBetween, largestIncrease, total } from './metrics.js';

const byId = id => document.getElementById(id);
const serviceFilter = byId('service');
const fromDate = byId('from');
const throughDate = byId('through');
const search = byId('search');
const count = new Intl.NumberFormat('en-US');
const dateShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dateFull = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const formatRate = rate => rate === null ? '—' : `${rate.toFixed(2)}%`;
const shortDay = day => dateShort.format(new Date(day));
const coverageLabel = (actual, expected) => `${count.format(actual)} of ${count.format(expected)}`;

function dailyMetrics(days, rows, expectedPerDay) {
  return days.map(day => {
    const dailyRows = rows.filter(row => row.date === day);
    return { day, ...total(dailyRows), available: dailyRows.length > 0, partial: dailyRows.length < expectedPerDay };
  });
}

function renderSpark(target, points, field) {
  const spark = byId(target);
  const values = points.map(point => point.available ? point[field] : null);
  const observed = values.filter(value => value !== null);
  spark.replaceChildren();
  if (observed.length < 2) return;
  const min = Math.min(...observed);
  const spread = Math.max(...observed) - min;
  const segments = [];
  let start = true;
  values.forEach((value, index) => {
    if (value === null) {
      start = true;
      return;
    }
    const x = 2 + index * 96 / (values.length - 1);
    const y = spread ? 37 - (value - min) * 32 / spread : 20;
    segments.push(`${start ? 'M' : 'L'} ${x} ${y}`);
    start = false;
  });
  spark.innerHTML = `<svg viewBox="0 0 100 42"><path d="${segments.join(' ')}"/></svg>`;
}

function renderChart(points) {
  const chart = byId('chart');
  const inspector = byId('chart-inspector');
  const slider = byId('chart-day');
  const days = points.map(point => point.day);
  const observed = points.filter(point => point.rate !== null);
  inspector.hidden = !observed.length;
  if (!observed.length) {
    chart.replaceChildren(Object.assign(document.createElement('p'), {
      className: 'empty', textContent: 'No error rate is available for this selection.',
    }));
    return;
  }

  const width = Math.max(240, Math.floor(chart.clientWidth));
  const height = 238;
  const left = 48;
  const right = width - 22;
  const baseline = 200;
  const max = Math.max(0.2, ...observed.map(point => point.rate));
  const step = Math.ceil(max / 4 * 100) / 100;
  const x = index => days.length === 1 ? (left + right) / 2 : left + (right - left) * index / (days.length - 1);
  const y = rate => baseline - rate / (step * 4) * 180;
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
    return `<text x="${x(position)}" y="224" text-anchor="middle">${shortDay(days[position])}</text>`;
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
    <stop offset="0%" stop-color="#a598ff" stop-opacity=".34"/>
    <stop offset="100%" stop-color="#a598ff" stop-opacity=".02"/>
    </linearGradient></defs>${grid}${areas}${lines}${dots}${ticks}
    <line class="chart-guide" y1="17" y2="${baseline}"/>
    <circle class="chart-cursor" r="5"/>`;
  chart.replaceChildren(svg);

  const guide = svg.querySelector('.chart-guide');
  const cursor = svg.querySelector('.chart-cursor');
  const reading = byId('chart-reading');
  slider.max = days.length - 1;
  slider.disabled = days.length === 1;
  const selected = points.findIndex(point => point.day === slider.dataset.day);

  function inspect(index) {
    const point = points[index];
    slider.value = index;
    slider.dataset.day = point.day;
    const rate = point.rate === null ? 'No error rate available' : formatRate(point.rate);
    const label = `${shortDay(point.day)} · ${rate}${point.partial ? ' · Incomplete coverage' : ''}`;
    slider.setAttribute('aria-valuetext', label);
    reading.textContent = label;
    guide.setAttribute('x1', x(index));
    guide.setAttribute('x2', x(index));
    cursor.style.display = point.rate === null ? 'none' : '';
    cursor.setAttribute('cx', x(index));
    cursor.setAttribute('cy', point.rate === null ? baseline : y(point.rate));
    cursor.classList.toggle('partial', point.partial);
  }

  function inspectPointer(event) {
    const bounds = svg.getBoundingClientRect();
    const chartX = (event.clientX - bounds.left) / bounds.width * width;
    const index = Math.round((chartX - left) / (right - left) * (days.length - 1));
    const nearest = Math.min(days.length - 1, Math.max(0, index));
    if (nearest !== Number(slider.value)) inspect(nearest);
  }

  slider.oninput = () => inspect(Number(slider.value));
  svg.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') inspectPointer(event);
  });
  svg.addEventListener('click', inspectPointer);
  inspect(selected < 0 ? days.length - 1 : selected);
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
  if (!ranked.length) {
    const cell = addCell(body.insertRow(), 'No services match your search.');
    cell.colSpan = 5;
    cell.className = 'empty search-empty';
    return;
  }
  for (const item of ranked) {
    const row = body.insertRow();
    const cell = document.createElement('th');
    cell.scope = 'row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'service-link';
    const icon = document.createElement('span');
    icon.className = 'service-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.service.split('-').map(part => part[0]).slice(0, 2).join('');
    button.append(icon, document.createTextNode(item.service));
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
    addCell(row, formatRate(item.rate), 'Error rate').classList.add('rate-cell');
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
  for (const input of [fromDate, throughDate]) {
    input.min = data.start;
    input.max = data.end;
    input.disabled = false;
  }
  fromDate.value = data.start;
  throughDate.value = data.end;
  byId('snapshot').textContent = `Data through ${dateFull.format(new Date(data.end))}`;
  byId('status').hidden = true;
  byId('dashboard').hidden = false;

  function selectService(service) {
    serviceFilter.value = service;
    search.value = '';
    render();
  }

  function renderSignal(rows, days, series) {
    const signal = largestIncrease(rows, days, series);
    byId('signal-active').hidden = !signal;
    const empty = byId('signal-empty');
    empty.hidden = Boolean(signal);
    empty.textContent = days.length < 14
      ? 'Select at least 14 days to compare two full weeks.'
      : 'No increase detected among services with two complete weeks of data.';
    if (!signal) return;
    byId('signal-change').textContent = `+${signal.change.toFixed(2)}`;
    byId('signal-title').textContent = serviceFilter.value
      ? `${signal.service}’s error rate rose`
      : `${signal.service} has the largest increase in error rate`;
    const previous = `${shortDay(signal.prior[0])} – ${shortDay(signal.prior.at(-1))}`;
    const current = `${shortDay(signal.recent[0])} – ${shortDay(signal.recent.at(-1))}`;
    byId('signal-detail').textContent = `${formatRate(signal.previous)} (${previous}) → ${formatRate(signal.current)} (${current})`;
    const action = byId('signal-action');
    action.hidden = !!serviceFilter.value;
    action.onclick = () => {
      selectService(signal.service);
      serviceFilter.focus();
    };
  }

  function render() {
    const start = fromDate.value;
    const end = throughDate.value;
    const status = byId('status');
    const reset = byId('reset');
    reset.hidden = !serviceFilter.value && !search.value && start === data.start && end === data.end;
    const valid = start && end && fromDate.validity.valid && throughDate.validity.valid && start <= end;
    status.hidden = Boolean(valid);
    byId('dashboard').hidden = !valid;
    if (!valid) {
      status.textContent = `Choose a start and end date in order, between ${shortDay(data.start)} and ${shortDay(data.end)}.`;
      return;
    }
    const days = daysBetween(start, end);
    const service = serviceFilter.value;
    const rows = data.rows.filter(row => (!service || row.service === service) && row.date >= start && row.date <= end);
    const selected = service ? [service] : services;
    const series = data.series.filter(item => selected.includes(item.service));
    const stats = total(rows);
    byId('requests').textContent = rows.length ? count.format(stats.requests) : '—';
    byId('errors').textContent = rows.length ? count.format(stats.errors) : '—';
    byId('rate').textContent = formatRate(stats.rate);
    byId('period').textContent = `${shortDay(days[0])} – ${shortDay(days.at(-1))}`;
    renderSignal(rows, days, series);
    const points = dailyMetrics(days, rows, series.length);
    renderChart(points);
    for (const field of ['requests', 'errors', 'rate']) renderSpark(`${field}-spark`, points, field);
    const query = search.value.trim().toLowerCase();
    const matches = selected.filter(name => series.some(item =>
      item.service === name && (name.includes(query) || item.region.toLowerCase().includes(query))));
    renderTable(matches, days, rows, selectService);

    const expected = days.length * series.length;
    byId('coverage').textContent = `Daily coverage · ${coverageLabel(rows.length, expected)} records`;
    const gaps = days.flatMap(day => series.filter(item => !rows.some(row =>
      row.date === day && row.service === item.service && row.region === item.region))
      .map(item => `${item.service} · ${shortDay(day)}`));
    byId('quality-notes').textContent = gaps.length
      ? `Unavailable records: ${gaps.join('; ')}. Amber chart points indicate partial daily coverage.`
      : 'All expected daily records are available for this selection.';
  }

  serviceFilter.addEventListener('change', () => selectService(serviceFilter.value));
  for (const input of [fromDate, throughDate]) input.addEventListener('change', render);
  search.addEventListener('input', render);
  byId('reset').addEventListener('click', () => {
    fromDate.value = data.start;
    throughDate.value = data.end;
    selectService('');
    serviceFilter.focus();
  });
  const chart = byId('chart');
  let lastWidth = chart.clientWidth;
  new ResizeObserver(() => {
    if (chart.clientWidth === lastWidth) return;
    lastWidth = chart.clientWidth;
    render();
  }).observe(chart);
  render();
}

init().catch(error => {
  console.error(error);
  byId('status').textContent = 'Usage data could not be loaded. Refresh the page to try again.';
});
