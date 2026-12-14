const byId = id => document.getElementById(id);
const format = new Intl.NumberFormat('en-GB');
const ratio = (value, base) => base ? `${(100 * value / base).toFixed(1)}%` : '—';
let report;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function breakdown(id, labels, totals, rank = false) {
  const entries = Object.entries(labels).map(([key, name]) => [name, totals[key] || 0]);
  if (rank) entries.sort((a, b) => b[1] - a[1]);
  const peak = Math.max(1, ...entries.map(([, count]) => count));
  byId(id).replaceChildren(...entries.map(([name, count]) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.append(element('span', name), element('b', format.format(count)));
    if (rank) {
      const meter = document.createElement('meter');
      meter.setAttribute('aria-hidden', 'true');
      meter.max = peak;
      meter.value = count;
      row.append(meter);
    }
    return row;
  }));
}

function render() {
  if (!report) return;
  const source = byId('source').value;
  const period = Number(byId('period').value);
  const dates = Array.from({ length: period }, (_, i) =>
    new Date(Date.parse(report.updated) - i * 86400000).toISOString().slice(0, 10));
  const rows = report.data.filter(row => dates.includes(row.day) && (source === 'all' || row.source === source));
  const totals = Object.create(null);
  const daily = new Map(dates.map(date => [date, Object.create(null)]));
  for (const { day, event, total, source } of rows) {
    for (const bucket of [totals, daily.get(day)]) {
      bucket[event] = (bucket[event] || 0) + Number(total);
      if (event.endsWith('_start')) {
        bucket.starts = (bucket.starts || 0) + Number(total);
        if (source) bucket.labelledStarts = (bucket.labelledStarts || 0) + Number(total);
      }
    }
  }
  const views = totals.page_view || 0;
  const starts = totals.starts || 0;
  const generated = totals.generated || 0;
  const metrics = [
    ['Page loads', views, 'App opened'],
    ['Starts', starts, views ? `${ratio(totals.labelledStarts || 0, views)} of views` : 'No view data'],
    ['Generated', generated, starts ? `${ratio(generated, starts)} of starts` : 'No starts'],
    ['Downloads', totals.download || 0, generated ? `${ratio(totals.download || 0, generated)} of generated` : 'No photos yet'],
    ['Photo shares', totals.photo_shared || 0, generated ? `${ratio(totals.photo_shared || 0, generated)} of generated` : 'No photos yet'],
  ];
  byId('summary').textContent = !rows.length ? 'No events recorded for this page and period yet.'
    : rows.some(row => !row.source)
      ? 'Includes earlier versions. Only starts with a page label count towards the starts-to-views ratio.'
      : '';
  byId('cards').replaceChildren(...metrics.map(([title, number, caption]) => {
    const card = element('article', title);
    card.append(element('strong', title === 'Page loads' && !views && rows.length ? '—' : format.format(number)),
      element('small', caption));
    return card;
  }));
  breakdown('starts', { photo_start: 'Chosen photo', selfie_start: 'Solo selfie', group_start: 'Group selfie' }, totals, true);
  breakdown('sharing', {
    photo_shared: 'Photo shared', website_shared: 'Website shared', link_copied: 'Link copied',
    challenge_copied: 'Team challenge copied', photo_share_cancelled: 'Photo share cancelled',
  }, totals);
  breakdown('looks', {
    look_santa: 'Classic Santa', look_subtle: 'Subtle Santa', look_rudolph: 'Rudolph', look_elf: 'Christmas Elf',
    look_tree: 'Oh Christmas Tree!', look_wreath: 'Wreath Yourself', look_globe: 'Snow Globe', look_pudding: 'Christmas Pudding',
  }, totals, true);
  breakdown('problems', {
    permission_denied: 'Camera permission denied', no_face: 'No face detected', tracking_error: 'Tracking error',
    photo_share_unavailable: 'Photo sharing unavailable', photo_share_failed: 'Photo share failed',
  }, totals);
  byId('days').replaceChildren(...Array.from(daily, ([date, counts]) => {
    const row = document.createElement('tr');
    row.append(element('td', date));
    for (const key of ['page_view', 'starts', 'generated', 'download', 'photo_shared']) {
      row.append(element('td', key === 'page_view' && !counts[key] ? '—' : format.format(counts[key] || 0)));
    }
    return row;
  }));
  byId('report').hidden = false;
}

async function refresh() {
  byId('refresh').disabled = true;
  byId('status').textContent = 'Loading counts from Cloudflare…';
  try {
    const result = await fetch('/counts', { headers: { 'X-Dashboard': 'counts' } });
    if (!result.ok) throw new Error();
    report = await result.json();
    render();
    byId('status').textContent = `Updated ${report.updated.slice(0, 16).replace('T', ' ')} UTC`;
  } catch {
    byId('status').textContent = `Couldn't refresh Cloudflare counts. ${report ? 'Showing the last results. ' : ''}Check your connection and Wrangler login, then refresh.`;
  } finally {
    byId('refresh').disabled = false;
  }
}

byId('refresh').onclick = refresh;
byId('period').onchange = render;
byId('source').onchange = render;
refresh();
