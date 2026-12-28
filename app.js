if (window.top !== window) document.getElementById('btn-pdf')?.style.setProperty('display', 'none');   // 아티팩트 등 iframe 안에서는 인쇄(window.print)가 막혀 PDF 버튼을 숨김
async function loadStaticData() {   // 정적본: api/parts.json 조각을 받아 합친다(대용량 업로드 회피). 없으면 api/data.json
  try {
    const m = await (await fetch('api/parts.json', {cache: 'no-cache'})).json(), out = {};
    for (const part of await Promise.all(m.parts.map(f => fetch(f, {cache: 'no-cache'}).then(r => r.json()))))
      for (const [k, v] of Object.entries(part)) out[k] = out[k] && v && typeof v === 'object' && !Array.isArray(v) ? Object.assign(out[k], v) : v;   // 나뉜 키는 얕게 합침
    return out;
  } catch (e) { return (await fetch('api/data.json', {cache: 'no-cache'})).json(); }
}
'use strict';
// 통신 대시보드 — 외부 라이브러리 없는 SVG 차트. 데이터는 /api/data 한 번에 받는다.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const S = {data: null, tab: 'home', grp: 'kr_tel', period: 'YTD', mode: 'rel', bm: null, tmode: 'rel',
           off: {}, indPeriod: 60, alertType: '전체', policyCat: '전체'};
const SER = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const col = i => css(SER[i % SER.length]);
const OPCOL = {SKT: 0, KT: 1, 'LGU+': 2, MVNO: 3};
const PERIODS = [['1M', '1개월'], ['3M', '3개월'], ['6M', '6개월'], ['YTD', 'YTD'], ['1Y', '1년'], ['3Y', '3년'], ['ALL', '2019~']];
const RETS = [['1D', '1D'], ['1W', '1W'], ['1M', '1M'], ['3M', '3M'], ['YTD', 'YTD'], ['1Y', '1Y']];

// ───────── 숫자·날짜 ─────────
const nf = (v, d = 0) => v == null || !isFinite(v) ? '—' : v.toLocaleString('ko-KR', {minimumFractionDigits: d, maximumFractionDigits: d});
const pct = (v, d = 1) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(d) + '%';
const pp = (v, d = 1) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(d) + '%p';
const sgn = v => v == null ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const ym = s => s ? s.slice(2, 4) + '.' + s.slice(5, 7) : '';
const qlabel = s => `${Math.floor((+s.slice(5, 7) - 1) / 3) + 1}Q${s.slice(2, 4)}`;
function fmtCap(v, cur) {
  if (v == null) return '—';
  if (cur === 'KRW') return v >= 1e12 ? nf(v / 1e12, 1) + '조' : nf(v / 1e8, 0) + '억';
  if (cur === 'JPY') return '¥' + nf(v / 1e12, 1) + '조';
  const sym = cur === 'USD' ? '$' : cur === 'CNY' ? 'CN¥' : (cur || '') + ' ';
  return sym + nf(v / 1e9, 1) + 'bn';
}
const fmtPx = (v, cur) => v == null ? '—' : cur === 'KRW' ? nf(v) : nf(v, v < 100 ? 2 : 1);

// ───────── 시세 계산 ─────────
function idxAt(d, date) { let lo = 0, hi = d.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m] <= date) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
function closeAt(p, date) { const i = idxAt(p.d, date); return i >= 0 ? p.c[i] : null; }
function startOf(last, key) {
  if (key === '1W') return addDays(last, -7);
  if (key === '1M') return addMonths(last, -1);
  if (key === '3M') return addMonths(last, -3);
  if (key === '6M') return addMonths(last, -6);
  if (key === '1Y') return addMonths(last, -12);
  if (key === '3Y') return addMonths(last, -36);
  if (key === 'YTD') return (+last.slice(0, 4) - 1) + '-12-31';
  return '2018-12-31';
}
const px = id => S.data.prices[id];
const bmOf = g => S.bm && S.bm !== 'auto' ? S.bm : g.bm;
function bmPrice(bmId) { const b = S.data.universe.benchmarks.find(x => x.id === bmId); return b && px(b.code); }
function ret(id, key, bmId) {
  const p = px(id); if (!p || p.d.length < 2) return null;
  const last = p.d.at(-1), start = key === '1D' ? p.d.at(-2) : startOf(last, key);
  const c0 = closeAt(p, start), c1 = p.c.at(-1);
  if (!c0 || (key !== '1D' && start < p.d[0])) return null;
  const r = (c1 / c0 - 1) * 100;
  if (!bmId) return r;
  const b = bmPrice(bmId); if (!b) return null;
  const b0 = closeAt(b, start), b1 = closeAt(b, last);
  return b0 && b1 ? ((1 + r / 100) / (b1 / b0) - 1) * 100 : null;
}
function perfSeries(id, bmId, grid, start, mode) {
  const p = px(id), b = bmPrice(bmId); if (!p) return grid.map(() => null);
  let s0 = start; if (closeAt(p, s0) == null) s0 = p.d[0];
  const P0 = closeAt(p, s0), B0 = b ? closeAt(b, s0) : null;
  return grid.map(t => {
    if (t < s0) return null;
    const pt = closeAt(p, t); if (pt == null) return null;
    if (mode === 'abs') return pt / P0 * 100;
    const bt = b ? closeAt(b, t) : null; if (!bt || !B0) return null;
    return ((pt / P0) / (bt / B0) - 1) * 100;
  });
}
const avgArr = arrs => arrs[0].map((_, i) => { const v = arrs.map(a => a[i]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
const mean = a => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

// ───────── 업황 시계열 ─────────
const ser = id => S.data.industry?.series?.[id];
const pts = id => ser(id)?.points || [];
const lastPt = id => pts(id).at(-1);
function valAt(id, date) { const p = pts(id); const i = p.findIndex(x => x[0] === date); return i >= 0 ? p[i][1] : null; }
function yoyPts(id, lag = 12) { const p = pts(id), m = new Map(p); return p.map(([d, v]) => { const d0 = addMonths(d, -lag); const v0 = m.get(d0); return [d, v0 ? (v / v0 - 1) * 100 : null]; }).filter(x => x[1] != null); }

// ───────── 툴팁 ─────────
const tip = $('#tip');
function showTip(ev, title, rows) {
  tip.innerHTML = `<div class="t">${esc(title)}</div>` + rows.map(r => `<div class="r"><i style="background:${r.c || 'transparent'}"></i><b>${esc(r.v)}</b><span>${esc(r.n)}</span></div>`).join('');
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
const hideTip = () => { tip.hidden = true; };

// ───────── 차트 엔진 ─────────
function niceTicks(lo, hi, n = 5) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out = []; for (let v = Math.floor(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
const tms = s => Date.parse(s + 'T00:00:00Z');

function lineChart(el, cfg) {
  const {x, series, yfmt = v => nf(v, 1), height = 260, zero = false, events = [], base = null, labels = series.length <= 4} = cfg;
  el.classList.add('chart'); el.innerHTML = '';
  const W = Math.max(320, el.clientWidth || 800), H = height, m = {l: 50, r: labels ? 92 : 14, t: events.length ? 22 : 10, b: 24};
  const vals = series.flatMap(s => s.values).filter(v => v != null && isFinite(v));
  if (!x.length || !vals.length) { el.innerHTML = '<div class="empty">데이터 없음</div>'; return; }
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (base != null) { lo = Math.min(lo, base); hi = Math.max(hi, base); }
  const pad = (hi - lo) * 0.06 || 1; const ticks = niceTicks(lo >= 0 && lo - pad < 0 ? 0 : lo - pad, hi + pad, 5);
  const y0 = ticks[0], y1 = ticks.at(-1);
  const t0 = tms(x[0]), t1 = tms(x.at(-1)) || t0 + 1;
  const X = s => m.l + (tms(s) - t0) / Math.max(1, t1 - t0) * (W - m.l - m.r);
  const Y = v => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img">`;
  for (const t of ticks) svg += `<line class="gl" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${esc(yfmt(t))}</text>`;
  const ref = base != null ? base : zero ? 0 : null;
  if (ref != null && ref >= y0 && ref <= y1) svg += `<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${Y(ref)}" y2="${Y(ref)}"/>`;
  // x 눈금
  const span = (t1 - t0) / 864e5, nt = Math.max(2, Math.floor((W - m.l - m.r) / 90));
  for (let i = 0; i <= nt; i++) {
    const tt = new Date(t0 + (t1 - t0) * i / nt).toISOString().slice(0, 10);
    svg += `<text x="${X(tt)}" y="${H - 6}" text-anchor="middle">${span < 200 ? tt.slice(5).replace('-', '.') : ym(tt)}</text>`;
  }
  // 이벤트
  const evs = events.filter(e => e.date >= x[0] && e.date <= x.at(-1));
  evs.forEach((e, i) => { const ex = X(e.date); svg += `<line class="ev" x1="${ex}" x2="${ex}" y1="${m.t}" y2="${H - m.b}"/><text class="evt" x="${ex + 3}" y="${10 + (i % 2) * 10}">${esc(e.title.slice(0, 14))}</text>`; });
  // 선
  series.forEach(s => {
    let d = '', pen = false;
    s.values.forEach((v, i) => { if (v == null || !isFinite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(x[i]).toFixed(1) + ',' + Y(v).toFixed(1); pen = true; });
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
  });
  // 끝 직접 라벨 (4개 이하)
  if (labels) {
    const ends = series.map(s => { let i = s.values.length - 1; while (i >= 0 && s.values[i] == null) i--; return i < 0 ? null : {s, y: Y(s.values[i]), v: s.values[i]}; }).filter(Boolean).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
    ends.forEach(e => { svg += `<line x1="${W - m.r + 2}" x2="${W - m.r + 10}" y1="${e.y}" y2="${e.y}" stroke="${e.s.color}" stroke-width="2"/><text x="${W - m.r + 13}" y="${e.y + 3.5}" style="fill:var(--ink2)">${esc(e.s.name.slice(0, 7))} ${esc(yfmt(e.v))}</text>`; });
  }
  svg += `<line class="cross" id="cx" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent" class="hit"/></svg>`;
  el.innerHTML = svg + legendHTML(series);
  const cx = el.querySelector('#cx'), hit = el.querySelector('.hit'), sv = el.querySelector('svg');
  const xsT = x.map(tms);
  hit.addEventListener('pointermove', ev => {
    const r = sv.getBoundingClientRect(), mx = (ev.clientX - r.left) * W / r.width;
    const tt = t0 + (mx - m.l) / (W - m.l - m.r) * (t1 - t0);
    let i = idxAt(xsT, tt); if (i < 0) i = 0; if (i < xsT.length - 1 && tt - xsT[i] > xsT[i + 1] - tt) i++;
    cx.setAttribute('x1', X(x[i])); cx.setAttribute('x2', X(x[i])); cx.setAttribute('visibility', 'visible');
    const rows = series.map(s => ({c: s.color, v: s.values[i] == null ? '—' : yfmt(s.values[i]), n: s.name, raw: s.values[i]}))
      .sort((a, b) => (b.raw ?? -1e18) - (a.raw ?? -1e18));
    evs.filter(e => e.date === x[i] || (e.date > (x[i - 1] || '') && e.date <= x[i])).forEach(e => rows.push({c: '', v: '◆', n: e.title}));
    showTip(ev, x[i], rows);
  });
  hit.addEventListener('pointerleave', () => { cx.setAttribute('visibility', 'hidden'); hideTip(); });
}

function barChart(el, cfg) {
  const {x, series, yfmt = v => nf(v), height = 240, stacked = false, xfmt = s => s} = cfg;
  el.classList.add('chart'); el.innerHTML = '';
  if (!x.length) { el.innerHTML = '<div class="empty">데이터 없음</div>'; return; }
  const W = Math.max(320, el.clientWidth || 800), H = height, m = {l: 54, r: 10, t: 10, b: 24};
  let lo = 0, hi = 0;
  x.forEach((_, i) => {
    if (stacked) { let p = 0, n = 0; series.forEach(s => { const v = s.values[i] || 0; v >= 0 ? p += v : n += v; }); hi = Math.max(hi, p); lo = Math.min(lo, n); }
    else series.forEach(s => { const v = s.values[i]; if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); } });
  });
  const ticks = niceTicks(lo, hi * 1.04 || 1, 5); if (ticks.length > 1 && ticks.at(-1) < hi) ticks.push(+(ticks.at(-1) + ticks[1] - ticks[0]).toFixed(10));   // 최댓값이 마지막 눈금을 넘으면 막대가 그림 밖으로 나가던 문제
  const y0 = ticks[0], y1 = ticks.at(-1);
  const Y = v => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  const cw = (W - m.l - m.r) / x.length, gap = Math.min(8, cw * 0.25);
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img">`;
  for (const t of ticks) svg += `<line class="gl" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${esc(yfmt(t))}</text>`;
  const every = Math.ceil(x.length / Math.max(2, Math.floor((W - m.l) / 52)));
  x.forEach((lab, i) => {
    const cx0 = m.l + i * cw;
    if (i % every === 0 || i === x.length - 1) svg += `<text x="${cx0 + cw / 2}" y="${H - 6}" text-anchor="middle">${esc(xfmt(lab))}</text>`;
    if (stacked) {
      let p = 0, n = 0;
      series.forEach(s => {
        const v = s.values[i]; if (!v) return;
        const a = v >= 0 ? p : n, b = a + v; v >= 0 ? p = b : n = b;
        const yt = Y(Math.max(a, b)), hh = Math.max(0, Math.abs(Y(a) - Y(b)) - 1);
        svg += `<rect x="${cx0 + gap / 2}" y="${yt}" width="${cw - gap}" height="${hh}" fill="${s.color}" rx="1.5"/>`;
      });
    } else {
      const bw = (cw - gap) / series.length;
      series.forEach((s, k) => {
        const v = s.values[i]; if (v == null) return;
        const yt = Y(Math.max(0, v)), hh = Math.abs(Y(v) - Y(0));
        svg += `<rect x="${cx0 + gap / 2 + k * bw + (series.length > 1 ? 1 : 0)}" y="${yt}" width="${Math.max(1, bw - (series.length > 1 ? 2 : 0))}" height="${Math.max(0.5, hh)}" fill="${s.color}" rx="1.5"/>`;
      });
    }
    svg += `<rect class="hb" data-i="${i}" x="${cx0}" y="${m.t}" width="${cw}" height="${H - m.t - m.b}" fill="transparent"/>`;
  });
  if (y0 < 0) svg += `<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  svg += '</svg>';
  el.innerHTML = svg + (series.length > 1 ? legendHTML(series, true) : '');
  el.querySelectorAll('.hb').forEach(r => {
    r.addEventListener('pointermove', ev => {
      const i = +r.dataset.i; r.setAttribute('fill', 'rgba(127,127,127,.08)');
      const rows = series.map(s => ({c: s.color, v: s.values[i] == null ? '—' : yfmt(s.values[i]), n: s.name}));
      if (stacked && series.length > 1) rows.unshift({c: '', v: yfmt(series.reduce((a, s) => a + (s.values[i] || 0), 0)), n: '합계'});
      showTip(ev, xfmt(x[i]), rows);
    });
    r.addEventListener('pointerleave', () => { r.setAttribute('fill', 'transparent'); hideTip(); });
  });
}
function legendHTML(series, box = false) {
  if (series.length < 2) return '';
  return '<div class="legend">' + series.map(s => `<span><i class="${box ? 'box' : ''}" style="background:${s.color}${s.dash ? ';opacity:.6' : ''}"></i>${esc(s.name)}</span>`).join('') + '</div>';
}
function spark(values, color) {
  const v = values.filter(x => x != null); if (v.length < 2) return '';
  const W = 200, H = 34, lo = Math.min(...v), hi = Math.max(...v);
  const d = values.map((y, i) => y == null ? '' : `${i ? 'L' : 'M'}${(i / (values.length - 1) * W).toFixed(1)},${(H - 3 - (y - lo) / ((hi - lo) || 1) * (H - 6)).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}

// ───────── 공통 ─────────
const groups = () => S.data.universe.groups;
const gById = id => groups().find(g => g.id === id);
const memberGroup = id => groups().find(g => g.members.some(m => m.id === id));
const snap = id => S.data.snapshot?.items?.[id] || {};
function eventsFor(ids) {
  return (S.data.manual.events || []).filter(e => e.date && (e.target === 'ALL' || ids.includes(e.target))).map(e => ({date: e.date, title: e.title}));
}
const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 대시보드 날짜는 KST
const dYoY = (p, d, lag = 12) => { const m = new Map(p), v = m.get(d), v0 = m.get(addMonths(d, -lag)); return v != null && v0 ? (v / v0 - 1) * 100 : null; };
const winSum = (p, d, n) => { const m = new Map(p); let a = 0; for (let i = 0; i < n; i++) { const v = m.get(addMonths(d, -i)); if (v == null) return null; a += v; } return a; };
const nfx = (v, d = 0, k = 1) => v == null || !isFinite(v) ? '—' : nf(v / k, d);   // null을 0으로 표시하지 않는 nf
const safe = (name, fn, el) => { try { fn(); } catch (e) { console.error(name, e); const t = el && $(el); if (t) t.innerHTML = `<div class="empty">섹션 오류(${esc(name)}): ${esc(e.message)}</div>`; } };
function card(title, sub, body = '') { return `<section class="card"><h3>${esc(title)}</h3>${sub ? `<div class="sub">${sub}</div>` : ''}${body}</section>`; }

// ───────── 홈 ─────────
function kpis() {
  const out = [];
  const mt = pts('mnp.total');
  if (mt.length > 13) {
    const [d, v] = mt.at(-1);
    const mom = dYoY(mt, d, 1), yoy = dYoY(mt, d, 12);
    out.push({lab: `번호이동 (${ym(d)})`, val: nf(v / 1e4, 1) + '만건', chg: `MoM <b class="${sgn(mom)}">${pct(mom)}</b> · YoY <b class="${sgn(yoy)}">${pct(yoy)}</b>`,
      body: spark(mt.slice(-24).map(x => x[1]), col(0)), foot: 'KTOA · MVNO↔MVNO 포함 · 최근 24개월'});
    const nets = ['SKT', 'KT', 'LGU+', 'MVNO'].map(op => [op, lastPt('mnp.net.' + op)?.[1]]);
    const mx = Math.max(...nets.map(n => Math.abs(n[1] || 0)), 1);
    out.push({lab: `번호이동 순증 (${ym(d)})`, val: '', chg: '', foot: '유입 − 유출 (자사 이동 제외)',
      body: '<div class="mini">' + nets.map(([op, v]) => `<span>${op}</span><span class="bar"><i style="left:${v >= 0 ? 50 : 50 - Math.abs(v) / mx * 50}%;width:${Math.abs(v) / mx * 50}%;background:${v >= 0 ? css('--up') : css('--down')}"></i></span><b class="${sgn(v)}" style="text-align:right">${v > 0 ? '+' : ''}${nf(v)}</b>`).join('') + '</div>'});
  }
  const ty = yoyPts('traffic.handset_tb');
  if (ty.length) {
    const [d, v] = ty.at(-1), tb = lastPt('traffic.handset_tb')[1], per = lastPt('traffic.handset_per_mb')?.[1];
    out.push({lab: `휴대폰 트래픽 YoY (${ym(d)})`, val: pct(v), chg: `총 ${nf(tb / 1e3, 0)}PB · 가입자당 ${nf(per / 1000, 1)}GB`,
      body: spark(ty.slice(-24).map(x => x[1]), col(2)), foot: '과기정통부 · YoY 최근 24개월'});
  }
  const g5 = pts('subs.5g_share'), mv = pts('subs.mvno_share');
  if (g5.length) {
    const [d, v] = g5.at(-1), v12 = valAt('subs.5g_share', addMonths(d, -12));
    out.push({lab: `5G 비중 (${ym(d)})`, val: nf(v, 1) + '%', chg: v12 != null ? `12개월 전 대비 <b>${pp(v - v12)}</b>` : '',
      body: spark(g5.filter(x => x[0] >= '2024-01-01').map(x => x[1]), col(0)), foot: '휴대폰 회선 기준 · 과기정통부'});
  }
  if (mv.length) {
    const [d, v] = mv.at(-1), v12 = valAt('subs.mvno_share', addMonths(d, -12));
    out.push({lab: `알뜰폰 점유율 (${ym(d)})`, val: nf(v, 1) + '%', chg: v12 != null ? `12개월 전 대비 <b>${pp(v - v12)}</b>` : '',
      body: spark(mv.filter(x => x[0] >= '2024-01-01').map(x => x[1]), col(3)), foot: '휴대폰 회선 기준 · 과기정통부'});
  }
  const fin = S.data.financials?.items || {};
  const qs = ['017670', '030200', '032640'].map(c => fin[c] || []);
  if (qs.every(q => q.length > 4)) {
    const common = qs[0].map(r => r.q).filter(q => qs.every(a => a.some(r => r.q === q)));
    const sumOp = q => qs.reduce((s, a) => s + (a.find(r => r.q === q)?.op || 0), 0);
    const lq = common.at(-1), pq = (+lq.slice(0, 4) - 1) + lq.slice(4);
    const cur = sumOp(lq), prev = common.includes(pq) ? sumOp(pq) : null;
    out.push({lab: `3사 영업이익 (${lq.slice(2, 4)}.${lq.slice(4)})`, val: nf(cur / 1000, 2) + '조', chg: prev ? `YoY <b class="${sgn(cur - prev)}">${pct((cur / prev - 1) * 100)}</b>` : '',
      body: spark(common.slice(-12).map(sumOp), col(1)), foot: 'KIS 분기 손익 · 연결 · 최근 12분기'});
  }
  const tel = px('0020'), ksp = px('0001');
  if (tel && ksp) {
    const r1 = ((1 + ret('0020', 'YTD') / 100) / (1 + ret('0001', 'YTD') / 100) - 1) * 100;
    const r2 = ((1 + ret('0020', '1M') / 100) / (1 + ret('0001', '1M') / 100) - 1) * 100;
    const last = tel.d.at(-1), s0 = startOf(last, 'YTD'), grid = tel.d.filter(d => d > s0);
    out.push({lab: 'KOSPI 통신업 상대수익률 (YTD)', val: pct(r1), chg: `1개월 <b class="${sgn(r2)}">${pct(r2)}</b> · 통신업 YTD ${pct(ret('0020', 'YTD'))}`,
      body: spark(grid.map(t => (closeAt(tel, t) / closeAt(tel, s0)) / (closeAt(ksp, t) / closeAt(ksp, s0)) * 100 - 100), col(0)), foot: `(1+통신업)/(1+KOSPI)−1 · KIS 업종지수 · ${last}`});
  }
  const eq = groups().filter(g => g.kind === '장비').map(g => [g.name, mean(g.members.map(m => ret(m.id, '1M', g.bm)))]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
  if (eq.length) out.push({lab: '장비 테마 1개월 상대수익률', val: '', chg: '', foot: '그룹 평균 · (1+종목)/(1+BM)−1',
    body: '<div class="mini" style="grid-template-columns:1fr 62px">' + eq.map(([n, v]) => `<span>${esc(n)}</span><b class="${sgn(v)}" style="text-align:right">${pct(v)}</b>`).join('') + '</div>'});
  return out;
}

function heatColor(v) {
  if (v == null) return 'transparent';
  const a = Math.min(1, Math.abs(v) / 15);
  return `color-mix(in srgb, ${v >= 0 ? css('--up') : css('--down')} ${Math.round(a * 70)}%, ${css('--mid')})`;
}

function renderHome(v) {
  const ks = kpis();
  const al = S.data.alerts?.items || [];
  const types = ['전체', '주가', '업황', '수급', '공시'];
  const fl = S.alertType === '전체' ? al : al.filter(a => a.type === S.alertType);
  const nm = id => { const g = memberGroup(id); return g?.members.find(m => m.id === id)?.name || id; };
  v.innerHTML = `<h1>통신서비스·통신장비 대시보드</h1><div class="sub">${esc(S.data.snapshot?.updated || '')} 기준 · 국내 현재가는 장중 실시간, 해외는 최근 종가</div>
  <h2>업황 KPI</h2><div class="kpis">${ks.map(k => `<div class="kpi"><div class="lab">${esc(k.lab)}</div>${k.val ? `<div class="val">${k.val}</div>` : ''}${k.chg ? `<div class="chg">${k.chg}</div>` : ''}${k.body || ''}<div class="foot">${esc(k.foot)}</div></div>`).join('')}</div>
  <div class="grid2" style="margin-top:14px">
    <section class="card"><div class="row" style="justify-content:space-between"><h3>알림 (${al.length})</h3><div class="seg" id="atype">${types.map(t => `<button data-t="${t}" class="${S.alertType === t ? 'on' : ''}">${t} ${t === '전체' ? '' : al.filter(a => a.type === t).length}</button>`).join('')}</div></div>
    <div class="alerts">${fl.length ? fl.map(a => `<div class="alert"><span class="tag ${a.level === 'high' ? 'high' : ''}">${esc(a.type)}</span><span class="d">${esc(a.date || '')}</span><div>${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title)}</a>` : esc(a.title)}<div class="det">${esc(a.detail || '')}</div></div></div>`).join('') : '<div class="empty">알림 없음</div>'}</div>
    <div class="note">규칙: 1일 ±${S.data.alerts?.rules?.price_abs}% 또는 BM 대비 ±${S.data.alerts?.rules?.price_rel}%p · 외국인 ${S.data.alerts?.rules?.flow_streak}일 연속 · 5일 순매수 상장주식 ±${S.data.alerts?.rules?.flow_share}% · 업황 신규 발표(7일) · DART 주요 공시(5일)</div></section>
    <section class="card"><h3>테마별 BM 대비 상대수익률</h3><div class="sub">종목별 (1+종목)/(1+그룹 BM)−1 의 동일가중 평균(%) · 상승 적색 · 하락 청색 · 가격수익률(배당 제외)</div>
    <table class="heat" style="margin-top:8px"><thead><tr><th class="l">테마 (BM)</th>${RETS.map(r => `<th style="text-align:center">${r[1]}</th>`).join('')}</tr></thead><tbody>
    ${groups().map(g => `<tr data-g="${g.id}"><td class="l" style="text-align:left;font-weight:500">${esc(g.name)} <span class="sub">${esc(g.bm)}</span></td>${RETS.map(([k]) => { const val = mean(g.members.map(m => ret(m.id, k, g.bm))); return `<td style="background:${heatColor(val)}">${pct(val)}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></section>
  </div>`;
  v.querySelectorAll('#atype button').forEach(b => b.onclick = () => { S.alertType = b.dataset.t; render(); });
}

let noteTimer;
function toastNote(t) { const b = $('#busy'); b.hidden = false; b.textContent = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { if (!S.data?.refreshing) b.hidden = true; }, 2500); }

// ───────── 업황 ─────────
function since(id, months) { const p = pts(id); if (!p.length) return p; const cut = months ? addMonths(p.at(-1)[0], -months) : '0000'; return p.filter(x => x[0] > cut); }
function alignLines(ids, names, months, fn = v => v, colors) {
  const all = ids.map(id => new Map(since(id, months)));
  const x = [...new Set(all.flatMap(m => [...m.keys()]))].sort();
  return {x, series: ids.map((id, i) => ({name: names[i], color: colors ? colors[i] : col(i), values: x.map(d => all[i].has(d) ? fn(all[i].get(d)) : null)}))};
}
function renderIndustry(v) {
  const M = S.indPeriod, ops = ['SKT', 'KT', 'LGU+', 'MVNO'], opc = ops.map(o => col(OPCOL[o]));
  const L = S.data.industry?.latest || {};
  v.innerHTML = `<h1>통신사</h1><div class="sub">관측 기준: ${Object.entries(L).map(([k, d]) => `${esc(k)} ${esc(ym(d))}`).join(' · ')} · 재무 ${esc(S.data.financials?.updated || '')} · 출처는 Appendix</div>
  <div class="filters"><span class="sub">월간 차트 기간</span><div class="seg" id="ip">${[[24, '2년'], [60, '5년'], [120, '10년'], [0, '전체']].map(([m, n]) => `<button data-m="${m}" class="${S.indPeriod === m ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <h2>투자 지표 (3사)</h2><section class="card"><div id="t-inv" style="overflow:auto"></div></section>
  <h2>주파수 핵심</h2><div id="spec-core"></div>
  <h2>번호이동 (KTOA)</h2>
  <div class="grid2">${card('월별 번호이동', '건 · MNO 관련 이동과 알뜰폰↔알뜰폰 이동', '<div id="c-mnp"></div>')}${card('사업자별 순증', '건 · 유입 − 유출 (자사 이동 제외)', '<div id="c-net"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('최근월 이동 흐름', '행 = 이탈 사업자 → 열 = 유입 사업자 · 괄호는 MoM', '<div id="c-mat"></div>')}${card('사업자별 유입·유출 (최근 12개월 합계)', '건', '<div id="c-io"></div>')}</div>
  <h2>가입자 (과기정통부, 휴대폰 회선)</h2>
  <div class="grid3">${card('휴대폰 점유율', '% · 2024.1 이전은 연말값 위주(2024-01 미수록)', '<div id="c-share"></div>')}${card('5G 비중 · 알뜰폰 점유율', '%', '<div id="c-5g"></div>')}${card('사업자별 5G 보급률', '% · 5G 휴대폰 ÷ 휴대폰 회선 (MVNO 제외) · LGU+는 2025-01 5G 집계 기준 변경(소급 +4.4%)으로 계단', '<div id="c-pen"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('IoT(사물지능통신) 회선', '백만 회선', '<div id="c-iot"></div>')}${card('5G 휴대폰 회선', `백만${pts('hist.5g.SKT').length ? ' · 2025.3 이전은 증권사 Monthly(과기정통부 동일 원천, 겹치는 구간 일치 확인)' : ' · 과기정통부'}`, '<div id="c-5gn"></div>')}</div>
  <h2>무선 트래픽 (과기정통부)</h2>
  <div class="grid2">${card('휴대폰 무선데이터 트래픽', 'PB/월', '<div id="c-tb"></div>')}${card('트래픽 YoY', '% · 2025.2~4 LGU+ 4G→5G 재분류는 총량 영향 없음', '<div id="c-tyoy"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('가입자당 트래픽', 'GB/월', '<div id="c-per"></div>')}${card('콘텐츠 유형별 트래픽 (분기)', 'TB · 표본 측정치(총량의 약 2.6%)', '<div id="c-cont"></div>')}</div>
  <h2>유선 트래픽 (IP 백본·IX)</h2>
  <div class="sub" style="margin:-4px 0 8px">국내 공식 유선 트래픽 통계는 없음(과기정통부는 무선만 공표) → 국내 최대 IX(KINX) 실측 + 일본 고정망 추정치 + 유럽 대형 IX로 대체</div>
  <div class="grid2">${card('KINX 교환 트래픽 (국내 최대 IX)', 'Gbps · 일평균·일최대 · 원천이 14일치만 보관해 매일 누적 저장(2026-10-09~) · IX 교환량은 전체 유선 트래픽의 일부', '<div id="c-kinx"></div>')}${card('IX 회원 포트 용량', 'Gbps · PeeringDB 회원 포트 속도 합(용량, 트래픽 아님) · 매일 스냅샷 누적 · KINX 2026.2·5월은 ISOC Pulse', '<div id="c-ixcap"></div>')}</div>
  <details class="more"><summary>해외 비교 — 일본 고정BB · AMS-IX · DE-CIX</summary>
  <div class="grid2" style="margin-top:10px">${card('일본 고정 브로드밴드 다운로드 트래픽', 'Tbps · 총무성 추정(5월·11월) · 2017.5부터 9개 ISP 기준(이전 5개 ISP 기준과 단절)', '<div id="c-jpfbb"></div>')}${card('AMS-IX 월간 교환량', 'PB/월 · 암스테르담 IX · 2001년부터 수집(화면은 2020~)', '<div id="c-ams"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('DE-CIX 프랑크푸르트 월평균·피크', 'Tbps · 시간별 1년치에서 월별 산출(매월 누적) · 당월은 진행 중', '<div id="c-decix"></div>')}<div></div></div></details>
  ${wiredHTML()}
  <details class="more" style="margin-top:14px"><summary>트래픽 세부 (과기정통부, 분기말 월) — 헤비유저·무제한·요금제별</summary>
  <div class="grid3" style="margin-top:10px">${card('헤비유저 트래픽 비중', '% · 4G+5G 휴대폰, 상위 1%·10% 이용자', '<div id="c-heavy"></div>')}${card('무제한 요금제 트래픽 비중', '% · 4G+5G 휴대폰', '<div id="c-unl"></div>')}${card('요금제별 트래픽 YoY', '% · 일반(데이터 한도) 요금제 급증은 보상 데이터·추가 데이터 영향', '<div id="c-planyoy"></div>')}</div></details>
  <h2>가입 유형 · 알뜰폰 망 (과기정통부, 월)</h2>
  <div class="grid3">${card('휴대폰 가입 유형', '회선 · 신규가입 / 번호이동 / 기기변경 (MNO+MVNO)', '<div id="c-join"></div>')}${card('사업자별 기기변경', '천 회선 · 단말 교체 수요', '<div id="c-change"></div>')}${card('알뜰폰 망별 점유율', '% · 알뜰폰 회선이 어느 통신사 망을 쓰는지', '<div id="c-mvnoh"></div>')}</div>
  <h2>유선 · 미디어</h2>
  <div class="grid2">${card('초고속인터넷 점유율 · FTTH 비중', '% · SK = SK브로드밴드 + SKT 재판매 · 과기정통부', '<div id="c-bb"></div>')}${card('IPTV 가입자 (반기)', '명 · 6개월 평균, 방송미디어통신위원회(2024H2까지 과기정통부) · manual/iptv.csv', '<div id="t-iptv" style="overflow:auto"></div>')}</div>
  <h2>망 투자 (5G 무선국 · Capex)</h2>
  <div class="grid2">${card('5G 무선국 수 (전국, 분기)', '국 · 전파누리 · 사업자별은 국회 제출자료(manual/5g_stations.csv)', '<div id="c-rs"></div><div id="t-rs"></div>')}${card('3사 분기 Capex', '십억원 · DART 연결 현금흐름표 유형+무형자산 취득(주파수 대가 납부 시 무형 포함 가능)', '<div id="c-capex"></div>')}</div>
  <h2>실적 (국내, KIS 분기 손익 · 십억원)</h2>
  <div class="grid2">${card('3사 분기 영업이익', '십억원 · 연결', '<div id="c-op"></div>')}${card('3사 분기 FCF (현금흐름표 기준)', '십억원 · DART 연결 영업활동현금흐름 − 유형·무형자산 취득(주파수 대가 납부 포함 가능) · 리스·운전자본 영향 포함', '<div id="c-fcf"></div>')}</div>
  <section class="card" style="margin-top:14px"><h3>분기 실적 표</h3><div class="sub">십억원 · YoY는 전년 동기 대비</div><div id="t-fin" style="overflow:auto"></div></section>`;
  v.querySelectorAll('#ip button').forEach(b => b.onclick = () => { S.indPeriod = +b.dataset.m; render(); });

  // 번호이동
  const tot = since('mnp.total', M), mno = new Map(pts('mnp.total_mno'));
  barChart($('#c-mnp'), {x: tot.map(p => p[0]), xfmt: ym, stacked: true, yfmt: v => nf(v / 1e4, 0) + '만',
    series: [{name: 'MNO 관련 이동', color: col(0), values: tot.map(p => mno.get(p[0]))}, {name: '알뜰폰↔알뜰폰', color: col(3), values: tot.map(p => mno.has(p[0]) ? p[1] - mno.get(p[0]) : null)}]});
  const net = alignLines(ops.map(o => 'mnp.net.' + o), ops, Math.min(M || 999, 36), v => v, opc);
  lineChart($('#c-net'), {...net, zero: true, yfmt: v => (v > 0 ? '+' : '') + nf(v / 1e3, 0) + '천'});
  const lm = lastPt('mnp.total')?.[0], pm = lm && addMonths(lm, -1);
  const mom = id => { const v1 = valAt(id, lm), v0 = valAt(id, pm); return v0 ? pct((v1 / v0 - 1) * 100, 1) : '—'; };   // 전월 대비, 소수점 1자리
  let mat = `<table><thead><tr><th class="l">이탈 → 유입</th>${ops.map(o => `<th>${o}</th>`).join('')}<th>유출 합계</th></tr></thead><tbody>`;
  for (const a of ops) {
    mat += `<tr><td class="l">${a}</td>` + ops.map(b => { const id = `mnp.flow.${a}>${b}`; return a === b && !valAt(id, lm) ? '<td>—</td>' : `<td>${nf(valAt(id, lm))} <span class="sub">(${mom(id)})</span></td>`; }).join('')
      + `<td><b>${nf(valAt('mnp.out.' + a, lm))}</b> <span class="sub">(${mom('mnp.out.' + a)})</span></td></tr>`;
  }
  mat += `<tr class="grp"><td class="l">유입 합계</td>${ops.map(b => `<td>${nf(valAt('mnp.in.' + b, lm))} <span class="sub">(${mom('mnp.in.' + b)})</span></td>`).join('')}<td></td></tr><tr><td class="l">순증</td>${ops.map(b => { const n = valAt('mnp.net.' + b, lm); return `<td class="${sgn(n)}"><b>${n > 0 ? '+' : ''}${nf(n)}</b></td>`; }).join('')}<td></td></tr></tbody></table><div class="note">${esc(ym(lm))} 기준 · KTOA</div>`;
  $('#c-mat').innerHTML = mat;
  const last12 = pts('mnp.total').slice(-12).map(p => p[0]);
  barChart($('#c-io'), {x: ops, yfmt: v => nf(v / 1e4, 0) + '만', series: [
    {name: '유입', color: css('--up'), values: ops.map(o => last12.reduce((s, d) => s + (valAt('mnp.in.' + o, d) || 0), 0))},
    {name: '유출', color: css('--down'), values: ops.map(o => last12.reduce((s, d) => s + (valAt('mnp.out.' + o, d) || 0), 0))}]});

  // 가입자
  const share = alignLines(ops.map(o => 'subs.share.' + o), ops, 0, v => v, opc);
  lineChart($('#c-share'), {...share, yfmt: v => nf(v, 0) + '%', height: 230});
  const g5 = alignLines(['subs.5g_share', 'subs.mvno_share'], ['5G 비중', '알뜰폰 점유율'], 0, v => v, [col(0), col(3)]);
  lineChart($('#c-5g'), {...g5, yfmt: v => nf(v, 0) + '%', height: 230});
  const pen = alignLines(['SKT', 'KT', 'LGU+'].map(o => 'subs.5g_pen.' + o), ['SKT', 'KT', 'LGU+'], 0, v => v, opc.slice(0, 3));
  lineChart($('#c-pen'), {...pen, yfmt: v => nf(v, 0) + '%', height: 230});
  const iot = alignLines(ops.map(o => 'subs.iot.' + o), ops, 0, v => v / 1e6, opc);
  lineChart($('#c-iot'), {...iot, yfmt: v => nf(v, 1)});
  // 5G 회선: 과기정통부 + 과거 삼성증권 Monthly 접합
  const g5n = ops.map(o => { const m = new Map(pts('hist.5g.' + o)); pts('subs.5g.' + o).forEach(([d, v]) => m.set(d, v)); return m; });
  const x5 = [...new Set(g5n.flatMap(m => [...m.keys()]))].filter(d => d >= '2019-04-01').sort();
  lineChart($('#c-5gn'), {x: x5, series: ops.map((o, i) => ({name: o, color: opc[i], values: x5.map(d => g5n[i].has(d) ? g5n[i].get(d) / 1e6 : null)})), yfmt: v => nf(v, 0)});

  // 트래픽
  const tb = since('traffic.handset_tb', M);
  barChart($('#c-tb'), {x: tb.map(p => p[0]), xfmt: ym, yfmt: v => nf(v / 1e3, 0), series: [{name: '휴대폰 트래픽', color: col(2), values: tb.map(p => p[1])}]});
  const yo = yoyPts('traffic.handset_tb'), cut = M ? addMonths(yo.at(-1)[0], -M) : '0';
  const yo3 = (() => { const p = pts('traffic.handset_tb'), m = new Map(p); return p.map(([d]) => { const s = [0, 1, 2].map(k => m.get(addMonths(d, -k))), s0 = [0, 1, 2].map(k => m.get(addMonths(d, -12 - k))); return [d, s.every(Boolean) && s0.every(Boolean) ? (s.reduce((a, b) => a + b) / s0.reduce((a, b) => a + b) - 1) * 100 : null]; }); })();
  const yx = yo.filter(p => p[0] > cut).map(p => p[0]), y3 = new Map(yo3);
  lineChart($('#c-tyoy'), {x: yx, zero: true, yfmt: v => nf(v, 0) + '%', series: [{name: 'YoY', color: col(2), values: yo.filter(p => p[0] > cut).map(p => p[1])}, {name: '3개월 합산 YoY', color: col(0), values: yx.map(d => y3.get(d))}]});
  const per = alignLines(['traffic.handset_per_mb', 'traffic.5g_per_mb', 'traffic.4g_per_mb'], ['휴대폰 전체', '5G', '4G'], M, v => v / 1000);
  lineChart($('#c-per'), {...per, yfmt: v => nf(v, 0)});
  const cats = ['동영상', '웹포털', 'SNS', '멀티미디어', '마켓다운로드', '기타'];
  const cq = pts('content.합계').slice(-16).map(p => p[0]);
  barChart($('#c-cont'), {x: cq, xfmt: qlabel, stacked: true, yfmt: v => nf(v / 1e3, 0) + '천', series: cats.map((c, i) => ({name: c, color: col(i), values: cq.map(d => valAt('content.' + c, d))}))});

  // 실적
  const fin = S.data.financials?.items || {}, tel = [['017670', 'SKT'], ['030200', 'KT'], ['032640', 'LGU+']];
  const qx = [...new Set(tel.flatMap(([c]) => (fin[c] || []).map(r => r.q)))].sort().slice(-12);
  barChart($('#c-op'), {x: qx, xfmt: q => q.slice(2, 4) + '.' + q.slice(4), yfmt: v => nf(v, 0), series: tel.map(([c, n], i) => ({name: n, color: opc[i], values: qx.map(q => fin[c]?.find(r => r.q === q)?.op ?? null)}))});
  safe('fcf', () => { const irs = S.data.ir?.series || {}, fx = [...new Set(['SKT', 'KT', 'LGU+'].flatMap(o => (irs['ir.fcf.' + o]?.points || []).map(p => p[0])))].sort().slice(-12);
    barChart($('#c-fcf'), {x: fx, xfmt: qlabel, yfmt: v => nf(v, 0), series: ['SKT', 'KT', 'LGU+'].map((o, i) => ({name: o, color: opc[i], values: fx.map(d => (irs['ir.fcf.' + o]?.points || []).find(p => p[0] === d)?.[1] ?? null)}))}); });
  safe('inv', invTable, '#t-inv'); safe('spec', specCore, '#spec-core');
  const kr = groups().flatMap(g => g.members.filter(m => m.src === 'kis' && (fin[m.id] || []).some(r => r.rev != null)).map(m => ({...m, g: g.name})));   // 재무 미수집 종목은 행 생략
  const q8 = [...new Set(kr.flatMap(m => (fin[m.id] || []).map(r => r.q)))].sort().slice(-4);
  const yoyq = (c, q, k) => { const a = fin[c]?.find(r => r.q === q)?.[k], b = fin[c]?.find(r => r.q === (+q.slice(0, 4) - 1) + q.slice(4))?.[k]; return a != null && b ? (a / Math.abs(b) - Math.sign(b)) * 100 : null; };
  $('#t-fin').innerHTML = `<table><thead><tr><th class="l">종목</th>${q8.map(q => `<th>${q} 매출</th><th>영업이익</th><th>OP YoY</th>`).join('')}</tr></thead><tbody>${kr.map(m => `<tr><td class="l">${esc(m.name)} <span class="sub">${esc(m.g)}</span></td>${q8.map(q => { const r = fin[m.id]?.find(x => x.q === q) || {}; const y = yoyq(m.id, q, 'op'), b0 = fin[m.id]?.find(x => x.q === (+q.slice(0, 4) - 1) + q.slice(4))?.op, tl = r.op != null && b0 != null && (r.op < 0 || b0 < 0) ? (r.op >= 0 ? '흑전' : b0 >= 0 ? '적전' : '적지') : null; return `<td>${nfx(r.rev, 1)}</td><td class="${sgn(r.op)}">${nfx(r.op, 1)}</td><td class="${tl ? (r.op >= 0 ? 'pos' : 'neg') : sgn(y)}">${tl || (y == null ? '—' : pct(y, 0))}</td>`; }).join('')}</tr>`).join('')}</tbody></table>
  <div class="note">${esc(S.data.financials?.source || '')} · 전년 동기나 당기 영업이익이 음수면 YoY 대신 흑전·적전·적지 표시 · 분할·재작성으로 비교 불가한 분기는 공란</div>`;

  // 트래픽 세부
  const pctf = v => nf(v, 0) + '%';
  const hv = alignLines(['heavy.share_top1', 'heavy.share_top10'], ['상위 1%', '상위 10%'], 0);
  lineChart($('#c-heavy'), {...hv, yfmt: pctf, height: 220});
  lineChart($('#c-unl'), {...alignLines(['plan.unl_share'], ['무제한 비중'], 0), yfmt: pctf, height: 220});
  const yU = new Map(yoyPts('plan.unl_total')), yG = new Map(yoyPts('plan.gen_total'));
  const xp = [...new Set([...yU.keys(), ...yG.keys()])].sort();
  lineChart($('#c-planyoy'), {x: xp, zero: true, yfmt: pctf, height: 220, series: [{name: '무제한', color: col(0), values: xp.map(d => yU.get(d) ?? null)}, {name: '일반', color: col(1), values: xp.map(d => yG.get(d) ?? null)}]});
  // 가입 유형
  const jx = pts('join.total.total').map(p => p[0]);
  barChart($('#c-join'), {x: jx, xfmt: ym, stacked: true, yfmt: v => nf(v / 1e4, 0) + '만', series: [['new', '신규가입'], ['mnp', '번호이동'], ['change', '기기변경']].map(([k, n], i) => ({name: n, color: col([2, 0, 1][i]), values: jx.map(d => valAt(`join.${k}.total`, d))}))});
  lineChart($('#c-change'), {...alignLines(['SKT', 'KT', 'LGU+'].map(o => 'join.change.' + o), ['SKT', 'KT', 'LGU+'], 0, v => v / 1e3, opc.slice(0, 3)), yfmt: v => nf(v, 0), height: 240});
  lineChart($('#c-mvnoh'), {...alignLines(['SKT', 'KT', 'LGU+'].map(o => 'mvno_host.share.' + o), ['SKT망', 'KT망', 'LGU+망'], 0, v => v, opc.slice(0, 3)), yfmt: pctf, height: 240});
  // 유선
  const bbs = alignLines(['bb.share.KT', 'bb.share.SK', 'bb.share.LGU+', 'bb.share.MSO', 'bb.ftth_share'], ['KT', 'SK', 'LGU+', '케이블(MSO)', 'FTTH 비중'], 0, v => v, [col(1), col(0), col(2), col(4), css('--ink2')]);
  bbs.series[4].dash = true;
  lineChart($('#c-bb'), {...bbs, yfmt: pctf, labels: true});
  const iptv = S.data.leading?.iptv || [];
  $('#t-iptv').innerHTML = iptv.length ? `<table><thead><tr><th class="l">반기</th><th>KT</th><th>SKB</th><th>LGU+</th><th>IPTV 합계</th><th>유료방송 합계</th><th>LGU+ 점유율</th></tr></thead><tbody>${iptv.map(r => `<tr><td class="l">${esc(r.period)}</td><td>${nf(+r.kt_iptv)}</td><td>${nf(+r.skb_iptv)}</td><td>${nf(+r.lgu_iptv)}</td><td>${nf(+r.iptv_total)}</td><td>${nf(+r.paytv_total)}</td><td>${nf(r.lgu_iptv / r.iptv_total * 100, 1)}%</td></tr>`).join('')}</tbody></table><div class="note">공표일·출처 URL은 manual/iptv.csv · 2026H1은 11월 말 발표 예정</div>` : '<div class="empty">manual/iptv.csv 없음</div>';
  // 무선국·Capex
  const rs = S.data.leading?.stations?.series?.['rs.5G']?.points || [];
  barChart($('#c-rs'), {x: rs.map(p => p[0]), xfmt: qlabel, yfmt: v => nf(v / 1e4, 0) + '만', series: [{name: '5G 무선국', color: col(0), values: rs.map(p => p[1])}], height: 200});
  const seed = S.data.leading?.stations?.by_operator || [];
  $('#t-rs').innerHTML = seed.length ? `<table style="margin-top:8px"><thead><tr><th class="l">기준</th><th>SKT</th><th>KT</th><th>LGU+</th><th>합계</th><th class="l">출처</th></tr></thead><tbody>${seed.map(r => `<tr><td class="l">${esc(r.as_of)}</td><td>${r.skt ? nf(+r.skt) : '—'}</td><td>${r.kt ? nf(+r.kt) : '—'}</td><td>${r.lgu ? nf(+r.lgu) : '—'}</td><td>${nf(+r.total)}</td><td class="l sub"><a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.source_type)}</a></td></tr>`).join('')}</tbody></table>` : '';
  const irs = S.data.ir?.series || {}, cq2 = [...new Set(['SKT', 'KT', 'LGU+'].flatMap(o => (irs['ir.capex.' + o]?.points || []).map(p => p[0])))].sort().slice(-12);
  barChart($('#c-capex'), {x: cq2, xfmt: qlabel, yfmt: v => nf(v, 0), series: ['SKT', 'KT', 'LGU+'].map((o, i) => ({name: o, color: opc[i], values: cq2.map(d => (irs['ir.capex.' + o]?.points || []).find(p => p[0] === d)?.[1] ?? null)}))});
  safe('wired', wiredNet, '#t-wbb'); safe('ixcap', ixCapacity, '#c-ixcap');
  // 유선 트래픽
  const W = S.data.wired || {};
  const kd = Object.entries(W.kinx_daily || {}).sort();
  lineChart($('#c-kinx'), {x: kd.map(e => e[0]), yfmt: v => nf(v, 0), height: 220, series: [{name: '일평균(in)', color: col(0), values: kd.map(e => e[1].avg_in)}, {name: '일최대(in)', color: col(1), values: kd.map(e => e[1].max_in)}]});
  const jp9 = Object.entries(W.mic?.jp_fbb_down_9isp || {}).sort(), jp5 = Object.entries(W.mic?.jp_fbb_down_5isp || {}).sort();
  const jpx = [...new Set([...jp5, ...jp9].map(e => e[0]))].sort(), m9 = new Map(jp9), m5 = new Map(jp5);
  lineChart($('#c-jpfbb'), {x: jpx, yfmt: v => nf(v, 0), height: 220, series: [{name: '9개 ISP 기준', color: col(0), values: jpx.map(d => m9.has(d) ? m9.get(d) / 1e3 : null)}, {name: '5개 ISP 기준', color: col(3), dash: true, values: jpx.map(d => m5.has(d) ? m5.get(d) / 1e3 : null)}]});
  if (jp9.length > 2) { const [d1, v1] = jp9.at(-1), v0 = m9.get(addMonths(d1, -12)); $('#c-jpfbb').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">${ym(d1)} ${nf(v1 / 1e3, 1)}Tbps · YoY ${v0 ? pct((v1 / v0 - 1) * 100) : '—'}</div>`); }
  const am = Object.entries(W.amsix || {}).sort().filter(e => e[0] >= '2020-01-01'), amAll = new Map(Object.entries(W.amsix || {}));
  const s12 = d => { let a = 0, b = 0; for (let k = 0; k < 12; k++) { const x = amAll.get(addMonths(d, -k)), y = amAll.get(addMonths(d, -12 - k)); if (x == null || y == null) return null; a += x; b += y; } return (a / b - 1) * 100; };
  barChart($('#c-ams'), {x: am.map(e => e[0]), xfmt: ym, yfmt: v => nf(v, 0), height: 220, series: [{name: 'AMS-IX 교환량(PB)', color: col(2), values: am.map(e => e[1])}]});
  if (am.length) { const d = am.at(-1)[0]; $('#c-ams').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">${ym(d)} ${nf(am.at(-1)[1], 0)}PB · 12개월 합 YoY ${pct(s12(d))} · 월 YoY ${pct((am.at(-1)[1] / (amAll.get(addMonths(d, -12)) || NaN) - 1) * 100)}</div>`); }
  const dm = Object.entries(W.decix_monthly || {}).sort();
  lineChart($('#c-decix'), {x: dm.map(e => e[0]), yfmt: v => nf(v, 0), height: 220, series: [{name: '월평균', color: col(0), values: dm.map(e => e[1].avg)}, {name: '월피크', color: col(1), values: dm.map(e => e[1].peak)}]});
  if (W.decix_meta?.['all-time-peak']) $('#c-decix').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">사상 최대 ${nf(W.decix_meta['all-time-peak'], 2)}Tbps · 1년 평균 ${nf(W.decix_meta['graph-average'], 2)}Tbps${W.errors?.decix ? ' · 최근 수집 실패(이전 값 유지)' : ''}</div>`);
}

// 유선망 — capex·백본 비중 · 트래픽 수준·전망 · 접속수익 (manual/wired_*.csv, 통신서비스/국내유선망_capex_트래픽_접속수익 노트)
function wiredNet() {
  const M = S.data.manual, CP = M.wired_capex || [], IC = M.wired_ic || [], RT = M.wired_ic_rates || [], TR = M.wired_traffic_kr || [];
  if (!CP.length) { $('#t-wbb').innerHTML = '<div class="empty">manual/wired_capex.csv 없음</div>'; return; }
  const v = (c, y, cat) => { const r = CP.find(x => x.company === c && +x.year === y && x.category === cat); return r ? +r.value : null; };
  // 1) KT capex 구성(2012~20) + 합계(2021~25)
  const ys = [...new Set(CP.filter(r => r.company === 'KT' && r.category === '합계').map(r => +r.year))].sort();
  const parts = ['가입자망', '백본', '기업(B2B)', '기타'];
  barChart($('#c-wcapex'), {x: ys.map(String), stacked: true, yfmt: v => nf(v, 0), height: 230, series: [...parts.map((p, i) => ({name: p, color: col(i), values: ys.map(y => v('KT', y, p))})), {name: '합계(구성 미공시)', color: '#b8c4c2', values: ys.map(y => v('KT', y, '가입자망') == null ? v('KT', y, '합계') - (v('KT', y, '백본') || 0) : null)}]});
  // 2) 백본 비중 실적 + 2025 추정
  const shr = ys.filter(y => v('KT', y, '백본')).map(y => [y, v('KT', y, '백본'), v('KT', y, '합계')]);
  const est = ['KT', 'SK브로드밴드', 'LG유플러스', '드림라인', '세종텔레콤', 'LG헬로비전'].map(c => { const r = CP.find(x => x.company === c && x.year === '2025' && x.category === '백본 추정'); return r ? {c, mid: +r.value, lo: v(c, 2025, '백본 추정 하단'), hi: v(c, 2025, '백본 추정 상단'), tot: v(c, 2025, '합계'), b: r.basis, conf: r.confidence} : null; }).filter(Boolean);
  const sum = k => est.reduce((a, r) => a + (r[k] || 0), 0);
  $('#t-wbb').innerHTML = `<table><thead><tr><th class="l">KT 별도</th>${shr.map(r => `<th>${r[0]}</th>`).join('')}</tr></thead><tbody>
    <tr><td class="l">백본 capex</td>${shr.map(r => `<td>${nf(r[1], 0)}</td>`).join('')}</tr>
    <tr><td class="l">총 capex 대비</td>${shr.map(r => `<td>${nf(r[1] / r[2] * 100, 1)}%</td>`).join('')}</tr></tbody></table>
    <div class="sub" style="margin:4px 0 8px">SKB 백본망 73.8(2018, 9.5%) · 97.9(2019, 12.0%) · KT 유선 capex 대비 백본 31~42%(2011~18) · 2021~ 분할 공시 중단</div>
    <table class="wrap"><thead><tr><th class="l">2025 백본 capex (추정)</th><th>총 capex</th><th>백본 중간</th><th>범위</th><th class="l">근거</th></tr></thead><tbody>${est.map(r => `<tr><td class="l">${esc(r.c)}</td><td>${r.tot == null ? '—' : nf(r.tot, 0)}</td><td><b>${nf(r.mid, 0)}</b></td><td>${nf(r.lo, 0)}~${nf(r.hi, 0)}</td><td class="l sub">${esc(r.b)} · ${esc(r.conf)}</td></tr>`).join('')}
    <tr><td class="l"><b>합계</b></td><td></td><td><b>${nf(sum('mid'), 0)}</b></td><td>${nf(sum('lo'), 0)}~${nf(sum('hi'), 0)}</td><td class="l sub">통신3사 총 capex 약 6.0조 대비 12~16%</td></tr></tbody></table>`;
  // 3) 트래픽 수준·전망(시나리오)
  const base = 25, yrs = Array.from({length: 11}, (_, i) => 2025 + i), SC = [['Low 10%', 0.10], ['Base 14%', 0.14], ['High-AI 20%', 0.20]];
  lineChart($('#c-wtraf'), {x: yrs.map(y => y + '-01-01'), xfmt: d => d.slice(0, 4), yfmt: v => nf(v, 0), height: 230, series: SC.map(([n, g], i) => ({name: n, color: col(i), dash: i !== 1, values: yrs.map(y => base * (1 + g) ** (y - 2025))}))});
  const pick = s => TR.filter(r => r.series === s).sort((a, b) => String(a.date).localeCompare(String(b.date))).at(-1);
  const LV = [['국내 유선(추정, 월평균)', '약 25Tbps (19~42)', '회선당 월 250~550GB × 2,450만 회선 · 일본 회선당 사용량 기준 22~26', 'L'],
    ['국제 대역폭 실사용', pick('kr_international_bandwidth_used'), '', ''], ['무선(비교)', pick('kr_mobile_traffic'), '', ''], ['KINX IX 평균', pick('kr_ix_traffic_avg_in'), '', ''], ['구글 비중', pick('google_share_of_kr_traffic'), '', ''], ['넷플릭스 비중', pick('netflix_share_of_kr_traffic'), '', '']];
  $('#t-wtraf').innerHTML = `<table class="wrap"><thead><tr><th class="l">항목</th><th>값</th><th class="l">기준일·근거</th></tr></thead><tbody>${LV.map(([n, r, b, c]) => typeof r === 'string' ? `<tr><td class="l">${esc(n)}</td><td><b>${esc(r)}</b></td><td class="l sub">${esc(b)} <span class="tag">${esc(c)}</span></td></tr>` : r ? `<tr><td class="l">${esc(n)}</td><td>${esc(r.value)} ${esc(r.unit)}</td><td class="l sub">${esc(r.date)} · ${esc((r.source_title || '').slice(0, 40))} <span class="tag">${esc(r.confidence)}</span></td></tr>` : '').join('')}</tbody></table>
    <div class="sub" style="margin-top:6px">2030: Low 40 · Base 48 · High-AI 62Tbps / 2035: 65 · 93 · 155Tbps (추정) · 정부 '백본 4배'는 장비 용량 목표 · KT 1,675Tbps(2035)는 AIDC 18.4GW 전제 국제 구간</div>`;
  // 4) 접속 비용·수익 추이
  const ser = (c, seg, met) => IC.filter(r => r.company === c && r.segment === seg && r.metric === met);
  const L4 = [['SKB 접속료 비용(유선)', ser('SK브로드밴드', 'total_ic', 'cost')], ['KT 접속비용(유·무선)', ser('KT', 'total_ic', 'cost')], ['LGU+ 접속료 비용(유·무선)', ser('LG유플러스', 'total_ic', 'cost')], ['SKT 별도 접속수익(무선)', ser('SKT별도', 'mobile_ic', 'revenue')], ['SKT 연결 유선 접속수익', ser('SKT연결(=SKB 유선)', 'fixed_voice_ic', 'revenue')], ['인터넷 상호접속 시장', ser('시장합계', 'market_total', 'revenue')], ['유선전화 음성 접속시장', ser('음성 접속시장', 'fixed_voice', 'revenue')]];
  const ix = [...new Set(L4.flatMap(([, rs]) => rs.map(r => +r.year)))].sort();
  lineChart($('#c-wic'), {x: ix.map(y => y + '-01-01'), xfmt: d => d.slice(0, 4), yfmt: v => nf(v, 0), height: 230, labels: false, series: L4.map(([n, rs], i) => { const m = new Map(rs.map(r => [+r.year, +r.value])); return {name: n, color: col(i), dash: i >= 3, values: ix.map(y => m.get(y) ?? null)}; })});
  const ir = RT.filter(r => r.ic_type === 'internet_ic' && r.value && !isNaN(+r.value));
  const sc = [['Low (2016~24 추세 −7.1%/년)', -0.071], ['Base (트래픽 +14%, 요율 −12.3%/년)', 0], ['High-AI (트래픽 +20%, 요율 −12.3%/년)', 1.2 / 1.14 - 1]], sh = [0.341, 0.357, 0.301], op = [2469.1, 1073.2, 892.1];
  $('#t-wic').innerHTML = `<table class="wrap"><thead><tr><th class="l">인터넷 상호접속 시나리오</th><th>2030 시장</th><th>KT Δ</th><th>SK군 Δ</th><th>LG군 Δ</th><th class="l">Δ/2025 연결 OP</th></tr></thead><tbody>${sc.map(([n, g]) => { const m = 180.7 * (1 + g) ** 6, d = m - 180.7; return `<tr><td class="l">${esc(n)}</td><td>${nf(m, 0)}</td>${sh.map(s => `<td class="${sgn(d)}">${nf(d * s, 0)}</td>`).join('')}<td class="l sub">${sh.map((s, i) => pct(d * s / op[i] * 100, 1)).join(' · ')}</td></tr>`; }).join('')}</tbody></table>
    <div class="sub" style="margin:4px 0 8px">2024 시장 180.7십억원(KISDI, KT 34.1·SK군 35.7·LG군 30.1%) · 3사 간 교환비율 1:1.8 이내 무정산(2020~) → 이탈 시 순발신 1EB당 약 8.5~20십억원 (추정)</div>
    <table class="wrap"><thead><tr><th class="l">인터넷 접속요율</th><th>원/TB</th><th class="l">시점</th><th class="l">신뢰도</th></tr></thead><tbody>${ir.map(r => `<tr><td class="l">${esc(r.item)}</td><td>${nf(+r.value, 0)}</td><td class="l">${esc(r.effective_period)}</td><td class="l">${esc(r.confidence)}</td></tr>`).join('')}</tbody></table>`;
  // 4-1) 회사별 유선 접속수익(공시·추정) — manual/wired_ic_company.csv
  const WC = (S.data.manual.wired_ic_company || []).filter(r => r.value !== '' && !isNaN(+r.value));
  if (WC.length) {
    const cv = (co, y, c) => { const r = WC.find(x => x.company === co && +x.year === y && x.component === c); return r ? +r.value : null; };
    const yrs = [...new Set(WC.map(r => +r.year))].sort(), CO3 = ['KT', 'SKB', 'LGU+'];
    lineChart($('#c-wicco'), {x: yrs.map(y => y + '-01-01'), yfmt: v => nf(v, 0), height: 240, labels: false, series: [...CO3.map((c, i) => ({name: `${c} 추정 합계`, color: col(i), values: yrs.map(y => cv(c, y, 'total_est'))})), {name: 'SKB 공시(SKT 연결 유선 접속수익)', color: col(1), dash: true, values: yrs.map(y => cv('SKB', y, 'disclosed'))}]});
    const ty = yrs.filter(y => WC.some(r => +r.year === y && r.component === 'total_est')), y1 = ty.at(-1), y0 = ty[0];
    const voice = (c, y) => y >= 2022 ? cv(c, y, 'voice_calibrated') : (cv(c, y, 'voice_pstn_est') || 0) + (cv(c, y, 'voice_voip_est') || 0);
    $('#t-wicco').innerHTML = `<table class="wrap"><thead><tr><th class="l">${y1} (추정)</th><th>유선전화</th><th>인터넷전화</th><th>음성(보정)</th><th>인터넷 상호접속</th><th>합계</th><th>${y0} 합계</th><th>변화</th><th>공시 접속비용</th></tr></thead><tbody>${CO3.map(c => { const t1 = cv(c, y1, 'total_est'), t0 = cv(c, y0, 'total_est'); return `<tr><td class="l"><b>${c}</b>${c === 'SKB' ? `<div class="sub">공시 유선 접속수익 ${nf(cv('SKB', y1, 'disclosed'), 1)}(음성)</div>` : ''}</td><td>${nf(cv(c, y1, 'voice_pstn_est'), 1)}</td><td>${nf(cv(c, y1, 'voice_voip_est'), 1)}</td><td>${nf(voice(c, y1), 1)}</td><td>${nf(cv(c, y1, 'internet_ic_est'), 1)}</td><td><b>${nf(t1, 1)}</b></td><td>${nf(t0, 1)}</td><td class="${sgn(t1 / t0 - 1)}">${pct((t1 / t0 - 1) * 100, 0)}</td><td>${nf(cv(c, y1, 'ic_cost_disclosed'), 1)}<div class="sub">${c === 'SKB' ? '유선' : '유·무선 합'}</div></td></tr>`; }).join('')}</tbody></table>
      <div class="sub" style="margin-top:6px">(F) 회선점유 ${y1}: 시내전화 KT ${nf(+(WC.find(r => r.company === 'KT' && +r.year === y1 && r.component === 'voice_pstn_est')?.basis.match(/점유 ([\d.]+)%/)?.[1] || 0), 1)}% · 인터넷 상호접속 2024 KISDI KT 34.1 / SK군 35.7 / LG군 30.1% · (O) 음성은 접속료 인하(2016 12.0 → 2025 6.7원/분)와 물량 감소로 축소, 인터넷 상호접속은 요율 재산정으로 트래픽 증가가 상쇄 · 2022년 이후 값은 SKB 실제치 보정으로 앞 시기와 불연속</div>`;
  }
  // 4-2) 접속수익·비용 분기 추이(공시)와 전망 — manual/wired_ic_quarterly.csv · wired_ic_forecast.csv
  const WQ = M.wired_ic_quarterly || [], WF = (M.wired_ic_forecast || []).filter(r => r.value !== '' && !isNaN(+r.value));
  if (WQ.length && $('#t-wicq')) {
    const pk = p => p.slice(2) + p[0], ps = [...new Set(WQ.map(r => r.period))].sort((a, b) => pk(a).localeCompare(pk(b)));
    const names = [...new Set(WQ.map(r => r.series))];
    const qv = (s, p) => { const r = WQ.find(x => x.series === s && x.period === p); return r && r.value !== '' ? +r.value : null; };
    const yy = ps.at(-1).slice(2), cur = ps.filter(p => p.slice(2) === yy), prv = cur.map(p => p.slice(0, 2) + (yy - 1));
    const tot = (s, a) => a.every(p => qv(s, p) != null) ? a.reduce((t, p) => t + qv(s, p), 0) : null;
    $('#t-wicq').innerHTML = `<table><thead><tr><th class="l">항목</th>${ps.map(p => `<th>${esc(p)}</th>`).join('')}<th>${cur.length}개 분기 누적</th><th>전년 동기</th><th>증감</th></tr></thead><tbody>${names.map(s => { const r0 = WQ.find(x => x.series === s), a = tot(s, cur), b = tot(s, prv), d = a != null && b ? (a / b - 1) * 100 : null;
      return `<tr title="${esc(r0.note)}"><td class="l">${esc(s)} <span class="tag">${r0.kind === 'revenue' ? '수익' : '비용'}</span></td>${ps.map(p => `<td>${qv(s, p) == null ? '—' : nf(qv(s, p), 1)}</td>`).join('')}<td><b>${a == null ? '—' : nf(a, 1)}</b></td><td>${b == null ? '—' : nf(b, 1)}</td><td>${d == null ? '—' : pct(d, 1)}</td></tr>`; }).join('')}</tbody></table>
      <div class="sub" style="margin-top:6px">(F) 최신 ${esc(ps.at(-1))} · DART 분기·반기·사업보고서 주석과 손익계산서 · 분기 값은 누적에서 직전 누적을 뺀 값 · LGU+는 분기에 접속료를 공시하지 않음(연 1회) · 행에 마우스를 올리면 산출 근거</div>`;
  }
  if (WF.length && $('#c-wicf')) {
    const fv = (s, y, sc) => { const r = WF.find(x => x.series === s && +x.year === y && x.scenario === sc); return r ? +r.value : null; };
    const act = (s, y) => { const r = WF.find(x => x.series === s && +x.year === y && x.type === 'actual'); return r ? +r.value : null; };
    const asm = (s, y, sc) => WF.find(x => x.series === s && +x.year === y && x.scenario === sc)?.assumption || '';
    const main = ['SKT 연결 무선 접속수익', 'SKT 연결 망접속정산비용', 'KT 접속비용 (연결)', 'LGU+ 접속료 (연결)', 'SKB 접속료'];
    const ys = [...new Set(WF.filter(r => main.includes(r.series)).map(r => +r.year))].sort(), yA = Math.max(...WF.filter(r => r.type === 'actual' && main.includes(r.series)).map(r => +r.year));
    lineChart($('#c-wicf'), {x: ys.map(y => y + '-01-01'), yfmt: v => nf(v, 0), height: 260, labels: false, series: main.flatMap((s, i) => [{name: s, color: col(i), values: ys.map(y => act(s, y))}, {name: s + ' 전망', color: col(i), dash: true, values: ys.map(y => y === yA ? act(s, y) : y > yA ? fv(s, y, 'Base') : null)}])});
    const lg = $('#c-wicf').querySelector('.legend'); if (lg) lg.innerHTML = main.map((s, i) => `<span><i style="background:${col(i)}"></i>${esc(s)}</span>`).join('') + '<span class="sub">실선 = 실적 · 점선 = 전망(Base)</span>';
    const all = [...new Set(WF.filter(r => !/추정$/.test(r.series)).map(r => r.series))], cols = [yA + 1, yA + 3, yA + 5];
    const mob = 'SKT 연결 무선 접속수익';
    $('#t-wicf').innerHTML = `<table class="wrap"><thead><tr><th class="l">전망 (추정)</th><th>${yA}</th>${cols.map(y => `<th>${y}E</th>`).join('')}<th>연평균</th><th class="l">가정</th></tr></thead><tbody>${all.map(s => { const a = act(s, yA), has = fv(s, cols[0], 'Base') != null, v5 = fv(s, cols[2], 'Base'), g = has && a && v5 ? ((v5 / a) ** (1 / 5) - 1) * 100 : null, lo = fv(s, cols[0], 'Low'), hi = fv(s, cols[0], 'High');
      return `<tr><td class="l">${esc(s)}</td><td>${a == null ? '—' : nf(a, 1)}</td>${has ? cols.map(y => `<td>${nf(fv(s, y, 'Base'), 0)}</td>`).join('') : `<td>${nf(lo, 0)}~${nf(hi, 0)}</td><td class="sub">보류</td><td class="sub">보류</td>`}<td>${g == null ? '—' : pct(g, 1)}</td><td class="l sub">${has ? `${esc(asm(s, cols[0], 'Base'))} → 이후 ${esc(asm(s, cols[0] + 1, 'Base'))}` : `${esc(asm(s, cols[0], 'Low'))} / ${esc(asm(s, cols[0], 'High'))}`}</td></tr>`; }).join('')}</tbody></table>
      <div class="sub" style="margin-top:6px">무선 접속수익 ${cols[2]}E 범위 ${nf(fv(mob, cols[2], 'Low'), 0)}(연 −7.5%)~${nf(fv(mob, cols[2], 'High'), 0)}(연 −3%) · 2021~25년 실제 추세는 연 −7.0% · 2026~27년 음성 접속료 고시 내용은 [미확보]</div>`;
    const est = ['KT', 'SKB', 'LGU+'].map(c => `${c} 유선 접속수익 추정`), sumA = est.reduce((t, s) => t + (act(s, yA) || 0), 0), sumF = (y, sc) => est.reduce((t, s) => t + (fv(s, y, sc) || 0), 0);
    $('#t-wice').innerHTML = `<table class="wrap"><thead><tr><th class="l">3사 유선 접속수익 추정 합계 (시나리오)</th><th>${yA}</th>${cols.map(y => `<th>${y}E</th>`).join('')}<th>KT / SKB / LGU+ ${cols[2]}E</th><th class="l">가정</th></tr></thead><tbody>${['Low', 'Base', 'High-AI'].map(sc => `<tr><td class="l">${sc === 'Base' ? '<b>Base</b>' : sc}</td><td>${nf(sumA, 1)}</td>${cols.map(y => `<td>${nf(sumF(y, sc), 0)}</td>`).join('')}<td>${est.map(s => nf(fv(s, cols[2], sc), 0)).join(' / ')}</td><td class="l sub">${esc(asm(est[0], cols[0], sc))}</td></tr>`).join('')}</tbody></table>
      <div class="sub" style="margin-top:6px">위 '유선 접속수익 — SKB·KT·LGU+' 추정치(음성 + 인터넷 상호접속)를 연장한 값 · 위 차트의 ${yA}년 추정치는 Low 경로(연 −7.1% 보간)로 그려져 있어, Base 가정이 맞다면 ${yA}년 값이 약 13 낮게 잡힌 것 · 2024년 이후 인터넷 상호접속 요율·무정산 구간은 [미확보]</div>`;
  }
  // 5) DART 자동 갱신(collect/wirednet.py)
  const WD = S.data.wirednet?.dart || {};
  const yrs2 = [...new Set(Object.keys(WD).map(k => +k.split('|')[1]))].sort(), yN = yrs2.at(-1);
  const perN = ['FY', 'Q3', 'H1', 'Q1'].find(p => Object.keys(WD).some(k => k.includes(`|${yN}|${p}|`)));
  const PL = {Q1: '1Q 누적', H1: '상반기 누적', Q3: '3Q 누적', FY: '연간'};
  const COS = [['KT', 'OFS', 'KT 별도'], ['SKT', 'OFS', 'SKT 별도(무선)'], ['SKT', 'CFS', 'SKT 연결(SKB 포함)'], ['LGU+', 'OFS', 'LGU+ 별도'], ['LG헬로비전', 'CFS', 'LG헬로비전'], ['드림라인', 'CFS', '드림라인'], ['세종텔레콤', 'CFS', '세종텔레콤'], ['KINX', 'CFS', 'KINX']];
  const g = (c, y, f, m) => WD[`${c}|${y}|${perN}|${f}`]?.[m];
  if (yN && perN) $('#t-wauto').innerHTML = `<table class="wrap"><thead><tr><th class="l">회사</th><th>유형자산 취득 ${yN} ${PL[perN]}</th><th>전년 동기</th><th>증감</th><th>${yN - 1} 연간</th><th>망접속정산비용 ${PL[perN]}</th><th>전년 동기</th></tr></thead><tbody>${COS.map(([c, f, n]) => { const a = g(c, yN, f, 'ppe'), b = g(c, yN - 1, f, 'ppe'), fy = WD[`${c}|${yN - 1}|FY|${f}`]?.ppe, ic = g(c, yN, f, 'ic_cost'), ic0 = g(c, yN - 1, f, 'ic_cost'); if (a == null && fy == null) return ''; const d = a != null && b ? (a / b - 1) * 100 : null; return `<tr><td class="l">${esc(n)}</td><td>${a == null ? '—' : nf(a, 1)}</td><td>${b == null ? '—' : nf(b, 1)}</td><td class="${sgn(d)}">${d == null ? '—' : pct(d, 0)}</td><td>${fy == null ? '—' : nf(fy, 1)}</td><td>${ic == null ? '—' : nf(ic, 1)}</td><td>${ic0 == null ? '—' : nf(ic0, 1)}</td></tr>`; }).join('')}</tbody></table><div class="sub" style="margin-top:4px">갱신 ${esc(S.data.wirednet?.updated || '—')} · KT·SKB 접속비용과 SKT 접속수익은 분기보고서 주석·손익계산서에 있으나 재무 API로는 잡히지 않음 → 분기보고서 제출 후 manual/wired_ic_quarterly.csv 갱신(LGU+는 연 1회, 사업보고서)</div>`;
  else $('#t-wauto').innerHTML = '<div class="empty">data/wirednet.json 없음 — 전체 갱신 후 표시</div>';
  leasedLine();
  safe('전용회선 연도별', leasedHist, '#ll-hist');
}

// 전용회선 시장 — manual/leased_line.csv (KISDI 경쟁상황평가 + IR 회선매출 대리지표 + 2025 추정)
function leasedLine() {
  const L = S.data.manual.leased_line || [], el = $('#t-ll1');
  if (!el) return;
  if (!L.length) { el.innerHTML = '<div class="empty">manual/leased_line.csv 없음</div>'; return; }
  const g = (series, co, seg, met, per) => { const r = L.find(x => x.series === series && x.company === co && x.segment === seg && x.metric === met && (!per || x.period === per)); return r && r.value !== '' && !isNaN(+r.value) ? +r.value : null; };
  const yK = Math.max(...L.filter(r => r.series === 'kisdi_market' && r.kind === 'actual').map(r => +r.period));
  // 1) 2024 구간별 × 사업자 (KISDI)
  const SEGS = ['국내(시내·시외·기타)', '인터넷전용', '국제'];
  const segTot = s => g('kisdi_market', '전체시장', s, 'revenue', String(yK));
  const coRev = (s, names) => { for (const n of names) { const v = g('kisdi_company', n, s, 'revenue', String(yK)); if (v != null) return v; } return null; };
  const CO = [['KT', ['KT']], ['LG(국내는 LGU+ 단독)', ['LG군', 'LG유플러스']], ['SK군', ['SK군']], ['삼성SDS', ['삼성SDS']]];
  const val = CO.map(([, ns]) => SEGS.map(s => coRev(s, ns)));
  const etc = SEGS.map((s, j) => segTot(s) - val.reduce((t, a) => t + (a[j] || 0), 0));
  barChart($('#c-ll1'), {x: SEGS.map(s => s.replace('(시내·시외·기타)', '')), stacked: true, yfmt: v => nf(v, 0), height: 230, series: [...CO.map(([n], i) => ({name: n, color: col(i), values: val[i]})), {name: '기타(세종·드림라인·LG헬로 등)', color: '#b8c4c2', values: etc}]});
  const tot = g('kisdi_market', '전체시장', '전체', 'revenue', String(yK)), t0 = g('kisdi_market', '전체시장', '전체', 'revenue', String(yK - 1));
  const sh = (co, seg, m) => g('kisdi_company', co, seg, m, String(yK));
  const ROWS = [['KT', 'KT'], ['LG유플러스', 'LG유플러스'], ['LG군', 'LG군(LGU+·데이콤크로싱·LG헬로)'], ['SK브로드밴드', 'SK브로드밴드'], ['SK군', 'SK군(SKB·SKT·SK텔링크)'], ['삼성SDS', '삼성SDS']];
  const fs = v => v == null ? '—' : nf(v, 1);
  el.innerHTML = `<table class="wrap"><thead><tr><th class="l">${yK} (KISDI)</th><th>전체 매출</th><th>점유</th><th>국내 매출·회선</th><th>인터넷전용 매출·회선</th><th>국제 매출·회선</th></tr></thead><tbody>
    <tr><td class="l"><b>시장 합계</b></td><td><b>${nf(tot, 1)}</b></td><td class="${sgn(tot / t0 - 1)}">${pct((tot / t0 - 1) * 100, 1)}</td>${SEGS.map(s => `<td>${nf(segTot(s), 1)}</td>`).join('')}</tr>
    ${ROWS.map(([c, full]) => { const rt = g('kisdi_company', full, '전체', 'revenue_total', String(yK)); return `<tr><td class="l">${esc(c)}</td><td>${fs(rt)}</td><td>${rt ? nf(rt / tot * 100, 1) + '%' : '—'}</td>${SEGS.map(s => `<td>${fs(sh(c, s, 'rev_share'))}% · ${fs(sh(c, s, 'circuit_share'))}%</td>`).join('').replace(/—%/g, '—')}</tr>`; }).join('')}</tbody></table>
    <div class="sub" style="margin-top:6px">(F) 십억원 · 구간 칸은 매출 점유 · 회선 수 점유 · KT는 2Mbps 이하 저·중속 회선이 많아 회선 점유가 매출 점유보다 높음 · 인터넷전용만 +1.4% 성장(${yK}) · 국제는 해외 사업자 미집계로 국내사 점유 과대 · ${yK - 1} 합계도 같은 보고서 표 원문 값 · 연도별 변화는 아래</div>`;
  // 2) 회선매출 대리지표 (IR) — 연간·반기 YoY
  const PX = [...new Set(L.filter(r => r.series === 'proxy').map(r => r.company))];
  const pv = (co, per) => g('proxy', co, '회선 대리지표', 'revenue', per);
  const sumQ = (co, qs) => qs.every(q => pv(co, q) != null) ? qs.reduce((t, q) => t + pv(co, q), 0) : null;
  const yoy = (a, b) => a != null && b ? (a / b - 1) * 100 : null;
  const cell = v => v == null ? '<td>—</td>' : `<td class="${sgn(v)}">${pct(v, 1)}</td>`;
  const lo = g('estimate', '전체시장', '전체', 'revenue_low'), hi = g('estimate', '전체시장', '전체', 'revenue_high'), mid = g('estimate', '전체시장', '전체', 'revenue_mid');
  const enote = L.find(r => r.series === 'estimate')?.note || '';
  $('#t-ll2').innerHTML = `<table class="wrap"><thead><tr><th class="l">회선매출 대리지표 (IR, 십억원)</th><th>FY24</th><th>FY25</th><th>FY25 YoY</th><th>1Q26 YoY</th><th>2Q26 YoY</th><th>1H26 YoY</th></tr></thead><tbody>${PX.map(c => { const f4 = pv(c, 'FY24'), f5 = pv(c, 'FY25'); return `<tr><td class="l">${esc(c)}</td><td>${fs(f4)}</td><td>${fs(f5)}</td>${cell(yoy(f5, f4))}${cell(yoy(pv(c, '1Q26'), pv(c, '1Q25')))}${cell(yoy(pv(c, '2Q26'), pv(c, '2Q25')))}${cell(yoy(sumQ(c, ['1Q26', '2Q26']), sumQ(c, ['1Q25', '2Q25'])))}</tr>`; }).join('')}</tbody></table>
    <table class="wrap" style="margin-top:8px"><thead><tr><th class="l">전용회선 시장 (KISDI 기준)</th><th>${yK - 1}</th><th>${yK}</th><th>${yK + 1}E 하단</th><th>${yK + 1}E 중간</th><th>${yK + 1}E 상단</th></tr></thead><tbody>
      <tr><td class="l">시장 매출</td><td>${nf(t0, 1)}</td><td><b>${nf(tot, 1)}</b></td><td>${nf(lo, 1)}</td><td><b>${nf(mid, 1)}</b></td><td>${nf(hi, 1)}</td></tr>
      <tr><td class="l">전년비</td>${cell(null)}${cell((tot / t0 - 1) * 100)}${cell((lo / tot - 1) * 100)}${cell((mid / tot - 1) * 100)}${cell((hi / tot - 1) * 100)}</tr></tbody></table>
    <div class="sub" style="margin-top:6px">(추정) ${esc(enote)} · KT 대리지표에는 Kornet·VPN, LGU+ 기업회선에는 인터넷 상품이 섞여 있어 성장률이 실제보다 높게 나옴(2024: 대리지표 +1.5% vs KISDI −0.7%) · SKB는 FY24 DC 제외 값 [미확보] → 0% 가정 · (O) 2026 상반기 대리지표는 0% 안팎(SKB 역성장) → 반등 신호 없음, 성장은 DC·AIDC 매출에서 발생 · ${yK + 1} 확정치는 KISDI 2026년도 평가(2026-12-31 전후 예정)로 교체</div>`;
}

// 전용회선 연도별 변화 — manual/leased_line_hist.csv (KISDI 경쟁상황평가 10개년 추이표 · 그림 판독 · 계산)
const LLH = {from: 2020, mk: '전체'};
function leasedHist() {
  const H = S.data.manual.leased_line_hist || [], el = $('#ll-hist');
  if (!el) return;
  if (!H.length) { el.innerHTML = '<div class="empty">manual/leased_line_hist.csv 없음</div>'; return; }
  const ix = {}; H.forEach(r => { if (r.value !== '' && !isNaN(+r.value)) ix[[r.year, r.market, r.company, r.metric].join('|')] = +r.value; });
  const g = (y, mk, co, met) => { const v = ix[[y, mk, co, met].join('|')]; return v == null ? null : v; };
  const yrs = H.filter(r => r.metric === 'revenue').map(r => +r.year), yMax = Math.max(...yrs), yMin = Math.min(...yrs);
  const Y = []; for (let y = Math.max(LLH.from, yMin); y <= yMax; y++) Y.push(y);
  const y0 = Y[0], y1 = Y.at(-1), n = y1 - y0, mk = LLH.mk;
  const cagr = (a, b) => a > 0 && b > 0 && n > 0 ? (Math.pow(b / a, 1 / n) - 1) * 100 : null;
  const f1 = v => v == null ? '—' : nf(v, 1);
  const chg = (v, d = 1, u = '%') => v == null || !isFinite(v) ? '<td>—</td>' : `<td class="${sgn(v)}">${(v > 0 ? '+' : '') + v.toFixed(d) + u}</td>`;
  const th = Y.map(y => `<th>${y}</th>`).join('');
  const dx = Y.map(y => y + '-12-31'), yy = s => String(s).slice(0, 4);
  // 1) 서비스별 매출·회선
  const SV = ['시내·외', '기타', '인터넷', '국제'], rv = (y, k) => g(y, '서비스별', k, 'revenue'), cv = (y, k) => g(y, '서비스별', k, 'circuits');
  const tot = y => rv(y, '합계');
  const svRow = (k, lab, bold) => `<tr><td class="l">${bold ? '<b>' + lab + '</b>' : lab}</td>${Y.map(y => `<td>${bold ? '<b>' + f1(rv(y, k)) + '</b>' : f1(rv(y, k))}</td>`).join('')}${chg(cagr(rv(y0, k), rv(y1, k)))}<td>${f1(rv(y0, k) / tot(y0) * 100)} → ${f1(rv(y1, k) / tot(y1) * 100)}</td></tr>`;
  const exKT = y => tot(y) - (g(y, '인터넷', 'KT', 'revenue') || 0);
  const cRow = (k, lab) => `<tr><td class="l">${lab}</td>${Y.map(y => `<td>${nf(cv(y, k) / 1000, 1)}</td>`).join('')}${chg(cagr(cv(y0, k), cv(y1, k)))}<td>${nf(rv(y0, k) * 1e3 / cv(y0, k), 2)} → ${nf(rv(y1, k) * 1e3 / cv(y1, k), 2)}</td></tr>`;
  // 2) 시장별 사업자
  const MK = ['전체', '국내', '인터넷', '국제'], MKL = {전체: '전체', 국내: '국내(시내·시외·기타)', 인터넷: '인터넷전용', 국제: '국제'};
  const cos = [...new Set(H.filter(r => r.market === mk && r.metric === 'revenue').map(r => r.company))];
  const isSub = c => ['데이콤크로싱', 'LG헬로', 'SKB', 'SKT', 'SK텔링크'].includes(c) || (c === 'LGU+' && mk !== '국내');
  const mt = y => g(y, mk, '합계', 'revenue');
  const shr = (y, c) => { const v = g(y, mk, c, 'revenue'), t = mt(y); return v == null || !t ? null : v / t * 100; };
  const coRow = c => { const a = g(y0, mk, c, 'revenue'), b = g(y1, mk, c, 'revenue'), sa = shr(y0, c), sb = shr(y1, c), s = isSub(c), T = c === '합계';
    return `<tr${s ? ' style="color:var(--muted)"' : ''}><td class="l">${s ? '└ ' : ''}${T ? '<b>시장 합계</b>' : esc(c)}</td>${Y.map(y => `<td>${T ? '<b>' + f1(g(y, mk, c, 'revenue')) + '</b>' : f1(g(y, mk, c, 'revenue'))}</td>`).join('')}${chg(cagr(a, b))}<td>${T ? '100' : f1(sa)} → ${T ? '100' : f1(sb)}</td>${T ? '<td>—</td>' : chg(sa != null && sb != null ? sb - sa : null, 1, '%p')}</tr>`; };
  const top = cos.filter(c => !isSub(c) && c !== '합계');
  const lead = top.filter(c => ['KT', 'LG군', 'LGU+', 'SK군', '삼성SDS'].includes(c));
  // 회선 수 점유 (그림 판독)
  const cc = [...new Set(H.filter(r => r.market === mk && r.metric === 'circuit_share' && +r.year >= y0).map(r => r.company))];
  const ccT = cc.length ? `<table class="wrap"><thead><tr><th class="l">회선 수 점유 (%)</th>${th}<th>변화</th></tr></thead><tbody>${cc.map(c => { const a = g(y0, mk, c, 'circuit_share'), b = g(y1, mk, c, 'circuit_share'); return `<tr><td class="l">${esc(c)}</td>${Y.map(y => `<td>${f1(g(y, mk, c, 'circuit_share'))}</td>`).join('')}${chg(a != null && b != null ? b - a : null, 1, '%p')}</tr>`; }).join('')}</tbody></table>
    <div class="sub" style="margin-top:4px">(F·그림 판독) 보고서 막대 그래프 라벨을 읽은 값${mk === '국제' ? ' · 국제는 전체 약 1,400회선이라 한두 건 계약에도 크게 변동 · 데이콤크로싱 2021년부터 제외' : mk === '국내' ? ' · KT는 2Mbps 이하 저·중속 회선이 많아 회선 점유가 매출 점유보다 높음(2024 저·중속 비중 30.1%)' : ' · LG헬로는 2019년부터 LG군에 포함'}</div>` : '<div class="sub">전체 시장 기준 회선 수 점유율은 보고서에 없음 → 국내·인터넷·국제를 선택</div>';
  // 영업이익 (2020~)
  const OPY = Y.filter(y => g(y, '국내', 'KT', 'op_profit') != null), OPC = ['KT', 'LGU+', 'SKB'];
  const opv = (y, c, m) => mk === '전체' ? ['국내', '인터넷', '국제'].reduce((t, k) => t + (g(y, k, c, m) || 0), 0) : g(y, mk, c, m);
  const opT = OPY.length ? `<table class="wrap"><thead><tr><th class="l">영업이익 (십억원)</th>${OPY.map(y => `<th>${y}</th>`).join('')}<th>${OPY.at(-1)} 이익률</th></tr></thead><tbody>${OPC.map(c => `<tr><td class="l">${c} 영업수익</td>${OPY.map(y => `<td>${f1(opv(y, c, 'op_revenue'))}</td>`).join('')}<td></td></tr><tr><td class="l"><b>${c} 영업이익</b></td>${OPY.map(y => { const v = opv(y, c, 'op_profit'); return `<td class="${sgn(v)}"><b>${f1(v)}</b></td>`; }).join('')}${chg(opv(OPY.at(-1), c, 'op_profit') / opv(OPY.at(-1), c, 'op_revenue') * 100)}</tr>`).join('')}</tbody></table>
    <div class="sub" style="margin-top:4px">(F) 사업자 영업보고서(회계분리) 기준${mk === '전체' ? ' · 전체는 국내+인터넷+국제 합산 [계산]' : ''} · 이익률은 [계산] · (O) 공통비 배부 방식이 사업자마다 달라 수준 비교보다 방향을 볼 것 · 보고서에 2020년부터만 수록</div>` : '';
  // 3) 집중도
  const hh = k => Y.map(y => g(y, k, '시장', 'hhi'));
  const rank = (y, k) => H.filter(r => +r.year === y && r.market === k && r.metric === 'rev_share').map(r => [r.company, +r.value]).sort((a, b) => b[1] - a[1]);
  const conT = MK.map(k => { const r0 = rank(y0, k), r1 = rank(y1, k), t3 = r => r.slice(0, 3).reduce((t, a) => t + a[1], 0);
    return `<tr><td class="l">${MKL[k]}</td><td>${esc(r0[0][0])} ${f1(r0[0][1])} → ${esc(r1[0][0])} ${f1(r1[0][1])}</td><td>${f1(r0[0][1] - r0[1][1])} → ${f1(r1[0][1] - r1[1][1])}</td><td>${f1(t3(r0))} → ${f1(t3(r1))}</td><td>${nf(g(y0, k, '시장', 'hhi'), 0)} → ${nf(g(y1, k, '시장', 'hhi'), 0)}</td>${chg(g(y1, k, '시장', 'hhi') - g(y0, k, '시장', 'hhi'), 0, '')}</tr>`; }).join('');
  // 4) 구조 변화·평가 결과
  const TX = H.filter(r => r.kind === 'text'), br = TX.filter(r => r.metric === 'break').sort((a, b) => a.year - b.year), vd = TX.filter(r => r.metric === 'verdict' && !r.company.startsWith('[미확보]')), miss = TX.filter(r => r.company.startsWith('[미확보]'));
  const kt0 = g(y0, '전체', 'KT', 'revenue') / tot(y0) * 100, kt1 = g(y1, '전체', 'KT', 'revenue') / tot(y1) * 100;
  el.innerHTML = `<h3 style="margin:18px 0 2px">연도별 변화 — KISDI 경쟁상황평가 (${y0}~${y1})</h3>
    <div class="sub">십억원(원문 억원 ÷ 10) · KISDI 통신시장 경쟁상황 평가(2025년도)의 10개년 추이표를 사용 — 과거 연도판을 따로 받지 않아도 같은 기준(사업자군·수정치 반영)으로 이어짐 · manual/leased_line_hist.csv
      <span class="seg" style="margin-left:8px">${[2020, yMin].map(f => `<button data-llf="${f}" class="${LLH.from === f ? 'on' : ''}">${f}~${yMax}</button>`).join('')}</span></div>
    <div class="kpis" style="margin-top:8px">
      <div class="kpi"><div class="lab">시장 매출 ${y0} → ${y1}</div><div class="val" style="font-size:19px">${f1(tot(y0))} → ${f1(tot(y1))}</div><div class="chg">연평균 ${pct(cagr(tot(y0), tot(y1)))} · ${y1} 전년비 ${pct((tot(y1) / tot(y1 - 1) - 1) * 100)}</div></div>
      <div class="kpi"><div class="lab">KT 인터넷전용 제외 시 [계산]</div><div class="val" style="font-size:19px">${f1(exKT(y0))} → ${f1(exKT(y1))}</div><div class="chg">연평균 ${pct(cagr(exKT(y0), exKT(y1)))} · 2022년 KT클라우드 분사 효과 제거</div></div>
      <div class="kpi"><div class="lab">인터넷전용 비중</div><div class="val" style="font-size:19px">${f1(rv(y0, '인터넷') / tot(y0) * 100)}% → ${f1(rv(y1, '인터넷') / tot(y1) * 100)}%</div><div class="chg">국제 ${f1(rv(y0, '국제') / tot(y0) * 100)}% → ${f1(rv(y1, '국제') / tot(y1) * 100)}% · 시내·외 ${f1(rv(y0, '시내·외') / tot(y0) * 100)}% → ${f1(rv(y1, '시내·외') / tot(y1) * 100)}%</div></div>
      <div class="kpi"><div class="lab">KT 전체 매출 점유 [계산]</div><div class="val" style="font-size:19px">${f1(kt0)}% → ${f1(kt1)}%</div><div class="chg">${(kt1 - kt0 > 0 ? '+' : '') + (kt1 - kt0).toFixed(1)}%p · 총 회선 ${nf(cv(y0, '합계') / 1000, 1)} → ${nf(cv(y1, '합계') / 1000, 1)}천</div></div></div>
    <div class="grid2" style="margin-top:10px;grid-template-columns:1fr 1.4fr"><div><div class="sub"><b>서비스별 매출</b> (십억원)</div><div id="c-llh1"></div></div>
      <div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">서비스별 매출</th>${th}<th>연평균</th><th>비중 %</th></tr></thead><tbody>${svRow('시내·외', '시내·외')}${svRow('기타', '기타(국가망 등)')}${svRow('국내 소계', '국내 소계')}${svRow('인터넷', '인터넷전용')}${svRow('국제', '국제')}${svRow('합계', '합계', 1)}
        <tr><td class="l">전년비</td>${Y.map(y => chg(tot(y - 1) ? (tot(y) / tot(y - 1) - 1) * 100 : null)).join('')}<td></td><td></td></tr></tbody></table>
        <table class="wrap" style="margin-top:8px"><thead><tr><th class="l">회선 수 (천 회선, 연말)</th>${th}<th>연평균</th><th>회선당 매출 (백만원)</th></tr></thead><tbody>${cRow('국내 소계', '국내')}${cRow('인터넷', '인터넷전용')}${cRow('국제', '국제')}${cRow('합계', '<b>합계</b>')}</tbody></table>
        <div class="sub" style="margin-top:4px">(F) 표 Ⅰ-Ⅳ-1-2·1-3 · 회선당 매출은 매출 ÷ 연말 회선 수 [계산] · 국제는 회선 수가 약 1,400개로 적고 대용량이라 회선당 매출이 큼</div></div></div>
    <div style="margin-top:14px"><span class="sub"><b>사업자별 추이</b> · 시장 선택 </span><span class="seg">${MK.map(k => `<button data-llm="${k}" class="${mk === k ? 'on' : ''}">${MKL[k]}</button>`).join('')}</span></div>
    <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 1.4fr"><div><div class="sub"><b>${MKL[mk]} 매출 점유율</b> (%, 매출 ÷ 시장 합계 [계산])</div><div id="c-llh2"></div></div>
      <div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">${MKL[mk]} 매출</th>${th}<th>연평균</th><th>점유 %</th><th>변화</th></tr></thead><tbody>${cos.map(coRow).join('')}</tbody></table>
        <div class="sub" style="margin-top:4px">(F) 사업자 영업보고서 기준 표 Ⅰ-Ⅳ-2-2~2-5 · 점유는 [계산] · 회색은 사업자군 내 개별 회사</div></div></div>
    <div class="grid2" style="margin-top:10px"><div style="overflow:auto">${ccT}</div><div style="overflow:auto">${opT}</div></div>
    <div class="grid2" style="margin-top:14px;grid-template-columns:1fr 1.4fr"><div><div class="sub"><b>시장 집중도 HHI</b> (사업자군 매출 기준)</div><div id="c-llh3"></div></div>
      <div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">집중도 ${y0} → ${y1}</th><th>1위 점유 %</th><th>1~2위 격차 %p</th><th>상위 3사 %</th><th>HHI</th><th>HHI 변화</th></tr></thead><tbody>${conT}</tbody></table>
        <div class="sub" style="margin-top:4px">[계산] 표의 매출에서 산출 · HHI는 보고서 그림 Ⅰ-Ⅳ-2-18 라벨과 ±5 이내 일치 · ${y1} 보고서 명시값: 국내 ${nf(g(y1, '국내', '시장', 'hhi_stated'), 0)} · 국제 ${nf(g(y1, '국제', '시장', 'hhi_stated'), 0)} · 인터넷 ${nf(g(y1, '인터넷', '시장', 'hhi_stated'), 0)}</div>
        <table class="wrap" style="margin-top:8px"><thead><tr><th class="l">연도</th><th class="l">시장</th><th class="l">통계 기준이 바뀐 지점 (전년과 직접 비교 주의)</th><th class="l">영향</th></tr></thead><tbody>${br.filter(r => +r.year >= Math.min(y0, 2019)).map(r => `<tr><td class="l">${r.year}</td><td class="l">${esc(MKL[r.market] || r.market)}</td><td class="l">${esc(r.company)}</td><td class="l">${esc(r.note)}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="note" style="margin-top:10px">(F) ${y1}년 평가 결과 — ${vd.map(r => `${esc(MKL[r.market])}: ${esc(r.company)}(${esc(r.note)})`).join(' · ')}<br>
      (O) ${y0}~${y1}년 시장 성장의 상당 부분은 수요 증가가 아니라 통계 편입이다 — 2020년 삼성SDS 국제, 2021년 SK 국제 재분류, 2022년 KT클라우드 분사. 이를 감안하면 실질 성장은 표면 수치보다 낮고, 2024년에는 인터넷전용만 늘고(+1.4%) 시내·외와 국제가 줄어 전체가 역성장했다. 영업이익은 국내(KT·LGU+)와 인터넷전용(KT·SKB)에서 나오고, 국제는 KT를 빼면 적자이며 LGU+ 인터넷전용과 SKB 국내도 적자다.<br>
      ${miss.length ? `[미확보] ${+miss[0].year + 1}~${+miss.at(-1).year + 1}년도판(${miss[0].year}~${miss.at(-1).year}년 데이터)의 연도별 판정 문구 — 수치는 위 10개년 표로 채웠으나, 당시 보고서 원문은 KISDI 누리집 보안문자 때문에 자동으로 받지 못함` : ''}</div>`;
  barChart($('#c-llh1'), {x: Y.map(String), stacked: true, yfmt: v => nf(v, 0), height: 250, series: SV.map((k, i) => ({name: k === '인터넷' ? '인터넷전용' : k, color: col(i), values: Y.map(y => rv(y, k))}))});
  lineChart($('#c-llh2'), {x: dx, xfmt: yy, yfmt: v => nf(v, 0) + '%', height: 250, series: lead.map((c, i) => ({name: c, color: col(i), values: Y.map(y => shr(y, c))}))});
  lineChart($('#c-llh3'), {x: dx, xfmt: yy, yfmt: v => nf(v, 0), height: 250, series: MK.map((k, i) => ({name: MKL[k].replace('(시내·시외·기타)', ''), color: col(i), values: hh(k)}))});
  el.querySelectorAll('[data-llf]').forEach(b => b.onclick = () => { LLH.from = +b.dataset.llf; leasedHist(); });
  el.querySelectorAll('[data-llm]').forEach(b => b.onclick = () => { LLH.mk = b.dataset.llm; leasedHist(); });
}

function wiredHTML() { return `  <h2>유선망 — capex·백본 비중 · 트래픽 전망 · 접속수익</h2>
  <div class="sub" style="margin:-4px 0 8px">십억원 · DART 사업보고서·KT IR·KISDI·과기정통부 고시 · 상세: 통신서비스/국내유선망_capex_트래픽_접속수익_261116 (노트·데이터북)</div>
  <div class="grid2">${card('KT 별도 capex 구성', '2012~20 가입자망·백본·B2B·기타(IR) · 2021~ 합계만 공시', '<div id="c-wcapex"></div>')}${card('백본 capex 비중', 'KT 통신인프라(전송·선로·전원)=IR Backbone · 2025 사업자별은 (추정)', '<div id="t-wbb" style="overflow:auto"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('DART 자동 갱신 — capex·접속비용 (누적)', '현금흐름표 유형자산 취득 · SKT 망접속정산비용 · 주 1회 · 올해 누적 vs 전년 동기 누적', '<div id="t-wauto" style="overflow:auto"></div>')}<div></div></div>
  <div class="grid2" style="margin-top:12px">${card('국내 유선 트래픽 전망', 'Tbps 월평균 · 2025 기준 약 25Tbps(추정) · 공식 총량 통계 없음', '<div id="c-wtraf"></div><div id="t-wtraf" style="overflow:auto;margin-top:8px"></div>')}${card('접속 비용·수익 추이와 시나리오', '십억원 · DART(실선 비용, 점선 수익) · KISDI 시장', '<div id="c-wic"></div><div id="t-wic" style="overflow:auto;margin-top:8px"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>유선 접속수익 — SKB · KT · LGU+ (공시·추정)</h3><div class="sub">3사 모두 유선 접속수익을 따로 공시하지 않음(사업보고서는 접속비용만) → SKB만 SKT 연결 '유선 접속수익'으로 확인 · 나머지는 유선전화·인터넷전화 접속시장 × 회선점유 + 인터넷 상호접속 시장 × KISDI 점유로 추정 · 2022~는 SKB 실제치로 음성 추정 보정 · 십억원</div>
  <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 1.2fr"><div id="c-wicco"></div><div id="t-wicco" style="overflow:auto"></div></div></section>
  <section class="card" style="margin-top:12px"><h3>접속수익·접속비용 — 분기 추이와 전망</h3><div class="sub">십억원 · 분기 값은 DART 분기보고서 기준(공시 원문) · 전망은 자체 가정에 따른 (추정) · 상세: 통신서비스/국내유선망_접속수익_3Q26점검_전망_261209 · manual/wired_ic_quarterly.csv · wired_ic_forecast.csv</div>
  <div id="t-wicq" style="overflow:auto;margin-top:8px"></div>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1fr 1.25fr"><div id="c-wicf"></div><div id="t-wicf" style="overflow:auto"></div></div>
  <div id="t-wice" style="overflow:auto;margin-top:10px"></div></section>
  <section class="card" style="margin-top:12px"><h3>전용회선 시장 — KISDI 경쟁상황평가 · 회선매출 대리지표 · 2025 추정</h3><div class="sub">십억원 · KISDI 통신시장 경쟁상황 평가(2025년도, 2024년 데이터, 2025-12-31 발간) · 3사 IR 회선매출 · manual/leased_line.csv · <a href="https://www.kisdi.re.kr/report/view.do?key=m2101113024770&masterId=3934580&arrMasterId=3934580&artId=1941956" target="_blank" rel="noopener">KISDI 원문 페이지</a></div>
  <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 1.35fr"><div id="c-ll1"></div><div id="t-ll1" style="overflow:auto"></div></div>
  <div id="t-ll2" style="overflow:auto;margin-top:10px"></div>
  <div id="ll-hist"></div></section>`; }

// DC 투자자(FI)·파트너 지도 — manual/dc_investors.csv(지방언론·딜 보도) · manual/dc_yields.csv
const FIT = {FI_foreign: ['해외 FI', '--s7'], FI_domestic: ['국내 FI', '--s1'], lender: ['대주·PF', '--s4'], LP: ['LP(연기금·공제회)', '--s6'], SI: ['SI·개발사', '--s2'], tenant: ['테넌트', '--s5'], public_corp: ['공기업', '--s3'], local_gov: ['지자체', null], land_seller: ['토지 매도', null], construction: ['건설사', null], other: ['기타', null], public: ['공공', '--s3']};
const fiCol = t => FIT[t]?.[1] ? css(FIT[t][1]) : '#9aa8ad';
async function fiMap() {
  const R = (S.data.manual.dc_investors || []).filter(r => r.lat && r.lon && !isNaN(+r.lat)), Y = S.data.manual.dc_yields || [];
  if (!R.length) { $('#fi-map').innerHTML = '<div class="empty">manual/dc_investors.csv 없음</div>'; return; }
  S.fiF ||= {type: 'FI', inv: ''};
  const F = S.fiF, isFI = t => t === 'FI_domestic' || t === 'FI_foreign';
  const keep = r => F.type === 'all' ? true : F.type === 'FI' ? isFI(r.party_type) || r.party_type === 'lender' || r.party_type === 'LP' : F.type === 'SI' ? r.party_type === 'SI' : F.type === 'pub' ? ['public_corp', 'local_gov', 'public', 'land_seller'].includes(r.party_type) : r.party_type === F.type;
  // 투자자 목록(FI·대주·LP) — 등장 프로젝트 수 순
  const invCnt = {}; R.filter(r => isFI(r.party_type) || r.party_type === 'lender' || r.party_type === 'LP').forEach(r => (invCnt[r.party] ||= new Set()).add(r.project));
  const invs = Object.entries(invCnt).sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));
  $('#fi-ctl').innerHTML = `<div class="seg" id="fi-type">${[['FI', 'FI·대주·LP'], ['FI_foreign', '해외 FI'], ['FI_domestic', '국내 FI'], ['SI', 'SI'], ['pub', '공공·지자체·토지'], ['all', '전체']].map(([k, n]) => `<button data-k="${k}" class="${F.type === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <select id="fi-inv" style="margin-left:8px;font-size:12px;padding:4px"><option value="">투자자 선택 (${invs.length})</option>${invs.map(([n, s]) => `<option value="${esc(n)}" ${F.inv === n ? 'selected' : ''}>${esc(n)} (${s.size})</option>`).join('')}</select>`;
  $('#fi-type').querySelectorAll('button').forEach(b => b.onclick = () => { F.type = b.dataset.k; fiMap(); });
  $('#fi-inv').onchange = e => { F.inv = e.target.value; fiMap(); };
  // 프로젝트 단위로 묶기
  const P = {};
  R.forEach(r => { const k = r.site_id || r.project; const p = P[k] ||= {k, project: r.project, sido: r.region_sido, sgg: r.region_sigungu, lat: +r.lat, lon: +r.lon, mw: 0, rows: []}; p.rows.push(r); const m = +r.mw; if (m > p.mw) p.mw = m; });
  const proj = Object.values(P).map(p => ({...p, sel: p.rows.filter(keep), hit: F.inv ? p.rows.some(r => r.party === F.inv) : true})).filter(p => p.sel.length);
  await dcGeo();
  const el = $('#fi-map'), geo = S.geo || [], bb = BB_ALL, W = Math.max(300, el.clientWidth || 560);
  const kx = Math.cos(36 * Math.PI / 180), H = Math.round(W * (bb[3] - bb[1]) / ((bb[2] - bb[0]) * kx)), sc = W / ((bb[2] - bb[0]) * kx);
  const X = lon => (lon - bb[0]) * kx * sc, Yp = lat => (bb[3] - lat) * sc;
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="background:var(--sea,#eef3f6);border-radius:8px;display:block">`;
  for (const p of geo) svg += `<path d="${p.rings.map(r => 'M' + r.map(([x, y]) => X(x).toFixed(1) + ',' + Yp(y).toFixed(1)).join('L') + 'Z').join('')}" fill="#fff" stroke="#c5d0d4" stroke-width=".7"/>`;
  const pri = ['FI_foreign', 'FI_domestic', 'lender', 'LP', 'SI', 'tenant', 'public_corp', 'public', 'local_gov', 'land_seller', 'construction', 'other'];
  proj.sort((a, b) => (b.mw || 0) - (a.mw || 0)).forEach((p, i) => {
    const t = pri.find(t => p.sel.some(r => r.party_type === t)), r = 4 + Math.sqrt(p.mw || 20) * 0.55;
    svg += `<circle class="fip" data-i="${i}" cx="${X(p.lon).toFixed(1)}" cy="${Yp(p.lat).toFixed(1)}" r="${r.toFixed(1)}" fill="${fiCol(t)}" fill-opacity="${p.hit ? .75 : .12}" stroke="#fff" stroke-width="1"/>`;
  });
  el.innerHTML = svg + '</svg>';
  el.querySelectorAll('.fip').forEach(c => { const p = proj[+c.dataset.i]; c.onmousemove = ev => showTip(ev, `${p.project} · ${p.sgg}${p.mw ? ' · ' + nf(p.mw, 0) + 'MW' : ''}`, p.sel.slice(0, 10).map(r => [`${FIT[r.party_type]?.[0] || r.party_type}`, `${r.party}${r.amount_krw_bn && !isNaN(+r.amount_krw_bn) ? ' · ' + nf(+r.amount_krw_bn, 0) + '십억' : ''}${r.return_value ? ' · ' + r.return_metric + ' ' + r.return_value : ''}`])); c.onmouseleave = hideTip; });
  $('#fi-leg').innerHTML = pri.filter(t => FIT[t]?.[1] && proj.some(p => p.sel.some(r => r.party_type === t))).map(t => `<span><i class="box" style="background:${fiCol(t)}"></i>${FIT[t][0]}</span>`).join('') + '<span class="sub">원 크기 = MW · 색 = 참여자 중 우선순위 유형(해외FI→국내FI→대주→LP→SI…)</span>';
  // 시도별 표
  const SD = {}; proj.forEach(p => { const o = SD[p.sido] ||= {n: 0, mw: 0, fi: new Set(), ffi: new Set(), si: new Set()}; o.n++; o.mw += p.mw || 0; p.rows.forEach(r => { if (r.party_type === 'FI_domestic' || r.party_type === 'lender' || r.party_type === 'LP') o.fi.add(r.party); if (r.party_type === 'FI_foreign') o.ffi.add(r.party); if (r.party_type === 'SI') o.si.add(r.party); }); });
  $('#fi-tbl').innerHTML = `<table class="wrap"><thead><tr><th class="l">시도</th><th>사업</th><th>MW(공개분)</th><th class="l">국내 FI·대주·LP</th><th class="l">해외 FI</th><th class="l">SI</th></tr></thead><tbody>${Object.entries(SD).sort((a, b) => b[1].n - a[1].n).map(([s, o]) => `<tr><td class="l"><b>${esc(s)}</b></td><td>${o.n}</td><td>${o.mw ? nf(o.mw, 0) : '—'}</td><td class="l sub">${esc([...o.fi].join(', ')) || '—'}</td><td class="l sub">${esc([...o.ffi].join(', ')) || '—'}</td><td class="l sub">${esc([...o.si].slice(0, 6).join(', '))}${o.si.size > 6 ? ' 외 ' + (o.si.size - 6) : ''}</td></tr>`).join('')}</tbody></table>`;
  // 수익률·계약 표(수익률 또는 테넌트가 있는 행)
  const D = R.filter(r => (r.return_value && r.return_value !== '[미확보]') || (r.tenant && r.tenant !== '[미확보]')).filter(r => !F.inv || r.party === F.inv).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $('#fi-deal').innerHTML = D.length ? `<table class="wrap"><thead><tr><th class="l">일자</th><th class="l">사업</th><th class="l">투자자·역할</th><th>금액(십억)</th><th>MW</th><th class="l">기대수익</th><th class="l">테넌트·계약</th><th class="l">상태</th><th class="l">출처</th></tr></thead><tbody>${D.slice(0, 60).map(r => `<tr><td class="l">${esc(r.date)}</td><td class="l">${esc(r.project)} <span class="sub">${esc(r.region_sigungu)}</span></td><td class="l">${esc(r.party)} <span class="sub">${esc(FIT[r.party_type]?.[0] || r.party_type)} · ${esc(r.role)}</span></td><td>${r.amount_krw_bn && !isNaN(+r.amount_krw_bn) ? nf(+r.amount_krw_bn, 0) : '—'}</td><td>${r.mw && !isNaN(+r.mw) ? nf(+r.mw, 0) : '—'}</td><td class="l">${esc(r.return_metric || '')} <b>${esc(r.return_value || '')}</b></td><td class="l sub">${esc(r.tenant || '')} ${esc(r.lease_terms || '')}</td><td class="l sub">${esc(r.status)}</td><td class="l sub">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.outlet || '링크')}</a>` : ''} <span class="tag">${esc(r.confidence)}</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">수익률·테넌트 정보가 있는 계약 없음</div>';
  $('#fi-yld').innerHTML = Y.length ? `<table class="wrap"><thead><tr><th class="l">시점</th><th class="l">지표</th><th>값</th><th class="l">범위·대상</th><th class="l">출처</th></tr></thead><tbody>${Y.map(r => `<tr><td class="l">${esc(r.date)}</td><td class="l">${esc(r.metric)}</td><td><b>${esc(r.value)}</b> ${esc(r.unit)}</td><td class="l sub">${esc(r.scope)}</td><td class="l sub">${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)} <span class="tag">${esc(r.confidence)}</span></td></tr>`).join('')}</tbody></table>` : '';
  const fiN = new Set(R.filter(r => isFI(r.party_type)).map(r => r.party)).size, ev = new Set(R.map(r => r.event_id)).size;
  $('#fi-note').innerHTML = `이벤트 ${ev}건 · 프로젝트 ${Object.keys(P).length}곳 · FI ${fiN}곳 · MOU는 투자 확정이 아님(상태 열 참고) · 지방언론(지역종합지)·딜 보도 기반, 단일출처는 L`;
}

// 하이퍼스케일러 Capex — 실적(SEC XBRL, 자동) + 가이던스 수정 이력(manual/hyper_capex_guide.csv)
const HC = [['MSFT', 'Microsoft'], ['AMZN', 'Amazon'], ['GOOGL', 'Alphabet'], ['META', 'Meta'], ['ORCL', 'Oracle'], ['CRWV', 'CoreWeave']];
const hcName = t => (HC.find(x => x[0] === t) || [t, t])[1];
const hcTk = n => (HC.find(x => x[1] === n || x[0] === n || n.startsWith(x[1])) || [n])[0];
// 가이던스 기간 → [시작, 끝] (MSFT FY=7~6월, ORCL FY=6~5월, 그 외 달력)
function hcSpan(tk, per) {
  const m = /^(CY|FY)\s?(\d{4})$/.exec(String(per).trim()); if (!m) return null;
  const y = +m[2];
  if (m[1] === 'FY' && tk === 'MSFT') return [`${y - 1}-07-01`, `${y}-06-30`];
  if (m[1] === 'FY' && tk === 'ORCL') return [`${y - 1}-06-01`, `${y}-05-31`];
  return [`${y}-01-01`, `${y}-12-31`];
}
function hyperCapex() {
  const SEC = S.data.leading?.sec?.series || {}, G = (S.data.manual.hyper_capex_guide || []).filter(r => r.statement_date), CS = S.data.manual.hyper_capex_consensus || [];
  const mid = r => r.guidance_point !== '' && !isNaN(+r.guidance_point) ? +r.guidance_point : (r.guidance_low !== '' && r.guidance_high !== '' && !isNaN(+r.guidance_low) ? (+r.guidance_low + +r.guidance_high) / 2 : null);
  // 1) 분기 실적 — 달력분기 근사(분기말 월 기준)
  const cq = d => { const m = +d.slice(5, 7), y = +d.slice(0, 4); const q = Math.ceil((m === 2 || m === 5 || m === 8 || m === 11 ? m + 1 : m) / 3); return `${y}Q${q > 4 ? 4 : q}`; };
  const byQ = {}; HC.forEach(([t]) => (SEC[t]?.points || []).forEach(([d, v]) => { (byQ[cq(d)] ||= {})[t] = v; }));
  const qs = Object.keys(byQ).sort().filter(q => ['MSFT', 'AMZN', 'GOOGL', 'META'].every(t => byQ[q][t] != null)).slice(-12);
  barChart($('#c-hcq'), {x: qs, xfmt: q => q.slice(4) + "'" + q.slice(2, 4), stacked: true, yfmt: v => nf(v, 0), height: 250, series: HC.map(([t, n], i) => ({name: n, color: col(i), values: qs.map(q => byQ[q][t] ?? null)}))});
  const sumQ = q => HC.reduce((a, [t]) => a + (byQ[q]?.[t] || 0), 0), q1 = qs.at(-1), q0 = q1 && `${+q1.slice(0, 4) - 1}${q1.slice(4)}`;
  // 2) 기간별 표: 최초 → 최신 가이던스, 누적 실적(SEC 현금 기준)
  const per = {}; G.forEach(r => { const t = hcTk(r.company); const k = `${t}|${r.period}`; (per[k] ||= {t, period: r.period, rows: []}).rows.push(r); });
  const ACT = S.data.manual.hyper_capex_actuals || [];
  // 누적 실적: 회사 발표 기준(가이던스와 같은 기준, 예: MSFT·META 금융리스 포함) 우선, 없으면 SEC 현금
  const ytd = (t, sp) => { if (!sp) return null;
    const co = {}; ACT.filter(r => hcTk(r.company) === t && r.period_end >= sp[0] && r.period_end <= sp[1] && !/^(FY|CY)\d{4}$/.test(String(r.fiscal_label).trim()) && !isNaN(+r.value)).forEach(r => { const k = r.period_end.slice(0, 7); if (!co[k] || /cash flow stmt|additions to property/.test(co[k].basis)) co[k] = r; });
    const sec = (SEC[t]?.points || []).filter(([d]) => d >= sp[0] && d <= sp[1]);
    const cv = Object.values(co);
    if (cv.length && cv.length >= sec.length) return {v: cv.reduce((a, r) => a + +r.value, 0), n: cv.length, b: '회사'};
    return sec.length ? {v: sec.reduce((a, p) => a + p[1], 0), n: sec.length, b: 'SEC'} : null; };
  const rowsP = Object.values(per).map(p => { p.rows.sort((a, b) => a.statement_date.localeCompare(b.statement_date)); const num = p.rows.filter(r => mid(r) != null); return {...p, first: num[0], last: num.at(-1), lastAny: p.rows.at(-1), sp: hcSpan(p.t, p.period)}; })
    .filter(p => /^(CY|FY)\s?20(2[5-9])$/.test(p.period)).sort((a, b) => b.period.slice(-4).localeCompare(a.period.slice(-4)) || HC.findIndex(x => x[0] === a.t) - HC.findIndex(x => x[0] === b.t));
  const fmtG = r => !r ? '—' : r.guidance_point !== '' && !isNaN(+r.guidance_point) ? nf(+r.guidance_point, 0) : `${nf(+r.guidance_low, 0)}~${nf(+r.guidance_high, 0)}`;
  $('#t-hcg').innerHTML = `<table class="wrap"><thead><tr><th class="l">회사</th><th class="l">기간</th><th>최초 가이던스</th><th>최신 가이던스</th><th>변화</th><th>누적 실적</th><th>진척</th><th class="l">최신 발언</th></tr></thead><tbody>${rowsP.map(p => { const a = p.first ? mid(p.first) : null, b = p.last ? mid(p.last) : null, y = ytd(p.t, p.sp), ch = a && b ? (b / a - 1) * 100 : null; return `<tr><td class="l"><b>${esc(hcName(p.t))}</b></td><td class="l">${esc(p.period)}</td><td>${fmtG(p.first)} <span class="sub">${esc(p.first?.statement_date?.slice(0, 7) || '')}</span></td><td><b>${fmtG(p.last)}</b> <span class="sub">${esc(p.last?.statement_date?.slice(0, 7) || '')}</span></td><td class="${sgn(ch)}">${ch == null ? '—' : pct(ch, 0)}</td><td>${y ? nf(y.v, 1) + ` <span class="sub">${y.n}개 분기·${y.b}</span>` : '—'}</td><td>${y && b ? nf(y.v / b * 100, 0) + '%' : '—'}</td><td class="l sub">${esc((p.lastAny?.wording || p.lastAny?.direction || '').slice(0, 90))} ${p.lastAny?.source_url ? `<a href="${esc(p.lastAny.source_url)}" target="_blank" rel="noopener">원문</a>` : ''} <span class="tag">${esc(p.lastAny?.basis || '')}</span></td></tr>`; }).join('')}</tbody></table>`;
  // 3) 가이던스 수정 경로 — 2026(달력/회계) 목표의 중간값 추이(계단형)
  const tgt = S.hcTarget || '2026';
  const path = rowsP.filter(p => p.period.endsWith(tgt));
  const xs = [...new Set(path.flatMap(p => p.rows.filter(r => mid(r) != null).map(r => r.statement_date)))].sort();
  lineChart($('#c-hcpath'), {x: xs, yfmt: v => nf(v, 0), height: 230, labels: false, series: path.map((p, i) => { const pts = p.rows.filter(r => mid(r) != null); let j = -1; return {name: `${hcName(p.t)} ${p.period}`, color: col(HC.findIndex(x => x[0] === p.t)), values: xs.map(d => { while (j + 1 < pts.length && pts[j + 1].statement_date <= d) j++; return j < 0 ? null : mid(pts[j]); })}; })});
  $('#seg-hct').innerHTML = ['2025', '2026', '2027'].filter(y => rowsP.some(p => p.period.endsWith(y))).map(y => `<button data-y="${y}" class="${y === tgt ? 'on' : ''}">${y}</button>`).join('');
  $('#seg-hct').querySelectorAll('button').forEach(b => b.onclick = () => { S.hcTarget = b.dataset.y; hyperCapex(); });
  // KPI
  const big4 = ['MSFT', 'AMZN', 'GOOGL', 'META'];
  const gSum = (y, which) => big4.reduce((a, t) => { const p = rowsP.find(p => p.t === t && p.period === 'CY' + y) || rowsP.find(p => p.t === t && p.period.endsWith(y)); const r = p?.[which]; return a + (r ? mid(r) || 0 : 0); }, 0);
  const cnt = y => big4.filter(t => rowsP.some(p => p.t === t && p.period.endsWith(y) && p.last)).length;
  const k26f = gSum('2026', 'first'), k26l = gSum('2026', 'last');
  const cons = CS.filter(r => r.period === 'CY2027' && r.value).sort((a, b) => String(b.as_of).localeCompare(String(a.as_of)))[0];
  $('#k-hc').innerHTML = `<div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))">
    <div class="kpi"><div class="lab">6사 분기 Capex (${esc(q1 || '')}, SEC 현금)</div><div class="val">$${nf(sumQ(q1), 0)}bn</div><div class="chg ${sgn(sumQ(q0) ? sumQ(q1) / sumQ(q0) - 1 : null)}">YoY ${sumQ(q0) ? pct((sumQ(q1) / sumQ(q0) - 1) * 100, 0) : '—'}</div></div>
    <div class="kpi"><div class="lab">빅4 2026 가이던스 합 (최신, ${cnt('2026')}사)</div><div class="val">$${nf(k26l, 0)}bn</div><div class="chg ${sgn(k26l - k26f)}">최초 $${nf(k26f, 0)}bn 대비 ${k26f ? pct((k26l / k26f - 1) * 100, 0) : '—'}</div></div>
    <div class="kpi"><div class="lab">빅4 2025 가이던스 합 (최신, MSFT는 FY25)</div><div class="val">$${nf(gSum('2025', 'last'), 0)}bn</div><div class="chg">최초 $${nf(gSum('2025', 'first'), 0)}bn</div></div>
    <div class="kpi"><div class="lab">2027 컨센서스·전망</div><div class="val">${cons ? '$' + esc(cons.value) + 'bn' : '—'}</div><div class="chg sub">${cons ? esc(cons.scope) + ' · ' + esc(cons.as_of) + ' · ' + esc(cons.source) : '2027 수치 가이던스 미제시'}</div></div></div>`;
  // 4) 수정 이력 전체
  $('#t-hclog').innerHTML = `<table class="wrap"><thead><tr><th class="l">발표일</th><th class="l">회사</th><th class="l">기간</th><th>가이던스</th><th class="l">방향</th><th class="l">기준</th><th class="l">발언·출처</th></tr></thead><tbody>${[...G].sort((a, b) => b.statement_date.localeCompare(a.statement_date)).map(r => `<tr><td class="l">${esc(r.statement_date)}</td><td class="l">${esc(hcName(hcTk(r.company)))}</td><td class="l">${esc(r.period)}</td><td>${mid(r) != null ? fmtG(r) : '—'}</td><td class="l">${esc(r.direction)}</td><td class="l sub">${esc(r.basis)}</td><td class="l sub">${esc((r.wording || '').slice(0, 110))} ${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">원문</a>` : ''} <span class="tag">${esc(r.confidence)}</span></td></tr>`).join('')}</tbody></table>`;
}

// 네오클라우드 분기 실적 — CoreWeave·Nebius·IREN (collect/neocloud.py SEC 자동 + manual/neocloud_kpi.csv 어닝콜)
function neoCloud() {
  const N = S.data.neocloud || {}, X = N.xbrl || {}, RP = N.rpo || {}, K = (S.data.manual.neocloud_kpi || []).filter(r => r.value !== '' && !isNaN(+r.value));
  const CO = [['CRWV', 'CoreWeave'], ['NBIS', 'Nebius'], ['IREN', 'IREN']];
  const cq = d => { const m = +d.slice(5, 7), y = +d.slice(0, 4); return `${Math.ceil(m / 3)}Q${String(y).slice(2)}`; };
  const km = (tk, metric) => K.filter(r => r.company.toUpperCase().includes(tk) || (tk === 'CRWV' && /coreweave/i.test(r.company)) || (tk === 'NBIS' && /nebius/i.test(r.company))).filter(r => r.metric === metric).sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)));
  // 분기 매출: SEC XBRL(CRWV·IREN) → 없으면 수동(NBIS 6-K)
  const qEnd = q => { const m = /^([1-4])Q(\d\d)$/.exec(q || ''); return m ? `20${m[2]}-${['03-31', '06-30', '09-30', '12-31'][m[1] - 1]}` : null; };
  const rev = tk => { const x = Object.entries(X[tk]?.revenue_q || {}); if (x.length) return x.sort();
    const mp = new Map(km(tk, 'revenue').filter(r => r.period_end).map(r => [r.period_end.slice(0, 10), +r.value]));
    if (tk === 'NBIS') Object.values(N.nbis_6k || {}).forEach(o => { const e = qEnd(o.quarter); if (e && o.revenue_m && !mp.has(e)) mp.set(e, o.revenue_m); });
    return [...mp.entries()].sort(); };
  const xs = [...new Set(CO.flatMap(([t]) => rev(t).map(p => p[0])))].sort().filter(d => d >= '2024-01-01');
  lineChart($('#c-neorev'), {x: xs, yfmt: v => nf(v, 0), height: 230, series: CO.map(([t, n], i) => { const m = new Map(rev(t)); return {name: n, color: col(i), values: xs.map(d => m.get(d) ?? null)}; })});
  // RPO 잔존만기(CoreWeave: 비율 → 금액)
  const cr = Object.entries(RP.CRWV || {}).sort();
  const band = (b, tot) => b[2] != null ? b[2] : b[1] != null ? tot * b[1] / 100 : null;
  const bands = cr.map(([d, p]) => { const v = p.buckets.map(b => band(b, p.total)); const known = v.filter(x => x != null).reduce((a, x) => a + x, 0); return [d, [v[0] || 0, v[1] || 0, p.total - known]]; });
  barChart($('#c-neorpo'), {x: bands.map(b => cq(b[0])), stacked: true, yfmt: v => nf(v / 1000, 0), height: 230, series: [['24개월 내', 0], ['25~48개월', 1], ['49개월 이후', 2]].map(([n, i], k) => ({name: n, color: col(k + 3), values: bands.map(b => b[1][i])}))});
  // 최신 스냅샷 표
  const last = o => { const e = Object.entries(o || {}).sort(); return e.at(-1); };
  const lastK = (tk, m) => km(tk, m).at(-1);
  const fmtM = t => { const b = [['rpo_pct_0_24m', '0-24개월'], ['rpo_pct_12m', '0-12개월'], ['rpo_pct_13_24m', '13-24개월'], ['rpo_pct_25_48m', '25-48개월'], ['rpo_pct_thereafter', '이후']].map(([m, n]) => [n, lastK(t, m)]).filter(x => x[1]); return b.length ? b.map(([n, r]) => `${n} ${nf(+r.value, 0)}%`).join(' · ') + ` <span class="tag">${esc(b[0][1].period)}</span>` : '—'; };
  const fmtB = p => !p ? '—' : p.buckets.map(b => `${b[0]} ${b[1] != null ? nf(b[1], 0) + '%' : b[2] != null ? '$' + nf(b[2] / 1000, 1) + 'bn' : ''}`).join(' · ');
  const rows = CO.map(([t, n]) => {
    const r = rev(t), rl = r.at(-1), ry = rl && r.find(p => p[0].slice(0, 4) === String(+rl[0].slice(0, 4) - 1) && p[0].slice(5) === rl[0].slice(5));
    const mx = (o, m) => { const a = last(o), r = lastK(t, m), b = r && r.period_end ? [r.period_end.slice(0, 10), +r.value] : null; return !a ? b : !b ? a : (b[0] > a[0] ? b : a); };
    const rpo = last(RP[t]) || null, rpoT = mx(X[t]?.rpo_total, 'rpo_total'), lc = mx(X[t]?.lease_cost_q, 'lease_cost_q'), lm = last(X[t]?.lease_maturity), lct = lastK(t, 'lease_commitments_total');
    const g = (m) => lastK(t, m), gl = g('revenue_guidance_fy_low'), gh = g('revenue_guidance_fy_high');
    return `<tr><td class="l"><b>${n}</b><div class="sub">${rl ? cq(rl[0]) : '—'}</div></td><td>${rl ? nf(rl[1], 0) : '—'}</td><td class="${sgn(ry ? rl[1] / ry[1] - 1 : null)}">${ry ? pct((rl[1] / ry[1] - 1) * 100, 0) : '—'}</td><td>${rl ? nf(rl[1] * 4 / 1000, 1) : '—'}</td>
      <td>${gl && gh ? `$${nf(+gl.value / 1000, 1)}~${nf(+gh.value / 1000, 1)}bn` : g('arr') ? `ARR $${nf(+g('arr').value / 1000, 1)}bn` : '—'}<div class="sub">${esc((gl || g('arr') || {}).period || '')}</div></td>
      <td>${rpoT ? '$' + nf(rpoT[1] / 1000, 1) + 'bn' : '—'}<div class="sub">${rpoT ? cq(rpoT[0]) : ''}</div></td><td class="l sub">${rpo ? fmtB(rpo[1]) : fmtM(t)}</td>
      <td>${lc ? nf(lc[1], 1) : '—'}<div class="sub">${lc ? cq(lc[0]) : ''}</div></td><td>${(() => { const x = lm?.[1]?.['합계(할인 전)'] != null ? [lm[0], lm[1]['합계(할인 전)']] : null, y = lct && lct.period_end ? [lct.period_end.slice(0, 10), +lct.value] : null; const z = !x ? y : !y ? x : (y[0] > x[0] ? y : x); return z ? '$' + nf(z[1] / 1000, 1) + 'bn<div class="sub">' + z[0].slice(0, 7) + '</div>' : '—'; })()}</td>
      <td>${g('leases_not_commenced') ? '$' + nf(+g('leases_not_commenced').value / 1000, 1) + 'bn' : '—'}</td><td>${g('contracted_power_mw') ? nf(+g('contracted_power_mw').value, 0) : '—'} / ${g('active_power_mw') ? nf(+g('active_power_mw').value, 0) : '—'}</td></tr>`;
  });
  $('#t-neo').innerHTML = `<table class="wrap"><thead><tr><th class="l">회사·분기</th><th>매출(백만$)</th><th>YoY</th><th>연환산($bn)</th><th>연간 가이던스/ARR</th><th>RPO</th><th class="l">RPO 잔존만기 구성</th><th>운용리스비용(분기,백만$)</th><th>리스 약정(할인 전)</th><th>미개시 리스</th><th>계약/가동 MW</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  // 리스 만기표
  $('#t-neolease').innerHTML = `<table class="wrap"><thead><tr><th class="l">회사</th><th class="l">기준일</th>${['잔여 회계연도', '1년 내', '2년차', '3년차', '4년차', '5년차', '5년 이후', '4년 이후', '합계(할인 전)'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${CO.map(([t, n]) => { const l = last(X[t]?.lease_maturity); return l ? `<tr><td class="l">${n}</td><td class="l">${l[0]}</td>${['잔여 회계연도', '1년 내', '2년차', '3년차', '4년차', '5년차', '5년 이후', '4년 이후', '합계(할인 전)'].map(h => `<td>${l[1][h] != null ? nf(l[1][h], 0) : '—'}</td>`).join('')}</tr>` : ''; }).join('')}</tbody></table><div class="sub" style="margin-top:4px">백만달러 · 운용리스(데이터센터 상면·파워드셸 포함) 할인 전 지급 예정액 · SEC XBRL · 10-Q는 '잔여 회계연도' 구간, 10-K는 '1년 내'</div>`;
  // 어닝콜 지표(수동) — 계약 구성·파워드셸 임대료·신규 계약
  const T = ['contract_term_mix', 'committed_revenue_pct', 'top_customer_pct', 'powered_shell_rent_kw_month', 'lease_wa_term_years', 'leases_not_commenced', 'lease_commitments_total', 'backlog_total', 'lease_contract_value_lessor', 'arr', 'arr_target', 'adj_ebitda_margin_pct', 'capex_q', 'new_contract_value', 'financing_event'];
  const NM = {contract_term_mix: '계약기간 구성', leases_not_commenced: '미개시 리스(백만$)', lease_commitments_total: '리스 약정 합계(백만$)', backlog_total: '수주잔고(백만$)', lease_contract_value_lessor: '리스계약가치(임대인, 백만$)', arr: 'ARR(백만$)', financing_event: '자금조달', powered_shell_rent_kw_month: '파워드셸 임대료($/kW/월)', lease_wa_term_years: '리스 가중평균 잔여기간(년)', committed_revenue_pct: '약정(장기계약) 매출 비중(%)', top_customer_pct: '최대 고객 비중(%)', rpo_wa_duration_years: 'RPO 가중평균 잔존기간(년)', arr_target: 'ARR 목표', adj_ebitda_margin_pct: '조정 EBITDA 마진(%)', capex_q: '분기 capex(백만$)', new_contract_value: '신규 계약(백만$)'};
  const KR = (S.data.manual.neocloud_kpi || []).filter(r => T.includes(r.metric)).sort((a, b) => String(b.period_end).localeCompare(String(a.period_end)));
  $('#t-neokpi').innerHTML = KR.length ? `<table class="wrap"><thead><tr><th class="l">회사</th><th class="l">분기</th><th class="l">지표</th><th>값</th><th class="l">기준·비고</th><th class="l">출처</th></tr></thead><tbody>${KR.slice(0, 80).map(r => `<tr><td class="l">${esc(r.company)}</td><td class="l">${esc(r.period)}</td><td class="l">${esc(NM[r.metric] || r.metric)}</td><td><b>${esc(r.value || '—')}</b> <span class="sub">${r.value ? esc(r.unit) : ''}</span></td><td class="l sub">${esc((r.basis + ' ' + r.note).slice(0, 120))}</td><td class="l sub">${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">원문</a>` : ''} <span class="tag">${esc(r.confidence)}</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">manual/neocloud_kpi.csv 없음</div>';
  $('#n-neo').innerHTML = `SEC 자동 ${esc(N.updated || '—')}${Object.keys(N.errors || {}).length ? ` · <span class="dn">실패: ${esc(Object.keys(N.errors).join(', '))}</span>` : ''} · RPO 잔존만기는 10-Q/10-K 본문 문장에서 자동 추출 · NBIS는 해외기업(6-K)이라 분기 XBRL 없음 → 6-K 보도자료·어닝콜 수동 · IREN FY=7~6월`;
}

// 미국 통신망 투자 — Census ACES 표 4a(유선 5171·무선 5172 → 2020~ 5173) + FRED 통신 건설투자 (collect/uscensus.py)
function usCensus() {
  const U = S.data.uscensus || {}, A = U.aces || {}, ys = Object.keys(A).sort();
  if (!ys.length) { $('#t-aces').innerHTML = '<div class="empty">data/uscensus.json 없음 — 전체 갱신 후 표시</div>'; return; }
  barChart($('#c-aces'), {x: ys, stacked: true, yfmt: v => nf(v / 1000, 0), height: 220, series: [{name: '유선(5171)', color: col(0), values: ys.map(y => A[y].wired ?? null)}, {name: '무선(5172)', color: col(1), values: ys.map(y => A[y].wireless ?? null)}, {name: '통합(5173)', color: '#9aa8ad', values: ys.map(y => A[y].merged ? A[y].total : null)}]});
  const sel = [...new Set(ys.filter(y => ['2010', '2013', '2016', '2018', '2019', '2020', '2021', '2022'].includes(y)).concat(ys.at(-1)))];
  $('#t-aces').innerHTML = `<table><thead><tr><th class="l">연도</th><th>유선</th><th>무선</th><th>합계</th><th>유선 비중</th><th>구조물(망 공사)</th><th>장비</th></tr></thead><tbody>${sel.map(y => { const r = A[y]; return `<tr><td class="l">${y}</td><td>${r.wired != null ? nf(r.wired, 0) : '—'}</td><td>${r.wireless != null ? nf(r.wireless, 0) : '—'}</td><td><b>${nf(r.total, 0)}</b></td><td>${r.wired_share != null ? nf(r.wired_share, 1) + '%' : '<span class="sub">구분 없음</span>'}</td><td>${r.struct != null ? nf(r.struct, 0) : '—'}</td><td>${r.equip != null ? nf(r.equip, 0) : '—'}</td></tr>`; }).join('')}</tbody></table>
    <div class="sub" style="margin-top:4px">(F) 유선 비중 ${nf(A['2010']?.wired_share, 1)}%(2010) → ${nf(A['2019']?.wired_share, 1)}%(2019) · 2022 합계 YoY ${A['2021'] && A['2022'] ? pct((A['2022'].total / A['2021'].total - 1) * 100, 0) : '—'}, 구조물 ${nf(A['2022']?.struct, 0)}(10년 최고) · (추론) 2022 구조물 급증은 광케이블 구축 가능성이나 유선/무선 구분이 없어 확인 불가 · 새 연도 표가 나오면 자동 추가 · <a href="https://www.census.gov/programs-surveys/aces/data/tables.html" target="_blank" rel="noopener">Census ACES 표 4a</a>${U.errors?.aces ? ' · <span class="dn">수집 실패</span>' : ''}</div>`;
  const F = U.fred || {}, t = Object.entries(F.TLCOMCONS?.points || {}).sort(), p = new Map(Object.entries(F.PRCOMCONS?.points || {})), tt = t.filter(e => e[0] >= '2015-01-01');
  lineChart($('#c-comcons'), {x: tt.map(e => e[0]), yfmt: v => nf(v / 1000, 0), height: 220, series: [{name: '통신 건설투자(총)', color: col(2), values: tt.map(e => e[1])}, {name: '민간', color: col(3), dash: true, values: tt.map(e => p.get(e[0]) ?? null)}]});
  if (t.length) { const [d1, v1] = t.at(-1), m0 = new Map(t), v0 = m0.get(addMonths(d1, -12)), pk = t.reduce((a, e) => e[1] > a[1] ? e : a); $('#n-comcons').innerHTML = `(F) ${ym(d1)} $${nf(v1 / 1000, 1)}bn · YoY ${v0 ? pct((v1 / v0 - 1) * 100, 1) : '—'} · 고점 ${ym(pk[0])} $${nf(pk[1] / 1000, 1)}bn 대비 ${pct((v1 / pk[1] - 1) * 100, 0)} · <a href="https://fred.stlouisfed.org/series/TLCOMCONS" target="_blank" rel="noopener">FRED TLCOMCONS</a> · 갱신 ${esc(U.updated || '')}${U.errors?.fred ? ' · <span class="dn">수집 실패</span>' : ''}`; }
}

// 광섬유 가격 — CRU G.652.D(범용) · G.657.A1 (manual/fiber_price.csv, CRU 인용 공개자료 + 中 통신사 집중구매 별도)
function fiberPrice() {
  const ALL = S.data.manual.fiber_price || [], IX = ALL.filter(r => /index/i.test(r.series) && r.value !== '').sort((a, b) => a.date.localeCompare(b.date));
  const R = ALL.filter(r => r.date && r.value_usd_fkm !== '' && !isNaN(+r.value_usd_fkm));
  if (!R.length) { $('#t-fiber').innerHTML = '<div class="empty">manual/fiber_price.csv 없음</div>'; return; }
  const dt = d => d.length === 7 ? d + '-01' : d;
  const cls = r => /集采|CMCC/.test(r.series) ? (/implied/.test(r.series) ? '中이동 집중구매(내재 광섬유)' : '中이동 집중구매(케이블)') : /^CRU$|Broker cite/.test(r.series) ? 'CRU' : /index/i.test(r.series) ? 'CRU 지수' : '업계 시세';
  const reg = r => /China/.test(r.region) ? '중국' : /Europe/.test(r.region) ? '유럽' : r.region;
  const key = r => `${r.product} · ${reg(r)} · ${cls(r)}`;
  const P = S.fiberP || 'ALL';
  const cnt = {}; R.forEach(r => { cnt[key(r)] = (cnt[key(r)] || 0) + 1; });
  const order = k => (/G\.652/.test(k) ? 0 : 1) * 10 + (/CRU/.test(k) ? 0 : 5);
  const keys = Object.keys(cnt).filter(k => cnt[k] >= 2 && (P === 'ALL' || k.startsWith(P))).sort((a, b) => order(a) - order(b) || cnt[b] - cnt[a]).slice(0, 8);
  const xs = [...new Set(R.filter(r => keys.includes(key(r))).map(r => dt(r.date)))].sort();
  // 관측 사이 선형 보간(관측 범위 밖은 비움)
  const ser = k => { const pts = R.filter(r => key(r) === k).map(r => [Date.parse(dt(r.date)), +r.value_usd_fkm]).sort((a, b) => a[0] - b[0]);
    return xs.map(d => { const x = Date.parse(d), j = pts.findIndex(p => p[0] >= x); if (j < 0) return null; if (pts[j][0] === x) return pts[j][1]; if (j === 0) return null; const [x0, y0] = pts[j - 1], [x1, y1] = pts[j]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }); };
  lineChart($('#c-fiber'), {x: xs, yfmt: v => '$' + nf(v, 1), height: 250, labels: false, series: keys.map((k, i) => ({name: k, color: col(i), dash: !/CRU/.test(k), values: ser(k)}))});
  $('#seg-fiber').innerHTML = [['ALL', '전체'], ['G.652.D', 'G.652.D (범용)'], ['G.657.A1', 'G.657.A1']].map(([k, n]) => `<button data-k="${k}" class="${P === k ? 'on' : ''}">${n}</button>`).join('');
  $('#seg-fiber').querySelectorAll('button').forEach(b => b.onclick = () => { S.fiberP = b.dataset.k; fiberPrice(); });
  const latest = Object.values(R.reduce((o, r) => { const k = key(r); if (!o[k] || dt(o[k].date) < dt(r.date)) o[k] = r; return o; }, {})).filter(r => P === 'ALL' || r.product === P).sort((a, b) => order(key(a)) - order(key(b)) || dt(b.date).localeCompare(dt(a.date)));
  const ago = r => { const t = Date.parse(dt(r.date)) - 365 * 864e5; const c = R.filter(x => key(x) === key(r)).map(x => ({x, d: Math.abs(Date.parse(dt(x.date)) - t) / 864e5})).filter(o => o.d <= 75).sort((a, b) => a.d - b.d)[0]; return c ? (+r.value_usd_fkm / +c.x.value_usd_fkm - 1) * 100 : null; };
  $('#t-fiber').innerHTML = `<table class="wrap"><thead><tr><th class="l">제품 · 지역 · 출처</th><th>USD/fkm</th><th>원단위</th><th>1년 전 대비</th><th class="l">시점</th><th class="l">근거</th></tr></thead><tbody>${latest.map(r => { const y = ago(r); return `<tr><td class="l"><b>${esc(r.product)}</b> ${esc(reg(r))} · ${esc(cls(r))}<div class="sub">${esc(r.series)} · ${esc(r.basis || '')}</div></td><td><b>${nf(+r.value_usd_fkm, 2)}</b></td><td class="sub">${esc(r.value)} ${esc(r.unit)}</td><td class="${sgn(y)}">${y == null ? '—' : pct(y, 0)}</td><td class="l">${esc(r.date)}</td><td class="l sub">${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc((r.source_title || '').slice(0, 40))}</a>` : esc(r.source_title || '')} <span class="tag">${esc(r.confidence)}</span></td></tr>`; }).join('')}</tbody></table>` + (IX.length ? `<div class="sub" style="margin-top:6px">CRU 광섬유 가격지수(CRUofpi, 중국·인도·유럽·미국): ${IX.map(r => `${esc(r.date)} ${esc(r.value)}`).join(' → ')} · 2025-03이 사상 최저 · 차트 미표시(지수)</div>` : '') + `<div class="sub" style="margin-top:4px">CRU 원자료는 유료 — 공개 인용치만 기록, 변화율 역산값은 (추론) · 중국가 VAT 포함 여부 출처별 상이(83.40 vs 94.2위안 = ×1.13)</div>`;
}

// ───────── 수출·선행 ─────────
const SP = s => s?.points || [];
const yoyOf = (p, lag = 12) => { const m = new Map(p); return p.map(([d, v]) => { const v0 = m.get(addMonths(d, -lag)); return [d, v0 ? (v / v0 - 1) * 100 : null]; }); };
const CTY = {US: '미국', JP: '일본', IN: '인도', VN: '베트남', CN: '중국', MX: '멕시코', ETC: '기타', TH: '태국', MY: '말레이시아', TW: '대만', HK: '홍콩', SG: '싱가포르', IE: '아일랜드', NL: '네덜란드', DE: '독일'};
const calQ = d => `${d.slice(0, 4)}Q${Math.ceil(+d.slice(5, 7) / 3)}`;   // 회계분기 말월 → 달력 분기
function renderTrade(v) {
  const T = S.data.trade?.series || {}, B = S.data.trade?.bundles || {}, L = S.data.leading || {}, C = S.data.china?.series || {};
  S.bundle ||= 'base_wireless';
  const eq = SP(T['kr.exp.equip_total']);
  const kp = [];
  if (eq.length > 12) {
    const [d, val] = eq.at(-1), y = dYoY(eq, d);
    const s12 = winSum(eq, d, 12), s12p = winSum(eq, addMonths(d, -12), 12), t3 = winSum(eq, d, 3), t3p = winSum(eq, addMonths(d, -12), 3);
    kp.push({lab: `통신장비 수출 (${ym(d)})`, val: nf(val, 0) + '백만$', chg: `YoY <b class="${sgn(y)}">${pct(y)}</b> · 3개월 합 YoY ${t3 != null && t3p ? pct((t3 / t3p - 1) * 100) : '—'} · 12개월 ${s12 != null && s12p ? pct((s12 / s12p - 1) * 100) : '—'}`, body: spark(eq.slice(-24).map(p => p[1]), col(0)), foot: '관세청 · 단말·광섬유 제외'});
  }
  for (const b of ['base_wireless', 'fiber']) {
    const p = SP(T['kr.exp.' + b]); if (p.length < 13) continue;
    const [d, val] = p.at(-1), us = new Map(SP(T[`kr.exp.${b}.US`])).get(d), yy = dYoY(p, d), t3 = winSum(p, d, 3), t3p = winSum(p, addMonths(d, -12), 3);
    kp.push({lab: `${B[b]?.name} (${ym(d)})`, val: nf(val, 0) + '백만$', chg: `YoY <b class="${sgn(yy)}">${pct(yy)}</b> · 3개월 합 YoY ${t3 != null && t3p ? pct((t3 / t3p - 1) * 100) : '—'} · 미국 비중 ${us != null ? nf(us / val * 100, 0) + '%' : '—'}`, body: spark(p.slice(-24).map(x => x[1]), col(b === 'fiber' ? 4 : 2)), foot: '관세청 HS10 합산'});
  }
  const fl = L.flash?.rows || [], f = fl.filter(r => r['수출']).at(-1);
  if (f) kp.push({lab: `수출 잠정치 ${f.key}`, val: pct(f['수출'].yoy), chg: `반도체 ${pct(f['반도체']?.yoy)} · 무선통신기기 ${f['무선통신기기'] ? pct(f['무선통신기기'].yoy) : '본문 미언급'}`, foot: `관세청 보도자료 · 수출 ${nf(f['수출'].amt, 0)}억$${f['반도체']?.from === '산업부' ? ` · 품목: 산업부 수출입동향(반도체 ${nf(f['반도체'].amt, 0)}억$)` : ''}`});
  const cm1 = [...(C.cn_optmod_export_total_cny || []), ...(C.cn_optmod_export_total_usd || [])].filter(x => x.basis === 'monthly').sort((a, b) => a.period.localeCompare(b.period));
  const cu = cm1.at(-1);
  if (cu) kp.push({lab: `중국 광모듈 수출 (${cu.period})`, val: nf(cu.value, 1) + (/美元|USD/.test(cu.unit) ? '억$' : '억위안'), chg: esc(cu.note.split('/').slice(0, 2).join('·')) + (/단일/.test(cu.note + (cu.confidence || '')) || cu.confidence === 'L' ? ' <span class="tag">단일출처</span>' : ''), foot: `HS 85177950 · ${cu.source}`});
  const hs = ['MSFT', 'AMZN', 'GOOGL', 'META', 'ORCL'], sec = L.sec?.series || {};
  const qv = (t, q) => SP(sec[t]).find(p => calQ(p[0]) === q)?.[1];
  const qe = [...new Set(hs.flatMap(t => SP(sec[t]).map(p => calQ(p[0]))))].sort();
  const qsum = q => hs.reduce((a, t) => a + (qv(t, q) || 0), 0);
  const fullQ = qe.filter(q => hs.every(t => qv(t, q) != null));
  if (fullQ.length > 4) { const q = fullQ.at(-1), qp = fullQ.find(x => x === (+q.slice(0, 4) - 1) + q.slice(4)); kp.push({lab: `하이퍼스케일러 Capex (${q})`, val: '$' + nf(qsum(q), 0) + 'bn', chg: qp ? `YoY <b class="${sgn(qsum(q) - qsum(qp))}">${pct((qsum(q) / qsum(qp) - 1) * 100)}</b>` : '', body: spark(fullQ.slice(-12).map(qsum), col(6)), foot: 'MSFT·AMZN·GOOGL·META·ORCL · 현금 유형자산 취득(금융리스 제외·AMZN 총액) · 회사 발표 capex와 다름 · 달력분기 근사 정렬 · SEC XBRL'}); }
  const bopts = Object.entries(B).map(([k, b]) => `<option value="${k}" ${S.bundle === k ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
  const us = (S.data.manual.policy || []).filter(p => p.category === '미국규제').sort((a, b) => b.date.localeCompare(a.date));
  v.innerHTML = `<h1>통신장비</h1><div class="sub">관세청 ${esc(S.data.trade?.latest?.slice(0, 7) || '')} · 고객 통신사 Capex · 미국 주파수(파이프라인·3사 분할) · RAN 벤더 · RU/DU BOM · RU 세대 변화 · 기지국 수요(국내·북미) · 국내 6G 핵심기술(6G TECH ZONE) · 대만 · AI 네트워킹 · 중국 광모듈 · 갱신 ${esc(L.updated || '')}</div>
  <div class="kpis" style="margin-top:12px">${kp.map(k => `<div class="kpi"><div class="lab">${esc(k.lab)}</div><div class="val">${k.val}</div><div class="chg">${k.chg}</div>${k.body || ''}<div class="foot">${esc(k.foot)}</div></div>`).join('')}</div>
  <h2>국내 통신장비 수출 (관세청, 월)</h2>
  <div class="grid2">${card('품목 묶음별 수출', '백만달러 · HS2022(2022~) 기준 HS10 합산', '<div id="c-eqb"></div>')}${card('국가별 수출', `백만달러 · <select id="bsel">${bopts}</select>`, '<div id="c-eqc"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('품목 묶음별 YoY (3개월 합산)', '%', '<div id="c-eqy"></div>')}${card('네트워크 장비·부분품 수입 (광모듈 유입 대체지표)', '백만달러 · 8517.62 + 8517.79-3000, 국가별', '<div id="c-imp"></div>')}</div>
  <h2>고객 통신사 Capex · 미국 주파수</h2>
  <div class="grid2">${card('미국 통신 3사 분기 Capex', '십억달러 · SEC XBRL (T·VZ는 YTD 차감) · 차트는 XBRL capex(AT&T는 벤더금융 제외) · 2026 가이던스: AT&T 23~24(capital investment = capex+벤더금융) · VZ 16.0~16.5 · TMUS 약 10.0(모두 유지)', '<div id="c-ustel"></div>')}${card('일본 통신 4사 설비투자', '십억엔 · 회사 IR 기준(발생) 연간 실적·계획 · CF 기준(Yahoo)은 표 아래 별도', '<div id="c-jpcap"></div><div id="t-jpcap"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('미국 통신사 설비투자 — 유선/무선 (Census ACES)', '백만달러 · 고용 기업 · 유선(5171)·무선(5172), 2020~ 통합(5173) · 연 1회 · 2022년이 최신(ACES→AIES 개편)', '<div id="c-aces"></div><div id="t-aces" style="overflow:auto;margin-top:8px"></div>')}${card('미국 통신 건설투자 (Census, FRED)', '십억달러 · 월별 계절조정 연율 · TLCOMCONS 총·PRCOMCONS 민간 · 전화·케이블·인터넷망·기지국·광케이블 공사, 유선/무선 구분 없음', '<div id="c-comcons"></div><div class="sub" id="n-comcons" style="margin-top:6px"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('미국 주파수 파이프라인', '대역 · MHz · 상태 · 장비 수요 관련성 · manual/us_bands.csv', '<div id="t-usb" style="max-height:420px;overflow:auto"></div>')}${card('미국 주파수·통신사·장비 일정 (향후 18개월 + 최근)', '경매→클리어링→상용 가능→발주·설치 · manual/us_spectrum.csv', '<div id="t-ust" style="max-height:420px;overflow:auto"></div>')}</div>
  <div class="note">(O) 어퍼 C밴드(3.98–4.14GHz) Auction 115는 2027-04-27 입찰 시작(확정, FCC DA 26-1219), 상용 개시는 2030-12-31(상위 75 PEA) → 신규 대역 장비 발주는 2029~30년이 본격 시점일 가능성. 2027~28년은 600MHz 신규 저대역·Open RAN 교체 잔여·FWA 증설이 수요 축. 경매대금이 장비 Capex를 잠식할 위험(T-Mobile 언급).</div>
  <h2>북미 주파수 — 3사 분할</h2>
  <div class="sub" style="margin:-4px 0 8px">Verizon·AT&amp;T·T-Mobile의 대역별 전국 평균 보유 MHz(인구가중) · 위 파이프라인 표가 "앞으로 나올 대역"이라면 이 표는 "지금 누가 얼마나 갖고 있나" · manual/us_holdings.csv</div>
  <div class="grid2">${card('sub-6GHz 보유량', '평균 MHz · 저대역 / 중대역 FDD / 중대역 TDD', '<div id="c-ush"></div>')}${card('대역별 보유', '평균 MHz · 굵은 숫자 = 5G 주력 용량 대역 · 셀에 마우스를 올리면 용도·거래 내역', '<div id="t-ush" style="overflow:auto"></div>')}</div>
  <div class="note" id="n-ush"></div>
  <h2>RAN 벤더 점유율</h2>
  <div class="sub" style="margin:-4px 0 8px">기지국 시스템 벤더의 RAN 매출 점유율 · 퍼센트는 Omdia 공개치(Dell'Oro는 순위만 공개) · 통신사별 구성은 Ookla 측정 매크로 사이트 비중이라 매출 점유율과 다름 · manual/ran_share.csv</div>
  <div class="grid2">${card('글로벌 RAN 매출 점유율', '% · Omdia · 서비스 제외 HW+SW', '<div id="c-rsh"></div><div class="note" id="n-rsh"></div>')}${card('북미 통신사별 벤더 구성', '매크로 사이트 비중 % (Ookla) · 비중 미공개면 벤더 이름만', '<div id="t-rcar" style="max-height:400px;overflow:auto"></div>')}</div>
  <details class="more"><summary>주요 계약 · 북미 순위 · 시장 규모</summary><div class="grid2" style="margin-top:10px"><div id="t-rcon" style="max-height:440px;overflow:auto"></div><div id="t-rmk" style="max-height:440px;overflow:auto"></div></div></details>
  <h2>기지국 구성 — RU·DU 원가(BOM)·공급사</h2>
  <div class="sub" style="margin:-4px 0 8px">RU(무선부: LTE RRU, 5G Massive MIMO AAU)와 DU(기저대역: 전용 ASIC 장비, vRAN 서버)의 부품 구성 · 원가 비중은 공개 자료로 추정 가능한 5G AAU만 제시</div>
  <section class="card"><h3>부품별 원가 비중·공급사</h3><div class="sub">장비 <select id="bomsel"></select></div><div id="t-bom" style="overflow:auto;margin-top:6px"></div><div class="note" id="n-bom"></div></section>
  <h2>RU 세대 변화 — LTE → 5G → 6G</h2>
  <div class="sub" style="margin:-4px 0 8px">같은 축척으로 그린 3D 모델(Blender) · ① 외형 ② 내부 분해도 ③ 방열 단면 · LTE·5G는 제품 데이터시트 치수 · 6G 내부는 국내 시제품(6G TECH ZONE 2026-12, ETRI E-MIMO 128TRX·512소자), 외형은 "5G AAU와 같은 크기"라는 벤더 발표를 따른 가정 · manual/ru_generations.csv</div>
  <section class="card"><img id="ru-img" src="ru-generations.png" alt="LTE·5G·6G 무선부(RU) 구조 비교" style="width:100%;display:block;border-radius:4px"><div class="note">LTE: Samsung RF4461d-13A(RRU) + CommScope NNH4-65C-R6(패시브 안테나) · 5G: Samsung MT6413-77A(64T64R, 192소자) · 6G: 국내 시제품 기준 128TRX·512소자(ETRI E-MIMO), 512소자를 256배열 빔포밍 모듈(알에프코어) 2개로 그린 것은 추론 · PA는 GaN-on-Si MMIC Doherty 13W·효율 40%(RFHIC) · 해외 시제품은 Samsung 256TRX·768소자, Nokia 128TRX·768소자 · 외형 치수는 가정 · 배열 행×열은 포트 수에서 추론 · ③ 방열 단면의 6G 구조(촘촘한 핀·2상 통로·베이퍼 챔버)는 특허와 5G 고출력 제품을 근거로 한 추론이며 발열 수치는 계산값</div></section>
  <section class="card" style="margin-top:12px"><h3>세대별 사양 비교</h3><div class="sub">항목당 대표 제품 최대 2개 · 셀에 마우스를 올리면 배경 설명 · 6G는 시제품 수치와 전망</div><div id="t-rug" style="overflow:auto;margin-top:6px"></div>
  <details class="more"><summary>6G 쟁점 — 후보 대역 · 표준 일정 · 하드웨어 변화</summary><div id="t-rug6" style="overflow:auto;margin-top:8px"></div></details></section>
  <h2>6G 장비 전망 — Dell'Oro · Nokia · Ericsson 최근 자료</h2>
  <div class="sub" style="margin:-4px 0 8px">시장조사(Dell'Oro)의 6G RAN 전망과 벤더(Nokia·Ericsson)가 밝힌 6G 무선기 방향 · 아래 표는 그 결과 RU 안의 부품이 어떻게 바뀔지를 부품별로 정리</div>
  <div class="grid3" id="k-o6"></div>
  <section class="card" style="margin-top:12px"><h3>기관별 최근 발언 (전체 목록)</h3><div class="sub">기관 <select id="o6sel"></select> · 주제 <select id="o6top"></select></div><div id="t-o6" style="max-height:520px;overflow:auto;margin-top:6px"></div><div class="note" id="n-o6"></div></section>
  <section class="card" style="margin-top:12px"><h3>RU 내부 부품별 예상 변화 — 5G(3.5GHz 64T64R) → 6G(7GHz대 128~256TRX)</h3><div class="sub">방열판·하우징부터 PA·필터·안테나·칩·기판·광모듈까지 · "무선기당 탑재량"은 무선기 1대에 들어가는 양의 방향 · 근거가 추론이면 (추정) · 국내 관련사는 현재 기지국용 공급 근거가 있는 곳만(6G 수주 의미 아님) · manual/ru_6g_parts.csv</div><div id="t-p6" style="overflow:auto;margin-top:6px"></div></section>
  <section class="card" style="margin-top:12px"><h3>5G → 6G RF 트랜지스터(TR)·방열판 — RU 1대당 TR 수량과 패키지 방열 소재</h3><div class="sub">PA 안의 RF TR 수량 시나리오 · 방열판(패키지 vs 외부 함체) 구분 · 정부 RFP(E-MIMO GaN on Si) 정량 목표 · 국내 관련사 · RFP·KIND 원문 확인분은 F, 시나리오는 (추정), 예시는 (계산) · manual/ru_6g_rftr.csv</div><div id="rf6g" style="margin-top:8px"></div></section>
  <h2>무선 기지국 수요 — 국내 · 북미</h2>
  <div class="sub" style="margin:-4px 0 8px">연간 신규 사이트 · 대형 무선장비(매크로 RU·AAU) · 소형 무선장비(스몰셀·인빌딩·중계기) · 실적과 추정·전망을 색으로 구분 · 단위가 출처마다 달라 지표별로 따로 표시 · manual/ran_site_demand.csv</div>
  <div class="grid2">${card('국내', '과기정통부·국회 제출 자료(무선국 수) · 통신 3사 · 업계 추정', '<div id="ran-kr"></div>')}${card('북미', 'CTIA 연례조사 · 타워 리츠(AMT·CCI·SBA) · Dell\'Oro·Small Cell Forum 등', '<div id="ran-na"></div>')}</div>
  <details class="more" style="margin-top:8px"><summary>근거 데이터 전체</summary><div id="ran-tbl" style="max-height:460px;overflow:auto"></div></details>
  <h2>국내 6G 핵심기술 — 6G TECH ZONE (6G VISION FEST 2026)</h2>
  <div class="sub" style="margin:-4px 0 8px">과기정통부 주최 · IITP·6G포럼·ETRI·NIA·TTA·차세대모바일연구조합 주관 · 2026-12-08~11 송도컨벤시아 · 정부 R&amp;D 28개 과제 전시 디렉토리북 · 시제품·실증 성과이며 상용 수주가 아님 · <a href="6g-techzone-2026.pdf" target="_blank" rel="noopener">원본 PDF(34쪽) ↗</a> · manual/kr_6g_tech.csv</div>
  <div class="kpis" id="k-6g"></div>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1.25fr 1fr">${card('가치사슬별 과제·핵심 수치', '구역: Physical AI = 무선(기지국·단말·중계기) · AIDC = 유선·광(프론트홀·전달망) · 6G Service = 코어·AI', '<div id="t-6gl" style="overflow:auto"></div>')}${card('참여 상장사', '현재가·시총은 대시보드 유니버스 종목만(KIS) · 과제 참여는 수주가 아님', '<div id="t-6gc" style="overflow:auto"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>과제 전체</h3><div class="sub">구역 <select id="g6zone"></select> · 성과(F)는 브로셔 기재 내용 · 의미(O)는 해석, (추론) 표시 · p는 원본 PDF 해당 쪽</div><div id="t-6ga" style="max-height:560px;overflow:auto;margin-top:6px"></div></section>
  <h2>대만 관련 기업 월매출 (MOPS)</h2>
  <div class="grid2">${card('대만 AI 서버·네트워크 월매출 YoY', '% · Accton(스위치)·Wiwynn·Quanta(AI 서버)·EMC(CCL)·Gold Circuit(PCB) · MOPS', '<div id="c-tw1"></div>')}${card('대만 광·화합물 월매출 YoY', '% · LuxNet(광모듈)·Browave(광부품)·Landmark(InP)·WIN(GaAs)', '<div id="c-tw2"></div>')}</div>
  <h2>대만 수출 (재정부 해관 통계)</h2>
  <div class="sub" style="margin:-4px 0 8px">${esc(S.data.twtrade?.latest || '—')} · 억달러 · 매월 ~9일 전월 잠정 발표, 매 갱신 시 최근 12개월 재수집(수정치 반영) · HS6×국가는 미제공 → 광트랜시버는 851762에 포함</div>
  <div class="grid2">${card('서버·스위치 대미 수출', '억달러/월 · HS8471 서버·컴퓨터(Wiwynn·Quanta) · 851762 스위치·라우터·광모듈(Accton·LuxNet)', '<div id="c-tws1"></div>')}${card('품목별 수출 YoY (3개월 합)', '% · 세계 기준 · 847150+847180 서버, 851762 스위치, 741021 CCL, 853400 PCB', '<div id="c-tws2"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('스위치·라우터(851762) 목적지별 수출', '억달러/월 · 최근 24개월', '<div id="c-tws3"></div>')}${card('최신월 요약', '억달러 · YoY · 1~당월 누계 YoY', '<div id="t-tws"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>대만 수출주문 (경제부 外銷訂單)</h3><div class="sub">억달러 · 경제부 사이트가 이 PC에서 차단(Cloudflare 403)되어 언론 보도치를 수동 기록 · manual/tw_orders.csv · 매월 ~20일 발표</div><div id="t-two"></div></section>
  <h2>AI 네트워킹 (하이퍼스케일러)</h2>
  ${card('하이퍼스케일러 분기 Capex', '십억달러 · 현금 유형자산 취득(금융리스 제외, AMZN은 총액) — MSFT 금융리스 포함 발표치·AMZN 순액과 다름 · 달력분기 근사 정렬 · SEC XBRL · 통신장비 매출로 직결되지 않음', '<div id="c-hyp"></div>')}
  <h2>광섬유 가격 — G.652.D(범용) · G.657.A1 (CRU)</h2>
  <section class="card"><div class="row" style="justify-content:space-between"><h3>광섬유 가격 추이 (USD/fkm)</h3><div class="seg" id="seg-fiber"></div></div><div class="sub">실선: CRU 평가가격(유료 원자료를 인용한 공개 보고서·보도·회사 IR) · 점선: 중국 통신사 집중구매(集采) 등 비CRU · 원통화는 표에 병기, 환율은 행별 note · 관측 사이 선형 보간 · manual/fiber_price.csv</div>
  <div class="grid2" style="margin-top:8px;grid-template-columns:1.1fr 1fr"><div id="c-fiber"></div><div id="t-fiber" style="overflow:auto"></div></div></section>
  <h2>중국 광트랜시버 수출 (HS 85177950)</h2>
  <div class="grid2">${card('월별 수출액', '억위안(막대) · 공개 수치(중원증권 등 해관 인용) · 미확보 월은 공란', '<div id="c-cny"></div>')}${card('수출 단가', '위안/kg · 800G·1.6T 믹스 지표', '<div id="c-cnp"></div>')}</div>
  <div class="grid2" style="margin-top:14px">${card('목적지별 연간 수출', '억달러 · 미국 직수출 급감 vs 말레이시아·태국·대만 우회', '<div id="t-dest" style="overflow:auto"></div>')}${card('성(省)별 월간 수출', '억위안 · 장쑤(중제쉬촹·톈푸) · 쓰촨(신이성)', '<div id="c-prov"></div>')}</div>
  <section class="card" style="margin-top:14px"><h3>미국 규제 타임라인 (광트랜시버)</h3><div class="timeline">${us.map(p => `<div class="tl"><span class="d">${esc(p.date)}</span><span><span class="tag">${esc(p.status)}</span></span><div><div class="ti">${esc(p.title)}</div><div class="de">${esc(p.detail)} · <b>${esc(p.impact)}</b></div><div class="src"><a href="${esc(p.source)}" target="_blank" rel="noopener">출처</a></div></div></div>`).join('')}</div>
  <div class="note">미국 수입 대체지표(Census): ${esc(S.data.china?.notes?.census || '')} · 해관 원자료: manual/china_customs/ 에 넣으면 자동 우선 적용 (${S.data.china?.notes?.customs_rows || 0}행)</div></section>
  <section class="card" style="margin-top:14px"><h3>관세청 수출 잠정치 (10일·20일·월)</h3><div id="t-flash"></div><div class="note">보도자료 PDF 본문에서 추출 · 무선통신기기는 본문에 언급된 경우만 · 매 갱신 시 새 보도자료 누적</div></section>`;
  $('#bsel').onchange = e => { S.bundle = e.target.value; render(); };
  // 국내 수출
  const bx = SP(T['kr.exp.equip_total']).map(p => p[0]);
  const bnames = Object.keys(B);
  barChart($('#c-eqb'), {x: bx, xfmt: ym, stacked: true, yfmt: v => nf(v, 0), series: bnames.map((b, i) => ({name: B[b].name, color: col(i), values: bx.map(d => SP(T['kr.exp.' + b]).find(p => p[0] === d)?.[1] ?? null)}))});
  const cs = ['US', 'JP', 'IN', 'VN', 'CN', 'MX', 'ETC'];
  barChart($('#c-eqc'), {x: bx, xfmt: ym, stacked: true, yfmt: v => nf(v, 0), series: cs.map((c, i) => ({name: CTY[c], color: c === 'ETC' ? css('--muted') : col(i), values: bx.map(d => SP(T[`kr.exp.${S.bundle}.${c}`]).find(p => p[0] === d)?.[1] ?? null)}))});
  const y3 = b => { const p = SP(T['kr.exp.' + b]), m = new Map(p); return p.map(([d]) => { const a = [0, 1, 2].map(k => m.get(addMonths(d, -k))), z = [0, 1, 2].map(k => m.get(addMonths(d, -12 - k))); return [d, a.every(x => x != null) && z.every(x => x) ? (a.reduce((s, x) => s + x) / z.reduce((s, x) => s + x) - 1) * 100 : null]; }); };
  const yx = bx.filter(d => d >= '2023-03-01');
  lineChart($('#c-eqy'), {x: yx, zero: true, yfmt: v => nf(v, 0) + '%', series: bnames.map((b, i) => { const m = new Map(y3(b)); return {name: B[b].name, color: col(i), values: yx.map(d => m.get(d) ?? null)}; })});
  const ic = ['CN', 'TH', 'MY', 'VN'];
  lineChart($('#c-imp'), {x: bx, yfmt: v => nf(v, 0), series: ic.map((c, i) => ({name: CTY[c], color: col(i), values: bx.map(d => SP(T['kr.imp.netparts.' + c]).find(p => p[0] === d)?.[1] ?? null)}))});
  // 중국 광모듈
  const cny = (C.cn_optmod_export_total_cny || []).filter(x => x.basis === 'monthly');
  const mx = []; for (let d = '2024-01-01'; d <= (S.data.trade?.latest || '2026-09-01'); d = addMonths(d, 1)) mx.push(d);
  const cm = new Map(cny.map(x => [x.period + '-01', x.value]));
  barChart($('#c-cny'), {x: mx, xfmt: ym, yfmt: v => nf(v, 0), series: [{name: '수출액(억위안)', color: col(0), values: mx.map(d => cm.get(d) ?? null)}]});
  const pr = (C.cn_optmod_export_price || []).filter(x => x.basis === 'monthly');
  lineChart($('#c-cnp'), {x: pr.map(x => x.period + '-01'), yfmt: v => nf(v, 0), series: [{name: '단가(위안/kg)', color: col(1), values: pr.map(x => x.value)}]});
  const dests = ['US', 'MY', 'TH', 'TW', 'HK', 'MX', 'SG', 'IE', 'NL', 'DE', 'JP', 'VN'];
  const dv = (c, per) => (C['cn_optmod_export_dest_' + c] || []).find(x => x.period === per && /美元/.test(x.unit))?.value;
  const tot = per => (C.cn_optmod_export_total_usd || []).find(x => x.period === per)?.value;
  $('#t-dest').innerHTML = `<table><thead><tr><th class="l">목적지</th><th>2024</th><th>비중</th><th>2025</th><th>비중</th><th>YoY</th><th>2026 1Q</th><th>2026 1~10월</th><th>비중</th></tr></thead><tbody>${dests.map(c => { const a = dv(c, '2024'), b = dv(c, '2025'), q = dv(c, '2026-03-YTD'), o = dv(c, '2026-10-YTD'); return `<tr><td class="l">${esc(CTY[c] || c)}</td><td>${nf(a, 2)}</td><td>${a ? nf(a / tot('2024') * 100, 0) + '%' : '—'}</td><td>${nf(b, 2)}</td><td>${b ? nf(b / tot('2025') * 100, 0) + '%' : '—'}</td><td class="${sgn(b - a)}">${a && b ? pct((b / a - 1) * 100, 0) : '—'}</td><td>${q ? nf(q, 2) : '—'}</td><td>${o ? nf(o, 2) : '—'}</td><td>${o ? nf(o / tot('2026-10-YTD') * 100, 0) + '%' : '—'}</td></tr>`; }).join('')}<tr class="grp"><td class="l">합계</td><td>${nf(tot('2024'), 2)}</td><td></td><td>${nf(tot('2025'), 2)}</td><td></td><td>${pct((tot('2025') / tot('2024') - 1) * 100, 0)}</td><td>${nf(tot('2026-03-YTD'), 2)}</td><td>${nf(tot('2026-10-YTD'), 2)}</td><td></td></tr></tbody></table><div class="note">jcksj·智研咨询 (2개 출처 일치 항목 다수) · 2026 1Q는 bigtradedata · 2026 1~10월은 美亚视野(단일출처, 공개된 4개국만)</div>`;
  const pv = ['JS', 'SC', 'GD', 'HB'], pn = {JS: '장쑤', SC: '쓰촨', GD: '광둥', HB: '후베이'};
  const pmx = [...new Set(pv.flatMap(c => (C['cn_optmod_export_prov_' + c] || []).filter(x => x.basis === 'monthly').map(x => x.period + '-01')))].sort();
  barChart($('#c-prov'), {x: pmx, xfmt: ym, yfmt: v => nf(v, 0), series: pv.map((c, i) => ({name: pn[c], color: col(i), values: pmx.map(d => (C['cn_optmod_export_prov_' + c] || []).find(x => x.basis === 'monthly' && x.period + '-01' === d)?.value ?? null)}))});
  // 대만
  const tw = L.taiwan?.series || {};
  const twc = (ids, el) => { const s = ids.map(id => ({id, m: new Map(yoyOf(SP(tw[id])))})); const x = [...new Set(s.flatMap(o => [...o.m.keys()]))].filter(d => d >= '2023-01-01').sort(); lineChart(el, {x, zero: true, yfmt: v => nf(v, 0) + '%', series: s.map((o, i) => ({name: (tw[o.id]?.name || o.id).replace(' 월매출', '').replace(/\(.*\)/, ''), color: col(i), values: x.map(d => o.m.get(d) ?? null)}))}); };
  twc(['2345', '6669', '2382', '2383', '2368'], $('#c-tw1'));
  twc(['4979', '3163', '3081', '3105'], $('#c-tw2'));
  safe('us', usSpectrum, '#t-usb'); safe('ush', usHoldings, '#t-ush'); safe('ransh', ranShare, '#t-rcar'); safe('bom', ranBom, '#t-bom'); safe('rugen', ruGen, '#t-rug'); safe('ru6g', ru6g, '#t-p6'); safe('rf6g', rf6g, '#rf6g'); safe('kr6g', kr6g, '#t-6ga'); safe('randem', ranDemand, '#ran-kr'); safe('jp', jpCapex, '#c-jpcap');
  { // 대만 해관 수출
  const TT = {...(S.data.twtrade?.series || {})}, tp = k => Object.entries(TT[k]?.points || {}).sort();
  const tx = tp('srv.us').map(e => e[0]).filter(d => d >= '2023-01-01'), tv = (k, d) => TT[k]?.points?.[d];
  lineChart($('#c-tws1'), {x: tx, yfmt: v => nf(v, 0), height: 230, series: [{name: '서버→미국', color: col(0), values: tx.map(d => tv('srv.us', d) / 100)}, {name: '서버→멕시코', color: col(3), values: tx.map(d => tv('srv.mx', d) / 100)}, {name: '스위치→미국 ×10', color: col(1), values: tx.map(d => tv('sw.us', d) / 10)}]});
  const r3 = (k, d) => { let a = 0, b = 0; for (let i = 0; i < 3; i++) { const x = tv(k, addMonths(d, -i)), y = tv(k, addMonths(d, -12 - i)); if (x == null || y == null) return null; a += x; b += y; } return (a / b - 1) * 100; };
  TT['hs6.srv'] = {points: Object.fromEntries(tp('hs6.847180').filter(([d]) => tv('hs6.847150', d) != null).map(([d, v]) => [d, v + tv('hs6.847150', d)]))};
  const yx = tx.filter(d => d >= '2025-01-01'), YS = [['hs6.srv', '서버(8471.50+80)'], ['hs6.851762', '스위치(851762)'], ['hs6.741021', 'CCL'], ['hs6.853400', 'PCB'], ['hs6.847330', '컴퓨터 부품']];
  lineChart($('#c-tws2'), {x: yx, zero: true, yfmt: v => nf(v, 0) + '%', height: 230, labels: false, series: YS.map(([k, n], i) => ({name: n, color: col(i), values: yx.map(d => r3(k, d))}))});
  const sx = tx.slice(-24), SD = [['us', '미국'], ['mx', '멕시코'], ['asean', '아세안'], ['eu', 'EU'], ['cnhk', '중국+홍콩'], ['jp', '일본']];
  barChart($('#c-tws3'), {x: sx, xfmt: ym, stacked: true, yfmt: v => nf(v, 0), height: 230, series: SD.map(([k, n], i) => ({name: n, color: col(i), values: sx.map(d => tv('sw.' + k, d) == null ? null : tv('sw.' + k, d) / 100)}))});
  const ld = tx.at(-1), ytd = (k, y) => { let a = 0; for (let m = 1; m <= +ld.slice(5, 7); m++) { const v = tv(k, `${y}-${String(m).padStart(2, '0')}-01`); if (v == null) return null; a += v; } return a; };
  const TR = [['total.world', '총수출'], ['total.us', '총수출 → 미국'], ['srv.world', '서버·컴퓨터(8471)'], ['srv.us', '  → 미국'], ['srv.mx', '  → 멕시코'], ['srv.asean', '  → 아세안'], ['sw.world', '스위치·라우터(851762)'], ['sw.us', '  → 미국'], ['hs6.851779', '통신장비 부품(851779)'], ['cparts.world', '컴퓨터 부품(847330)'], ['hs6.853400', 'PCB'], ['hs6.741021', 'CCL'], ['hs6.854232', '메모리 IC']];
  $('#t-tws').innerHTML = ld ? `<table><thead><tr><th class="l">품목 (${ym(ld)})</th><th>당월</th><th>YoY</th><th>누계 YoY</th></tr></thead><tbody>${TR.map(([k, n]) => { const v = tv(k, ld), v0 = tv(k, addMonths(ld, -12)), y1 = ytd(k, ld.slice(0, 4)), y0 = ytd(k, +ld.slice(0, 4) - 1); const yy = v0 ? (v / v0 - 1) * 100 : null, cy = y1 && y0 ? (y1 / y0 - 1) * 100 : null; return `<tr><td class="l">${esc(n)}</td><td>${nfx(v, 1, 100)}</td><td class="${sgn(yy)}">${pct(yy, 0)}</td><td class="${sgn(cy)}">${pct(cy, 0)}</td></tr>`; }).join('')}</tbody></table><div class="note"><a href="${esc(S.data.twtrade?.source_url || '#')}" target="_blank" rel="noopener">대만 재정부 통계DB</a> · 갱신 ${esc(S.data.twtrade?.updated || '')}</div>` : '<div class="empty">미수집</div>';
  const TO = S.data.manual.tw_orders || [], OL = {total: '수출주문 합계', ICT: '資訊通信', electronics: '電子', optical: '光學', from_US: '미국발', from_China_HK: '중국+홍콩발', from_ASEAN: '아세안발', from_Europe: '유럽발', from_Japan: '일본발'};
  const om = {}; TO.forEach(r => { const [, k, y] = r.series.split('|'); (om[r.date] ||= {})[k + (y ? '|yoy' : '')] = +r.value; });
  const od = Object.keys(om).sort().reverse().slice(0, 4);
  $('#t-two').innerHTML = od.length ? `<table><thead><tr><th class="l">항목</th>${od.map(d => `<th>${esc(d)}</th><th>YoY</th>`).join('')}</tr></thead><tbody>${Object.entries(OL).map(([k, n]) => `<tr><td class="l">${esc(n)}</td>${od.map(d => `<td>${nf(om[d][k], 1)}</td><td class="${sgn(om[d][k + '|yoy'])}">${pct(om[d][k + '|yoy'], 1)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<div class="empty">수동 입력 없음</div>'; }
  // SEC
  const hq = fullQ.slice(-12);
  barChart($('#c-hyp'), {x: hq, xfmt: q => q.slice(4) + "'" + q.slice(2, 4), stacked: true, yfmt: v => nf(v, 0), series: hs.map((t, i) => ({name: t, color: col(i), values: hq.map(q => qv(t, q) ?? null)}))});
  const ut = ['T', 'VZ', 'TMUS'], uq = [...new Set(ut.flatMap(t => SP(sec[t]).map(p => calQ(p[0]))))].sort().slice(-12);
  safe('uscensus', usCensus, '#t-aces');
  safe('fiber', fiberPrice, '#t-fiber');
  barChart($('#c-ustel'), {x: uq, xfmt: q => q.slice(4) + "'" + q.slice(2, 4), yfmt: v => nf(v, 1), series: ut.map((t, i) => ({name: t, color: col(i), values: uq.map(q => qv(t, q) ?? null)}))});
  $('#t-flash').innerHTML = fl.length ? `<table><thead><tr><th class="l">기간</th><th>수출(억$)</th><th>수출 YoY</th><th>반도체 YoY</th><th>무선통신기기 YoY</th><th class="l">보도자료</th></tr></thead><tbody>${fl.slice().reverse().map(r => `<tr><td class="l">${esc(r.key)}</td><td>${nf(r['수출']?.amt, 0)}</td><td class="${sgn(r['수출']?.yoy)}">${pct(r['수출']?.yoy)}</td><td class="${sgn(r['반도체']?.yoy)}">${pct(r['반도체']?.yoy)}</td><td class="${sgn(r['무선통신기기']?.yoy)}">${pct(r['무선통신기기']?.yoy)}</td><td class="l sub">${esc(r.title || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">아직 수집된 보도자료 없음</div>';
}

// ───────── 주파수 ─────────
function renderSpectrum(v) {
  const R = S.data.manual.spectrum || [], ops = ['SKT', 'KT', 'LGU+'], bands = ['800MHz', '900MHz', '1.8GHz', '2.1GHz', '2.6GHz', '3.5GHz'];
  const mhz = (o, b) => R.filter(r => r.operator === o && r.band === b).reduce((s, r) => s + (+r.bandwidth_mhz || 0), 0);
  const lte = o => bands.slice(0, 5).reduce((s, b) => s + mhz(o, b), 0);
  const subs = o => lastPt('subs.handset.' + o)?.[1];
  const ev = (S.data.manual.policy || []).filter(p => p.category === '주파수').sort((a, b) => a.date.localeCompare(b.date));
  const today = todayKST();
  let tl = '', put = false;
  for (const p of ev) { if (!put && p.date > today) { tl += `<div class="today">오늘 ${today}</div>`; put = true; } tl += `<div class="tl ${p.date > today ? 'fut' : ''}"><span class="d">${esc(p.date)}</span><span><span class="tag">${esc(p.status)}</span></span><div><div class="ti">${esc(p.title)}</div><div class="de">${esc(p.detail)}${p.impact ? ` · <b>${esc(p.impact)}</b>` : ''}</div><div class="src"><a href="${esc(p.source)}" target="_blank" rel="noopener">출처</a></div></div></div>`; }
  v.innerHTML = `<h1>주파수 보유 현황</h1><div class="sub">국내 이동통신 3사 · manual/spectrum.csv (조사 2026-10-14) · 2026 재할당 대상 370MHz = SKT 155 + KT 115 + LGU+ 100 (합계 일치 확인)</div>
  <div class="kpis" style="margin-top:12px;grid-template-columns:repeat(3,minmax(0,1fr))">${ops.map(o => `<div class="kpi"><div class="lab">${o}</div><div class="val">${lte(o) + mhz(o, '3.5GHz')}MHz</div><div class="chg">3G·LTE ${lte(o)} + 5G ${mhz(o, '3.5GHz')} · 휴대폰 백만 회선당 ${subs(o) ? nf((lte(o) + mhz(o, '3.5GHz')) / (subs(o) / 1e6), 1) : '—'}MHz</div><div class="foot">28GHz 할당취소 · 휴대폰 회선은 과기정통부 ${esc(ym(lastPt('subs.handset.SKT')?.[0]))}</div></div>`).join('')}</div>
  <div class="grid2" style="margin-top:14px">${card('사업자별 대역 구성', 'MHz · 3.5GHz는 2028-11-30 만료, 나머지는 2026 재할당', '<div id="c-spec"></div>')}${card('만료 일정별 대역폭', 'MHz · 재할당 이용기간: 1.8GHz 20MHz·2.6GHz 100MHz는 3년(2029), 나머지 5년(2031)', '<div id="c-exp"></div>')}</div>
  <section class="card" style="margin-top:14px"><h3>대역별 보유 내역</h3><div style="overflow:auto"><table><thead><tr><th class="l">사업자</th><th class="l">대역</th><th class="l">범위</th><th>MHz</th><th class="l">용도</th><th class="l">취득</th><th class="l">현 만료</th><th class="l">재할당 기간</th><th class="l">상태</th><th class="l">신뢰도</th><th class="l">비고</th></tr></thead><tbody>
  ${R.map(r => `<tr><td class="l">${esc(r.operator)}</td><td class="l">${esc(r.band)}</td><td class="l sub">${esc(r.range_mhz)}</td><td>${esc(r.bandwidth_mhz)}</td><td class="l">${esc(r.tech)}</td><td class="l" style="white-space:normal;min-width:180px">${esc(r.acquired)}</td><td class="l">${esc(r.expiry_current)}</td><td class="l">${esc(r.realloc_term)}</td><td class="l">${esc(r.status)}</td><td class="l">${esc(r.confidence)}</td><td class="l sub" style="white-space:normal;min-width:160px"><a href="${esc(r.source)}" target="_blank" rel="noopener">출처</a> ${esc(r.note)}</td></tr>`).join('')}
  </tbody></table></div><div class="note">재할당 대가 3사 합산 2.9~3.1조원(실내 5G 1만·2만국 조건), 사업자별 배분 [미확보] · 2026년 재할당 처분·납부 보도 [미확보] · 3.7~4.0GHz 추가 공급 일정 [미확보]</div></section>
  <section class="card" style="margin-top:14px"><h3>주파수 타임라인</h3><div class="timeline">${tl}</div></section>`;
  barChart($('#c-spec'), {x: ops, stacked: true, yfmt: v => nf(v, 0), series: bands.map((b, i) => ({name: b, color: col(i), values: ops.map(o => mhz(o, b) || null)}))});
  const exps = ['2026-06-30', '2026-12', '2028-11-30'];
  barChart($('#c-exp'), {x: exps, stacked: true, yfmt: v => nf(v, 0), series: ops.map((o, i) => ({name: o, color: col(i), values: exps.map(e => R.filter(r => r.operator === o && r.expiry_current === e).reduce((s, r) => s + (+r.bandwidth_mhz || 0), 0) || null)}))});
}

// ───────── AIDC·정책 ─────────
function renderAidc(v) {
  const A = S.data.manual.aidc || [];
  const ops = A.filter(a => a.status === '운영' && /합계/.test(a.site) && ['SKT', 'KT', 'LGU+'].includes(a.company));
  const opSum = ops.reduce((s, a) => s + (+a.capacity_mw || 0), 0);
  const mx = Math.max(...A.map(a => +a.capacity_mw || 0), 1);
  v.innerHTML = `<h1>AIDC</h1><div class="sub">통신3사 AIDC 용량·계획 · 국내 데이터센터 지도(운영·건설·계획) · 클러스터 · 해저케이블 — 관련 정책은 「정책」 메뉴 · manual/aidc.csv · dc_sites.csv 수정 후 새로고침</div>
  <h2>통신3사 AIDC</h2>
  <div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))">
    <div class="kpi"><div class="lab">3사 DC 운영 용량 (회사 발표)</div><div class="chg" style="line-height:1.7;margin-top:6px">${ops.map(a => `<b>${esc(a.company)}</b> ${nf(+a.capacity_mw)}MW <span class="sub">${esc(a.basis || '기준 미상')}</span>`).join('<br>')}</div><div class="foot">기준(수전/IT) 불명·상이 → 합산하지 않음</div></div>
    ${['SKT', 'KT', 'LGU+'].map(c => { const t = A.find(a => a.company === c && a.status === '목표'); return `<div class="kpi"><div class="lab">${c} 목표</div><div class="val">${t ? nf(+t.capacity_mw) + 'MW' : '—'}</div><div class="chg">${esc(t ? `${t.cod} · ${t.note}` : '')}</div><div class="foot">${esc(t?.source || '')}</div></div>`; }).join('')}
  </div>
  <div id="aidc-est"></div>
  <div id="aidc-inv"></div>
  <h2>하이퍼스케일러 Capex — 실적·가이던스</h2>
  <div class="sub" style="margin:-4px 0 8px">분기 실적: SEC XBRL 현금 유형자산 취득(자동, 금융리스 제외·AMZN 총액) — 회사 발표치(MSFT·META 금융리스 포함 등)와 기준 차이 · 가이던스: 실적발표·8-K의 연간 전망과 수정 이력(manual/hyper_capex_guide.csv) · MSFT FY=7~6월, ORCL FY=6~5월 · 십억달러</div>
  <div id="k-hc"></div>
  <div class="grid2" style="margin-top:12px">${card('분기 Capex (달력분기 근사)', 'MSFT·AMZN·GOOGL·META·ORCL·CoreWeave · 최근 12분기', '<div id="c-hcq"></div>')}<section class="card"><div class="row" style="justify-content:space-between"><h3>가이던스 수정 경로</h3><div class="seg" id="seg-hct"></div></div><div class="sub">목표연도 가이던스 중간값 · 발표일 기준 계단형</div><div id="c-hcpath"></div></section></div>
  <section class="card" style="margin-top:12px"><h3>연간 가이던스 vs 누적 실적</h3><div class="sub">최초→최신 가이던스 · 누적 실적은 회사 발표 기준(가이던스와 같은 기준) 우선, 없으면 SEC 현금 기준 · 2025 합계의 MSFT는 FY2025(7~6월)</div><div id="t-hcg" style="overflow:auto;margin-top:6px"></div>
  <details class="more"><summary>가이던스 발언 전체 이력</summary><div id="t-hclog" style="overflow:auto;margin-top:8px"></div></details></section>
  <h2>네오클라우드 분기 실적 — CoreWeave · Nebius · IREN</h2>
  <div class="sub" style="margin:-4px 0 8px">매출·RPO(잔여이행의무)·운용리스(파워드셸·코로케이션) 약정은 SEC 공시에서 자동(분기), ARR·가이던스·계약 MW·파워드셸 임대료·계약 구성은 어닝콜·주주서한 기준 수동(manual/neocloud_kpi.csv) · 백만달러</div>
  <div id="t-neo" style="overflow:auto"></div><div class="sub" id="n-neo" style="margin-top:4px"></div>
  <div class="grid2" style="margin-top:12px">${card('분기 매출', '백만달러 · CRWV·IREN SEC XBRL, NBIS 6-K', '<div id="c-neorev"></div>')}${card('CoreWeave RPO 잔존만기별 구성', '십억달러 · 10-Q/10-K 본문 비율 × RPO 총액', '<div id="c-neorpo"></div>')}</div>
  <details class="more"><summary>리스 만기표 · 어닝콜 지표(계약 구성·파워드셸 임대료·신규 계약)</summary><div id="t-neolease" style="overflow:auto;margin-top:8px"></div><div id="t-neokpi" style="overflow:auto;margin-top:10px"></div></details>
  <h2>토큰 수요 vs 효율 — AI 데이터센터 전력 수요 분해</h2>
  <div class="sub" style="margin:-4px 0 8px">토큰 처리량 증가 ÷ 토큰당 에너지 하락 ≈ AI 전력 수요 증가 (추정) · 실제 설치 전력(Epoch AI 칩 TDP)·NVIDIA DC 매출로 교차 검증 · manual/token_eff.csv + 자동(OpenRouter·Epoch AI·MLPerf, 주 1회)</div>
  <div id="tok-kpi"></div>
  <div class="grid2" style="margin-top:12px">${card('AI 칩 누적 설치 전력 (MW, 칩 TDP)', 'Epoch AI 추정 중앙값 · Nvidia·Google·AMD·Amazon · 2022년 이후 누적 · 호스트·냉각·PUE 제외 · CC-BY', '<div id="c-tokmw"></div>')}${card('토큰 단가 — 동일 성능 vs 실제 쓰이는 프런티어 (USD/1M 토큰, 로그)', '3:1 입출력 혼합 · 동일 성능(GPT-4 수준)은 연 5~40배 하락, 프런티어 정가는 연 약 1.9배 하락', '<div id="c-tokprice"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('GPU 세대별 추론 처리량 (MLPerf, 토큰/s per GPU)', 'Llama2-70B 오프라인 · closed·available 최고치 · H100 → GB300 약 4배 · 같은 GB300도 소프트웨어로 +68%(DeepSeek-R1)', '<div id="c-tokmlperf"></div>')}${card('쿼리당 에너지·주요 발표', 'Wh/쿼리 · 기업 발표·IEA(차트 판독은 추정) · 벤더 주장은 (vendor claim)', '<div id="t-tokfacts" style="max-height:300px;overflow:auto"></div>')}</div>
  <div id="aidc-map"></div>
  <div id="dc-ref"></div>
  <h2>DC 투자자(FI)·파트너 지도 — 지역별</h2>
  <div class="sub" style="margin:-4px 0 8px">지방언론(지역종합지)·딜 보도의 토지매입·투자협약·PF·지분투자 · 투자자 선택 시 해당 사업 강조 · 기대수익률·테넌트 계약 표 포함</div>
  <div class="filters" id="fi-ctl"></div>
  <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 1.15fr"><div><div id="fi-map"></div><div class="legend" id="fi-leg" style="margin-top:6px"></div></div><div id="fi-tbl" style="overflow:auto"></div></div>
  <section class="card" style="margin-top:12px"><h3>기대수익률·테넌트 계약 현황</h3><div class="sub" id="fi-note"></div><div id="fi-deal" style="overflow:auto;margin-top:6px"></div>
  <details class="more"><summary>시장 수익률 지표 (cap rate·목표 IRR)</summary><div id="fi-yld" style="overflow:auto;margin-top:8px"></div></details></section>
  <h2>AI 수요 지표 (토큰 · DCI 장비)</h2>
  <div class="sub" style="margin:-4px 0 8px">AI·에이전트 트래픽 바이트는 공개 통계로 직접 측정 불가 → 토큰 수요(T)·에이전트 요청 비중(A)·DCI 장비 매출(C)로 대리 추정, 공개 IX·모바일(P)과 격차로 가설 점검 · IX 포트 용량·유선망은 「통신사」 탭 유선 트래픽</div>
  <div class="grid2">${card('AI 네트워크·광 바스켓 분기 매출', '십억달러 · Ciena·Arista·Credo·Lumentum·Coherent·Fabrinet·Astera·Marvell 회사 전체 매출 · 분기 중간월 기준 달력분기 · SEC XBRL', '<div id="c-aibask"></div>')}${card('Google API 토큰 처리량', '십억 토큰/분 · 고객 직접 API 사용 · Alphabet 8-K 실적자료(수동 기록)', '<div id="c-tok"></div>')}</div>
  <div style="margin-top:12px">${card('주요 공시·발표 수치', '최신값 · (unverified)·(secondary)는 교차검증 전 인용 주의 · manual/ai_traffic.csv', '<div id="t-ai" style="max-height:330px;overflow:auto"></div>')}</div>
  <section class="card" style="margin-top:14px"><h3>통신3사 AIDC 사업장·계획</h3><div class="sub">용량 막대는 로그 스케일 · 신뢰도 F = IR·공시 또는 2곳 이상 일치</div>
  <div style="overflow:auto"><table style="margin-top:6px"><thead><tr><th class="l">사업자</th><th class="l">사업장</th><th>용량(MW)</th><th class="l"></th><th class="l">기준</th><th class="l">상태</th><th class="l">가동</th><th class="l">테넌트·파트너</th><th class="l">비고</th><th class="l">신뢰도</th><th class="l">출처</th></tr></thead><tbody>
  ${A.map(a => `<tr><td class="l">${esc(a.company)}</td><td class="l">${esc(a.site)}</td><td>${nf(+a.capacity_mw)}</td><td class="l"><span class="cap" style="width:${Math.max(2, Math.log10(+a.capacity_mw || 1) / Math.log10(mx) * 120)}px;background:${a.status === '운영' ? col(2) : a.status === '건설' ? col(0) : a.status === '계획' ? col(3) : css('--muted')}"></span></td><td class="l">${esc(a.basis)}</td><td class="l">${esc(a.status)}</td><td class="l">${esc(a.cod)}</td><td class="l">${esc(a.tenant_partner)}</td><td class="l" style="white-space:normal;min-width:180px">${esc(a.note)}</td><td class="l">${esc(a.confidence)}</td><td class="l sub">${esc(a.source)} (${esc(a.as_of)})</td></tr>`).join('')}
  </tbody></table></div><div class="legend" style="margin-top:6px"><span><i class="box" style="background:${col(2)}"></i>운영</span><span><i class="box" style="background:${col(0)}"></i>건설</span><span><i class="box" style="background:${col(3)}"></i>계획</span><span><i class="box" style="background:${css('--muted')}"></i>목표</span></div></section>`;
  safe('aiback', aiBackbone, '#t-ai'); safe('hcapex', hyperCapex, '#t-hcg'); safe('neo', neoCloud, '#t-neo'); fiMap().catch(e => { $('#fi-map').innerHTML = `<div class="empty">투자자 지도 오류: ${esc(e.message)}</div>`; }); safe('tokeff', tokEff, '#tok-kpi'); safe('aidcinv', aidcInvest, '#aidc-inv'); safe('aidcest', aidcEst, '#aidc-est'); safe('외부 참고 지도', dcMapRef, '#dc-ref');
  if (typeof renderDcMap === 'function') renderDcMap($('#aidc-map')).catch(e => { $('#aidc-map').innerHTML = `<div class="empty">지도 오류: ${esc(e.message)}</div>`; });
}

// ───────── 정책 ─────────
function renderPolicy(v) {
  const P = (S.data.manual.policy || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const cnt = c => P.filter(p => p.category === c).length;
  const cats = ['전체', ...[...new Set(P.map(p => p.category))].sort((a, b) => cnt(b) - cnt(a))];
  const today = todayKST(), in90 = addDays(today, 90);
  if (!cats.includes(S.policyCat)) S.policyCat = '전체';
  const fp = S.policyCat === '전체' ? P : P.filter(p => p.category === S.policyCat);
  const up = P.filter(p => p.date > today && p.date <= in90), recent = P.filter(p => p.date <= today && p.date > addDays(today, -60));
  let tl = '', put = false;
  for (const p of fp) {
    if (!put && p.date > today) { tl += `<div class="today">오늘 ${today}</div>`; put = true; }
    tl += `<div class="tl ${p.date > today ? 'fut' : ''}"><span class="d">${esc(p.date)}</span><span><span class="tag">${esc(p.category)}</span></span><div><div class="ti">${esc(p.title)}</div><div class="de">${esc(p.detail)}${p.impact ? ` · <b>${esc(p.impact)}</b>` : ''}</div><div class="src">${esc(p.status)} · ${esc(p.source)}</div></div></div>`;
  }
  if (!put) tl += `<div class="today">오늘 ${today}</div>`;
  const row = p => `<tr><td class="l">${esc(p.date)}</td><td class="l"><span class="tag">${esc(p.category)}</span></td><td class="l" style="white-space:normal">${esc(p.title)}</td><td class="l sub" style="white-space:normal">${esc(p.impact || '')}</td></tr>`;
  v.innerHTML = `<h1>정책</h1><div class="sub">통신·주파수·AIDC·전력·해저케이블·보안·미국 규제·리서치 참고일정 · manual/policy.csv (${P.length}건) 수정 후 새로고침</div>
  <div class="kpis" style="margin-top:12px;grid-template-columns:repeat(4,minmax(0,1fr))">
    <div class="kpi"><div class="lab">향후 90일 일정</div><div class="val">${up.length}건</div><div class="chg">${esc(up.slice(0, 2).map(p => p.date.slice(5) + ' ' + p.title).join(' · ') || '—')}</div><div class="foot">${esc(in90)}까지</div></div>
    <div class="kpi"><div class="lab">최근 60일</div><div class="val">${recent.length}건</div><div class="chg">${esc(recent.slice(-2).map(p => p.title).join(' · ') || '—')}</div><div class="foot">완료·발표 기준</div></div>
    <div class="kpi"><div class="lab">분류별 건수</div><div class="chg" style="font-size:13px;line-height:1.6;margin-top:6px">${cats.slice(1).map(c => `${esc(c)} <b>${cnt(c)}</b>`).join(' · ')}</div><div class="foot">전체 ${P.length}건</div></div>
    <div class="kpi"><div class="lab">미확정·검토</div><div class="val">${P.filter(p => /미확정|검토|루머|초안|미확보/.test(p.status)).length}건</div><div class="chg">상태가 확정 전인 항목</div><div class="foot">인용 전 확인</div></div>
  </div>
  <div class="grid2" style="margin-top:14px">
    <section class="card"><h3>다가오는 일정 (90일)</h3>${up.length ? `<table><tbody>${up.map(row).join('')}</tbody></table>` : '<div class="empty">없음</div>'}</section>
    <section class="card"><h3>최근 60일</h3>${recent.length ? `<table><tbody>${recent.slice().reverse().map(row).join('')}</tbody></table>` : '<div class="empty">없음</div>'}</section>
  </div>
  <section class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h3>정책·규제 타임라인</h3><div class="seg" id="pc">${cats.map(c => `<button data-c="${esc(c)}" class="${S.policyCat === c ? 'on' : ''}">${esc(c)}${c === '전체' ? '' : ' ' + cnt(c)}</button>`).join('')}</div></div><div class="timeline">${tl}</div></section>`;
  v.querySelectorAll('#pc button').forEach(b => b.onclick = () => { S.policyCat = b.dataset.c; render(); });
}

// ───────── 데이터 ─────────
function renderData(v) {
  const st = S.data.status || {}, ind = S.data.industry || {}, P = S.data.prices, u = S.data.universe;
  const all = [...u.benchmarks.map(b => ({id: b.code, name: b.name, g: '벤치마크'})), ...u.groups.flatMap(g => g.members.map(m => ({id: m.id, name: m.name, g: g.name})))];
  const ss = Object.entries(ind.series || {}).sort();
  v.innerHTML = `<h1>데이터 현황</h1><div class="sub">마지막 실행 ${esc(st.mode || '')} · ${esc(st.started || '—')} → ${esc(st.finished || '—')}</div>
  <div class="grid2" style="margin-top:12px">
  <section class="card"><h3>수집 단계</h3><table><thead><tr><th class="l">단계</th><th class="l">결과</th><th class="l">시각</th><th>소요(초)</th><th class="l">내용</th></tr></thead><tbody>
  ${Object.entries(st.steps || {}).map(([k, s]) => `<tr><td class="l">${esc(k)}</td><td class="l ${s.ok ? 'ok' : s.partial ? 'part' : 'fail'}">${s.ok ? '✓ 성공' : s.partial ? '△ 일부 실패' : '✕ 실패'}</td><td class="l">${esc(s.at)}</td><td>${s.sec}</td><td class="l" style="white-space:normal">${esc(JSON.stringify(s.result ?? '').slice(0, 160))}</td></tr>`).join('')}</tbody></table>
  <div class="note">자동 갱신: 작업 스케줄러 평일 09:20 전체(관세청 1·11·21일 잠정·15일 확정, KTOA 월초, 과기정통부 월말, 대만 ~10일 반영) · 15:50 시세 · PC 켤 때 당일 미갱신이면 보충 · 기록 logs/schedule-history.log</div></section>
  <section class="card"><h3>업황 원천 최신 관측</h3><table><tbody>${Object.entries(ind.latest || {}).map(([k, d]) => `<tr><td class="l">${esc(k)}</td><td>${esc(d)}</td></tr>`).join('')}</tbody></table>
  <div class="note">Dataset: ${esc(ind.run?.dataset || '—')} · KTOA ${esc(ind.run?.ktoa || ind.run?.ktoa_err || '—')} · 과기정통부 ${esc(ind.run?.msit || ind.run?.msit_err || '—')}</div>
  <h3 style="margin-top:14px">최근 DART 공시 (14일)</h3><div style="max-height:260px;overflow:auto"><table><tbody>${(S.data.dart?.items || []).map(x => `<tr><td class="l">${esc(x.date)}</td><td class="l">${esc(x.name)}</td><td class="l"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.major ? ' <span class="tag">주요</span>' : ''}</td></tr>`).join('')}</tbody></table></div></section></div>
  <section class="card" style="margin-top:14px"><h3>시세 이력</h3><div style="max-height:420px;overflow:auto"><table><thead><tr><th class="l">그룹</th><th class="l">종목</th><th class="l">코드</th><th class="l">첫 관측</th><th class="l">최근 관측</th><th>관측 수</th><th class="l">출처</th></tr></thead><tbody>
  ${all.map(a => { const p = P[a.id]; return `<tr><td class="l">${esc(a.g)}</td><td class="l">${esc(a.name)}</td><td class="l">${esc(a.id)}</td><td class="l">${esc(p?.d[0] || '—')}</td><td class="l">${esc(p?.d.at(-1) || '—')}</td><td>${p ? nf(p.d.length) : '—'}</td><td class="l sub">${p ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.src)}</a>` : '미수집'}</td></tr>`; }).join('')}</tbody></table></div></section>
  <section class="card" style="margin-top:14px"><h3>업황 시계열 (${ss.length})</h3><div style="max-height:420px;overflow:auto"><table><thead><tr><th class="l">ID</th><th class="l">이름</th><th class="l">주기</th><th class="l">기간</th><th>최신값</th><th class="l">단위</th><th class="l">출처</th></tr></thead><tbody>
  ${ss.map(([id, s]) => `<tr><td class="l sub">${esc(id)}</td><td class="l">${esc(s.name)}</td><td class="l">${esc(s.freq)}</td><td class="l">${esc(s.points[0]?.[0])} ~ ${esc(s.points.at(-1)?.[0])}</td><td>${nf(s.points.at(-1)?.[1], 1)}</td><td class="l">${esc(s.unit)}</td><td class="l sub">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.source)}</a>` : esc(s.source)}</td></tr>`).join('')}</tbody></table></div></section>
  <div class="note">원칙: 관측일을 오늘로 덮어쓰지 않음 · 미수집 값은 0이나 추정으로 채우지 않음 · 추정치는 이름에 (추정) 표시 · KIS 키는 _shared/kis_api.py만 읽음</div>`;
}


// ───────── 통신사: 투자 지표 ─────────
const qOfDate = d => `${d.slice(0, 4)}Q${Math.ceil(+d.slice(5, 7) / 3)}`;
function ttm(rows, key, lastQ) {   // rows: [{q, key}] · lastQ 포함 4개 분기 모두 있어야 값
  const qs = []; let y = +lastQ.slice(0, 4), q = +lastQ.slice(5);
  for (let i = 0; i < 4; i++) { qs.push(`${y}Q${q}`); q--; if (!q) { q = 4; y--; } }
  let a = 0; for (const k of qs) { const r = rows.find(x => x.q === k); if (r?.[key] == null) return null; a += r[key]; }
  return a;
}
function invTable() {
  const fin = S.data.financials?.items || {}, irs = S.data.ir?.series || {}, snapI = S.data.snapshot?.items || {};
  const OPS = [['SKT', '017670'], ['KT', '030200'], ['LGU+', '032640']];
  const irRows = (o, k) => (irs[`ir.${k}.${o}`]?.points || []).map(([d, v]) => ({q: qOfDate(d), v}));
  // 4개 지표가 모두 있는 마지막 공통 분기
  const cand = [...new Set(OPS.flatMap(([o, c]) => (fin[c] || []).map(r => r.q)))].sort().reverse();
  const lastQ = cand.find(q => OPS.every(([o, c]) => ttm(fin[c] || [], 'op', q) != null && ttm(fin[c] || [], 'rev', q) != null && ttm(irRows(o, 'capex'), 'v', q) != null && ttm(irRows(o, 'fcf'), 'v', q) != null));
  const cs = o => pts('subs.handset_cust.' + o).length ? 'subs.handset_cust.' + o : 'subs.handset.' + o;   // 고객용 회선(기타회선 제외) 우선
  const hs = o => pts(cs(o)), hd = lastPt(cs('SKT'))?.[0], md = lastPt('mnp.net.SKT')?.[0];
  const rows = OPS.map(([o, c]) => {
    const sn = snapI[c] || {}, h = hs(o), hl = h.at(-1), h12 = hl ? valAt(cs(o), addMonths(hl[0], -12)) : null, h0v = md ? valAt(cs(o), addMonths(md, -3)) : null, h0 = h0v ?? (md ? hl?.[1] : null), h0fb = md && h0v == null;
    const pen = lastPt('subs.5g_pen.' + o), pen12 = pen && valAt('subs.5g_pen.' + o, addMonths(pen[0], -12));
    const mnp3 = md ? winSum(pts('mnp.net.' + o), md, 3) : null;
    const rev = lastQ && ttm(fin[c] || [], 'rev', lastQ), op = lastQ && ttm(fin[c] || [], 'op', lastQ);
    const cap = lastQ && ttm(irRows(o, 'capex'), 'v', lastQ), fcf = lastQ && ttm(irRows(o, 'fcf'), 'v', lastQ);
    const mcap = sn.mcap ? sn.mcap / 1e9 : null, specFin = lastQ && ttm(irRows(o, 'spec_fin'), 'v', lastQ);
    return {o, hl: hl?.[1], hchg: hl && h12 ? hl[1] - h12 : null, pen: pen?.[1], penchg: pen && pen12 != null ? pen[1] - pen12 : null,
      mnp3, h0fb, mnpr: mnp3 != null && h0 ? mnp3 / h0 * 1000 : null, rev, op, opm: rev && op != null ? op / rev * 100 : null,
      cap, capr: rev && cap != null ? cap / rev * 100 : null, fcf, fy: mcap && fcf != null ? fcf / mcap * 100 : null,
      per: sn.per, pbr: sn.pbr, dy: sn.div_yield, mcap, specFin};
  });
  const td = (v, f = x => x, cls = '') => `<td class="${cls}">${v == null || (typeof v === 'number' && !isFinite(v)) ? '—' : f(v)}</td>`;
  $('#t-inv').innerHTML = `<table><thead><tr><th class="l">사업자</th><th>휴대폰 ${pts('subs.handset_cust.SKT').length ? '고객 ' : '(기타 포함) '}회선(만)</th><th>12M 증감(만)</th><th>5G 보급률(휴대폰 전체)</th><th>12M %p</th><th>MNP 순증 3M</th><th>회선 대비 ‰</th>
    <th>매출 TTM</th><th>영업이익 TTM</th><th>OPM</th><th>Capex TTM</th><th>Capex/매출</th><th>FCF TTM*</th><th>FCF 수익률*</th><th>PER(FY25)</th><th>PBR(FY25말)</th>${rows.some(r => r.dy != null) ? '<th>배당수익률*</th>' : ''}</tr></thead><tbody>
    ${rows.map(r => `<tr><td class="l"><b>${r.o}</b></td>${td(r.hl, v => nf(v / 1e4, 0))}${td(r.hchg, v => (v > 0 ? '+' : '') + nf(v / 1e4, 1), sgn(r.hchg))}${td(r.pen, v => nf(v, 1) + '%')}${td(r.penchg, v => pp(v), sgn(r.penchg))}
      ${td(r.mnp3, v => (v > 0 ? '+' : '') + nf(v), sgn(r.mnp3))}${td(r.mnpr, v => (v > 0 ? '+' : '') + nf(v, 2), sgn(r.mnpr))}${td(r.rev, v => nf(v, 0))}${td(r.op, v => nf(v, 0))}${td(r.opm, v => nf(v, 1) + '%')}
      ${td(r.cap, v => nf(v, 0))}${td(r.capr, v => nf(v, 1) + '%')}${td(r.fcf, v => nf(v, 0), sgn(r.fcf))}${td(r.fy, v => nf(v, 1) + '%')}${td(r.per, v => nf(v, 1))}${td(r.pbr, v => nf(v, 2))}${rows.some(x => x.dy != null) ? td(r.dy, v => nf(v, 1) + '%') : ''}</tr>`).join('')}</tbody></table>
    <div class="note">회선·5G: 과기정통부 ${esc(ym(hd))} · MNP: KTOA 최근 3개월(${esc(ym(md && addMonths(md, -2)))}~${esc(ym(md))}) 순증 합 ÷ 기초(${esc(ym(md && addMonths(md, -3)))}) ${pts('subs.handset_cust.SKT').length ? '고객용' : '전체(고객용 미수집 → 대체)'} 휴대폰 회선${rows.some(r => r.h0fb) ? '(일부 기초값 없음 → 최근값 대체)' : ''}, 해지율 아님 · 회선은 고객용(통신사 내부용·로밍 등 기타회선 제외, '24.1 재분류) · 재무: ${esc(lastQ || '—')}까지 4개 분기(연결, 십억원) — 매출·영업이익 KIS, Capex·FCF는 DART 현금흐름표(FCF = 영업활동현금흐름 − 유형·무형 취득, 주파수 대가·리스·운전자본 영향 포함) · *FCF는 보고 분류 기준(영업CF − 투자활동 유형·무형 취득) — <b>주파수 대가 분류가 회사별로 달라 3사 직접 비교 불가</b>: KT·LGU+는 무형자산 취득(투자활동), SKT는 장기미지급금 상환(재무활동)으로 납부${(() => { const k = rows.find(x => x.o === 'SKT'); return k?.specFin && k.fcf != null ? ` → SKT 장기미지급금 상환 TTM ${nf(k.specFin, 0)}을 전액 주파수로 가정해 차감하면 FCF ${nf(k.fcf - k.specFin, 0)} · 수익률 ${k.mcap ? nf((k.fcf - k.specFin) / k.mcap * 100, 1) + '%' : '—'}(민감도, 주석 미확인)` : ''; })()} · FCF 수익률 = FCF TTM ÷ 시가총액(${esc(S.data.snapshot?.updated || '')}) · PER·PBR은 KIS 제공(FY2025 EPS·FY2025말 BPS 기준, TTM 아님) · 실측 ARPU는 공개 원천 없음${rows.some(r => r.dy != null) ? ' · *배당수익률은 내부 DPS 추정 기준(로컬 전용)' : ''}</div>`;
}

// ───────── 통신사: 주파수 핵심 ─────────
function specCore() {
  const R = (S.data.manual.spectrum || []).filter(r => +r.bandwidth_mhz > 0), ops = ['SKT', 'KT', 'LGU+'];
  const grp = b => /^(800|900)MHz/.test(b) ? '800/900MHz' : b;
  const bands = ['800/900MHz', '1.8GHz', '2.1GHz', '2.6GHz', '3.5GHz'];
  const mhz = (o, b) => R.filter(r => r.operator === o && (!b || grp(r.band) === b)).reduce((a, r) => a + +r.bandwidth_mhz, 0);
  const tot = ops.map(o => mhz(o)), all = tot.reduce((a, b) => a + b, 0);
  const cid = o => pts('subs.handset_cust.' + o).length ? 'subs.handset_cust.' + o : 'subs.handset.' + o;
  const hl = ops.map(o => lastPt(cid(o))?.[1]), hsum = hl.reduce((a, b) => a + (b || 0), 0), hd = lastPt(cid('SKT'))?.[0];
  const fin = S.data.financials?.items || {}, codes = ['017670', '030200', '032640'];
  const cand = [...new Set(codes.flatMap(c => (fin[c] || []).map(r => r.q)))].sort().reverse();
  const lq = cand.find(q => codes.every(c => ttm(fin[c] || [], 'op', q) != null)), opSum = lq ? codes.reduce((a, c) => a + ttm(fin[c], 'op', lq), 0) : null;
  // 2026 재할당: 3.1조(실내 5G 1만국 3.0조·2만국 2.9조) · 3년 블록 120MHz / 5년 블록 250MHz
  const amA = P => P * (120 / 370) / 3 + P * (250 / 370) / 5;          // MHz당 동일 단가
  const amB = P => P * 370 / (120 * 3 + 250 * 5);                       // MHz·연 동일 단가 → 연 상각 = P×370/1610
  const P = 2869.9, lo = amB(P), hi = amA(P);   // 확정 대가 2조8,699억(370MHz, 2026-10-28 보도)
  const ex = [['2026-06', '6월 만료분(800·900MHz 등 60~95MHz — 출처별 상이) 재할당 완료', '확정 대가 2.87조는 370MHz 전체 · 사업자별 납부는 3Q26 분기보고서(11/14) 무형자산 증감으로 확인'], ['2026-12', '1.8·2.1·2.6GHz 275MHz 만료 · 5G SA 의무 기한', '하반기 코어·SA Capex'],
    ['2027', '5G 3.5GHz 300MHz 재할당 절차 착수(예정)', '대가 산정 방식이 차기 비용 변수'], ['2028-11', '3.5GHz 3사 각 100MHz 만료', '2018 경매가 3사 합 2.996조(10년)'],
    ['2029', '3년 단기 블록 120MHz 만료(SKT·LGU+ 2.6GHz, KT 1.8GHz 20MHz 추론)', '2.6GHz TDD 전환·6G 후보 검토'], ['2031', '5년 블록 250MHz 만료(추정)', '']];
  $('#spec-core').innerHTML = `<div class="grid2" style="grid-template-columns:1.1fr 1fr">
  <section class="card"><h3>보유 대역 (MHz · FDD는 상·하향 합산 폭, 국내 공시 관행)</h3><table><thead><tr><th class="l">대역</th>${ops.map(o => `<th>${o}</th>`).join('')}</tr></thead><tbody>
    ${bands.map(b => `<tr><td class="l">${b}</td>${ops.map(o => `<td>${mhz(o, b) || '—'}</td>`).join('')}</tr>`).join('')}
    <tr class="grp"><td class="l">합계</td>${tot.map(t => `<td>${t}</td>`).join('')}</tr>
    <tr><td class="l">주파수 점유율</td>${tot.map(t => `<td>${nf(t / all * 100, 0)}%</td>`).join('')}</tr>
    <tr><td class="l">휴대폰 ${pts('subs.handset_cust.SKT').length ? '고객 ' : '(기타 포함) '}회선 점유율 (MNO 3사 내)</td>${hl.map(h => `<td>${h ? nf(h / hsum * 100, 0) + '%' : '—'}</td>`).join('')}</tr>
    <tr><td class="l">고객 회선 백만당 MHz</td>${tot.map((t, i) => `<td>${hl[i] ? nf(t / (hl[i] / 1e6), 1) : '—'}</td>`).join('')}</tr></tbody></table>
    <div class="note">28GHz 3사 할당취소 · 회선은 과기정통부 ${esc(ym(hd))}(알뜰폰 호스트 부하 제외 — 효율 순위로 해석 금지) · TDD(3.5GHz)와 FDD 대역폭은 처리용량이 직접 비교되지 않음 · 사업자별 트래픽 미공개라 MHz당 트래픽은 산출하지 않음</div></section>
  <section class="card"><h3>펀더멘털 영향</h3>
    <table class="wrap"><tbody>
    <tr><td class="l" style="width:34%"><b>2026 재할당 대가</b></td><td class="l">3사 합 <b>2조8,699억원</b>(370MHz, 확정 · 파이낸셜뉴스 2026-10-28, 한준호 의원 자료) — 세부방안 범위 2.9~3.1조 하단 이하 · 6월 만료분 재할당 완료, 12월분 최종 승인 대기 · 사업자별 배분·납부 방식 미공개</td></tr>
    <tr><td class="l"><b>연 상각(EBIT·EPS)</b></td><td class="l">산업 합계 <b>연 ${nf(lo / 1000, 2)}~${nf(hi / 1000, 2)}조원</b>(예시: 확정 대가 × 3년·5년 블록 원가배분 가정 2종, 개시 후 1개 연도 전체 기준 · 개시 시점·만료에 따라 연도별 상이) = 3사 영업이익 TTM(${esc(lq || '—')}, ${nfx(opSum, 1, 1000)}조)의 ${opSum ? nf(lo / opSum * 100, 0) + '~' + nf(hi / opSum * 100, 0) + '%' : '—'} · EBITDA에는 영향 없음 · 기존 상각 종료분과의 <b>증분은 헤드라인에서 제외</b> — 시나리오: 2021 재할당(약 3.17조·5년)을 MHz 비례로 290MHz분 연 약 0.59조 + 2016 경매 10년 블록 연 약 0.17조 = 기존 연 약 0.77조라 가정하면 증분은 소폭 감소(연 −0.1조 내외) · 과거 대가·MHz 배분 가정에 민감(장부가 아님)</td></tr>
    <tr><td class="l"><b>현금(FCF·배당여력)</b></td><td class="l">납부 일정(일시·분할) [미확보] · 회계 분류가 회사별로 다름: KT·LGU+는 무형자산 취득(투자활동 → FCF에 반영), SKT는 장기미지급금 상환(재무활동 → 보고 FCF 밖)</td></tr>
    <tr><td class="l"><b>Capex</b></td><td class="l">2026말 5G SA 전환 의무 · 실내 5G 무선국 1만/2만국 → 대가 1,000~2,000억 할인 vs 구축비 · 3G 종료(SKT 2027말 목표)로 2.1GHz 10MHz 재활용</td></tr>
    <tr><td class="l"><b>다음 비용 절벽</b></td><td class="l">2028-11 3.5GHz 만료 · 2018 경매가 SKT 1.2185조·KT 0.968조·LGU+ 0.8095조(+2022 20MHz 0.1521조) — 재할당 대가 산정 방식이 2029년 이후 상각·현금의 최대 변수 · 3.7~4.0GHz 추가 공급은 보류</td></tr></tbody></table>
    <details class="more" style="margin-top:8px"><summary>참고: 사업자별 배분 예시 (MHz 비례 — 실제 배분 아님)</summary><table><thead><tr><th class="l">사업자</th><th>재할당 MHz</th><th>3년 블록</th><th>대가 예시(조)</th><th>연 상각 예시(조)</th></tr></thead><tbody>
      ${[['SKT', 155, 60], ['KT', 115, 20], ['LGU+', 100, 40]].map(([o, m, s3]) => { const c = P / 1000 * m / 370; return `<tr><td class="l">${o}</td><td>${m}</td><td>${s3}</td><td>${nf(c, 2)}</td><td>${nf(c * s3 / m / 3 + c * (m - s3) / m / 5, 2)}</td></tr>`; }).join('')}</tbody></table>
      <div class="note">대역별 경제성·조건 차이를 무시한 단순 민감도 — 모델 반영은 사업자별 공시 이후</div></details></section></div>
  <section class="card" style="margin-top:12px"><h3>만료·재할당 일정</h3><div class="timeline">${ex.map(([d, t, n]) => `<div class="tl ${d > todayKST().slice(0, 7) ? 'fut' : ''}"><span class="d">${d}</span><span></span><div><div class="ti">${esc(t)}</div>${n ? `<div class="de">${esc(n)}</div>` : ''}</div></div>`).join('')}</div>
  <div class="note">(O) 3.5GHz는 3사 동일(100MHz) → 5G 품질 격차는 주파수보다 가입자 부하·기지국 밀도 문제. SKT는 회선당 MHz가 가장 적어 3G 대역 재활용·밀도 투자 유인이 큼. 2026 재할당 상각 예시(연 ${nf(lo / 1000, 2)}~${nf(hi / 1000, 2)}조)는 3사 영업이익 TTM의 ${opSum ? nf(lo / opSum * 100, 0) + '~' + nf(hi / opSum * 100, 0) + '%' : '—'} 규모 — 기존 2021 재할당분 상각 종료분과의 차이(증분)는 사업자별 잔액이 없어 판단 보류. 3년 블록(120MHz)은 연 상각 부담을 높이는 방향. 중기 FCF·배당 여력의 핵심 변수는 2028 5G 재할당. 출처: 과기정통부 브리핑(2025-12-10)·ETRI·manual/spectrum.csv</div></section>`;
}

// ───────── 통신장비: 미국 주파수 · 일본 Capex ─────────
function usSpectrum() {
  const B = S.data.manual.us_bands || [], E = (S.data.manual.us_spectrum || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  $('#t-usb').innerHTML = B.length ? `<table class="wrap"><thead><tr><th class="l">대역</th><th>MHz</th><th class="l">보유·상태</th><th class="l">이벤트·목표</th><th class="l">장비 관련성</th></tr></thead><tbody>${B.map(b => `<tr><td class="l"><b>${esc(b.band)}</b><div class="sub">${esc(b.range_mhz)}</div></td><td>${esc(b.mhz)}</td><td class="l sub">${esc(b.holder_or_status)}</td><td class="l sub">${esc(b.auction_or_event)}${b.target_date ? ' · ' + esc(b.target_date) : ''}</td><td class="l sub">${esc(b.equipment_relevance)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">manual/us_bands.csv 없음</div>';
  const today = todayKST(), lo = addMonths(today.slice(0, 8) + '01', -6), hi = addMonths(today.slice(0, 8) + '01', 18);
  const ev = E.filter(e => e.date >= lo && e.date <= hi);
  let tl = '', put = false;
  for (const e of ev) { if (!put && e.date > today) { tl += `<div class="today">오늘 ${today}</div>`; put = true; }
    tl += `<div class="tl ${e.date > today ? 'fut' : ''}"><span class="d">${esc(e.date)}</span><span><span class="tag">${esc(e.category)}</span></span><div><div class="ti">${esc(e.title)}</div><div class="de">${esc(e.detail)}${e.impact ? ` · <b>${esc(e.impact)}</b>` : ''}</div><div class="src">${esc(e.status)} · ${esc(e.source)}</div></div></div>`; }
  $('#t-ust').innerHTML = `<div class="timeline">${tl || '<div class="empty">일정 없음</div>'}</div>`;
}
// ───────── 통신장비: 북미 주파수 분할 · RAN 벤더 · BOM · RU 세대 ─────────
const srcLink = s => { const u = (s || '').match(/https?:\/\/[^\s;]+|6g-techzone-2026\.pdf#page=\d+/); return u ? ` <a href="${esc(u[0])}" target="_blank" rel="noopener" title="출처">↗</a>` : ''; };
const estTag = c => c === '추정' ? '<span class="sub">(추정)</span>' : c === '미확보' ? '<span class="sub">[미확보]</span>' : '';
const periodKey = p => { const y = (p || '').match(/20\d\d/g)?.at(-1) || '20' + ((p || '').match(/(\d\d)E?$/)?.[1] || '00'); return +y + (/^(1H|1Q|2Q)/.test(p) ? .25 : /^(2H|3Q|4Q)/.test(p) ? .75 : .5); };
function usHoldings() {
  const H = S.data.manual.us_holdings || [], ops = ['Verizon', 'AT&T', 'T-Mobile'];
  if (!H.length) { $('#t-ush').innerHTML = '<div class="empty">manual/us_holdings.csv 없음</div>'; return; }
  const sum = (c, t) => H.find(r => r.carrier === c && r.tier === t && r.band === '합계');
  const tot = (c, t) => +sum(c, t)?.avg_mhz || 0;
  const tiers = [['low', '저대역 (1GHz 미만)'], ['mid_fdd', '중대역 FDD (PCS·AWS·WCS)'], ['mid_tdd', '중대역 TDD (2.5·3.45GHz·C밴드)']];
  barChart($('#c-ush'), {x: ops, stacked: true, yfmt: v => nf(v, 0), height: 230, series: tiers.map(([t, n], i) => ({name: n, color: col([1, 3, 0][i]), values: ops.map(c => tot(c, t))}))});
  $('#c-ush').insertAdjacentHTML('afterend', `<table style="margin-top:8px"><thead><tr><th class="l">합계 (평균 MHz)</th>${ops.map(o => `<th>${esc(o)}</th>`).join('')}</tr></thead><tbody>${[...tiers, ['sub6_total', 'sub-6GHz 합계'], ['mmwave', 'mmWave (24GHz 이상)']].map(([t, n]) => `<tr${t === 'sub6_total' ? ' class="grp"' : ''}><td class="l">${n}</td>${ops.map(c => { const r = sum(c, t); return `<td title="${esc(r?.note || '')}">${r ? nf(+r.avg_mhz, 0) : '—'} ${estTag(r?.confidence)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`);
  const KEY = [[/^600MHz/, '600MHz', 'n71'], [/^700MHz(?!.*Band 14)/, '700MHz', 'n12·n13'], [/Band 14/, '700MHz Band 14 (FirstNet, 합계 제외)', 'n14'], [/^850MHz/, '850MHz', 'n5'], [/^800MHz/, '800MHz SMR', 'n26'], [/^PCS/, 'PCS 1.9GHz', 'n2·n25'], [/^AWS/, 'AWS 1.7/2.1GHz', 'n66'], [/^WCS/, 'WCS 2.3GHz', 'n30'],
    [/^2\.5GHz/, '2.5GHz', 'n41'], [/^3\.45GHz/, '3.45GHz', 'n77'], [/^C-band/, 'C밴드 3.7–3.98GHz', 'n77'], [/^CBRS/, 'CBRS PAL', 'n48']];
  const rows = H.filter(r => ops.includes(r.carrier) && r.band !== '합계' && r.tier !== 'mmwave');
  const pick = (c, re) => { const m = rows.filter(r => r.carrier === c && re.test(r.band)), known = m.filter(r => r.avg_mhz !== ''); return {m, known, v: known.reduce((s, r) => s + +r.avg_mhz, 0)}; };
  const cell = (c, re) => { const {m, known, v} = pick(c, re); if (!m.length) return '<td>—</td>';
    const cf = !known.length ? '미확보' : m.some(r => r.confidence === '추정') ? '추정' : '', main = m.some(r => /주력/.test(r.role));
    return `<td title="${esc(m.map(r => [r.role, r.status, r.note].filter(Boolean).join(' · ')).join(' / '))}">${known.length ? (main ? `<b>${nf(v, 1)}</b>` : nf(v, 1)) : ''} ${estTag(cf)}</td>`; };
  const use = re => { const best = ops.map(c => pick(c, re)).filter(p => p.m.length).sort((a, b) => b.v - a.v)[0]; return best ? best.m[0].role : ''; };
  $('#t-ush').innerHTML = `<table><thead><tr><th class="l">대역</th><th class="l">3GPP</th>${ops.map(o => `<th>${esc(o)}</th>`).join('')}<th class="l">용도 (최대 보유사 기준)</th></tr></thead><tbody>${KEY.map(([re, lab, n]) => `<tr><td class="l">${lab}</td><td class="l sub">${n}</td>${ops.map(c => cell(c, re)).join('')}<td class="l sub">${esc(use(re))}</td></tr>`).join('')}</tbody></table>`;
  const f = (c, t) => nf(tot(c, t), 0);
  $('#n-ush').innerHTML = `<b>T-Mobile</b>은 2.5GHz(n41)가 중심인 중대역 TDD ${f('T-Mobile', 'mid_tdd')}MHz로 가장 깊다. <b>Verizon</b>은 C밴드 단일 대역(${f('Verizon', 'mid_tdd')}MHz)과 mmWave(${f('Verizon', 'mmwave')}MHz)에 의존하고 저대역이 ${f('Verizon', 'low')}MHz로 가장 얇다. <b>AT&amp;T</b>는 EchoStar 인수분(3.45GHz·600MHz)을 더해 중대역 TDD ${f('AT&T', 'mid_tdd')}MHz, 저대역 ${f('AT&T', 'low')}MHz다. · 기준: FCC 2024 인구가중 표(2024-06) + 회사 10-K + 2025~26 거래 반영분은 (추정) · CBRS는 면허 수만 공개돼 평균 MHz 미확보`;
}
function ranShare() {
  const R = S.data.manual.ran_share || [];
  if (!R.length) { $('#t-rcar').innerHTML = '<div class="empty">manual/ran_share.csv 없음</div>'; return; }
  const vs = ['Huawei', 'Ericsson', 'Nokia', 'ZTE', 'Samsung'];
  const g = (scope, period, v) => { const r = R.find(x => x.section === 'global' && x.scope === scope && x.period === period && x.vendor === v); return r && r.share_pct !== '' ? +r.share_pct : null; };
  barChart($('#c-rsh'), {x: vs, yfmt: v => nf(v, 0) + '%', height: 230, series: [['글로벌', '2023', '글로벌 2023'], ['글로벌', '2024', '글로벌 2024'], ['글로벌(중국 제외)', '2024', '중국 제외 2024']].map(([s, p, n], i) => ({name: n, color: col([3, 0, 1][i]), values: vs.map(v => g(s, p, v))}))});
  const top5 = R.find(x => x.section === 'global' && x.scope === '글로벌' && x.period === '1H26' && /상위 5사/.test(x.vendor));
  const mkt = p => R.find(x => x.section === 'market' && x.scope === '글로벌 RAN 시장' && x.period === p && /시장 규모/.test(x.metric))?.share_pct;
  $('#n-rsh').innerHTML = `2025·1H26은 순위만 공개: Huawei–Ericsson–Nokia–ZTE–Samsung 순서 유지${top5 ? `, 상위 5사 ${esc(top5.share_low)}~${esc(top5.share_high)}%` : ''} · 중국 제외 시 2025년부터 Huawei가 Nokia를 넘어 2위(Omdia) · 시장 규모(Omdia, 십억달러): 2022 ${esc(mkt('2022') || '—')} → 2023 ${esc(mkt('2023') || '—')} → 2024 ${esc(mkt('2024') || '—')} → 2025 ${esc(mkt('2025') || '—')}`;
  const cars = ['Verizon', 'AT&T', 'T-Mobile', 'EchoStar/Boost', 'Rogers', 'Bell', 'Telus'];
  $('#t-rcar').innerHTML = `<table class="wrap"><thead><tr><th class="l">통신사</th><th class="l">벤더 구성</th><th class="l">최근 상황</th></tr></thead><tbody>${cars.map(c => {
    const rs = R.filter(x => x.section === 'carrier' && x.scope === c); if (!rs.length) return '';
    const wp = rs.filter(x => x.share_pct !== '' && /사이트 비중/.test(x.metric)), per = wp.map(x => x.period).sort((a, b) => periodKey(a) - periodKey(b)).at(-1);
    const mix = per ? wp.filter(x => x.period === per).map(x => `<b>${esc(x.vendor)}</b> ${nf(+x.share_pct, 0)}%`).join(' · ') + ` <span class="sub">(${esc(per)})</span>` : [...new Set(rs.map(x => x.vendor))].map(v => esc(v)).join(' · ');
    const lead = rs.filter(x => x.note && x.confidence !== '미확보').sort((a, b) => periodKey(b.period) - periodKey(a.period))[0];
    return `<tr><td class="l"><b>${esc(c)}</b></td><td class="l">${mix}</td><td class="l sub">${esc(lead?.note || '')}${srcLink(lead?.source)}</td></tr>`; }).join('')}</tbody></table>`;
  const val = x => x.share_pct !== '' ? esc(x.share_pct) : x.share_low !== '' || x.share_high !== '' ? `${esc(x.share_low)}~${esc(x.share_high)}` : x.rank ? `${esc(x.rank)}위` : '—';
  const con = R.filter(x => x.section === 'contract').sort((a, b) => periodKey(b.period) - periodKey(a.period));
  $('#t-rcon').innerHTML = `<table class="wrap"><thead><tr><th class="l">시기</th><th class="l">통신사</th><th class="l">벤더</th><th>금액($B)</th><th class="l">내용</th></tr></thead><tbody>${con.map(x => `<tr><td class="l">${esc(x.period)}</td><td class="l">${esc(x.scope)}</td><td class="l"><b>${esc(x.vendor)}</b></td><td>${val(x)}</td><td class="l sub">${esc(x.note)} ${estTag(x.confidence)}${srcLink(x.source)}</td></tr>`).join('')}</tbody></table>`;
  const mk = R.filter(x => x.section === 'region' || x.section === 'market');
  $('#t-rmk').innerHTML = `<table class="wrap"><thead><tr><th class="l">범위</th><th class="l">기간</th><th class="l">대상</th><th>값</th><th class="l">지표·비고</th></tr></thead><tbody>${mk.map(x => `<tr><td class="l">${esc(x.scope)}</td><td class="l">${esc(x.period)}</td><td class="l">${esc(x.vendor)}</td><td>${val(x)}</td><td class="l sub">${esc(x.metric)} · ${esc(x.note)} ${estTag(x.confidence)}${srcLink(x.source)}</td></tr>`).join('')}</tbody></table>`;
}
function ranBom() {
  const B = S.data.manual.ran_bom || [], sel = $('#bomsel');
  if (!B.length) { $('#t-bom').innerHTML = '<div class="empty">manual/ran_bom.csv 없음</div>'; return; }
  const units = [...new Set(B.map(r => r.unit))];
  if (!units.includes(S.bomUnit)) S.bomUnit = units.find(u => /RU-5G/.test(u)) || units[0];
  sel.innerHTML = units.map(u => `<option value="${esc(u)}"${u === S.bomUnit ? ' selected' : ''}>${esc(u)}</option>`).join('');
  sel.onchange = () => { S.bomUnit = sel.value; ranBom(); };
  const all = B.filter(r => r.unit === S.bomUnit), asp = all.find(r => /^단가/.test(r.component));
  const mid = r => r.share_low !== '' && r.share_high !== '' ? (+r.share_low + +r.share_high) / 2 : null;
  const rs = all.filter(r => r !== asp).map((r, i) => ({r, i, m: mid(r)})).sort((a, b) => /^잔여/.test(a.r.component) - /^잔여/.test(b.r.component) || (b.m ?? -1) - (a.m ?? -1) || a.i - b.i).map(x => x.r);
  const has = rs.some(r => mid(r) != null);
  $('#t-bom').innerHTML = `<table class="wrap"><thead><tr><th class="l">부품</th>${has ? '<th>원가 비중</th><th class="l"></th>' : ''}<th class="l">역할</th><th class="l">해외 공급사</th><th class="l">국내 공급사</th><th class="l">세대 변화</th></tr></thead><tbody>${rs.map(r => { const m = mid(r), rest = /^잔여/.test(r.component);
    return `<tr><td class="l"><b>${esc(r.component)}</b>${srcLink(r.source)}</td>${has ? `<td title="${esc(r.share_basis)}">${m != null ? `${esc(r.share_low)}~${esc(r.share_high)}%` : '<span class="sub">미확보</span>'}</td><td class="l">${m != null ? `<span class="cap" style="width:${Math.round(m * 3)}px;background:${rest ? css('--muted') : col(0)}"></span>` : ''}</td>` : ''}<td class="l sub">${esc(r.function)}</td><td class="l sub">${esc(r.global_suppliers)}</td><td class="l">${esc(r.korea_suppliers)}</td><td class="l sub">${esc(r.trend)}</td></tr>`; }).join('')}</tbody></table>`;
  $('#n-bom').innerHTML = `${asp ? `<b>단가 참고</b> ${esc(asp.function)} · ` : ''}${has ? '원가 비중은 2019~20년 중국 증권사 부품 단가를 추정 AAU 원가(2~3만 위안)로 나눈 값이라 모두 (추정) · 막대는 범위 중간값 · ' : '이 장비는 공개 자료로 원가 비중을 나눌 수 없어 구성과 공급사만 표시 · '}국내 공급사는 공급 근거가 확인된 경우만 기재 · manual/ran_bom.csv`;
}
function ruGen() {
  const G = S.data.manual.ru_generations || [];
  const img = $('#ru-img'); if (img) img.onerror = () => { img.replaceWith(Object.assign(document.createElement('div'), {className: 'empty', textContent: '렌더 이미지(dist/ru-generations.png) 없음'})); };
  if (!G.length) { $('#t-rug').innerHTML = '<div class="empty">manual/ru_generations.csv 없음</div>'; return; }
  const gens = [...new Set(G.map(r => r.generation))];
  const items = ['구조(architecture)', '주파수 대역', '순시 대역폭(IBW) MHz', '송수신 경로 수(TRX)', '안테나 소자 수', '총 출력(W)', '무게(kg)', '소비전력(W)', 'PA 기술', '필터 기술', '프런트홀', '빔포밍 방식', '디지털 칩', '섹터당 구성'];
  const cell = (g, it) => { const rs = G.filter(r => r.generation === g && r.item === it && r.value !== '').slice(0, 2);
    return rs.length ? rs.map(r => `<div title="${esc(r.note)}" style="margin-bottom:3px">${esc(r.value)}${r.unit && /^[\d.,\s–~-]+$/.test(r.value) ? ' ' + esc(r.unit) : ''} ${estTag(r.confidence)}<div class="sub">${esc(r.example_product)}${srcLink(r.source)}</div></div>`).join('') : '<span class="sub">[미확보]</span>'; };
  $('#t-rug').innerHTML = `<table class="wrap"><thead><tr><th class="l">항목</th>${gens.map(g => `<th class="l">${esc(g)}</th>`).join('')}</tr></thead><tbody>${items.map(it => `<tr><td class="l"><b>${esc(it.replace(/\(architecture\)|\((W|kg)\)| MHz$/g, ''))}</b></td>${gens.map(g => `<td class="l">${cell(g, it)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const iss = G.filter(r => /^6G 쟁점/.test(r.item));
  $('#t-rug6').innerHTML = `<table class="wrap"><thead><tr><th class="l">쟁점</th><th class="l">내용</th><th class="l">의미</th></tr></thead><tbody>${iss.map(r => `<tr><td class="l"><b>${esc(r.item.replace(/^6G 쟁점:\s*/, ''))}</b></td><td class="l">${r.value !== '' ? esc(r.value) + (r.unit && /^[\d.,\s–~-]+$/.test(r.value) ? ' ' + esc(r.unit) : '') : '<span class="sub">[미확보]</span>'} ${estTag(r.confidence)}${r.example_product ? `<div class="sub">${esc(r.example_product)}</div>` : ''}</td><td class="l sub">${esc(r.note)}${srcLink(r.source)}</td></tr>`).join('')}</tbody></table>`;
}
function ru6g() {
  const O = (S.data.manual.ru_6g_outlook || []).slice().sort((a, b) => (a.confidence === '미확보') - (b.confidence === '미확보') || (b.date || '').localeCompare(a.date || '')), P = S.data.manual.ru_6g_parts || [];
  const sel = $('#o6sel'), tsel = $('#o6top');
  if (!O.length) $('#t-o6').innerHTML = '<div class="empty">manual/ru_6g_outlook.csv 없음</div>';
  else {
    const orgs = ['전체', ...['Dell\'Oro', 'Nokia', 'Ericsson'].filter(o => O.some(r => r.org === o)), ...[...new Set(O.map(r => r.org))].filter(o => !['Dell\'Oro', 'Nokia', 'Ericsson'].includes(o))];
    const tops = ['전체', ...new Set(O.map(r => r.topic))];
    if (!orgs.includes(S.o6org)) S.o6org = '전체'; if (!tops.includes(S.o6top)) S.o6top = '전체';
    const opt = (xs, cur) => xs.map(x => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('');
    sel.innerHTML = opt(orgs, S.o6org); tsel.innerHTML = opt(tops, S.o6top);
    sel.onchange = () => { S.o6org = sel.value; ru6g(); }; tsel.onchange = () => { S.o6top = tsel.value; ru6g(); };
    $('#k-o6').innerHTML = [["Dell'Oro", '시장조사 · 6G RAN 전망과 RAN 시장 근황'], ['Nokia', '벤더 · Upper 6GHz·7GHz 무선기와 AI-RAN'], ['Ericsson', '벤더 · 7GHz 실증과 자체 칩 무선기']].map(([o, sub]) => card(o, sub, `<ul style="margin:6px 0 0;padding-left:16px;line-height:1.55">${O.filter(r => r.key === '1' && (r.org === o || (o === 'Ericsson' && r.org === 'Verizon'))).map(r => `<li>${esc(r.claim)} ${estTag(r.confidence)}<span class="sub"> · ${esc(r.date)}</span>${srcLink(r.source)}</li>`).join('')}</ul>`)).join('');
    const rs = O.filter(r => (S.o6org === '전체' || r.org === S.o6org) && (S.o6top === '전체' || r.topic === S.o6top));
    $('#t-o6').innerHTML = `<table class="wrap"><thead><tr><th class="l">날짜</th><th class="l">기관</th><th class="l">주제</th><th class="l">내용</th><th>수치</th></tr></thead><tbody>${rs.map(r => `<tr><td class="l" style="white-space:nowrap">${esc(r.date)}</td><td class="l"><b>${esc(r.org)}</b></td><td class="l"><span class="tag">${esc(r.topic)}</span></td><td class="l">${esc(r.claim)} ${estTag(r.confidence)}${srcLink(r.source)}${r.note ? `<div class="sub">${esc(r.note)}</div>` : ''}</td><td style="white-space:nowrap">${r.value !== '' ? `<b>${esc(r.value)}</b> <span class="sub">${esc(r.unit)}</span>` : ''}</td></tr>`).join('')}</tbody></table>`;
    $('#n-o6').textContent = `${rs.length}건 표시 (전체 ${O.length}건) · 최신순([미확보]는 맨 아래) · (추정) = 2차 보도 1곳 또는 검색 요약만 확인 · manual/ru_6g_outlook.csv`;
  }
  if (!P.length) { $('#t-p6').innerHTML = '<div class="empty">manual/ru_6g_parts.csv 없음</div>'; return; }
  const dcol = {'증가': css('--up'), '감소': css('--down'), '기술 전환': col(0)};
  const tag = d => `<span class="tag" style="${dcol[d] ? `color:#fff;background:${dcol[d]}` : ''}">${esc(d || '—')}</span>`;
  const names = rs => [...new Set(rs.flatMap(r => r.korea_suppliers.match(/[가-힣A-Za-z]+\(\d{6}\)/g) || []))].join(' · ');
  const groups = [...new Set(P.map(r => r.part))].map(p => P.filter(r => r.part === p));
  $('#t-p6').innerHTML = `<table class="wrap"><thead><tr><th class="l">부품</th><th class="l">무선기당 탑재량</th><th class="l">한 줄 요약</th><th class="l">국내 관련사 (현행 기지국용 공급)</th><th class="l">국내 6G 시제품 (6G TECH ZONE)</th></tr></thead><tbody>${groups.map(g => `<tr><td class="l"><b>${esc(g[0].part)}</b></td><td class="l">${tag(g[0].direction)}</td><td class="l">${esc(g[0].headline)}</td><td class="l sub">${esc(names(g)) || '—'}</td><td class="l sub">${kr6gFor(g[0].part)}</td></tr>`).join('')}</tbody></table>
  <div class="note">(계산)은 서로 다른 출처의 수치를 조합한 값이라 방향만 유효 · 6G 무선기의 무게·소비전력·방열 구조를 공개한 벤더는 아직 없음 · 국내 관련사는 6G 수주를 뜻하지 않음</div>
  ${groups.map((g, i) => `<details class="more"${i < 2 ? ' open' : ''}><summary>${esc(g[0].part)} — 근거 ${g.length}건</summary><div style="overflow:auto;margin-top:8px"><table class="wrap"><thead><tr><th class="l">근거 유형</th><th class="l">6G 예상</th><th class="l">지금 (5G)</th><th class="l">이유 · 수치</th><th class="l">공급사에 주는 의미</th></tr></thead><tbody>${g.map(r => `<tr><td class="l">${tag(r.direction)}<div class="sub" style="margin-top:4px">${esc(r.basis)}</div></td><td class="l">${esc(r.expected_6g)} ${estTag(r.confidence)}<div class="sub">근거: ${esc(r.evidence_org)}${srcLink(r.source)}</div></td><td class="l sub">${esc(r.now_5g)}</td><td class="l sub">${esc(r.driver)}${r.quantified ? `<div style="color:var(--ink)"><b>${esc(r.quantified)}</b></div>` : ''}</td><td class="l sub">${esc(r.supplier_implication)}${r.korea_suppliers ? `<div style="margin-top:4px">${esc(r.korea_suppliers)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div></details>`).join('')}`;
}
// ───────── 통신장비: 5G→6G RF TR·방열판 (RU 1대당 TR 수량·방열 소재) ─────────
function rf6g() {
  const R = S.data.manual.ru_6g_rftr || [], el = $('#rf6g');
  if (!R.length) { el.innerHTML = '<div class="empty">manual/ru_6g_rftr.csv 없음</div>'; return; }
  const B = b => R.filter(r => r.block === b);
  const lbl = c => c === 'F' ? '<span class="tag">F</span>' : c === 'O' ? '<span class="tag">O</span>' : c === '계산' ? '<span class="sub">(계산)</span>' : estTag(c);
  const rfm = B('rfm'), emimo = rfm.filter(r => /E-MIMO/.test(r.item)).reduce((s, r) => s + (+r.c2.replace(/,/g, '') || 0), 0);
  const K = [
    ['RF TR 수량 (RU 1대)', '4~16배', '5G 128개 → 6G 512~2,048개 (추정) · 2-way Doherty 가정'],
    ['안테나 소자·TRX', '1,000+ · 256+', 'RFP 세부1 목표(5G 192~256소자·64TRX) (F)'],
    ['방열 소재 열전도율 목표', '≥280 → ≥320', 'W/m·K · 열팽창 ≤8ppm/K · 1단계 → 2단계 (F)'],
    ['RF머트리얼즈 E-MIMO 과제', nf(emimo / 100, 1) + '억원', `정부출연금 2건(참여) · 2024.4~2028.12 (F)`]];
  el.innerHTML = `<div class="kpis">${K.map(k => `<div class="kpi"><div class="lab">${esc(k[0])}</div><div class="val">${esc(k[1])}</div><div class="foot">${esc(k[2])}</div></div>`).join('')}</div>
  <div class="grid2" style="margin-top:10px">
    ${card('① RU 1대당 부품 수량 — 5G vs 6G', 'TRX(디지털 송수신 경로)와 TR(PA 안의 트랜지스터)은 다른 개념 · 6G 시제품 BOM 미공개라 PA·TR은 시나리오', `<div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">항목</th><th class="l">5G</th><th class="l">6G</th><th>변화</th><th class="l">근거</th></tr></thead><tbody>${B('tr').map(r => `<tr><td class="l"><b>${esc(r.item)}</b></td><td class="l">${esc(r.c1)}</td><td class="l">${esc(r.c2)}</td><td>${esc(r.c3)}</td><td class="l sub">${esc(r.note)} ${lbl(r.confidence)}${srcLink(r.source)}</td></tr>`).join('')}</tbody></table></div>`)}
    ${card('② PA·최종단 TR 시나리오 (추정)', '2-way Doherty = Carrier + Peaking 경로당 최종단 TR 1개 · 막대는 개수, 괄호는 5G 대비 배수', '<div id="c-rf6g"></div><div class="note">' + B('scen').map(r => `${esc(r.item)}: PA ${nf(+r.c1)} · TR ${nf(+r.c2)} (${r.c3}배)`).join(' · ') + ' · RFP는 "1,000개 이상의 RF 증폭기 배열"을 전제(p13)하므로 16배 시나리오도 배제하기 어려움 (O) · 실제 칩 구매 수량은 MMIC 집적도·하이브리드 빔포밍에 따라 달라짐</div>')}
  </div>
  <div class="grid2" style="margin-top:10px">
    ${card('③ 방열판 — 두 가지를 구분', '패키지 방열판(반도체 바로 아래 금속 기판)과 기지국 외부 알루미늄 핀 함체는 다른 시장', `<div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">구분</th><th class="l">5G</th><th class="l">6G 방향</th><th class="l">근거</th></tr></thead><tbody>${B('heat').map(r => `<tr><td class="l"><b>${esc(r.item)}</b></td><td class="l">${esc(r.c1)}</td><td class="l">${esc(r.c2)}</td><td class="l sub">${esc(r.note)} ${lbl(r.confidence)}${srcLink(r.source)}</td></tr>`).join('')}</tbody></table></div><div class="note">외부 함체 열밀도(5G 약 23W/L → 6G 약 46W/L, 계산)는 위 'RU 내부 부품별 예상 변화' 표의 방열판·하우징 항목 참고</div>`)}
    ${card('④ 정부 RFP 정량 목표 — 2024-040 GaN on Si (세부3)', '과기정통부 2024년도 신규지원 RFP 원문(p14~16) · 연구개발 목표치이며 양산 사양 아님', `<div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">지표</th><th class="l">단위</th><th>1단계 (24~26)</th><th>2단계 (27~28)</th><th class="l">세계 최고 (보유기관)</th></tr></thead><tbody>${B('rfp').map(r => `<tr><td class="l"><b>${esc(r.item)}</b>${srcLink(r.source)}</td><td class="l">${esc(r.c1)}</td><td>${esc(r.c2)}</td><td>${esc(r.c3)}</td><td class="l sub">${esc(r.c4)}</td></tr>`).join('')}</tbody></table></div><ul style="margin:8px 0 0;padding-left:16px;line-height:1.6">${B('rfp_info').map(r => `<li><b>${esc(r.item)}</b> ${esc([r.c1, r.c2].filter(Boolean).join(' · '))} <span class="sub">— ${esc(r.note)}</span>${srcLink(r.source)}</li>`).join('')}</ul><div class="note">국내 수준 '-'는 RFP 표기(연구개발 전 국내 미보유) · 열전도율·열팽창 세계 최고는 일본 ALMT(320W/m·K·8ppm/K), 패키지 전극은 Kyocera</div>`)}
  </div>
  <div class="grid2" style="margin-top:10px">
    ${card('⑤ PA 발열 예시 — 같은 RF 출력 320W', '효율은 가정값(5G 40%, 6G 50% = RFP PAE 2단계 목표) · 개별 PA 발열은 줄지만 열원이 4배로 늘어 좁은 면적에서 분산이 문제', `<table><thead><tr><th class="l">항목</th><th>5G</th><th>6G</th></tr></thead><tbody>${B('calc').map(r => `<tr><td class="l">${esc(r.item)}${r.note ? ` <span class="sub">${esc(r.note)}</span>` : ''}</td><td>${esc(r.c1)}</td><td>${esc(r.c2)}</td></tr>`).join('')}</tbody></table><div class="note">(계산) 소비전력 = RF 출력 ÷ 효율, 발열 = 소비전력 − RF 출력 · PA당 발열 7.5W → 1.25W · 실제 6G RU는 RF 출력 자체가 늘 수 있음(Nokia 모델 400W) — 총 발열 감소를 단정할 수 없음 (O)</div>`)}
    ${card('⑥ 국내 관련사 — 수혜 경로와 리스크 (O)', '애널리스트 의견 · 6G 수주나 채택을 뜻하지 않음 · 종목명은 KIS 조회(2026-12-14)', `<div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">기업</th><th class="l">관련 부품</th><th class="l">수혜 포인트</th><th class="l">리스크</th></tr></thead><tbody>${B('kr').map(r => `<tr><td class="l"><b>${esc(r.item)}</b> <span class="sub">${esc(r.c1)}</span></td><td class="l">${esc(r.c2)}</td><td class="l">${esc(r.c3)}</td><td class="l">${esc(r.c4)}${r.note ? `<div class="sub">${esc(r.note)}${srcLink(r.source)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div><div class="note">투자 포인트: RFHIC는 TR 탑재 수량이 몇 배 늘어나는지(ASP 하락 상쇄 여부), RF머트리얼즈는 외부 알루미늄 물량이 아니라 고부가 패키지 방열 소재의 채택률·ASP (O)</div>`)}
  </div>
  ${card('⑦ RF머트리얼즈 국가 R&D 수행 현황 (6G·방열 관련)', '알에프머트리얼즈 투자설명서 정정(2026-06-16) 「주요 국가 R&D 사업 수행 현황」 원문 · 단위 백만원', `<div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">과제명</th><th class="l">사업기간</th><th>정부출연금</th><th class="l">구분</th><th class="l">주관부처</th></tr></thead><tbody>${rfm.map(r => `<tr><td class="l">${esc(r.item)}${srcLink(r.source)}</td><td class="l" style="white-space:nowrap">${esc(r.c1)}</td><td>${esc(r.c2)}</td><td class="l">${esc(r.c3)}</td><td class="l">${esc(r.c4)}</td></tr>`).join('')}</tbody></table></div><div class="note">E-MIMO 2건은 위 RFP 총괄과제(6G Upper-mid Band E-MIMO 시스템 및 기지국 핵심부품)의 세부3·세부4 · 두 건 모두 '참여'(주관 아님) · 구리·다이아몬드(1,000W/mK급)는 별도 과제로 2025-12 종료, 6G 기지국 양산 적용 여부는 [미확보]</div>`)}
  <details class="more"><summary>기업 미팅 체크리스트 · 참고 자료</summary><div class="grid2" style="margin-top:8px"><div><b>미팅 확인 질문</b><ol style="margin:6px 0 0;padding-left:18px;line-height:1.7">${B('check').map(r => `<li>${esc(r.item)}</li>`).join('')}</ol></div><div><b>참고 자료</b><ul style="margin:6px 0 0;padding-left:16px;line-height:1.7">${B('doc').map(r => `<li>${esc(r.item)} ${lbl(r.confidence)} <span class="sub">${esc(r.note)}</span>${srcLink(r.source)}</li>`).join('')}</ul></div></div></details>`;
  const sc = B('scen');
  barChart($('#c-rf6g'), {x: ['5G 64T64R', '6G 채널당 PA', '6G 소자당 PA'], height: 220, yfmt: v => nf(v), series: [
    {name: 'PA', color: col(1), values: sc.map(r => +r.c1)}, {name: '최종단 TR', color: col(0), values: sc.map(r => +r.c2)}]});
}
// ───────── 통신장비: 무선 기지국 수요 (국내·북미) ─────────
function ranDemand() {
  const R = (S.data.manual.ran_site_demand || []).filter(r => r.value !== '' && isFinite(+r.value));
  const MET = ['신규 사이트', '대형 무선장비', '소형 무선장비', '누적 사이트'];
  const draw = (region, el) => {
    const rr = R.filter(r => r.region === region);
    if (!rr.length) { el.innerHTML = '<div class="empty">데이터 없음</div>'; return; }
    const mets = [...MET.filter(m => rr.some(r => r.metric === m)), ...new Set(rr.map(r => r.metric).filter(m => !MET.includes(m)))];
    el.innerHTML = mets.map((m, i) => `<div style="margin-bottom:10px"><div><b>${esc(m)}</b> <span class="sub" id="ran-u-${region === '국내' ? 'kr' : 'na'}-${i}"></span></div><div id="ran-c-${region === '국내' ? 'kr' : 'na'}-${i}" style="margin-top:10px"></div></div>`).join('');
    mets.forEach((m, i) => {
      const mr = rr.filter(r => r.metric === m), units = Object.entries(mr.reduce((a, r) => (a[r.unit] = (a[r.unit] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]);
      const u = units[0][0], ur = mr.filter(r => r.unit === u);
      const subs = [...new Set(ur.map(r => r.series || ''))];   // 같은 지표 안의 세부 계열(예: 매크로/스몰셀, 출처별)
      const xs = [...new Set(ur.map(r => r.period))].sort();
      const ser = [];
      subs.forEach((sb, k) => { for (const act of [true, false]) { const vals = xs.map(x => { const r = ur.find(q => q.period === x && (q.series || '') === sb && ((q.kind || 'actual') === 'actual') === act); return r ? +r.value : null; }); if (vals.some(v => v != null)) ser.push({name: (sb || m) + (act ? '' : ' (추정·전망)'), color: act ? col(k) : css('--muted'), values: vals}); } });
      const id = `${region === '국내' ? 'kr' : 'na'}-${i}`;
      barChart($('#ran-c-' + id), {x: xs, series: ser, height: 170, yfmt: v => nf(v, Math.abs(v) < 10 && v % 1 ? 1 : 0)});
      $('#ran-u-' + id).innerHTML = `단위 ${esc(u)}${units.length > 1 ? ` · 다른 단위 ${units.length - 1}종은 아래 표` : ''} · ${[...new Map(ur.map(r => [r.source, r])).values()].slice(0, 3).map(r => esc(r.source) + srcLink(r.url)).join(' · ')}`;
    });
  };
  draw('국내', $('#ran-kr')); draw('북미', $('#ran-na'));
  const T = (S.data.manual.ran_site_demand || []).slice().sort((a, b) => (a.region + a.metric + a.period).localeCompare(b.region + b.metric + b.period));
  $('#ran-tbl').innerHTML = `<table class="wrap"><thead><tr><th class="l">지역</th><th class="l">지표</th><th class="l">계열</th><th class="l">기간</th><th>값</th><th class="l">단위</th><th class="l">구분</th><th class="l">출처·주</th></tr></thead><tbody>${T.map(r => `<tr><td class="l">${esc(r.region)}</td><td class="l">${esc(r.metric)}</td><td class="l sub">${esc(r.series || '')}</td><td class="l">${esc(r.period)}</td><td><b>${r.value === '' ? '[미확보]' : nf(+r.value, +r.value % 1 ? 1 : 0)}</b></td><td class="l sub">${esc(r.unit)}</td><td class="l">${esc(r.kind)} ${r.confidence === 'F' ? '<span class="tag">F</span>' : `<span class="tag high">${esc(r.confidence)}</span>`}</td><td class="l sub">${esc(r.note)} ${esc(r.source)}${srcLink(r.url)}</td></tr>`).join('')}</tbody></table>`;
}
// ───────── 통신장비: 국내 6G 핵심기술 (6G TECH ZONE 2026 디렉토리북) ─────────
const K6 = () => S.data.manual.kr_6g_tech || [];
const pdfP = p => p ? ` <a href="6g-techzone-2026.pdf#page=${+p}" target="_blank" rel="noopener" title="원본 PDF ${+p}쪽">p${+p}</a>` : '';
const kr6gFor = part => K6().filter(r => r.ru_part === part).map(r => `${esc(r.org)}${r.ticker ? `(${esc(r.ticker)})` : ''} <span class="sub">${esc(r.tech)}</span>${r.metric ? ' · <b>' + esc(r.metric) + '</b>' : ''}${pdfP(r.page)}`).join('<br>') || '—';
function kr6g() {
  const K = K6();
  if (!K.length) { $('#t-6ga').innerHTML = '<div class="empty">manual/kr_6g_tech.csv 없음</div>'; return; }
  const by = n => K.find(r => +r.no === n) || {};
  const kp = [[1, 'RU 규모 (국내 시제품)', '5G 64T64R·192소자 대비 경로 2배·소자 약 2.7배'], [3, '기지국 PA', 'GaN-on-Si MMIC Doherty · 6인치 GaN 웨이퍼 국산화'], [14, '프론트홀 광링크', 'O-band 12파장 · 5G 대비 10배'], [19, '전달망 (POTN)', '1단계 32Tbps · 800GbE · FlexGrid ROADM']];
  $('#k-6g').innerHTML = kp.map(([n, lab, chg]) => { const r = by(n); return `<div class="kpi"><div class="lab">${esc(lab)}</div><div class="val" style="font-size:20px">${esc(r.metric || '—')}</div><div class="chg">${esc(chg)}</div><div class="foot">${esc(r.org)}${r.ticker ? ` (${esc(r.ticker)})` : ''} · ${esc(r.tech)}${pdfP(r.page)}</div></div>`; }).join('');
  const LAY = ['기지국 시스템', 'RU 부품', '단말 RF', '중계기·커버리지', '프론트홀·광액세스', '전달망·광 스위칭', '코어·클라우드', 'AI 서비스·오케스트레이션'];
  const layers = [...LAY.filter(l => K.some(r => r.layer === l)), ...new Set(K.map(r => r.layer).filter(l => !LAY.includes(l)))];
  $('#t-6gl').innerHTML = `<table class="wrap"><thead><tr><th class="l">계층</th><th>과제</th><th class="l">핵심 수치</th><th class="l">주관</th></tr></thead><tbody>${layers.map(l => { const rs = K.filter(r => r.layer === l);
    return `<tr><td class="l"><b>${esc(l)}</b><div class="sub">${esc(rs[0].zone)}</div></td><td>${rs.length}</td><td class="l">${rs.filter(r => r.metric).map(r => `<div><b>${esc(r.metric)}</b> <span class="sub">${esc(r.tech)}</span></div>`).join('') || '<span class="sub">—</span>'}</td><td class="l sub">${esc([...new Set(rs.map(r => r.org + (r.ticker ? `(${r.ticker})` : '')))].join(' · '))}</td></tr>`; }).join('')}</tbody></table>`;
  const snap = S.data.snapshot?.items || {}, tk = [...new Set(K.filter(r => r.ticker).map(r => r.ticker))];
  $('#t-6gc').innerHTML = `<table class="wrap"><thead><tr><th class="l">기업</th><th>현재가</th><th>시총(십억원)</th><th class="l">과제 · 의미</th></tr></thead><tbody>${tk.map(t => { const rs = K.filter(r => r.ticker === t), q = snap[t];
    return `<tr><td class="l"><b>${esc(rs[0].org)}</b><div class="sub">${esc(t)}</div></td><td>${q?.price ? nf(q.price, 0) : '—'}</td><td>${q?.mcap ? nf(q.mcap / 1e9, 0) : '—'}</td><td class="l">${rs.map(r => `<div style="margin-bottom:4px"><b>${esc(r.tech)}</b>${pdfP(r.page)}<div class="sub">${esc(r.implication)}</div></div>`).join('')}</td></tr>`; }).join('')}</tbody></table>
  <div class="note">비상장 참여사: ${esc([...new Set(K.filter(r => !r.ticker && !/ETRI|KETI|서울대/.test(r.org)).map(r => r.org))].join(' · '))} · 연구기관: ETRI·KETI·서울대</div>`;
  const zs = ['전체', ...new Set(K.map(r => r.zone))]; if (!zs.includes(S.g6zone)) S.g6zone = '전체';
  const sel = $('#g6zone'); sel.innerHTML = zs.map(z => `<option${z === S.g6zone ? ' selected' : ''}>${esc(z)}</option>`).join(''); sel.onchange = () => { S.g6zone = sel.value; kr6g(); };
  const rs = K.filter(r => S.g6zone === '전체' || r.zone === S.g6zone);
  $('#t-6ga').innerHTML = `<table class="wrap"><thead><tr><th class="l">부스</th><th class="l">계층</th><th class="l">기술 · 과제명</th><th class="l">주관</th><th class="l">주요 성과 (F)</th><th>수치</th><th class="l">의미 (O)</th><th>쪽</th></tr></thead><tbody>${rs.map(r => `<tr><td class="l" style="white-space:nowrap">${esc(r.booth)}<div class="sub">${esc(r.zone)}</div></td><td class="l"><span class="tag">${esc(r.layer)}</span></td><td class="l"><b>${esc(r.tech)}</b><div class="sub">${esc(r.project)}</div></td><td class="l">${esc(r.org)}${r.ticker ? `<div class="sub">${esc(r.ticker)}</div>` : ''}</td><td class="l sub" style="min-width:260px">${esc(r.result)}</td><td style="white-space:nowrap"><b>${esc(r.metric)}</b></td><td class="l sub" style="min-width:220px">${esc(r.implication)}</td><td>${pdfP(r.page)}</td></tr>`).join('')}</tbody></table>`;
}
function jpCapex() {
  const M = (S.data.manual.jp_capex || []).filter(r => (r.period_type === 'annual' || r.period_type === 'plan') && r.confidence !== 'low');
  const cos = ['NTT', 'KDDI', 'SoftBank', 'Rakuten'], cn = {NTT: 'NTT', KDDI: 'KDDI', SoftBank: '소프트뱅크', Rakuten: '라쿠텐 모바일'};
  const key = c => r => r.company.toLowerCase().startsWith(c.toLowerCase().slice(0, 4)) && (r.segment === 'consolidated' || (c === 'Rakuten' && r.segment === 'mobile'));
  const fy = [...new Set(M.map(r => r.period))].filter(x => /^FY20\d\d$/.test(x) && x >= 'FY2020').sort();
  const lastAct = c => M.filter(key(c)).filter(r => r.status === 'actual' && /^FY\d{4}$/.test(r.period)).map(r => r.period).sort().at(-1) || '';
  const val = (c, f) => { const rs = M.filter(key(c)).filter(r => r.period === f); const act = rs.find(x => x.status === 'actual'); if (act) return {v: +act.value_jpy_bn, plan: false};
    if (f <= lastAct(c)) return null;                                     // 지난 연도는 계획치로 채우지 않음
    const r = rs.find(x => x.status === 'revised_plan') || rs.find(x => x.status === 'plan'); return r ? {v: +r.value_jpy_bn, plan: true} : null; };
  if (fy.length) barChart($('#c-jpcap'), {x: fy, xfmt: f => `FY${f.slice(4)}${cos.some(c => val(c, f)?.plan) ? '계획' : ''}`, yfmt: v => nf(v, 0), height: 230,
    series: cos.map((c, i) => ({name: cn[c], color: col(i), values: fy.map(f => val(c, f)?.v ?? null)}))});
  else $('#c-jpcap').innerHTML = '<div class="empty">manual/jp_capex.csv 없음 — CF 기준만 표시</div>';
  const J = S.data.manual.jp_capex || [], seg = (co, sg, f) => { const rs = J.filter(r => r.company.startsWith(co) && r.segment.startsWith(sg) && r.period === f && r.confidence !== 'low').sort((x, y) => (y.confidence === 'high') - (x.confidence === 'high')); const r = rs.find(x => x.status === 'actual') || rs.find(x => x.status === 'revised_plan') || rs.find(x => x.status === 'plan'); return r ? +r.value_jpy_bn : null; };
  const MIX = [['NTT', '도코모 통신설비', 'NTT', 'mobile_telecom_docomo'], ['NTT', 'NTT DATA 부문(DC 포함)', 'NTT', 'global_solutions_nttdata'], ['KDDI', '모바일', 'KDDI', 'mobile'], ['KDDI', '고정·기타(DC 포함)', 'KDDI', 'fixed_other'],
    ['소프트뱅크', '통신(컨슈머+법인)', 'SoftBank', 'mobile_telecom'], ['소프트뱅크', 'AI 관련(별도 공시)', 'SoftBank', 'dc_ai'], ['라쿠텐', '모바일 네트워크', 'Rakuten', 'mobile']];
  const Y = S.data.jpcapex?.series || {};
  const latestA = cos.map(c => Object.keys(Y[c]?.annualCapitalExpenditure || {}).sort().at(-1)).filter(Boolean).sort().at(-1), latestQ = cos.filter(c => c !== 'Rakuten').map(c => Object.keys(Y[c]?.quarterlyCapitalExpenditure || {}).sort().at(-1)).filter(Boolean).sort().at(-1);
  $('#t-jpcap').innerHTML = `<table style="margin-top:6px"><thead><tr><th class="l">구성 (IR, 십억엔)</th><th>FY25 실적</th><th>FY26 계획</th><th>증감</th></tr></thead><tbody>${MIX.map(([co, n, k, sg]) => { const a = seg(k, sg, 'FY2025'), b = seg(k, sg, 'FY2026'); return `<tr><td class="l">${co} · ${n}</td><td>${nfx(a, 1)}</td><td>${nfx(b, 0)}</td><td class="${sgn(b - a)}">${a && b ? pct((b / a - 1) * 100, 0) : '—'}</td></tr>`; }).join('')}</tbody></table>
  ${J.length ? '' : '<!--'}<div class="note">(O) 모바일 설비투자는 정체~소폭 증가, 증가분은 DC·AI로 이동(NTT DATA +26%, KDDI 고정·DC가 모바일 첫 추월, 소프트뱅크 AI 1,600억엔 별도 공시) · 소프트뱅크 FY26 계획 888→1,016 상향(8월) · 라쿠텐은 1~12월 결산</div>${J.length ? '' : '-->'}
  <table style="margin-top:6px"><thead><tr><th class="l">CF 기준(Yahoo, 십억엔)</th><th>최근 연간</th><th>최근 분기</th><th>매출 대비(연)</th></tr></thead><tbody>${cos.map(c => { const e = Y[c] || {}, a = Object.entries(e.annualCapitalExpenditure || {}).at(-1), q = Object.entries(e.quarterlyCapitalExpenditure || {}).at(-1), rv = a && e.annualTotalRevenue?.[a[0]];
    return `<tr><td class="l">${c === 'Rakuten' ? '라쿠텐(그룹 연결)' : cn[c]}</td><td>${a ? nf(a[1], 0) + ` <span class="sub">${a[0].slice(0, 7)}</span>` + (c !== 'Rakuten' && latestA && a[0] < latestA ? ' <span class="tag">구기간</span>' : '') : '—'}</td><td>${q ? nf(q[1], 0) + ` <span class="sub">${q[0].slice(0, 7)}</span>` + (c !== 'Rakuten' && latestQ && q[0] < latestQ ? ' <span class="tag">구기간</span>' : '') : '—'}</td><td>${a && rv ? nf(a[1] / rv * 100, 1) + '%' : '—'}</td></tr>`; }).join('')}</tbody></table>
    <div class="note">3월 결산(NTT·KDDI·소프트뱅크: FY2025 = 2025.4~2026.3) · 라쿠텐 그룹 CF는 12월 결산·그룹 연결 · IR 설비투자(발생 기준)와 CF 취득액은 정의가 달라 합치지 않음</div>`;
}

// ───────── Appendix ─────────
function liveOf(k) {
  const st = S.data.status?.steps || {}, D = S.data, L = D.industry?.latest || {};
  const step = {kis: '스냅샷', yahoo: '시세', dart: 'IR KPI', ktoa: '업황', msit: '업황', dataset: '업황', spectrummap: '선행지표', customs: '수출입(관세청)', flash: '선행지표', mops: '선행지표', mof_tw: '대만 수출', sec: '선행지표', kinx: '유선 트래픽', mic: '유선 트래픽', ix_eu: '유선 트래픽', peeringdb: 'AI 백본', china: '중국 광모듈'}[k];
  const lastKey = o => o ? Object.keys(o).sort().at(-1) : null;
  const lastSer = ser => { const a = Object.values(ser || {}).map(x => (Array.isArray(x) ? x : x.points || []).at(-1)).map(p => Array.isArray(p) ? p[0] : p?.date || p?.d || p?.period).filter(Boolean).sort(); return a.at(-1); };
  const obs = {kis: D.snapshot?.updated, yahoo: Object.values(D.prices || {}).map(p => p.d.at(-1)).sort().at(-1), dart: lastSer(D.ir?.series), ktoa: L['번호이동 (KTOA)'], msit: L['가입자 (과기정통부)'],
    customs: D.trade?.latest, flash: ((D.leading?.flash?.rows || []).at(-1)?.key || '').match(/\d{4}-\d{2}/)?.[0], mops: lastSer(D.leading?.taiwan?.series), mof_tw: D.twtrade?.latest, sec: lastSer(D.leading?.sec?.series),
    kinx: lastKey(D.wired?.kinx_daily), mic: lastKey(D.wired?.mic?.jp_fbb_down_9isp), ix_eu: lastKey(D.wired?.amsix), peeringdb: lastKey(D.aitraffic?.peeringdb),
    spectrummap: (D.leading?.stations?.series?.['rs.5G']?.points || []).at(-1)?.[0], china: lastSer(D.china?.series),
    jp_ir: (D.manual.jp_capex || []).map(r => r.period).sort().at(-1), moea: (D.manual.tw_orders || []).map(r => r.date).sort().at(-1),
    ai_traffic: (D.manual.ai_traffic || []).map(r => r.date).sort().at(-1), dc_sites: D.manual.dc_meta?.as_of, cables: D.manual.dc_meta?.as_of,
    aidc: (D.manual.aidc || []).map(r => r.as_of).sort().at(-1), us_spec: (D.manual.us_spectrum || []).map(r => r.date).filter(d => d <= todayKST()).sort().at(-1),
    policy: (D.manual.policy || []).map(r => r.date).filter(d => d <= todayKST()).sort().at(-1)}[k];
  const s = step && st[step];
  return {obs, at: s?.at, ok: s ? (s.ok ? 'ok' : s.partial ? '일부 실패' : '실패') : (step ? '—' : '수동')};
}
function staleOf(obs, stale, freq = '') {
  if (!obs || !stale || !/^\d{4}-\d{2}/.test(obs)) return '';
  let d = obs.length === 7 ? obs + '-01' : obs.slice(0, 10);
  if (/-01$/.test(d) && /분기/.test(freq)) d = addMonths(d, 3); else if (/-01$/.test(d) && /월/.test(freq)) d = addMonths(d, 1);   // 기간 시작일 → 종료 시점 기준
  const age = (Date.now() - Date.parse(d + 'T00:00:00Z')) / 864e5;
  return age > +stale ? `<span class="tag high">지연 ${Math.round(age)}일</span>` : '';
}
function renderAppendix(v) {
  const R = S.data.manual.sources || [], groups = [...new Set(R.map(r => r.group))];
  v.innerHTML = `<h1>Appendix · 데이터 출처</h1><div class="sub">원천 ${R.length}개 · 최신 관측 = 데이터가 가리키는 기간(수집일 아님) · 마지막 수집 시도 = 자동 수집 단계 실행 시각(실패 시 표시) · 최신 관측은 묶음 내 가장 최근 계열 기준(일부 계열 지연은 가려질 수 있음) · '지연'은 원천별 통상 발표 주기 대비 오래된 관측 · manual/sources.csv</div>
  ${groups.map(g => `<h2>${esc(g)}</h2><section class="card"><div style="overflow:auto"><table class="wrap"><thead><tr><th class="l" style="width:15%">원천</th><th class="l" style="width:20%">데이터</th><th class="l">탭</th><th class="l">주기</th><th class="l">최신 관측</th><th class="l">마지막 수집 시도</th><th class="l">방식</th><th class="l" style="width:22%">주의사항</th></tr></thead><tbody>
    ${R.filter(r => r.group === g).map(r => { const L = liveOf(r.key); return `<tr><td class="l">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)}</td><td class="l sub">${esc(r.dataset)}</td><td class="l">${esc(r.tabs)}</td><td class="l sub">${esc(r.frequency)}</td><td class="l">${esc((L.obs || '—').slice(0, 16))} ${staleOf(L.obs, r.stale_days, r.frequency)}</td><td class="l sub">${esc(L.at || '')} ${L.ok === 'ok' || L.ok === '수동' || L.ok === '—' ? '' : `<span class="tag high">${esc(L.ok)}</span>`}</td><td class="l sub">${esc(r.method)}</td><td class="l sub">${esc(r.caveat)}</td></tr>`; }).join('')}</tbody></table></div></section>`).join('')}
  <details class="more" style="margin-top:16px"><summary>수집 운영 정보 — 단계별 결과 · 시세 이력 · 업황 시계열 목록 · 공시</summary><div id="appx-ops"></div></details>`;
  renderData($('#appx-ops'));
}

// LLM 토큰 단가 지수 — manual/token_price.csv (제공사 공개값·보도 인용) + 블룸버그 내보내기(SDLLMTK, 내부용)
// 외부 참고 지도 — 하나증권 이준호 「한국 데이터센터 지도」 연결 · 핵심 건 · 우리 표(dc_sites)와 대조
const DCR = {grp: 'all'};
function dcMapRef() {
  const el = $('#dc-ref'); if (!el) return;
  const R = S.data.manual.dc_map_ref || [], SM = S.data.manual.dc_map_ref_summary || [];
  const sm = Object.fromEntries(SM.map(r => [r.key, r])), sv = k => sm[k]?.value || '';
  const url = sv('url') || R[0]?.source_url || '';
  if (!url) { el.innerHTML = '<div class="empty">manual/dc_map_ref_summary.csv 없음</div>'; return; }
  const snap = SM[0]?.as_of || R[0]?.snapshot || '';
  const link = `<a href="${esc(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:7px 14px;border:1px solid ${css('--line')};border-radius:8px;font-weight:600;text-decoration:none">${esc(sv('title') || '한국 데이터센터 지도')} 열기 ↗</a>`;
  const ST = ['운영', '건설', '계획', '미확인'], STL = {운영: '운영', 건설: '건설', 계획: '계획', 미확인: '조사 후보'}, STC = {운영: col(2), 건설: col(0), 계획: col(3), 미확인: css('--muted')};
  const n = k => +sv(k) || 0, tot = n('total');
  const ours = Object.fromEntries((S.data.manual.dc_sites || []).map(r => [r.id, r]));
  const OST = {operating: '운영', under_construction: '건설', planned: '계획', mou: 'MOU', proposed: '제안'};
  const matched = R.filter(r => r.our_id && ours[r.our_id]), miss = R.filter(r => !r.our_id);
  const missCap = miss.filter(r => +r.mw && r.status !== '운영').sort((a, b) => +b.mw - +a.mw);
  const missMW = missCap.reduce((s, r) => s + +r.mw, 0);
  const telco = R.filter(r => r.telco === 'Y');
  const badge = s => `<span style="display:inline-block;white-space:nowrap;padding:1px 7px;border-radius:9px;font-size:11px;color:#fff;background:${STC[s] || css('--muted')}">${esc(STL[s] || s)}</span>`;
  // 지역
  const REG = SM.filter(r => r.key.startsWith('region|')).map(r => ({name: r.label, v: r.value.split('/').map(Number)})).map(r => ({...r, sum: r.v.reduce((a, b) => a + b, 0)})).sort((a, b) => b.sum - a.sum);
  const cap2 = REG.filter(r => /서울|경기|인천/.test(r.name)).reduce((s, r) => s + r.sum, 0);
  // 차이 표: 대응되는 건 중 용량·상태가 우리 표와 다른 것
  const diff = matched.map(r => { const o = ours[r.our_id], om = [o.mw, o.mw_target].filter(Boolean).map(Number), rm = +r.mw || null;
    const capDiff = rm != null && !om.some(v => Math.abs(v - rm) < 0.6), stDiff = (OST[o.status] || o.status) !== r.status && !(r.status === '계획' && /MOU|제안/.test(OST[o.status] || '')), noCap = rm != null && !om.length;
    return {r, o, capDiff: capDiff && !noCap, noCap, stDiff}; }).filter(d => d.capDiff || d.noCap || d.stDiff || d.r.note || d.r.verify).sort((a, b) => ['확인', '확인(보도)', '부분 확인', '차이 없음', '미확인', ''].indexOf(a.r.verify || '') - ['확인', '확인(보도)', '부분 확인', '차이 없음', '미확인', ''].indexOf(b.r.verify || ''));
  const vc = k => diff.filter(d => (d.r.verify || '').startsWith(k)).length;
  const vbadge = v => `<span style="display:inline-block;white-space:nowrap;padding:1px 7px;border-radius:9px;font-size:11px;border:1px solid ${/^확인/.test(v) ? col(2) : v === '부분 확인' ? col(3) : css('--muted')};color:${/^확인/.test(v) ? col(2) : v === '부분 확인' ? col(3) : css('--muted')}">${esc(v)}</span>`;
  const fill = diff.filter(d => d.noCap).length;
  const G = {all: '전체', KT: 'KT', SK: 'SK', LG: 'LG유플러스', etc: '기타'};
  const gOf = r => { const t = [r.name, r.operator, r.developer].join(' '); return /kt cloud|KT/i.test(t) ? 'KT' : /SK/.test(t) ? 'SK' : /LG유플러스|LG Uplus|LG U\+/.test(t) ? 'LG' : 'etc'; };
  const TL = telco.filter(r => DCR.grp === 'all' || gOf(r) === DCR.grp).sort((a, b) => ST.indexOf(a.status) - ST.indexOf(b.status) || (+b.mw || 0) - (+a.mw || 0));
  const recent = [...R].filter(r => r.timing).sort((a, b) => b.checked_at.localeCompare(a.checked_at)).slice(0, 12);
  const oCap = o => o.mw || o.mw_target ? `${o.mw ? nf(+o.mw, (String(+o.mw).split('.')[1] || '').length) : '—'}${o.mw_target && o.mw_target !== o.mw ? ' → ' + nf(+o.mw_target, 0) : ''}MW${o.capacity_basis && o.capacity_basis !== 'unknown' ? ' (' + ({grid: '수전', it: 'IT', mva: 'MVA'}[o.capacity_basis] || o.capacity_basis) + ')' : ''}` : '미공개';
  el.innerHTML = `<h2>외부 참고 지도 — 하나증권 이준호 「한국 데이터센터 지도」</h2>
  <div class="sub" style="margin:-4px 0 8px">${esc(sv('author'))} · ${esc(sv('site_updated'))} · 이 요약은 ${esc(snap)} 화면 기준 · 원본은 수시 갱신되므로 최신 값은 링크에서 확인</div>
  <section class="card"><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">${link}<div class="sub" style="flex:1;min-width:260px">위: 지도(기업·지역·상태로 검색) · 아래: 발표 연혁(발표일)과 최근 변경(기록 수정일) · 사이트 안에서 정정 요청 가능 · 접속량 한도를 넘으면 일시적으로 안 열릴 수 있음</div></div>
  <div class="note" style="margin-top:8px"><b>참고용 2차 자료</b> — ${esc(sv('disclaimer'))} · 아래 수치는 공시·보도로 따로 확인하기 전까지 (F)로 쓰지 않는다.</div></section>
  <div class="kpis" style="margin-top:12px;grid-template-columns:repeat(4,minmax(0,1fr))">
    <div class="kpi"><div class="lab">전체 기록</div><div class="val">${nf(tot)}건</div><div class="chg">${ST.map(s => `${STL[s]} ${n('status|' + s)}`).join(' · ')}</div><div class="foot">${esc(sm.total?.note || '')}</div></div>
    <div class="kpi"><div class="lab">용량 공개분 단순 합 [계산]</div><div class="val" style="font-size:20px">건설 ${nf(n('cap|건설'))} · 계획 ${nf(n('cap|계획'))}MW</div><div class="chg">운영 ${nf(n('cap|운영'))}MW(${esc((sm['cap|운영']?.note || '').split(' · ')[0])})</div><div class="foot">수전 위주이나 IT·기준 미구분 일부 포함 · 캠퍼스 단계 중복 가능 · 건설 ${esc((sm['cap|건설']?.note || '').split(' · ')[1] || '')}</div></div>
    <div class="kpi"><div class="lab">수도권 비중 (기록 수)</div><div class="val">${tot ? nf(cap2 / tot * 100, 0) : '—'}%</div><div class="chg">서울·경기·인천 ${cap2}건 / ${tot}건</div><div class="foot">건설·계획은 ${REG.filter(r => /서울|경기|인천/.test(r.name)).reduce((s, r) => s + r.v[1] + r.v[2], 0)}건 / ${n('status|건설') + n('status|계획')}건</div></div>
    <div class="kpi"><div class="lab">우리 지도와 대조 (옮긴 ${R.length}건)</div><div class="val" style="font-size:20px">일치 ${matched.length} · 없음 ${miss.length}건</div><div class="chg">우리 표에 없는 건설·계획 ${missCap.length}건 · ${nf(missMW)}MW</div><div class="foot">달랐던 ${diff.length}건은 원출처 대조 완료(아래 표) · 옮긴 범위 = 통신 3사 관련 ${telco.length}건 + 용량 공개 건설·계획·후보</div></div>
  </div>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1fr 1.25fr">${card('지역별 기록 수 (상태별)', '전체 ' + tot + '건 · 시·군 대표 위치 기준', '<div id="c-dcref"></div>')}
  ${card('우리 지도에 없는 건설·계획 (용량 공개분, MW 큰 순)', '추가 검토 후보 · 1차 출처 확인 후 dc_sites.csv에 반영 · 수전 기준', `<div style="max-height:300px;overflow:auto"><table class="wrap"><thead><tr><th class="l">시설</th><th class="l">지역</th><th class="l">상태</th><th>MW</th><th class="l">운영·개발</th><th class="l">일정</th></tr></thead><tbody>${missCap.map(r => `<tr><td class="l">${esc(r.name)}</td><td class="l" style="white-space:nowrap">${esc(r.region)}${r.city && r.city !== r.region ? ' ' + esc(r.city) : ''}</td><td class="l">${badge(r.status)}</td><td>${esc(r.capacity.replace(/ ?MW/g, ''))}</td><td class="l">${esc(r.operator || r.developer || '—')}</td><td class="l">${esc(r.timing || '—')}</td></tr>`).join('')}</tbody></table></div>`)}</div>
  <div style="margin-top:12px">${card('우리 표와 달랐던 점 · 원출처 대조 결과 (' + diff.length + '건)', '참고 지도와 용량·상태가 달랐던 건을 운영사·지자체·공시 원문으로 대조 · 확인 ' + vc('확인') + '건 · 부분 확인 ' + vc('부분 확인') + '건 · 차이 없음 ' + vc('차이 없음') + '건 · 미확인 ' + vc('미확인') + '건 · 대조일 ' + esc(diff.find(d => d.r.verify_date)?.r.verify_date || '—') + " · '우리 표'는 반영 후 값", `<div style="max-height:420px;overflow:auto"><table class="wrap"><thead><tr><th class="l">시설 (참고 지도)</th><th class="l">상태</th><th>참고 지도 용량</th><th class="l">우리 표 (반영 후)</th><th class="l">우리 상태</th><th class="l">대조</th><th class="l">근거·조치</th></tr></thead><tbody>${diff.map(d => `<tr><td class="l">${esc(d.r.name)}</td><td class="l">${badge(d.r.status)}</td><td style="white-space:nowrap">${esc(d.r.capacity || '—')}${d.r.unit && d.r.unit !== '수전' ? '<br><span class="sub">' + esc(d.r.unit) + '</span>' : ''}</td><td class="l">${esc(oCap(d.o))}</td><td class="l" style="white-space:nowrap">${esc(OST[d.o.status] || d.o.status)}</td><td class="l">${d.r.verify ? vbadge(d.r.verify) : '<span class="sub">대조 전</span>'}</td><td class="l">${d.r.verify_note ? esc(d.r.verify_note) + (d.r.verify_url ? srcLink(d.r.verify_url) : '') : [d.noCap ? '우리 표 용량 비어 있음' : '', d.capDiff ? '용량 다름' : '', d.stDiff ? '<b>상태 다름</b>' : '', esc(d.r.note)].filter(Boolean).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`)}</div>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1.25fr 1fr"><section class="card"><h3>통신 3사 관련 시설 (${telco.length}건)</h3><div class="sub">운영·위탁운영·개발 참여 포함 · <span class="seg">${Object.keys(G).map(k => `<button data-dcrg="${k}" class="${DCR.grp === k ? 'on' : ''}">${G[k]}</button>`).join('')}</span></div>
  <div style="max-height:360px;overflow:auto;margin-top:6px"><table class="wrap"><thead><tr><th class="l">시설</th><th class="l">지역</th><th class="l">상태</th><th>용량</th><th class="l">기준</th><th class="l">일정</th><th class="l" style="white-space:nowrap">우리 표</th></tr></thead><tbody>${TL.map(r => `<tr><td class="l">${esc(r.name)}</td><td class="l" style="white-space:nowrap">${esc(r.region)}</td><td class="l">${badge(r.status)}</td><td style="white-space:nowrap">${esc(r.capacity || '—')}</td><td class="l">${esc(r.unit || '—')}</td><td class="l">${esc(r.timing || '—')}</td><td class="l" style="white-space:nowrap">${r.our_id ? '있음' : '<span class="neg">없음</span>'}</td></tr>`).join('')}</tbody></table></div></section>
  ${card('최근 확인된 건 (기록 확인일 순)', '참고 지도의 확인일 기준 상위 12건 · 실제 변경 내역은 원본 「최근 변경」 탭', `<div style="max-height:372px;overflow:auto"><table class="wrap"><thead><tr><th class="l">확인일</th><th class="l">시설</th><th class="l">상태</th><th class="l">내용</th></tr></thead><tbody>${recent.map(r => `<tr><td class="l" style="white-space:nowrap">${esc(r.checked_at.slice(5))}</td><td class="l">${esc(r.name)}</td><td class="l">${badge(r.status)}</td><td class="l">${esc([r.capacity, r.timing].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>`)}</div>
  <div class="note">(O) 이 지도는 우리 표보다 <b>수전 용량</b>(통신 3사 기존 센터 포함)과 <b>자산운용사 개발 건</b>(안산·고양·의정부·과천)이 촘촘하고, 우리 표는 IT 부하·테넌트·해저케이블·GW급 MOU가 더 자세하다. 두 표의 용량은 기준(수전/IT/MVA)이 달라 그대로 합치지 않는다. · 출처 ${esc(sv('title'))}${srcLink(url)} · 원자료 manual/dc_map_ref.csv · dc_map_ref_summary.csv · 주 1회 원본의 「최근 변경」을 확인해 갱신</div>`;
  if (REG.length) barChart($('#c-dcref'), {x: REG.map(r => r.name), stacked: true, height: 270, yfmt: v => nf(v, 0), series: ST.map((s, i) => ({name: STL[s], color: STC[s], values: REG.map(r => r.v[i])}))});
  el.querySelectorAll('[data-dcrg]').forEach(b => b.onclick = () => { DCR.grp = b.dataset.dcrg; const y = window.scrollY; dcMapRef(); window.scrollTo(0, y); });
}

function tokenPrice() {
  const el = $('#t-tokpx'); if (!el) return;
  const SRC = S.data.manual.token_price_sources || [], BB = (S.data.computeidx || {}).bloomberg || {};
  const NAME = {SDLLMTK: 'SDLLMTK 혼합(오픈+독점)', SDLLMCS: 'SDLLMCS 독점 모델', RAMP_EFFECTIVE: 'Ramp 기업 실효 단가'};
  let R = (S.data.manual.token_price || []).filter(r => r.date && r.value !== '' && !isNaN(+r.value)).map(r => ({...r, value: +r.value}));
  const bbT = Object.keys(BB).filter(t => /LLM/.test(t));
  bbT.forEach(t => { const pts = Object.entries(BB[t]); if (pts.length) { R = R.filter(r => r.index !== t); pts.forEach(([d, v]) => R.push({date: d, index: t, basket: '블룸버그 터미널', value: v, unit: 'USD/1M tokens', basis: '블룸버그 BDH(PX_LAST) · 내부용', source_title: 'Bloomberg Terminal', url: '', confidence: 'H', note: ''})); } });
  if (!R.length) { el.innerHTML = '<div class="empty">manual/token_price.csv 없음</div>'; return; }
  const ORD = ['SDLLMTK', 'SDLLMCS', 'RAMP_EFFECTIVE'], IDX = [...new Set(R.map(r => r.index))].sort((a, b) => (ORD.indexOf(a) + 1 || 9) - (ORD.indexOf(b) + 1 || 9)), by = i => R.filter(r => r.index === i).sort((a, b) => a.date.localeCompare(b.date));
  const T = d => Date.parse(d), xs = [...new Set(R.map(r => r.date))].sort();
  const ser = pts => xs.map(d => { const x = T(d), j = pts.findIndex(p => T(p.date) >= x); if (j < 0) return null; if (pts[j].date === d) return pts[j].value; if (j === 0) return null; const a = pts[j - 1], b = pts[j]; return a.value + (b.value - a.value) * (x - T(a.date)) / (T(b.date) - T(a.date)); });
  lineChart($('#c-tokpx'), {x: xs, yfmt: v => '$' + nf(v, 2), height: 260, zero: true, series: IDX.map((i, k) => ({name: NAME[i] || i, color: col(k), values: ser(by(i))}))});
  const kp = i => { const p = by(i), last = p.at(-1), hi = p.reduce((a, b) => b.value > a.value ? b : a), prev = [...p].reverse().find(q => T(last.date) - T(q.date) >= 7 * 864e5); return {last, hi, prev}; };
  const cards = IDX.map(i => { const q = kp(i), wk = q.prev && T(q.last.date) - T(q.prev.date) <= 8 * 864e5, dp = q.prev ? (q.last.value / q.prev.value - 1) * 100 : null, dh = (q.last.value / q.hi.value - 1) * 100;
    const a = dp == null ? '' : (wk ? '7일 ' : '직전 관측(' + q.prev.date.slice(5) + ') 대비 ') + '<span class="' + sgn(dp) + '">' + pct(dp) + '</span>';
    const b = q.hi.date !== q.last.date ? ' · 기록상 고점(' + q.hi.date.slice(2, 7) + ' $' + nf(q.hi.value, 2) + ') 대비 <span class="' + sgn(dh) + '">' + pct(dh, 0) + '</span>' : ' · 기록상 고점';
    return '<div class="kpi" style="min-height:96px"><div class="lab">' + esc(NAME[i] || i) + '</div><div class="val" style="font-size:20px">$' + nf(q.last.value, 2) + '</div><div class="chg">' + q.last.date + ' · ' + a + b + '</div></div>'; }).join('');
  const live = bbT.some(t => Object.keys(BB[t]).length);
  $('#k-tokpx').innerHTML = cards + '<div class="kpi" style="min-height:96px"><div class="lab">추적 경로</div><div class="val" style="font-size:15px;letter-spacing:0">블룸버그 있음 · 인베스팅닷컴 없음</div><div class="chg">블룸버그 티커 SDLLMTK(Silicon Data) · ' + (live ? '터미널 내보내기 반영 중' : '터미널 값 미반영 → 공개 페이지·보도 인용치로 표시') + '</div></div>';
  const rec = [...R].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  el.innerHTML = '<table class="wrap"><thead><tr><th class="l">일자</th><th class="l">지수</th><th>USD/100만 토큰</th><th class="l">기준</th><th class="l">출처</th><th class="l">신뢰</th></tr></thead><tbody>'
    + rec.map(r => '<tr><td class="l">' + r.date + '</td><td class="l">' + esc(NAME[r.index] || r.index) + '</td><td><b>' + nf(r.value, 2) + '</b></td><td class="l">' + esc(r.basis) + (r.note ? ' · <span style="color:var(--muted)">' + esc(r.note) + '</span>' : '') + '</td><td class="l">' + (r.url ? esc(r.source_title) + srcLink(r.url) : esc(r.source_title)) + '</td><td class="l">' + esc(r.confidence) + '</td></tr>').join('')
    + '</tbody></table><div class="sub" style="margin-top:4px">최근 10건 · 전체 ' + R.length + '건(manual/token_price.csv) · 신뢰 H=제공사 원문 직접 확인, M=2차 인용, L=단일 출처 (추정) · 그래프는 관측점 사이를 직선으로 이은 것이라 중간 구간의 급등락은 보이지 않음</div>';
  $('#t-toksrc').innerHTML = !SRC.length ? '' : '<details style="margin-top:8px"><summary class="sub" style="cursor:pointer"><b>토큰 단가를 추적하는 곳 ' + SRC.length + '개</b> — 어디서 볼 수 있나 · 접근 방법</summary><table class="wrap" style="margin-top:6px"><thead><tr><th class="l">지수·자료</th><th class="l">제공</th><th class="l">조회 위치 · 티커</th><th class="l">대상</th><th class="l">주기·시작</th><th class="l">접근</th><th class="l">비고</th></tr></thead><tbody>'
    + SRC.map(r => '<tr><td class="l">' + esc(r.index) + srcLink(r.url) + '</td><td class="l">' + esc(r.provider) + '</td><td class="l">' + esc(r.where) + '<br><b>' + esc(r.ticker) + '</b></td><td class="l">' + esc(r.coverage) + '</td><td class="l">' + esc(r.frequency) + '<br>' + esc(r.history_from) + '</td><td class="l">' + esc(r.access) + '<br><span style="color:var(--muted)">자동: ' + esc(r.automatable) + '</span></td><td class="l">' + esc(r.note) + '</td></tr>').join('')
    + '</tbody></table></details>';
}

// GPU 컴퓨팅 가격 지수 — 자동(GetDeploying CC BY·Akash) + 수동(보도 인용 지수)
function computeIdx() {
  const C = S.data.computeidx || {}, auto = [];
  Object.entries(C.getdeploying || {}).forEach(([g, v]) => Object.entries(v.points || {}).forEach(([d, x]) => auto.push({date: d, index: 'GetDeploying 온디맨드', gpu: g, value: x, basis: `온디맨드 정가 · 제공사 중앙값의 중앙값 · ${(v.providers || {})[d] || '?'}개사`, source_title: 'GetDeploying (CC BY 4.0)', url: 'https://getdeploying.com/gpus', confidence: 'M', auto: 1})));
  const bgG = t => /B200/.test(t) ? 'B200' : /H200/.test(t) ? 'H200' : /A100/.test(t) ? 'A100' : /B300/.test(t) ? 'B300' : 'H100';
  Object.entries(C.bloomberg || {}).filter(([t]) => !/LLM/.test(t)).forEach(([t, pts]) => Object.entries(pts).forEach(([d, x]) => auto.push({date: d, index: `Bloomberg ${t}`, gpu: bgG(t), value: x, basis: '블룸버그 터미널 BDH(PX_LAST) · 내부용', source_title: 'Bloomberg Terminal', url: '', confidence: 'H', auto: 1})));
  Object.entries(C.akash || {}).forEach(([g, v]) => Object.entries(v.points || {}).forEach(([d, x]) => auto.push({date: d, index: 'Akash 호가', gpu: g, value: x, basis: '탈중앙 마켓 공급자 호가 가중평균 · 표본 얇음', source_title: 'Akash Console API', url: 'https://akash.network/pricing/gpus/', confidence: 'L', auto: 1})));
  const R = [...auto, ...(S.data.manual.compute_price || []).filter(r => r.date && r.value !== '' && !isNaN(+r.value))].map(r => ({...r, value: +r.value})), SRC = S.data.manual.compute_idx_sources || [];
  if (!R.length) { $('#t-gpuidx').innerHTML = '<div class="empty">GPU 가격 데이터 없음</div>'; return; }
  const key = r => `${r.index} · ${r.gpu}`, G = ['H100', 'H200', 'B200', 'GB200', 'A100'], gi = s => { const i = G.findIndex(g => String(s).includes(g)); return i < 0 ? 9 : i; };
  const T = d => Date.parse(d.length === 7 ? d + '-01' : d);
  const mk = (rows, k) => rows.filter(r => key(r) === k).sort((p, q) => p.date.localeCompare(q.date));
  // 듬성듬성한 시계열은 관측점 사이를 선형 보간해 잇는다(관측 범위 밖은 비움)
  const ser = (xs, pts) => xs.map(d => { const x = T(d), j = pts.findIndex(p => T(p.date) >= x); if (j < 0) return null; if (T(pts[j].date) === x) return pts[j].value; if (j === 0) return null; const p0 = pts[j - 1], p1 = pts[j]; return p0.value + (p1.value - p0.value) * (x - T(p0.date)) / (T(p1.date) - T(p0.date)); });
  const since = addMonths(todayKST().slice(0, 8) + '01', -24);
  const h = R.filter(r => r.gpu === 'H100' && r.date >= since), hk = [...new Set(h.map(key))].filter(k => h.filter(r => key(r) === k).length >= 2);
  const hx = [...new Set(h.filter(r => hk.includes(key(r))).map(r => r.date))].sort();
  lineChart($('#c-gpuidx'), {x: hx, yfmt: v => '$' + nf(v, 2), height: 240, labels: false, series: hk.map((k, i) => ({name: k.replace(' · H100', ''), color: col(i), values: ser(hx, mk(h, k))}))});
  const gd = R.filter(r => r.index === 'GetDeploying 온디맨드' && r.date >= since), gx = [...new Set(gd.map(r => r.date))].sort();
  lineChart($('#c-gpugen'), {x: gx, yfmt: v => '$' + nf(v, 2), height: 240, labels: false, series: G.filter(g => gd.some(r => r.gpu === g)).map((g, i) => ({name: g, color: col(i), values: ser(gx, mk(gd, `GetDeploying 온디맨드 · ${g}`))}))});
  const latest = Object.values(R.reduce((o, r) => { const k = key(r); if (!o[k] || o[k].date < r.date) o[k] = r; return o; }, {})).filter(r => r.date >= addMonths(todayKST().slice(0, 8) + '01', -12)).sort((a, b) => gi(a.gpu) - gi(b.gpu) || (b.auto || 0) - (a.auto || 0) || b.date.localeCompare(a.date));
  const ago = (r, mo) => { const t = T(addMonths(r.date.slice(0, 7) + '-01', -mo).slice(0, 8) + (r.date.length === 10 ? r.date.slice(8) : '01')); const c = R.filter(x => key(x) === key(r)).map(x => ({...x, dd: Math.abs(T(x.date) - t) / 864e5})).filter(x => x.dd <= 45).sort((p, q) => p.dd - q.dd)[0]; return c ? (r.value / c.value - 1) * 100 : null; };
  $('#t-gpuidx').innerHTML = `<table class="wrap"><thead><tr><th class="l">GPU · 지수</th><th>최신</th><th>3개월</th><th>12개월</th><th class="l">기준일</th><th class="l">근거</th></tr></thead><tbody>${latest.map(r => { const q = ago(r, 3), y = ago(r, 12); return `<tr><td class="l"><b>${esc(r.gpu)}</b> ${esc(r.index)}${r.auto ? ' <span class="tag">자동</span>' : ''}<div class="sub">${esc(r.basis || '')}</div></td><td>$${nf(r.value, 2)}</td><td class="${sgn(q)}">${q == null ? '—' : pct(q, 0)}</td><td class="${sgn(y)}">${y == null ? '—' : pct(y, 0)}</td><td class="l">${esc(r.date)}</td><td class="l sub">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc((r.source_title || '').slice(0, 36))}</a>` : esc(r.source_title || '')}${r.confidence === 'L' ? ` <span class="tag">${r.auto ? '얇은 표본' : '단일출처'}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>`;
  $('#n-gpuidx').innerHTML = `자동 수집 ${esc(C.updated || '—')}${Object.keys(C.errors || {}).length ? ` · <span class="dn">실패: ${esc(Object.keys(C.errors).join(', '))}</span>` : ''} · 출처 표기: ${esc(C.attribution || 'GetDeploying, GPU rental price history, https://getdeploying.com/gpus, CC BY 4.0')} · 3·12개월 변화는 ±45일 내 관측치 대비 · 표는 최근 12개월 내 관측만(이전 값은 차트에 유지)`;
  $('#t-gpusrc').innerHTML = SRC.length ? `<table class="wrap"><thead><tr><th class="l">지수</th><th class="l">제공</th><th class="l">대상</th><th class="l">주기·시작</th><th class="l">접근</th><th class="l">자동</th><th class="l" style="width:30%">약관</th></tr></thead><tbody>${SRC.map(s => `<tr><td class="l">${s.endpoint_or_url ? `<a href="${esc(s.endpoint_or_url)}" target="_blank" rel="noopener">${esc(s.index)}</a>` : esc(s.index)}</td><td class="l sub">${esc(s.provider)}</td><td class="l sub">${esc(s.coverage)}</td><td class="l sub">${esc(s.frequency)} · ${esc(s.history_from)}</td><td class="l sub">${esc(s.access)}</td><td class="l">${esc(s.automatable)}</td><td class="l sub">${esc(s.tos_note)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">지수 목록 없음</div>';
}

// 클라우드 GPU 정가 — AWS·Azure·OCI 공식 가격 API + Lambda 공개 가격표(collect/cloudgpu.py)
function cloudGpu(g) {
  const C = (S.data.cloudgpu || {}).series || {}, U = (S.data.cloudgpu || {});
  const all = Object.entries(C).map(([k, v]) => { const [prov, gpu, region, term, sku] = k.split('|'); const pts = Object.entries(v.points || {}).sort((a, b) => a[0].localeCompare(b[0])); return {k, prov, gpu, region, term, sku, pts, basis: v.basis, src: v.source, from: v.effective_from}; }).filter(s => s.pts.length);
  if (!all.length) { $('#t-cloudgpu').innerHTML = '<div class="empty">data/cloudgpu.json 없음 — 전체 갱신 후 표시</div>'; return; }
  const GS = ['H100', 'H200', 'B200', 'B300', 'GB200', 'A100 80GB', 'A100', 'MI300X'].filter(x => all.some(s => s.gpu === x));
  g = g || S.cloudGpu || 'H100'; S.cloudGpu = g;
  $('#seg-cloudgpu').innerHTML = GS.map(x => `<button data-g="${esc(x)}" class="${x === g ? 'on' : ''}">${esc(x)}</button>`).join('');
  $('#seg-cloudgpu').querySelectorAll('button').forEach(b => b.onclick = () => cloudGpu(b.dataset.g));
  // 대표 시리즈: 사업자·리전·조건별 1개(AWS H100은 p5.48xlarge 우선)
  const rows = all.filter(s => s.gpu === g && !(s.prov === 'AWS' && s.sku === 'p5.4xlarge'));
  const T = d => Date.parse(d);
  const xs = [...new Set(rows.flatMap(s => s.pts.map(p => p[0])))].sort();
  // 정가는 계단형: 다음 관측 전까지 직전 값을 유지(첫 관측 이전은 비움)
  const step = s => { let j = -1; return xs.map(d => { while (j + 1 < s.pts.length && s.pts[j + 1][0] <= d) j++; return j < 0 ? null : s.pts[j][1]; }); };
  const lineRows = rows.filter(s => s.term === '온디맨드' || s.term === 'Spot').sort((a, b) => a.prov.localeCompare(b.prov) || a.region.localeCompare(b.region));
  lineChart($('#c-cloudgpu'), {x: xs, yfmt: v => '$' + nf(v, 2), height: 240, labels: false, series: lineRows.slice(0, 10).map((s, i) => ({name: `${s.prov} ${s.region} ${s.term}`, color: col(i), values: step(s)}))});
  const chg = (s, days) => { const last = s.pts[s.pts.length - 1]; const t = T(last[0]) - days * 864e5; const prev = [...s.pts].reverse().find(p => T(p[0]) <= t); return prev ? (last[1] / prev[1] - 1) * 100 : null; };
  const order = {'AWS': 0, 'Azure': 1, 'OCI': 2, 'Lambda': 3};
  $('#t-cloudgpu').innerHTML = `<table class="wrap"><thead><tr><th class="l">사업자</th><th class="l">리전</th><th class="l">조건</th><th>$/GPU-시간</th><th>6개월</th><th>12개월</th><th class="l">관측 기간</th><th class="l">기준</th></tr></thead><tbody>${rows.sort((a, b) => (order[a.prov] ?? 9) - (order[b.prov] ?? 9) || a.region.localeCompare(b.region) || a.term.localeCompare(b.term)).map(s => { const l = s.pts[s.pts.length - 1], h = chg(s, 182), y = chg(s, 365); return `<tr><td class="l"><b>${esc(s.prov)}</b></td><td class="l">${esc(s.region)}</td><td class="l">${esc(s.term)}</td><td>$${nf(l[1], 2)}</td><td class="${sgn(h)}">${h == null ? '—' : pct(h, 0)}</td><td class="${sgn(y)}">${y == null ? '—' : pct(y, 0)}</td><td class="l sub">${esc(s.pts[0][0])} ~ ${esc(l[0])}${s.from ? ` · 현 가격 시작 ${esc(s.from)}` : ''}</td><td class="l sub">${esc(s.basis || '')}</td></tr>`; }).join('')}</tbody></table>`;
  const ko = all.filter(s => s.gpu === g && s.region.includes('한국') || (s.gpu === g && s.region === '서울'));
  const us = all.filter(s => s.gpu === g && s.prov === (ko[0] || {}).prov && s.term === (ko[0] || {}).term && s.region.startsWith('미국'));
  const prem = ko.length && us.length ? (ko[0].pts.at(-1)[1] / Math.min(...us.map(s => s.pts.at(-1)[1])) - 1) * 100 : null;
  $('#n-cloudgpu').innerHTML = `수집 ${esc(U.updated || '—')}${Object.keys(U.errors || {}).length ? ` · <span class="dn">실패: ${esc(Object.keys(U.errors).join(', '))}</span>` : ''}${prem != null ? ` · ${esc(g)} 한국 리전 프리미엄(${esc(ko[0].prov)} ${esc(ko[0].term)}, 미국 최저 대비) <b>${pct(prem, 0)}</b>` : ''} · AWS는 월별 공식 가격 버전(2024-06~ 소급), Azure·OCI는 일별, Lambda는 주 1회 · 정가(리스트 가격)이며 약정·협상 할인 미반영`;
}

// 국내 상면 현장 정가 표본 — manual/kr_colo_street.csv · 취득 경로 kr_colo_sources.csv
function krStreet() {
  const R = S.data.manual.kr_colo_street || [], SR = S.data.manual.kr_colo_sources || [];
  if (!R.length) { $('#t-krstreet').innerHTML = ''; return; }
  const kw = R.filter(r => r.implied_value && /kW/.test(r.implied_unit) && !/추가전력|파킹/.test(r.item)).sort((a, b) => +a.kw - +b.kw);
  const pub = R.filter(r => /나라장터|입찰|조달/.test(r.source));
  const row = r => `<tr><td class="l">${esc(r.buyer_or_operator)}</td><td class="l">${esc(r.item)}</td><td>${r.kw ? nf(+r.kw, 1) : '—'}</td><td>${r.amount_krw ? nf(+r.amount_krw / 1e4, 0) : '—'}</td><td><b>${r.implied_value ? nf(+r.implied_value / 1e3, 0) : '—'}</b></td><td class="l sub">${esc(r.date || '')} · ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)} <span class="tag">${esc(r.confidence)}</span></td></tr>`;
  // 나라장터 자동 수집(collect/procure.py) — 재공고는 같은 기관·공고명으로 묶어 최신 1건
  const PB = Object.values(S.data.procure?.bids || {}).filter(b => b.relevant);
  const grp = {}; PB.forEach(b => { const k = (b.dminsttNm || b.ntceInsttNm) + '|' + (b.bidNtceNm || '').replace(/입찰|재공고|공고|긴급|수의시담|[()\[\]]/g, '').replace(/\s+/g, ''); const nos = new Set([...(grp[k]?.nos || []), b.bidNtceNo]); if (!grp[k] || grp[k].bidNtceDt < b.bidNtceDt) grp[k] = {...b, nos}; else grp[k].nos = nos; });
  const PG = Object.values(grp).sort((a, b) => b.bidNtceDt.localeCompare(a.bidNtceDt));
  const byY = {}; PG.forEach(b => { const y = b.bidNtceDt.slice(0, 4), o = byY[y] ||= {n: 0, amt: 0}; o.n++; o.amt += +b.presmptPrce || 0; });
  const auto = PG.length ? `<h4 style="margin:14px 0 4px">나라장터 IDC 상면·코로케이션 공고 (자동, 주 1회)</h4><div class="sub">${Object.entries(byY).sort().map(([y, o]) => `${y}년 ${o.n}건 · 추정가격 합 ${nf(o.amt / 1e8, 1)}억원`).join(' / ')} · 추정가격은 VAT 제외·회선·이전·유지보수 포함 가능 · 랙 수·kW는 첨부 제안요청서 확인 필요 · ${esc(S.data.procure?.updated || '')}</div>
    <table class="wrap" style="margin-top:6px"><thead><tr><th class="l">공고일</th><th class="l">수요기관</th><th class="l">공고명</th><th>추정가격(백만원)</th><th class="l">계약방법</th><th class="l">첨부</th></tr></thead><tbody>${PG.slice(0, 40).map(b => `<tr><td class="l">${esc(b.bidNtceDt.slice(0, 10))}</td><td class="l">${esc(b.dminsttNm || b.ntceInsttNm)}</td><td class="l">${b.bidNtceDtlUrl ? `<a href="${esc(b.bidNtceDtlUrl)}" target="_blank" rel="noopener">${esc(b.bidNtceNm)}</a>` : esc(b.bidNtceNm)}${b.nos.size > 1 ? ` <span class="tag">재공고 ${b.nos.size - 1}</span>` : ''}</td><td>${b.presmptPrce ? nf(+b.presmptPrce / 1e6, 0) : '—'}</td><td class="l sub">${esc(b.cntrctCnclsMthdNm || '')}</td><td class="l sub">${[1, 2, 3].filter(i => b['ntceSpecDocUrl' + i] && /제안|과업|규격/.test(b['ntceSpecFileNm' + i] || '')).map(i => `<a href="${esc(b['ntceSpecDocUrl' + i])}" target="_blank" rel="noopener">${/제안/.test(b['ntceSpecFileNm' + i]) ? 'RFP' : '과업'}</a>`).join(' ')}</td></tr>`).join('')}</tbody></table>` : '';
  $('#t-krstreet').innerHTML = `<h4 style="margin:14px 0 4px">현장 정가 표본 — 공개 요금표·공공 조달</h4><div class="sub">리테일 랙 정가(회선·관제 포함, 규모 할인 없음)라 CBRE 평균(도매 포함)보다 높게 나온다 · 추가 전력 단가 16~20만원/kW는 산업용 전기 181.9원/kWh × PUE 1.4 ≈ 18.6만원과 비슷(전력 원가 전가)</div>
    <table class="wrap" style="margin-top:6px"><thead><tr><th class="l">사업자</th><th class="l">상품</th><th>kW</th><th>월 요금(만원)</th><th>천원/kW/월</th><th class="l">기준·출처</th></tr></thead><tbody>${kw.map(row).join('')}</tbody></table>
    <details class="more"><summary>공공 조달 계약 (${pub.length}건) · 취득 경로 (${SR.length})</summary>
    <table class="wrap" style="margin-top:8px"><thead><tr><th class="l">발주기관</th><th class="l">용역</th><th>kW</th><th>금액(만원)</th><th>천원/kW/월</th><th class="l">기준·출처</th></tr></thead><tbody>${pub.map(row).join('')}</tbody></table>
    <table class="wrap" style="margin-top:10px"><thead><tr><th class="l">경로</th><th class="l">측정 대상</th><th class="l">주기</th><th class="l">접근</th><th class="l">자동화</th></tr></thead><tbody>${SR.map(r => `<tr><td class="l">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)}</td><td class="l sub">${esc(r.measures)}</td><td class="l sub">${esc(r.frequency)}</td><td class="l sub">${esc(r.access)}</td><td class="l sub">${esc(r.automatable)} ${esc(r.tos_note || '')}</td></tr>`).join('')}</tbody></table></details>` + auto;
}

// 상면 임대료 대리지표
function dcProxy() {
  const Q = S.data.manual.dc_pricing_q || [], P = S.data.dcproxy || {};
  const ML = {mrr_per_cabinet: '캐비닛당 월 반복매출(MRR)', new_lease_rent: '신규 계약 임대료', cash_releasing_spread: '재계약 현금 임대료 변화', rental_reversion: '재계약 임대료 변화(리버전)', occupancy: '가동률', utilization: '가동률', idc_revenue: 'IDC 매출(반기)', gpu_list_price: 'GPU 시간당 정가', gpu_rental_index: 'GPU 실거래 지수(수동 확인)'};
  $('#t-dcq').innerHTML = `<table class="wrap"><thead><tr><th class="l">회사·지수</th><th class="l">시장</th><th class="l">지표</th><th>값</th><th class="l">단위</th><th>직전</th><th class="l">시점</th><th class="l" style="width:30%">비고</th></tr></thead><tbody>${Q.map(r => `<tr><td class="l"><a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.company)}</a></td><td class="l sub">${esc(r.market)}</td><td class="l">${esc(ML[r.metric] || r.metric)}<div class="sub">${esc(r.basis)}</div></td><td><b>${nf(+r.value, +r.value < 100 ? 1 : 0)}</b></td><td class="l sub">${esc(r.unit)}</td><td>${r.prior_value ? nf(+r.prior_value, +r.prior_value < 100 ? 1 : 0) + ` <span class="sub">${esc(r.prior_period)}</span>` : '—'}</td><td class="l">${esc(r.period)}</td><td class="l sub">${esc(r.note)}${r.confidence === 'L' ? ' <span class="tag">단일·수동</span>' : ''}</td></tr>`).join('')}</tbody></table>
    <div class="note">(O) 실제 계약 가격에 가장 가까운 신호는 <b>재계약 스프레드·리버전</b>(DLR >1MW +26.3%, Keppel +16%, NTT DC +11.7%, Digital Core +23%) — 대형 블록·아시아에서 가격 상승이 가장 강함. 리테일(Equinix MRR/캐비닛 +3~7%)은 완만. GPU 시간당 가격은 AI 수요 선행 신호지만 무료 자동 수집 가능한 것은 정가뿐(Ornn·Vast.ai는 약관상 자동 수집 금지, Silicon Data는 계정 필요).</div>`;
  const ST = P.stocks || {}, keys = ['EQIX', 'DLR', 'IRM', 'AJBU.SI', 'NTDU.SI', 'DCRU.SI', 'NXT.AX'].filter(t => ST[t]?.points);
  const end = keys.map(t => Object.keys(ST[t].points).sort().at(-1)).sort().at(-1) || todayKST(), start = addMonths(end.slice(0, 8) + '01', -12);
  const xs = [...new Set(keys.flatMap(t => Object.keys(ST[t].points).filter(d => d >= start)))].sort();
  const rb = t => { const p = ST[t].points, ds = Object.keys(p).sort().filter(d => d >= start), b = p[ds[0]]; let lastV = null; return xs.map(d => { if (p[d] != null) lastV = p[d] / b * 100; return d >= ds[0] ? lastV : null; }); };
  lineChart($('#c-dcstk'), {x: xs, yfmt: v => nf(v, 0), height: 220, base: 100, labels: false, series: keys.map((t, i) => ({name: ST[t].name, color: col(i), values: rb(t)}))});
  const ser = obj => Object.entries(obj || {}).sort().filter(e => e[0] >= addMonths(todayKST().slice(0, 8) + '01', -12));
  const jt = ser(P.jepx?.tokyo), js = new Map(ser(P.jepx?.system));
  lineChart($('#c-jepx'), {x: jt.map(e => e[0]), yfmt: v => nf(v, 0), height: 220, labels: false, series: [{name: '도쿄 에리어', color: col(1), values: jt.map(e => e[1])}, {name: '시스템가(DA-24)', color: col(3), values: jt.map(e => js.get(e[0]) ?? null)}]});
  const pj = ser(P.pjm?.points);
  lineChart($('#c-pjm'), {x: pj.map(e => e[0]), yfmt: v => '$' + nf(v, 0), height: 220, labels: false, series: [{name: 'PJM West RT 피크', color: col(2), values: pj.map(e => e[1])}]});
  const chg = (t, m) => { const p = ST[t]?.points || {}, ds = Object.keys(p).sort(), d = ds.at(-1); if (!d) return null; const t0 = addMonths(d.slice(0, 8) + '01', -m), d0 = ds.filter(x => x <= d.slice(0, 8) + d.slice(8) && x >= t0)[0]; return d0 ? (p[d] / p[d0] - 1) * 100 : null; };
  $('#t-dcstk').innerHTML = `<table><thead><tr><th class="l">종목</th><th>종가</th><th>1개월</th><th>1년</th><th>EV/EBITDA</th><th class="l">기준일</th></tr></thead><tbody>${Object.entries(ST).map(([t, v]) => { const ds = Object.keys(v.points || {}).sort(), d = ds.at(-1), ev = Object.entries(v.ev_ebitda || {}).sort().at(-1); const c1 = chg(t, 1), c12 = chg(t, 12); return `<tr><td class="l">${esc(v.name)} <span class="sub">${esc(t)}</span></td><td>${d ? nf(v.points[d], v.points[d] < 20 ? 2 : 1) + ' <span class="sub">' + esc(v.currency || '') + '</span>' : '—'}</td><td class="${sgn(c1)}">${pct(c1)}</td><td class="${sgn(c12)}">${pct(c12)}</td><td>${ev ? nf(ev[1], 1) + 'x' : '—'}</td><td class="l sub">${esc(d || '')}</td></tr>`; }).join('')}</tbody></table>
    <div class="note">주가·EV/EBITDA는 Yahoo(일별, GDS EV/EBITDA는 통화 혼재로 제외) · JEPX: 일본 전력거래소 스팟(30분 → 일평균) · PJM: EIA·ICE PJM West Hub(북버지니아 인접, 인도일 기준) · ${esc(P.updated || '')}${Object.keys(P.errors || {}).length ? ' · 수집 실패: ' + esc(Object.keys(P.errors).join(', ')) : ''}</div>`;
}

// 토큰 수요 vs 효율
function tokEff() {
  const M = S.data.manual.token_eff || [], A = S.data.tokeff?.series || {};
  const lastM = id => M.filter(r => r.series === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const D = [['decomp_token_growth_yoy', '토큰 처리량 증가', '구글 전체 6.7x · OpenRouter 6.4x · Doubao 9.4x · 구글 API 4.6x(연율)'],
    ['decomp_energy_per_token_decline_yoy', '토큰당 에너지 하락', '하드웨어 연 ~1.6x × 소프트웨어·서빙 1.5~2.4x (범위 2~5x)'],
    ['decomp_implied_ai_energy_demand_growth_yoy', '→ AI 전력 수요 증가(추정)', '= 토큰 증가 ÷ 에너지 하락 (범위 0.9~4.7x)'],
    ['decomp_observed_ai_chip_power_growth_yoy', '검증: 실제 AI 칩 설치 전력', 'Epoch 8.3 → 17.9GW(칩 TDP) · NVIDIA DC 매출도 2.17x']];
  $('#tok-kpi').innerHTML = `<div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))">${D.map(([id, lab, foot]) => { const r = lastM(id); return `<div class="kpi"><div class="lab">${esc(lab)}</div><div class="val">${r ? nf(+r.value, 1) + 'x' : '—'}</div><div class="chg">${esc(r?.date || '')} · YoY</div><div class="foot">${esc(foot)}</div></div>`; }).join('')}</div>
    <div class="note">(O) 현재는 사용량 증가가 효율 개선을 앞선다(Jevons) — 효율화는 MW 수요를 줄이기보다 GPU당 전력·랙 밀도를 높임(H100 700W → GB300 1,400W, GPU당 토큰 약 4배). 통신사 AIDC의 핵심은 GPU 수가 아니라 MW·고밀도 냉각 역량. 리스크: 토큰 증가율 둔화(구글 50x → 6.7x)와 효율 가속(Rubin 10x 주장) → 비율이 1에 근접하면 MW 수요 둔화. 가정: 가동률·학습/추론 비중 일정(추론 비중 상승 시 실제 효율 이득은 더 작음).</div>`;
  const mw = Object.entries(A.epoch_ai_chip_cum_power_mw?.points || {}).sort();
  lineChart($('#c-tokmw'), {x: mw.map(e => e[0]), yfmt: v => nf(v / 1000, 1) + 'GW', height: 230, series: [{name: 'AI 칩 누적 전력', color: col(0), values: mw.map(e => +e[1])}]});
  if (mw.length > 4) { const [d, v] = mw.at(-1), v0 = (A.epoch_ai_chip_cum_power_mw.points || {})[addMonths(d.slice(0, 8) + '01', -12).slice(0, 7) + d.slice(7)]; const pr = mw.find(e => e[0] <= addMonths(d.slice(0, 8) + '01', -11) && e[0] >= addMonths(d.slice(0, 8) + '01', -13)); $('#c-tokmw').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">${esc(d)} ${nf(+v / 1000, 1)}GW${pr ? ` · 1년 전 ${nf(+pr[1] / 1000, 1)}GW → ${nf(+v / +pr[1], 2)}x` : ''} · ${esc(A.epoch_ai_chip_cum_h100e ? 'H100 환산 ' + nf(+Object.values(A.epoch_ai_chip_cum_h100e.points).at(-1), 1) + '백만 장' : '')}</div>`); }
  const PS = [['price_gpt4_level_mmlu_blended', 'GPT-4 수준 최저가'], ['list_price_openai_frontier_blended', 'OpenAI 프런티어 정가'], ['list_price_anthropic_frontier_blended', 'Anthropic 프런티어 정가'], ['list_price_google_flash_blended', 'Google Flash 정가']];
  const px = [...new Set(PS.flatMap(([id]) => M.filter(r => r.series === id).map(r => r.date)))].sort();
  const orp = Object.entries(A.openrouter_median_blended_price?.points || {}).sort();
  lineChart($('#c-tokprice'), {x: [...new Set([...px, ...orp.map(e => e[0])])].sort(), yfmt: v => '$' + (10 ** v < 1 ? (10 ** v).toFixed(2) : nf(10 ** v, 0)), height: 230, labels: false,
    series: [...PS.map(([id, n], i) => { const m = new Map(M.filter(r => r.series === id).map(r => [r.date, Math.log10(+r.value)])); return {name: n, color: col(i), values: [...new Set([...px, ...orp.map(e => e[0])])].sort().map(d => m.get(d) ?? null)}; }),
      {name: 'OpenRouter 유료 모델 중앙값', color: col(4), values: [...new Set([...px, ...orp.map(e => e[0])])].sort().map(d => { const v = orp.find(e => e[0] === d)?.[1]; return v != null ? Math.log10(+v) : null; })}]});
  const GEN = ['h100', 'h200', 'b200', 'gb200', 'gb300', 'mi355x'], lp = id => { const p = Object.entries(A[id]?.points || {}).sort(); return p.length ? +p.at(-1)[1] : null; };
  const gx = GEN.filter(g => lp('mlperf_llama2_70b_99_tok_s_' + g) != null);
  barChart($('#c-tokmlperf'), {x: gx.map(g => g.toUpperCase()), yfmt: v => nf(v, 0), height: 230, series: [{name: 'Llama2-70B 토큰/s', color: col(2), values: gx.map(g => lp('mlperf_llama2_70b_99_tok_s_' + g))}]});
  const F = ['google_gemini_wh_per_median_prompt', 'google_gemini_energy_per_prompt_decline_12m', 'openai_chatgpt_wh_per_query', 'iea_wh_per_query_text_gen', 'iea_wh_per_query_agentic', 'mlperf_llama2_70b_tokens_per_joule_h100', 'mlperf_llama2_70b_tokens_per_joule_b200', 'nvidia_gb300_vs_hopper_throughput_per_mw', 'nvidia_rubin_vs_blackwell_cost_per_token', 'iea_dc_electricity_twh', 'iea_dc_electricity_twh_proj', 'iea_ai_focused_dc_electricity_growth', 'gartner_agentic_task_inference_cost_change_2028', 'kr_nvidia_gpu_supply_plan', 'kr_260k_gpu_it_power_mw_est', 'kr_gov_gpu_total_incl_nacc_b200e', 'kt_token_factory_gpu_efficiency_gain', 'lguplus_tokens_per_gpu_gain', 'skt_ax_k2_throughput_gain_vs_k1'];
  $('#t-tokfacts').innerHTML = `<table class="wrap"><thead><tr><th class="l">지표</th><th>값</th><th class="l">단위</th><th class="l">기준</th><th class="l">비고</th></tr></thead><tbody>${F.map(id => { const r = lastM(id); return r ? `<tr><td class="l"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source_title.slice(0, 40))}</a><div class="sub">${esc(id)}</div></td><td>${nf(+r.value, +r.value < 10 ? 2 : 0)}</td><td class="l sub">${esc(r.unit)}</td><td class="l">${esc(r.date)}</td><td class="l sub">${esc(r.note.slice(0, 90))}</td></tr>` : ''; }).join('')}</tbody></table>`;
}

// 한국(수도권) 상면 임대료 변화
function krRents() {
  const R = (S.data.manual.dc_rents || []).filter(r => r.market === 'Seoul'), K = S.data.manual.aidc_kpi || [];
  const yv = r => { const m = /^(\d{4})(H([12]))?$/.exec(r.period) || /^([1-4])Q(\d{2})$/.exec(r.period); if (!m) return null; return r.period.includes('Q') ? `20${m[2]}-${String(m[1] * 3 - 1).padStart(2, '0')}-01` : `${m[1]}-${m[3] === '1' ? '04' : m[3] === '2' ? '10' : '07'}-01`; };
  const rent = R.filter(r => r.metric === 'rent_kw_month' && !/리테일|랙 정가/.test(r.basis + r.size_band) && !isNaN(+r.value)).sort((a, b) => yv(a).localeCompare(yv(b)));
  barChart($('#c-krrent'), {x: rent.map(r => r.period), xfmt: q => q + (/추정|추론/.test(rent.find(x => x.period === q)?.note + rent.find(x => x.period === q)?.basis) ? '(E)' : ''), yfmt: v => nf(v / 1000, 0), height: 190,
    series: [{name: '평균 상면 임대료', color: col(0), values: rent.map(r => +r.value)}]});
  const vac = R.filter(r => r.metric === 'vacancy' && /C&W/.test(r.source) && !isNaN(+r.value)).sort((a, b) => yv(a).localeCompare(yv(b)));
  lineChart($('#c-krvac'), {x: vac.map(yv), yfmt: v => nf(v, 0) + '%', height: 190, labels: false, series: [{name: 'C&W 수도권 코로 공실', color: col(1), values: vac.map(r => +r.value)}]});
  const sup = (m) => K.filter(r => r.company === 'Market-Seoul' && r.metric === m && /C&W/.test(r.basis) && !isNaN(+r.value));
  const hs = [...new Set([...sup('operating_mw'), ...sup('pipeline_mw')].map(r => r.period))].sort((a, b) => (a.slice(1) + a[0]).localeCompare(b.slice(1) + b[0]));
  barChart($('#c-krsup'), {x: hs, yfmt: v => nf(v, 0), height: 190, series: [{name: '운영(IT MW)', color: col(2), values: hs.map(h => +sup('operating_mw').find(r => r.period === h)?.value || null)}, {name: '건설·계획', color: col(3), values: hs.map(h => +sup('pipeline_mw').find(r => r.period === h)?.value || null)}]});
  const g = (c, m, per) => K.find(r => r.company === c && r.metric === m && (!per || r.period === per));
  const gab = R.find(r => /가비아/.test(r.source) && r.metric === 'rent_kw_month');
  const ROWS = [
    ['임대료 수준', '2019 약 14만 → 2025 약 25만원/kW/월 (+79%, CBRE "70% 이상") · 2022~25 연평균 +10.1% · H2 2025 이후 신규 계약 +10~20%(CBRE APAC) → 2026H1 27.5~30만(추정)', 'F / (추정)'],
    ['계약 구조', '고정 임대료 → 연간 인상(escalation) 조항으로 전환 추세(CBRE APAC 2026-05) · 리테일 정가도 인상: 가비아 풀랙 월 110만→115.5만원(+5.0%, 하프랙 +6.7%, 2026-01-02, 사유 "수도권 상면 부족")' + (gab ? ` — kW 환산 ${nf(+gab.value / 1000, 0)}천원(전력 2.2kW 포함, 도매 평균과 비교 불가)` : ''), 'F(단일출처 포함)'],
    ['수요(흡수)', `공실 9%(2023말) → 6%(2024말) → 6.6~6.9%(2025) → <b>1.1%(1H26)</b> · 신규 공급 선임대율 99.7%(2024)·99.4%(2025, CBRE) · 1H26 순흡수 약 ${nf(+g('Market-Seoul', 'net_absorption_mw')?.value, 0)}MW(추정)`, 'F / (추정)'],
    ['공급', `운영 520MW(2H24) → 663MW(1H26, C&W) · 건설·계획 638 → 921MW(2H25) · CBRE 예정 1,412MW(2028년 수도권 1,450MW+) · 기존 시설에서 2MW 초과 확보 곤란(CBRE 1Q26)`, 'F'],
    ['공급 제약', '수도권 계통영향평가 최종 승인 10/522건(1.9%, 2024-08~2026-03) · 산업용 전기요금 105.5(2021) → 181.9원/kWh(2025, +72%, 2026 동결) · 건설비 US$9.5 → 10.6/W(2025→26, C&W, +11.5%)', 'F'],
    ['가치 평가', '서울 DC cap rate 5.25~6.0%(CBRE 1Q26, 단일) · 하남(맥쿼리) IT MW당 28.9십억원 · 개발 yield on cost 9~10%(C&W)', 'F(일부 L)'],
    ['해외 대비', '서울 약 $176(2025, 환율 1,422원) vs 도쿄 $280 · 싱가포르 $403 · 북버지니아 $213(CBRE 250–500kW 호가, 1Q26) — 기준 상이로 방향성만', '(추정)'],
  ];
  $('#t-krrent').innerHTML = `<table class="wrap" style="table-layout:fixed;width:100%"><colgroup><col style="width:14%"><col style="width:74%"><col style="width:12%"></colgroup><tbody>${ROWS.map(([k, v, t]) => `<tr><td class="l"><b>${esc(k)}</b></td><td class="l">${v}</td><td class="l sub">${esc(t)}</td></tr>`).join('')}</tbody></table>
  <div class="note">(O) <b>2026~27년은 임대인 우위</b>: 공실 1%대·전력 승인 병목·건설비 상승으로 신규 공급이 늦어져, 수도권 전력을 이미 확보한 사업자(통신3사·기존 코로)의 재계약·신규 단가에 유리. 다만 ① 장기 고정·연 2% 내외 인상 계약 비중이 커 시장가 상승의 실적 반영은 시차, ② 하이퍼스케일 대형 계약은 단가가 낮고, ③ 대형 AIDC(울산·해남·새만금 등)는 지방·장기 앵커 계약이라 수도권 단가를 그대로 적용하기 어려움, ④ 2027~28년 파이프라인(1.4GW+) 준공 시 공실 반등 → <b>가격결정력은 2026~27년이 정점일 가능성</b>. 통신3사 AIDC 매출에서 단가 기여와 용량 기여는 공개 자료로 분리 불가 — IR 확인 항목.</div>`;
}

// 상면 임대료 국가 비교
function dcRents() {
  const R = S.data.manual.dc_rents || [];
  if (!R.length) { $('#t-rent').innerHTML = '<div class="empty">manual/dc_rents.csv 없음</div>'; return; }
  const pd = p => { let m; if ((m = /^(\d{4})H([12])$/.exec(p))) return `${m[1]}-${m[2] === '1' ? '04' : '10'}-01`; if ((m = /^([1-4])Q(\d{2})$/.exec(p))) return `20${m[2]}-${String(m[1] * 3 - 1).padStart(2, '0')}-01`; if ((m = /^(\d{4})Q([1-4])$/.exec(p))) return `${m[1]}-${String(m[2] * 3 - 1).padStart(2, '0')}-01`; if (/^\d{4}$/.test(p)) return `${p}-07-01`; if (/^\d{4}-\d{2}$/.test(p)) return p + '-01'; return null; };
  const MK = ['Seoul', 'Tokyo', 'Osaka', 'Singapore', 'Northern Virginia', 'US Primary'], NM = {Seoul: '서울(수도권)', Tokyo: '도쿄', Osaka: '오사카', Singapore: '싱가포르', 'Northern Virginia': '북버지니아', 'US Primary': '미국 주요시장 평균'};
  const usd = R.filter(r => r.metric === 'rent_kw_month_usd' && pd(r.period) && !isNaN(+r.value));
  // 시장별 대표 기준 1개(행이 가장 많은 basis+size_band)만 선으로 — 기준 혼재 방지
  const excl = r => /전망|forecast|리테일|retail|랙 정가/i.test(r.basis + r.size_band + r.note);   // 전망치·리테일 정가는 대표 기준에서 제외
  const score = r => (/250.?500/.test(r.size_band) ? 2 : 0) + (/CBRE/.test(r.source) ? 1 : 0);
  const rep = m => { const c = {}; usd.filter(r => r.market === m && !excl(r)).forEach(r => { const k = r.basis + '|' + r.size_band; c[k] = (c[k] || 0) + 1 + score(r) * 3; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const mk = [...new Set([...MK.filter(m => usd.some(r => r.market === m)), ...usd.map(r => r.market)])];
  const ser = mk.map((m, i) => { const k = rep(m), rows = usd.filter(r => r.market === m && r.basis + '|' + r.size_band === k); return {m, k, pts: new Map(rows.map(r => [pd(r.period), +r.value]))}; }).filter(x => x.k);
  const xs = [...new Set(ser.flatMap(s => [...s.pts.keys()]))].sort();
  lineChart($('#c-rent'), {x: xs, yfmt: v => '$' + nf(v, 0), height: 260, labels: false, series: ser.map((s, i) => ({name: NM[s.m] || s.m, color: col(i), values: xs.map(d => s.pts.get(d) ?? null)}))});
  const repK = Object.fromEntries(ser.map(x => [x.m, x.k]));
  const last = (m, met) => R.filter(r => r.market === m && r.metric === met && pd(r.period) && !isNaN(+r.value) && !excl(r) && (met === 'rent_kw_month_usd' ? r.basis + '|' + r.size_band === repK[m] : met === 'rent_kw_month' ? !/DC Byte|hyperscale|하이퍼스케일/.test(r.basis + r.size_band) : true)).sort((a, b) => pd(a.period).localeCompare(pd(b.period))).at(-1);
  $('#t-rent').innerHTML = `<table class="wrap"><thead><tr><th class="l">시장</th><th>현지통화</th><th>USD/kW/월</th><th class="l">기준</th><th class="l">전력</th><th>공실</th><th>YoY</th><th class="l">시점·출처</th></tr></thead><tbody>${mk.map(m => {
    const u = last(m, 'rent_kw_month_usd'), l = last(m, 'rent_kw_month'), v = last(m, 'vacancy'), y = last(m, 'rent_yoy'), b = u || l;
    return `<tr><td class="l"><b>${esc(NM[m] || m)}</b></td><td>${l ? nf(+l.value, 0) + ' <span class="sub">' + esc(l.currency) + (l.period !== b?.period ? ' · ' + esc(l.period) : '') + (/추정/.test(l.note) ? ' (추정)' : '') + '</span>' : '—'}</td><td>${u ? '$' + nf(+u.value, 0) : '—'}</td><td class="l sub">${esc(b ? (b.basis + (b.size_band ? ' · ' + b.size_band : '')) : '')}</td><td class="l sub">${esc(b?.power_included || '')}</td><td>${v ? nf(+v.value, 1) + '%' : '—'}</td><td class="${sgn(+y?.value)}">${y ? pct(+y.value) + (/누적|since|이후|추정|CAGR/i.test(y.note + y.basis) ? '<span class="sub">*</span>' : '') : '—'}</td><td class="l sub">${esc(b?.period || '')} · ${b?.source_url ? `<a href="${esc(b.source_url)}" target="_blank" rel="noopener">${esc(b.source)}</a>` : esc(b?.source || '')}${b?.confidence === 'L' ? ' <span class="tag">단일출처</span>' : ''}</td></tr>`; }).join('')}</tbody></table>
    <div class="note">선 그래프는 시장별 대표 기준 1개(${ser.map(s => `${NM[s.m] || s.m}: ${esc(s.k.replace('|', ' · '))}`).join(' / ')})만 연결 · 아시아 호가는 대체로 전력 별도, 미국은 기준별 상이 · 환율 환산값은 (추정) · YoY의 *는 전년 대비가 아닌 기간 누적·추정치(예: 서울 'H2 2025 이후 10~20%') · 리테일 랙 정가(가비아 등)·연말 전망치는 비교 기준에서 제외</div>`;
}

function aidcInvest() {
  const K = S.data.manual.aidc_kpi || [], C = S.data.manual.aidc_checklist || [];
  const CO = [['SKT', 'SKT AI DC', 0], ['kt cloud', 'KT · kt cloud', 1], ['LGU+', 'LGU+ AIDC', 2]];
  const qd = q => { const m = /^(\d)Q(\d\d)$/.exec(q); return m ? `20${m[2]}-${String(m[1] * 3 - 2).padStart(2, '0')}-01` : null; };
  const rv = c => K.filter(r => r.company === c && r.metric === 'aidc_revenue' && qd(r.period)).map(r => ({d: qd(r.period), v: +r.value, basis: r.basis}));
  const yo = (c, q) => K.find(r => r.company === c && r.metric === 'aidc_revenue_yoy' && r.period === q);
  const xs = [...new Set(CO.flatMap(([c]) => rv(c).map(r => r.d)))].sort();
  const last = c => rv(c).sort((a, b) => a.d.localeCompare(b.d)).at(-1);
  const share = (c, q) => K.find(r => r.company === c && r.metric === 'aidc_share_of_revenue' && r.period === q);   // 매출과 같은 분기만
  const mk = (c, n, i) => { const l = last(c), q = l && `${Math.ceil(+l.d.slice(5, 7) / 3)}Q${l.d.slice(2, 4)}`, y = q && yo(c, q), sh = q && share(c, q);
    return `<div class="kpi"><div class="lab">${esc(n)} 매출 (${esc(q || '—')})</div><div class="val">${l ? nf(l.v, 1) : '—'}<span class="sub"> 십억원</span></div><div class="chg">YoY <b class="${sgn(+y?.value)}">${y ? pct(+y.value) : '—'}</b>${sh ? ` · 연결 비중 ${esc(sh.value)}%` : ''}</div><div class="foot">${esc((y?.note || l?.basis || '').slice(0, 60))}</div></div>`; };
  const V = (c, m) => K.find(r => r.company === c && r.metric === m);
  const vac = K.filter(r => r.company === 'Market-Seoul' && r.metric === 'vacancy' && /C&W/.test(r.basis) && !isNaN(+r.value)).sort((a, b) => (a.period.slice(2) + a.period[0]).localeCompare(b.period.slice(2) + b.period[0])).at(-1);
  $('#aidc-inv').innerHTML = `<h2>투자 관점 — 이익·밸류를 움직이는 변수</h2>
  <div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))">${CO.map(([c, n, i]) => mk(c, n, i)).join('')}
    <div class="kpi"><div class="lab">수도권 코로케이션 시장 (${esc(vac?.period || '—')})</div><div class="val">공실 ${esc(vac?.value || '—')}%</div><div class="chg">임대료 25만원/kW/월(2025, 전력 별도) · 산업용 전기 181.9원/kWh(2025)</div><div class="foot">C&W·CBRE·KEPCO · 수도권 계통평가 승인 1.9%</div></div></div>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1fr 1.2fr">${card('3사 AIDC 매출 (분기)', '십억원 · 회사 IR 부문 매출 · <b>SKT는 AI DC 정의 3회 변경(2024→2025→2026 기준)</b> — 기준이 다른 분기 간 비교 주의 · kt cloud는 클라우드·D&B 포함·내부거래 미제거', '<div id="c-aidcrev"></div>')}
    ${card('밸류에이션 기준점', 'EV/EBITDA(상장사는 FY26E·10/29~30, NEXTDC는 FY27E, Chindata·AirTrunk는 거래 시점) · 국내 거래 MW당 가격(십억원 — 지분가치/EV·IT/수전 기준 혼재, 행별 비고 참조) · 회사별 SOTP는 마진 가정 의존(L)', '<div id="t-aidcval"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>한국(수도권) 상면 임대료 변화</h3><div class="sub">KRW/kW/월 · CBRE Korea 수도권 평균(호가/실거래·규모 구간 미표기, 전력 별도 추정) · 공실·공급은 C&W 수도권 코로케이션 · 2022~24 연도별 임대료는 공개 자료 없음 · manual/dc_rents.csv · aidc_kpi.csv</div>
    <div class="grid3" style="margin-top:8px"><div><div class="sub" style="margin-bottom:4px">평균 상면 임대료 (천원/kW/월)</div><div id="c-krrent"></div></div><div><div class="sub" style="margin-bottom:4px">공실률 (%)</div><div id="c-krvac"></div></div><div><div class="sub" style="margin-bottom:4px">운영 용량 vs 공급 파이프라인 (MW)</div><div id="c-krsup"></div></div></div>
    <div id="t-krrent" style="margin-top:10px"></div><div id="t-krstreet"></div></section>
  <section class="card" style="margin-top:12px"><h3>데이터센터 상면 임대료 — 한국·미국·일본·싱가포르</h3><div class="sub">USD/kW/월 · 시장 보고서(CBRE·JLL·C&W 등) 공표치 · <b>기준이 시장마다 다름</b>(호가/실거래, 도매/소매, 전력 포함 여부) — 표의 기준 열 확인 · manual/dc_rents.csv</div>
    <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 1.25fr"><div id="c-rent"></div><div id="t-rent" style="overflow:auto"></div></div></section>
  <section class="card" style="margin-top:12px"><h3>상면 임대료 대리지표 — 분기 실거래 공시 · 일별 시장·원가 신호</h3><div class="sub">공개된 일별 상면 임대료 시계열은 없음 → <b>수준 판단은 분기 공시·반기 보고서</b>, <b>방향 경보는 일별 대리지표</b>(DC 리츠 주가·EV/EBITDA, 지역 도매 전력가) · 자동: collect/dcproxy.py(일별) · 분기: manual/dc_pricing_q.csv</div>
    <div id="t-dcq" style="margin-top:8px;overflow:auto"></div>
    <div class="grid3" style="margin-top:12px"><div><div class="sub" style="margin-bottom:4px">DC 리츠·운영사 주가 (1년 전 = 100)</div><div id="c-dcstk"></div></div><div><div class="sub" style="margin-bottom:4px">일본 JEPX 도쿄 에리어 일평균 (엔/kWh)</div><div id="c-jepx"></div></div><div><div class="sub" style="margin-bottom:4px">미국 PJM West 실시간 피크 (USD/MWh, 2~3주 지연)</div><div id="c-pjm"></div></div></div>
    <div id="t-dcstk" style="margin-top:8px;overflow:auto"></div></section>
  <section class="card" style="margin-top:12px"><h3>GPU 컴퓨팅 가격 지수 (USD/GPU-시간)</h3><div class="sub">지수마다 방법론(온디맨드 정가·스팟 실거래·1년 약정·마켓 호가)이 달라 같은 GPU라도 수준이 다르다 → 수준보다 <b>방향</b>을 본다 · 자동: GetDeploying(주간, CC BY 4.0)·Akash(일별 스냅샷) · 수동: Silicon Data·Ornn·SemiAnalysis 등은 약관상 자동 수집 금지라 제공사 발표·보도 인용치만 기록(manual/compute_price.csv) · CME(Silicon Data)·ICE(Ornn) GPU 선물은 CFTC 승인 대기</div>
    <div class="grid2" style="margin-top:8px"><div><div class="sub"><b>H100 — 지수 간 비교</b> (최근 24개월, 관측점 사이 선형 보간)</div><div id="c-gpuidx"></div></div><div><div class="sub"><b>GPU 세대별 — GetDeploying 온디맨드 중앙값</b></div><div id="c-gpugen"></div></div></div>
    <div id="t-gpuidx" style="overflow:auto;margin-top:8px"></div><div class="sub" id="n-gpuidx" style="margin-top:4px"></div>
    <div class="row" style="justify-content:space-between;margin-top:14px"><h4 style="margin:0">클라우드 사업자 정가 — AWS·Azure·OCI 공식 가격 API · Lambda 공개 가격표</h4><div class="seg" id="seg-cloudgpu"></div></div>
    <div class="sub">8GPU 인스턴스 시간당 정가 ÷ GPU 수 · 미국·한국 리전 비교 · Spot은 Azure 변동 호가 · 하이퍼스케일러 정가는 네오클라우드·마켓 지수보다 높게 형성(약정 할인 미반영)</div>
    <div class="grid2" style="margin-top:6px;grid-template-columns:1fr 1.25fr"><div id="c-cloudgpu"></div><div id="t-cloudgpu" style="overflow:auto"></div></div>
    <div class="sub" id="n-cloudgpu" style="margin-top:4px"></div>
    <details class="more"><summary>지수 목록 · 접근 조건 · 약관</summary><div id="t-gpusrc" style="overflow:auto;margin-top:8px"></div></details></section>
  <section class="card" style="margin-top:12px"><h3>LLM 토큰 단가 지수 (USD/100만 토큰)</h3><div class="sub">토큰 단가를 지수로 추적하는 곳: <b>블룸버그 터미널에 Silicon Data 지수(SDLLMTK)</b>가 있고, 인베스팅닷컴에는 없음(2026-12-24 확인) · 사용량 가중 평균 단가라서 가격 인하뿐 아니라 어떤 모델을 많이 쓰는지(믹스)에 따라 움직임 · manual/token_price.csv · 터미널에서 manual/bloomberg_gpu.xlsx를 새로고침하면 일별 값으로 대체됨</div>
    <div class="kpis" id="k-tokpx" style="margin-top:8px"></div>
    <div class="grid2" style="margin-top:10px;grid-template-columns:1fr 1.35fr"><div><div class="sub"><b>지수별 추이</b> (관측점 사이 선형 보간)</div><div id="c-tokpx"></div></div><div id="t-tokpx" style="overflow:auto"></div></div>
    <div class="note" style="margin-top:8px">(F) 혼합 지수 SDLLMTK는 2026년 5월 고점(2.03~2.12, 추정) 이후 하락해 12월 22일 0.84로 8월 저점(0.97)을 밑돈다. 같은 기간 독점 모델 지수 SDLLMCS는 11월 12일 1.92 → 12월 12일 2.67(+39%)로 올랐고, Silicon Data는 상승분 대부분을 고가 신모델로의 사용 이동으로 설명한다(동일 모델 가격은 +6.6%). 기업이 실제 낸 단가(Ramp)는 3월 1.15 → 10월 0.52.<br>
      (O) 세 계열은 정의가 다르다 — 정가(위 '토큰 수요 vs 효율'의 프런티어 정가 연 1.88배 하락), 사용량 가중 단가(SDLLMTK·SDLLMCS), 캐싱·할인 반영 실효 단가(Ramp). 혼합 지수 하락은 저가·오픈 모델로 물량이 옮겨간 결과일 수 있어 단가만으로 AIDC 수요를 판단하기 어렵다. GPU 임대가(위 지수)와 토큰 물량 증가율을 함께 봐야 하며, 토큰 단가가 내리는데 GPU 임대가가 버티면 물량 증가가 단가 하락을 흡수하고 있다는 뜻이다.</div>
    <div id="t-toksrc" style="overflow:auto"></div></section>
  <section class="card" style="margin-top:12px"><h3>투자 체크리스트 (12개)</h3><div class="sub">값: 2Q26 또는 최신 · (F) 공시·2곳 이상 / (추정)·(추론)·(L) 표시 · MW당 매출은 코로·클라우드·GPU 매출이 섞여 산출하지 않음 · manual/aidc_checklist.csv · 원자료 aidc_kpi.csv</div>
    <div style="overflow:auto"><table class="wrap" style="table-layout:fixed;min-width:980px"><colgroup><col style="width:12%"><col style="width:14%"><col style="width:17%"><col style="width:17%"><col style="width:17%"><col style="width:17%"><col style="width:6%"></colgroup>
    <thead><tr><th class="l">지표</th><th class="l">왜 중요한가</th><th class="l">SKT</th><th class="l">KT</th><th class="l">LGU+</th><th class="l">시장·비교</th><th class="l">주기</th></tr></thead><tbody>
    ${C.map(r => `<tr><td class="l"><b>${esc(r.no)}. ${esc(r.metric)}</b></td><td class="l sub">${esc(r.why)}</td><td class="l">${esc(r.skt)}</td><td class="l">${esc(r.kt)}</td><td class="l">${esc(r.lgu)}</td><td class="l sub">${esc(r.market)}</td><td class="l sub">${esc(r.update)}</td></tr>`).join('')}</tbody></table></div>
    <div class="note">(O) ① 3사 모두 DC 단독 EBITDA 미공시 — kt cloud는 영업이익률 6.6%만 확인(EBITDA·D&A 미공시)이라 SOTP의 EBITDA 마진 30~40% 가정은 검증 불가 → 마진 가정에 대한 민감도 확인 필요. ② 공실 1%대·전력 인허가 병목의 공급자 우위 시장 → MW를 확보하고 선임대까지 끝낸 자산(LGU+ 파주·SKT 울산)이 가격결정력 보유. ③ GPUaaS는 회수기간이 내용연수와 비슷 → GPU를 직접 보유한 SKT가 코로·DBO 중심 KT·LGU+보다 리스크 큼. ④ 가치 확인 순서: SK호라이즌 종결(1Q27) → KT 재공시(2027-04) → LGU+(이벤트 없음).</div></section>`;
  const sk = rv('SKT'), sk26 = r => /2026/.test(r.basis);
  const SR = [{name: 'SKT AI DC (2024·2025 기준)', color: col(0), values: xs.map(d => sk.find(r => r.d === d && !sk26(r))?.v ?? null)}, {name: 'SKT AI DC (2026 기준)', color: css('--s8'), values: xs.map(d => sk.find(r => r.d === d && sk26(r))?.v ?? null)},
    ...CO.slice(1).map(([c, n, i]) => ({name: n, color: col(i), values: xs.map(d => rv(c).find(r => r.d === d)?.v ?? null)}))];
  barChart($('#c-aidcrev'), {x: xs, xfmt: qlabel, yfmt: v => nf(v, 0), height: 230, series: SR});
  const comps = K.filter(r => r.metric === 'ev_ebitda'), deals = K.filter(r => ['deal_price_per_mw', 'equity_value_per_mw', 'ev_per_mw'].includes(r.metric));
  safe('krrent', krRents, '#t-krrent');
  safe('krstreet', krStreet, '#t-krstreet');
  safe('rent', dcRents, '#t-rent');
  safe('dcproxy', dcProxy, '#t-dcq');
  safe('gpuidx', computeIdx, '#t-gpuidx');
  safe('tokpx', tokenPrice, '#t-tokpx');
  safe('cloudgpu', () => cloudGpu(), '#t-cloudgpu');
  $('#t-aidcval').innerHTML = `<table><thead><tr><th class="l">상장 DC</th><th>EV/EBITDA</th><th class="l">기준</th></tr></thead><tbody>${comps.map(r => `<tr><td class="l">${esc(r.company)}</td><td>${esc(r.value)}x</td><td class="l sub">${esc(r.period)} · ${esc(r.note.slice(0, 40))}</td></tr>`).join('')}</tbody></table>
    <table style="margin-top:8px"><thead><tr><th class="l">국내 거래</th><th>MW당(십억원)</th><th class="l">비고</th></tr></thead><tbody>${deals.map(r => `<tr><td class="l">${esc(r.company)} <span class="sub">${esc(r.period)}</span></td><td>${esc(r.value)}</td><td class="l sub">${esc({equity_value_per_mw: '지분가치/MW · ', ev_per_mw: 'EV/MW · '}[r.metric] || '')}${esc(r.basis.slice(0, 48))} · ${esc(r.confidence)}</td></tr>`).join('')}</tbody></table>`;
}

// AIDC 현황·실적 추정 — IT로드 MW → 연도별 실적 → 사업모델 (manual/aidc_est.csv · aidc_unit_econ.csv · aidc_peer_sites.csv)
function aidcEst() {
  const R = S.data.manual.aidc_est || [], U = S.data.manual.aidc_unit_econ || [], P = S.data.manual.aidc_peer_sites || [];
  const el = $('#aidc-est'); if (!R.length) { el.innerHTML = ''; return; }
  const houses = [...new Set(R.map(r => r.house))].filter(h => h !== '자체 MW모델');
  if (!houses.includes(S.aeHouse)) S.aeHouse = houses.includes('신영증권') ? '신영증권' : houses[0];
  const H = S.aeHouse, TEL = ['SKT', 'KT', 'LGU+'], ALL = ['SKT', 'KT', 'LGU+', '삼성SDS', 'LG CNS', '현대오토에버'];
  const MODES = ['통신3사', '6사 비교', ...ALL];
  if (!MODES.includes(S.aeCo)) S.aeCo = '통신3사';
  const mode = S.aeCo, cos = mode === '통신3사' ? TEL : mode === '6사 비교' ? ALL : [mode], single = cos.length === 1;
  const YS = [2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034], YT = [2026, 2027, 2028, 2029, 2030];
  const BIZ = ['콜로(자체)', 'DBO·운영', '마스터리스', 'SPC·소유', 'GPUaaS', 'CPU클라우드', '혼합(GPUaaS+콜로)', '구축(SI)', '플랫폼'];
  const bcol = b => b === '합계 차이' ? css('--muted') : col(BIZ.indexOf(b) < 0 ? 9 : BIZ.indexOf(b));
  const rows = (h, c, m) => R.filter(r => r.house === h && r.company === c && r.metric === m);
  const tot = (h, c, m, y) => { const r = rows(h, c, m).find(r => r.leaf === 'T' && +r.year === y); return r ? +r.value : null; };
  const leaves = (c, m) => rows(H, c, m).filter(r => r.leaf === 'Y' && r.in_total === 'Y');
  const excl = (c, m) => rows(H, c, m).filter(r => r.leaf !== 'T' && r.in_total === 'N');
  const ccol = c => col(ALL.indexOf(c));
  // 세그먼트(또는 사업모델) 스택 + 하우스 합계와의 차이
  const stack = (c, m, key) => {
    const L = leaves(c, m), names = [...new Set(L.map(r => r[key]))];
    if (key === 'biz_model') names.sort((a, b) => BIZ.indexOf(a) - BIZ.indexOf(b));
    const ser = names.map((n, i) => ({name: n, color: key === 'biz_model' ? bcol(n) : col(i), values: YS.map(y => { const v = L.filter(r => r[key] === n && +r.year === y).reduce((s, r) => s + +r.value, 0); return v || null; })}));
    const diff = YS.map((y, i) => { const t = tot(H, c, m, y); if (t == null) return null; const s = ser.reduce((a, x) => a + (x.values[i] || 0), 0); return Math.abs(t - s) > Math.max(0.5, Math.abs(t) * 0.01) ? +(t - s).toFixed(1) : null; });
    if (diff.some(v => v != null)) ser.push({name: '합계 차이', color: css('--muted'), values: diff});
    return ser;
  };
  const exNote = (c, m, y = 2030) => { const X = excl(c, m).filter(r => +r.year === y && +r.value); return X.length ? `합계 제외(${y}): ` + X.map(r => `${esc(r.segment)} ${nf(+r.value, 0)} — ${esc(r.note)}`).join(' · ') : ''; };
  const opm = (c, y, h = H) => { const rv = tot(h, c, 'revenue', y), op = tot(h, c, 'op', y); return rv ? op / rv * 100 : null; };
  const hanaOn = houses.includes('하나증권');
  el.innerHTML = `<h2>AIDC 현황·실적 추정 — IT로드 MW → 연도별 실적 → 사업모델</h2>
  <div class="sub" style="margin:-4px 0 8px">${esc(H)} AIDC 실적추정(${esc(rows(H, 'SKT', 'revenue')[0]?.as_of || '')}) · IT로드 MW 기준 · 십억원 · 연결 합계는 하우스 정의(비연결·지분법·중복 용량은 '합계 제외'로 별도 표기) · 하우스 가정치이며 회사 가이던스 아님(O) · manual/aidc_est.csv · aidc_unit_econ.csv · aidc_peer_sites.csv<br>
  하나증권 AIDC 현황: ${hanaOn ? '반영됨 — 하우스 선택으로 비교' : '<b>[미확보]</b> 로컬·메일·드라이브·웹에서 원자료를 찾지 못함 → aidc_est.csv / aidc_peer_sites.csv에 house=하나증권 행 추가 시 하우스 비교 자동 표시'}</div>
  <div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:8px"><div class="seg" id="ae-co">${MODES.map(m => `<button data-m="${esc(m)}" class="${m === mode ? 'on' : ''}">${esc(m)}</button>`).join('')}</div>${houses.length > 1 ? `<div class="seg" id="ae-h">${houses.map(h => `<button data-h="${esc(h)}" class="${h === H ? 'on' : ''}">${esc(h)}</button>`).join('')}</div>` : ''}</div>
  <div class="kpis" style="grid-template-columns:repeat(${Math.min(cos.length, 6)},minmax(0,1fr))">${cos.map(c => { const o26 = tot(H, c, 'capa_op', 2026), o30 = tot(H, c, 'capa_op', 2030), r30 = tot(H, c, 'revenue', 2030), p30 = tot(H, c, 'op', 2030);
    return `<div class="kpi"><div class="lab">${esc(c)} 가동 IT MW 2026→2030</div><div class="val">${nfx(o26)}→${nfx(o30)}</div><div class="chg">매출 ${nfx(r30)} · OP ${nfx(p30)} (OPM ${nfx(opm(c, 2030), 1)}%) · 2030E</div><div class="foot">총 Capa 2030 ${nfx(tot(H, c, 'capa_total', 2030))}MW</div></div>`; }).join('')}</div>
  <h3 style="margin:14px 0 6px">① IT로드 MW — 기말 총 Capa · 가동 Capa</h3>
  <div class="grid2">${card(single ? `${mode} 기말 총 Capa (세그먼트)` : '기말 총 Capa (MW)', single ? 'IT로드 MW · 세그먼트 누적 · 회색=하우스 합계와 차이(소계만 공개·합계 정의 차이)' : 'IT로드 MW · 하우스 합계', '<div id="c-ae-cap"></div>')}${card(single ? `${mode} 가동 Capa (세그먼트)` : '가동 Capa (MW)', single ? '램프업 반영(신규 DC 1년차 30%·2년차 70% 등 하우스 가정) · 매출 인식 기준 MW' : '램프업 반영 · 매출 인식 기준 MW', '<div id="c-ae-op"></div>')}</div>
  <div class="sub" id="n-ae-cap" style="margin-top:4px"></div>
  <h3 style="margin:14px 0 6px">② 연도별 실적 추정</h3>
  <div class="grid2">${card(single ? `${mode} 매출 — 사업모델별` : 'AIDC 매출 (연결)', '십억원' + (single ? ' · 세그먼트를 사업모델로 묶어 누적' : ' · 하우스 연결 합계'), '<div id="c-ae-rev"></div>')}${card(single ? `${mode} 영업이익 — 사업모델별` : 'AIDC 영업이익 (연결)', '십억원', '<div id="c-ae-opi"></div>')}</div>
  <div class="sub" id="n-ae-rev" style="margin-top:4px"></div>
  <section class="card" style="margin-top:12px"><h3>${single ? `${esc(mode)} 세그먼트별 추정` : '회사별 추정 요약'}</h3><div class="sub">${single ? '십억원·MW · 굵게=하우스 합계 · 회색 행=합계 제외(비연결·지분법·중복)' : `십억원 · 가동 MW · OPM · ${TEL.some(c => cos.includes(c)) ? '<b>자체 MW모델(2026-12-09 Base)</b>은 IR AIDC 매출 기준 + 신규 MW 램프업 — 정의 차이로 수준 비교는 참고용' : ''}`}</div><div id="t-ae" style="overflow:auto;margin-top:6px"></div></section>
  <h3 style="margin:14px 0 6px">③ 사업모델 기준 — 100MW당 손익 · MW당 단가 · 믹스</h3>
  <div class="grid2" style="grid-template-columns:1.15fr 1fr">${card('사업모델별 100MW 손익 (하우스 가정)', '십억원 · IT로드 100MW 풀가동 연간 · ( ) 매출 대비 · CAPEX는 토지 포함 · Epoch AI·C&W 원가 구성 인용', '<div id="t-ae-ue" style="overflow:auto"></div>')}${card(single ? `${mode} 사업모델 믹스 (2030E)` : '사업모델 믹스 — 영업이익 (2030E)', single ? '매출·영업이익 비중 · 합계 포함 세그먼트 기준' : '회사별 영업이익 중 사업모델 비중 · 합계 포함 세그먼트 기준', '<div id="t-ae-mix" style="overflow:auto"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>MW당 연매출 가정 (십억원/MW·년) · 영업이익률</h3><div class="sub">콜로 2030년까지 연 3% 인상(전기료 제외) · GPUaaS는 GPU 사용료 · 플랫폼은 거래액 대비 2.5% · 하우스 가정(O)</div><div id="t-ae-rpm" style="overflow:auto;margin-top:6px"></div></section>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1fr 1.3fr">${card('AI 인프라 사업가치 (2031F)', '2031F 순이익 × P/E(하우스) · SKT 호라이즌은 지분율 할인 · 시가총액 2026-11-24 · 십억원', '<div id="t-ae-val" style="overflow:auto"></div>')}<section class="card"><h3>국내기업 DC 사업장 현황</h3><div class="sub">수전/IT로드 MW · 개소(예정) · 소유형태(자체/DBO/임차) · 2028.10 = 2028년 10월 · 하우스 정리 자료(기사·회사 공시 인용, 출처 열) — 지도(dc_sites.csv)와 별도</div><div id="t-ae-site" style="overflow:auto;max-height:420px;margin-top:6px"></div></section></div>`;
  el.querySelectorAll('#ae-co button').forEach(b => b.onclick = () => { S.aeCo = b.dataset.m; aidcEst(); });
  el.querySelectorAll('#ae-h button').forEach(b => b.onclick = () => { S.aeHouse = b.dataset.h; aidcEst(); });
  const yl = y => String(y).slice(2) + (y >= 2026 ? 'E' : '');
  // ① MW
  if (single) {
    barChart($('#c-ae-cap'), {x: YS, xfmt: yl, stacked: true, height: 240, yfmt: v => nf(v, 0), series: stack(mode, 'capa_total', 'segment')});
    barChart($('#c-ae-op'), {x: YS, xfmt: yl, stacked: true, height: 240, yfmt: v => nf(v, 0), series: stack(mode, 'capa_op', 'segment')});
    $('#n-ae-cap').innerHTML = [exNote(mode, 'capa_total'), exNote(mode, 'capa_op')].filter(Boolean).join('<br>');
  } else {
    barChart($('#c-ae-cap'), {x: YS, xfmt: yl, height: 240, yfmt: v => nf(v, 0), series: cos.map(c => ({name: c, color: ccol(c), values: YS.map(y => tot(H, c, 'capa_total', y))}))});
    barChart($('#c-ae-op'), {x: YS, xfmt: yl, height: 240, yfmt: v => nf(v, 0), series: cos.map(c => ({name: c, color: ccol(c), values: YS.map(y => tot(H, c, 'capa_op', y))}))});
    $('#n-ae-cap').innerHTML = 'SKT 총 Capa는 SK하이퍼(2031년 2GW 가정, DBO 운영분) 포함 — 2029년 이후 규모 차이의 대부분 · KT 마스터리스(2031년 800MW) 포함 · GPU클라우드 등 중복 용량은 제외';
  }
  // ② 실적
  if (single) {
    barChart($('#c-ae-rev'), {x: YS, xfmt: yl, stacked: true, height: 240, yfmt: v => nf(v, 0), series: stack(mode, 'revenue', 'biz_model')});
    barChart($('#c-ae-opi'), {x: YS, xfmt: yl, stacked: true, height: 240, yfmt: v => nf(v, 0), series: stack(mode, 'op', 'biz_model')});
    $('#n-ae-rev').innerHTML = [exNote(mode, 'revenue'), exNote(mode, 'op')].filter(Boolean).join('<br>');
    const segs = [...new Map(rows(H, mode, 'revenue').concat(rows(H, mode, 'capa_op')).map(r => [r.segment, r])).values()];
    const order = [...new Set(rows(H, mode, 'capa_total').concat(rows(H, mode, 'revenue')).map(r => r.segment))];
    const line = (m, s) => { const rr = rows(H, mode, m).filter(r => r.segment === s); if (!rr.length) return ''; const r0 = rr[0], T = r0.leaf === 'T', N = r0.in_total === 'N';
      return `<tr style="${T ? 'font-weight:600;border-top:1px solid var(--line)' : ''}${N ? ';color:var(--muted)' : ''}"><td class="l">${esc({capa_total: '총 Capa', capa_op: '가동 MW', capex: 'CAPEX', revenue: '매출', op: '영업이익', ni: '순이익'}[m])}</td><td class="l">${r0.leaf === 'N' ? '└ ' : ''}${esc(s)}</td><td class="l sub">${esc(r0.biz_model)}</td>${YS.map(y => { const v = rr.find(r => +r.year === y); return `<td>${v ? nf(+v.value, m.startsWith('capa') ? 0 : 0) : ''}</td>`; }).join('')}<td class="l sub" style="white-space:normal;min-width:160px">${esc(r0.note)}</td></tr>`; };
    $('#t-ae').innerHTML = `<table><thead><tr><th class="l">항목</th><th class="l">세그먼트</th><th class="l">사업모델</th>${YS.map(y => `<th>${yl(y)}</th>`).join('')}<th class="l">비고</th></tr></thead><tbody>${['capa_total', 'capa_op', 'revenue', 'op', 'ni', 'capex'].map(m => order.map(s => line(m, s)).join('')).join('')}
      <tr style="font-weight:600;border-top:2px solid var(--line)"><td class="l">OPM</td><td class="l">합계</td><td></td>${YS.map(y => `<td>${nfx(opm(mode, y), 1)}${opm(mode, y) != null ? '%' : ''}</td>`).join('')}<td></td></tr>
      <tr><td class="l">매출/가동MW</td><td class="l">합계</td><td></td>${YS.map(y => { const r = tot(H, mode, 'revenue', y), m = tot(H, mode, 'capa_op', y); return `<td>${r && m ? nf(r / m, 2) : ''}</td>`; }).join('')}<td class="l sub">십억원/MW · GPUaaS·클라우드 비중이 높을수록 상승</td></tr></tbody></table>`;
  } else {
    barChart($('#c-ae-rev'), {x: YS, xfmt: yl, height: 240, yfmt: v => nf(v, 0), series: cos.map(c => ({name: c, color: ccol(c), values: YS.map(y => tot(H, c, 'revenue', y))}))});
    barChart($('#c-ae-opi'), {x: YS, xfmt: yl, height: 240, yfmt: v => nf(v, 0), series: cos.map(c => ({name: c, color: ccol(c), values: YS.map(y => tot(H, c, 'op', y))}))});
    $('#n-ae-rev').innerHTML = cos.map(c => exNote(c, 'revenue')).filter(Boolean).map(s => s).join('<br>');
    const hs = [H, ...(houses.filter(h => h !== H)), '자체 MW모델'];
    const trs = cos.flatMap(c => hs.filter(h => rows(h, c, 'revenue').length).map((h, k) => `<tr style="${k ? 'color:var(--ink2)' : 'border-top:1px solid var(--line)'}"><td class="l">${k ? '' : `<b>${esc(c)}</b>`}</td><td class="l sub">${esc(h)}</td>
      ${YT.map(y => `<td>${nfx(tot(h, c, 'capa_op', y))}</td>`).join('')}${YT.map(y => `<td>${nfx(tot(h, c, 'revenue', y))}</td>`).join('')}${YT.map(y => `<td>${nfx(tot(h, c, 'op', y))}</td>`).join('')}${[2027, 2030].map(y => `<td>${opm(c, y, h) != null ? nf(opm(c, y, h), 1) + '%' : '—'}</td>`).join('')}</tr>`));
    $('#t-ae').innerHTML = `<table><thead><tr><th class="l" rowspan="2">회사</th><th class="l" rowspan="2">추정</th><th colspan="5">가동 MW</th><th colspan="5">매출</th><th colspan="5">영업이익</th><th colspan="2">OPM</th></tr><tr>${[0, 1, 2].map(() => YT.map(y => `<th>${yl(y)}</th>`).join('')).join('')}<th>27E</th><th>30E</th></tr></thead><tbody>${trs.join('')}</tbody></table>`;
  }
  // ③ 사업모델 단위경제
  const UM = ['콜로(자체)', 'SPC·소유', 'DBO·운영', 'GPUaaS'];
  const u = (m, it) => U.find(r => r.house === H && r.model === m && r.item === it && !r.year);
  const IT = [['revenue', '매출'], ['da', '감가상각비'], ['lease', '임차료(소유주에 지급)'], ['power', '전력·통신비'], ['dc_opex', 'DC 운영비(외주)'], ['sga', '유지보수·인건비·판관비'], ['op', '영업이익'], ['interest', '이자비용'], ['ni', '순이익'], ['ebitda', 'EBITDA']];
  const cell = r => r ? `${nf(+r.value, 0)}${r.ratio !== '' && r.ratio != null && !['revenue'].includes(r.item) ? ` <span class="sub">(${nf(+r.ratio * 100, 0)}%)</span>` : ''}` : '—';
  const capex = m => U.find(r => r.house === H && r.model === m && r.item === 'capex_100mw');
  $('#t-ae-ue').innerHTML = `<table><thead><tr><th class="l">100MW·연</th>${UM.map(m => `<th><span style="color:${bcol(m)}">■</span> ${esc(m)}</th>`).join('')}</tr></thead><tbody>
    ${IT.map(([k, lab]) => `<tr style="${['op', 'ni'].includes(k) ? 'font-weight:600' : ''}"><td class="l">${lab}</td>${UM.map(m => `<td>${cell(u(m, k))}</td>`).join('')}</tr>`).join('')}
    <tr><td class="l">CAPEX(100MW)</td>${UM.map(m => { const c = capex(m === 'GPUaaS' ? 'GPUaaS' : m === '콜로(자체)' || m === 'SPC·소유' ? '콜로(자체)' : null); return `<td>${m === 'DBO·운영' ? '<span class="sub">자산 없음</span>' : c ? nf(+c.value, 0) + (m === 'GPUaaS' ? ' <span class="sub">(서버)</span>' : ' <span class="sub">(시설·토지)</span>') : '—'}</td>`; }).join('')}</tr>
    <tr><td class="l">영업이익/CAPEX</td>${UM.map(m => { const o = u(m, 'op'), c = capex(m === 'GPUaaS' ? 'GPUaaS' : '콜로(자체)'); return `<td>${m === 'DBO·운영' ? '—' : o && c ? nf(+o.value / +c.value * 100, 1) + '%' : '—'}</td>`; }).join('')}</tr></tbody></table>
    <div class="note" style="margin-top:6px">${UM.map(m => `<b>${esc(m)}</b>: ${esc(u(m, 'revenue')?.note || '')}`).join('<br>')}<br>(O) 같은 100MW라도 GPUaaS는 매출 5배·영업이익 4.3배, CAPEX 2.6배 → OP/CAPEX 7.6%로 콜로(4.6%)보다 높음. 다만 서버 내용연수 5년·부채 80% 전제라 이자 차감 후 순이익률 7%(콜로 17%), GPU 가격·가동률 가정에 민감. DBO는 자산 없이 OPM 6% 수준의 운영 수수료 구조, SPC(소유)는 OP/CAPEX 1.4%로 가장 낮음.</div>`;
  // 믹스
  const mixOf = (c, m, y = 2030) => { const L = leaves(c, m).filter(r => +r.year === y), t = L.reduce((s, r) => s + +r.value, 0); const g = {}; L.forEach(r => g[r.biz_model] = (g[r.biz_model] || 0) + +r.value); return {t, g}; };
  const bar = (share, colr) => `<span style="display:inline-block;width:${Math.max(0, Math.min(100, share)) * 0.9}px;height:9px;background:${colr};border-radius:2px;vertical-align:middle"></span>`;
  if (single) {
    const a = mixOf(mode, 'revenue'), b = mixOf(mode, 'op'), ks = BIZ.filter(k => a.g[k] || b.g[k]);
    $('#t-ae-mix').innerHTML = `<table><thead><tr><th class="l">사업모델</th><th>매출</th><th class="l">비중</th><th>영업이익</th><th class="l">비중</th><th>OPM</th></tr></thead><tbody>${ks.map(k => `<tr><td class="l"><span style="color:${bcol(k)}">■</span> ${esc(k)}</td><td>${nf(a.g[k] || 0, 0)}</td><td class="l">${bar((a.g[k] || 0) / a.t * 100, bcol(k))} ${nf((a.g[k] || 0) / a.t * 100, 0)}%</td><td>${nf(b.g[k] || 0, 0)}</td><td class="l">${bar((b.g[k] || 0) / b.t * 100, bcol(k))} ${nf((b.g[k] || 0) / b.t * 100, 0)}%</td><td>${a.g[k] ? nf((b.g[k] || 0) / a.g[k] * 100, 1) + '%' : '—'}</td></tr>`).join('')}<tr style="font-weight:600;border-top:1px solid var(--line)"><td class="l">합계</td><td>${nf(a.t, 0)}</td><td></td><td>${nf(b.t, 0)}</td><td></td><td>${a.t ? nf(b.t / a.t * 100, 1) + '%' : '—'}</td></tr></tbody></table>`;
  } else {
    const ks = BIZ.filter(k => cos.some(c => mixOf(c, 'op').g[k]));
    $('#t-ae-mix').innerHTML = `<table><thead><tr><th class="l">회사</th>${ks.map(k => `<th><span style="color:${bcol(k)}">■</span> ${esc(k)}</th>`).join('')}<th>OP 합</th></tr></thead><tbody>${cos.map(c => { const o = mixOf(c, 'op'); return `<tr><td class="l">${esc(c)}</td>${ks.map(k => `<td>${o.g[k] ? nf(o.g[k] / o.t * 100, 0) + '%' : ''}</td>`).join('')}<td>${nf(o.t, 0)}</td></tr>`; }).join('')}</tbody></table>
      <div class="note" style="margin-top:6px">(O) 통신3사 이익원 차이: SKT는 2029년 이후 SK하이퍼 DBO(2GW) 비중 확대, KT는 콜로·마스터리스·GPUaaS 분산, LGU+는 자체 콜로(평촌·파주) 중심. GPUaaS 비중이 높을수록 이익 규모·변동성 모두 큼.</div>`;
  }
  // MW당 단가 가정
  const rpmM = [...new Set(U.filter(r => r.house === H && r.item === 'rev_per_mw').map(r => r.model))];
  const ry = [2025, 2026, 2027, 2028, 2029, 2030, 2034];
  const gv = (m, it, y) => U.find(r => r.house === H && r.model === m && r.item === it && +r.year === y);
  $('#t-ae-rpm').innerHTML = `<table><thead><tr><th class="l">사업모델</th>${ry.map(y => `<th>${yl(y)}</th>`).join('')}<th>OPM 30E</th><th class="l">적용</th></tr></thead><tbody>${rpmM.map(m => `<tr><td class="l">${esc(m)}</td>${ry.map(y => { const r = gv(m, 'rev_per_mw', y); return `<td>${r ? nf(+r.value, 2) : ''}</td>`; }).join('')}<td>${gv(m, 'opm', 2030) ? nf(+gv(m, 'opm', 2030).value * 100, 1) + '%' : ''}</td><td class="l sub" style="white-space:normal">${esc(U.find(r => r.house === H && r.model === m && r.item === 'rev_per_mw')?.note || '')}</td></tr>`).join('')}</tbody></table>
    <div class="note" style="margin-top:6px">참고: 콜로 MW당 연 3.6십억원 = 약 30만원/kW/월(전력 포함). 대시보드 「한국(수도권) 상면 임대료」(CBRE, 전력 별도)와 기준 다름.</div>`;
  // 밸류
  const vr = (c, m) => rows(H, c, m);
  $('#t-ae-val').innerHTML = `<table><thead><tr><th class="l">회사</th><th class="l">구분</th><th>순이익 31F</th><th>P/E</th><th>가치</th><th>시총</th><th>시총 대비</th></tr></thead><tbody>${ALL.map(c => { const segs = vr(c, 'val_value'), mc = vr(c, 'mktcap')[0], sum = segs.reduce((s, r) => s + +r.value, 0);
    return segs.map((r, i) => { const ni = vr(c, 'val_ni').find(x => x.segment === r.segment), mu = vr(c, 'val_multiple').find(x => x.segment === r.segment), di = vr(c, 'val_discount').find(x => x.segment === r.segment);
      return `<tr style="${i ? '' : 'border-top:1px solid var(--line)'}${cos.includes(c) ? '' : ';color:var(--muted)'}"><td class="l">${i ? '' : esc(c)}</td><td class="l">${esc(r.segment)}${di && +di.value < 1 ? ` <span class="sub">×${nf(+di.value * 100, 0)}%</span>` : ''}</td><td>${nfx(ni ? +ni.value : null)}</td><td>${mu ? nf(+mu.value, 0) + 'x' : ''}</td><td>${nf(+r.value, 0)}</td><td>${i ? '' : nfx(mc ? +mc.value : null)}</td><td>${i ? '' : mc ? nf(sum / +mc.value * 100, 0) + '%' : ''}</td></tr>`; }).join(''); }).join('')}</tbody></table>
    <div class="note" style="margin-top:6px">(O) 하우스 가정: 2031F 순이익에 P/E 10x(호라이즌 32x) 일괄 적용 — 할인율·시점 조정 없음. SKT 비중이 큰 것은 SK하이퍼 2GW 가정 의존. 체크리스트의 EV/EBITDA 비교치와 함께 볼 것.</div>`;
  // 사업장
  const PS = P.filter(r => r.house === H || !H), pc = single ? [mode] : cos;
  const sumHead = c => { const r = PS.find(x => x.company === c); return r ? `${esc(c)} — 현재 IT ${nfx(+r.it_now || null, 1)}MW · 목표 ${nfx(+r.target || null)}MW${r.group_note ? ' · ' + esc(r.group_note) : ''}` : esc(c); };
  const others = [...new Set(PS.map(r => r.company))].filter(c => !pc.includes(c));
  const siteRows = c => PS.filter(r => r.company === c).map(r => `<tr><td class="l">${esc(r.site)}</td><td class="l">${esc(r.open)}</td><td>${r.mw_grid !== '' ? nf(+r.mw_grid, 1) : ''}</td><td>${r.mw_it !== '' ? nf(+r.mw_it, 1) : ''}</td><td class="l">${esc(r.ownership)}</td><td class="l sub" style="white-space:normal;min-width:180px">${esc(r.note)}</td><td class="l sub">${/^https?:/.test(r.source) ? `<a href="${esc(r.source)}" target="_blank" rel="noopener">링크</a>` : esc(r.source)}${r.source2 ? ' · ' + esc(r.source2) : ''}</td></tr>`).join('');
  const tblS = c => `<tr><td class="l" colspan="7" style="font-weight:600;padding-top:8px">${sumHead(c)}</td></tr>${siteRows(c)}`;
  $('#t-ae-site').innerHTML = `<table><thead><tr><th class="l">센터</th><th class="l">개소/예정</th><th>수전 MW</th><th>IT MW</th><th class="l">소유</th><th class="l">비고</th><th class="l">출처</th></tr></thead><tbody>${pc.map(tblS).join('')}</tbody></table>
    ${others.length ? `<details class="more"><summary>기타 사업자 (${others.map(esc).join(' · ')})</summary><table style="margin-top:6px"><tbody>${others.map(tblS).join('')}</tbody></table></details>` : ''}`;
}

// AI 수요 지표 (구 AI 백본 프록시) — AIDC 탭
function ixCapacity() {   // IX 회원 포트 용량 — 통신사 탭 유선 트래픽
  const AT = S.data.aitraffic || {}, AM = S.data.manual.ai_traffic || [];
  const pdb = Object.entries(AT.peeringdb || {}).sort(), ixs = ['KINX', 'DE-CIX FRA', 'AMS-IX', 'LINX LON1'];
  const kseed = AM.filter(r => r.series === 'kinx_ix_member_port_capacity').map(r => [r.date, +r.value]);
  const kmap = new Map([...kseed, ...pdb.map(([d, v]) => [d, v.KINX?.gbps])]), kx = [...kmap.keys()].sort();
  lineChart($('#c-ixcap'), {x: kx, yfmt: v => nf(v, 0), height: 200, series: [{name: 'KINX', color: col(0), values: kx.map(d => kmap.get(d))}]});
  if (pdb.length) { const [d, v] = pdb.at(-1); $('#c-ixcap').insertAdjacentHTML('afterend', `<table style="margin-top:6px"><thead><tr><th class="l">IX (${esc(d)})</th><th>포트 용량(Gbps)</th><th>포트</th><th>회원망</th></tr></thead><tbody>${ixs.map(n => `<tr><td class="l">${esc(n)}</td><td>${nf(v[n]?.gbps, 0)}</td><td>${nf(v[n]?.ports)}</td><td>${nf(v[n]?.nets)}</td></tr>`).join('')}</tbody></table>`); }
}
function aiBackbone() {
  const W = S.data.wired || {};
  {
  const AT = S.data.aitraffic || {}, AM = S.data.manual.ai_traffic || [];
  const calQm = d => calQ(addDays(d, -45));
  const bk = Object.entries(AT.revenue || {}).filter(([, r]) => r.basket);
  const bq = {}; bk.forEach(([n, r]) => Object.entries(r.q || {}).forEach(([d, v]) => { (bq[calQm(d)] ||= {})[n] = v; }));
  const bqs = Object.keys(bq).sort().filter(q => Object.keys(bq[q]).length === bk.length).slice(-12);
  barChart($('#c-aibask'), {x: bqs, xfmt: q => q.slice(4) + "'" + q.slice(2, 4), stacked: true, yfmt: v => nf(v, 0), height: 230, series: bk.map(([n], k) => ({name: n, color: col(k), values: bqs.map(q => bq[q][n] ?? null)}))});
  if (bqs.length > 4) { const sum = q => Object.values(bq[q] || {}).reduce((a, b) => a + b, 0), q1 = bqs.at(-1), q0 = `${+q1.slice(0, 4) - 1}${q1.slice(4)}`; $('#c-aibask').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">${q1} 합계 ${nf(sum(q1), 1)}십억달러 · YoY ${bq[q0] ? pct((sum(q1) / sum(q0) - 1) * 100) : '—'} · 참고 NVIDIA ${nf(Object.values(AT.revenue?.NVIDIA?.q || {}).at(-1), 1)} · Cisco ${nf(Object.values(AT.revenue?.Cisco?.q || {}).at(-1), 1)}</div>`); }
  const tk = AM.filter(r => r.series === 'google_api_tokens_per_min').sort((a, b) => a.date.localeCompare(b.date));
  barChart($('#c-tok'), {x: tk.map(r => r.date), xfmt: ym, yfmt: v => nf(v, 0), height: 230, series: [{name: 'Google API 토큰(십억/분)', color: col(0), values: tk.map(r => +r.value)}]});
  if (tk.length > 1) $('#c-tok').insertAdjacentHTML('beforebegin', `<div class="note" style="margin:0 0 4px">${esc(tk.at(-1).date)} ${nf(+tk.at(-1).value, 0)}B/분 · 첫 공시(${esc(tk[0].date)}, ${nf(+tk[0].value, 0)}B) 대비 ${nf(+tk.at(-1).value / +tk[0].value, 1)}배</div>`);
  const AIL = [['google_api_tokens_per_min', 'Google API 토큰/분'], ['google_tokens_month_all_surfaces', 'Google 월간 토큰(전 제품)'], ['doubao_tokens_per_day', 'ByteDance Doubao 일 토큰'], ['china_national_tokens_per_day', '중국 전체 일 토큰(국가데이터국)'],
    ['openrouter_tokens_per_request_top20', 'OpenRouter 요청당 토큰(상위 20모델)'], ['cloudflare_ai_agent_daily_requests_yoy', 'Cloudflare AI 에이전트 일 요청 YoY'], ['cloudflare_http_requests_per_sec_avg', 'Cloudflare 평균 HTTP 요청'], ['cloudflare_crawler_req_share_ai_training', 'AI 학습 크롤러 비중(크롤러 중)'],
    ['imperva_automated_share_web_traffic_2025', '자동화(봇) 웹 트래픽 비중'], ['cisco_hyperscaler_ai_infra_orders_fy26', 'Cisco 하이퍼스케일러 AI 수주(FY26)'], ['nvidia_networking_revenue_q', 'NVIDIA 네트워킹 분기 매출'], ['ciena_cloud_provider_share_revenue', 'Ciena 클라우드 고객 매출 비중'],
    ['equinix_interconnection_revenue_q', 'Equinix 인터커넥션 분기 매출'], ['lumen_pcf_deals_cumulative', 'Lumen PCF(사설 광망) 계약 누적'], ['telegeography_intl_bandwidth', '국제 대역폭(TeleGeography)'], ['decix_global_traffic_year_2025', 'DE-CIX 전체 연간 교환량'],
    ['amsix_traffic_year_2025', 'AMS-IX 연간 교환량'], ['ericsson_mobile_traffic_month', '세계 모바일 트래픽(Ericsson)'], ['skt_aidc_revenue_q', 'SKT AIDC 분기 매출'], ['lguplus_aidc_revenue_q', 'LGU+ AIDC 분기 매출']];
  const latestOf = id => AM.filter(r => r.series === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  $('#t-ai').innerHTML = `<table><thead><tr><th class="l">지표</th><th>값</th><th class="l">단위</th><th class="l">기준</th><th class="l">비고</th></tr></thead><tbody>${AIL.map(([id, lab]) => { const r = latestOf(id); return r ? `<tr><td class="l"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(lab)}</a></td><td>${nf(+r.value, +r.value < 100 ? 1 : 0)}</td><td class="l sub">${esc(r.unit)}</td><td class="l">${esc(r.date)}</td><td class="l sub">${esc(r.note)}</td></tr>` : ''; }).join('')}</tbody></table>`; }
}

// ───────── 라우팅·갱신 ─────────
// 별도 모듈(fresh.js 갱신 일정 · signals.js 투자 신호판)을 탭 화면에 끼워 넣는다. 모듈이 없거나 오류가 나도 본 화면은 그대로 둔다.
function extras(tab, v) {
  const top = v.querySelector('h1 + .sub') || v.querySelector('h1');
  const slot = (id, where) => { const d = document.createElement('div'); d.id = id; if (where === 'end' || !top) v.appendChild(d); else top.after(d); return d; };
  try { if (typeof renderSignals === 'function' && (tab === 'trade' || tab === 'aidc')) renderSignals(slot('x-signals'), tab); } catch (e) { console.error('signals', e); }
  try { if (typeof renderSignals === 'function' && tab === 'home') renderSignals(slot('x-signals', 'end'), 'home'); } catch (e) { console.error('signals', e); }
  try { if (typeof renderMacro === 'function' && tab === 'trade') { const h = [...v.querySelectorAll('h2')].find(x => /고객 통신사 Capex/.test(x.textContent)); const d = document.createElement('div'); d.id = 'x-macro'; h ? h.before(d) : v.appendChild(d); renderMacro(d); } } catch (e) { console.error('macro', e); }
  try { if (typeof renderTransport === 'function' && tab === 'trade') { const h = [...v.querySelectorAll('h2')].find(x => /고객 통신사 Capex/.test(x.textContent)); const d = document.createElement('div'); d.id = 'x-transport'; h ? h.before(d) : v.appendChild(d); renderTransport(d); } } catch (e) { console.error('transport', e); }
  try { if (typeof renderFreshness === 'function' && (tab === 'home' || tab === 'appendix')) renderFreshness(slot('x-fresh'), tab); } catch (e) { console.error('fresh', e); }
}
const VIEWS = {home: renderHome, industry: renderIndustry, trade: renderTrade, aidc: renderAidc, space: v => typeof renderSpace === 'function' ? renderSpace(v) : (v.innerHTML = '<div class="empty">space.js 로드 실패</div>'), policy: renderPolicy, appendix: renderAppendix};
function render() {
  if (!S.data) return;   // 데이터 도착 전 hashchange로 호출되는 경우(로드 완료 후 다시 그림)
  S.tab =(location.hash.slice(1) || 'home').split('?')[0]; S.tab = {dcmap: 'aidc', spectrum: 'industry', data: 'appendix'}[S.tab] || S.tab; if (!VIEWS[S.tab]) S.tab = 'home';
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === S.tab));
  const st = S.data.status;
  $('#upd').textContent = `시세 ${S.data.snapshot?.updated || '—'} · 업황 ${S.data.industry?.updated || '—'}`;
  const y = scrollY; hideTip();
  try { VIEWS[S.tab]($('#view')); } catch (e) { $('#view').innerHTML = `<div class="empty">화면 오류: ${esc(e.message)}</div>`; console.error(e); }
  extras(S.tab, $('#view'));
  scrollTo(0, y);
}
async function load() {
  S.data = await loadStaticData();
  render(); busy(S.data.refreshing);
}
let pollT, startT;
function busy(ref) {
  const b = $('#busy');
  $('#btn-quick').disabled = $('#btn-full').disabled = !!ref;
  if (!ref) { b.hidden = true; clearInterval(pollT); pollT = null; return; }
  b.hidden = false; startT ||= Date.parse(ref.started);
  const tick = () => { b.textContent = `${ref.mode === 'quick' ? '시세' : '전체'} 갱신 중… ${Math.round((Date.now() - startT) / 1000)}초 (완료되면 자동으로 다시 그립니다)`; };
  tick();
  if (!pollT) pollT = setInterval(async () => {
    tick();
    const s = await (await fetch('/api/status')).json();
    if (!s.refreshing) { clearInterval(pollT); pollT = null; startT = null; await load(); }
  }, 3000);
}
async function refresh(mode) {
  const r = await (await fetch('/api/refresh?mode=' + mode, {method: 'POST'})).json();
  busy({mode, started: new Date().toISOString()});
  if (!r.started) toastNote('이미 갱신이 진행 중입니다.');
}
$('#btn-quick').onclick = () => refresh('quick');
$('#btn-full').onclick = () => refresh('full');
// 2026-12-04 현재 탭 PDF 저장(브라우저 인쇄 → 'PDF로 저장'). 접힌 <details>는 인쇄 동안만 펼치고 원상복구
$('#btn-pdf').onclick = () => {
  const t0 = document.title, tab = document.querySelector('#tabs a.on')?.textContent.trim() || S.tab, d = new Date().toLocaleDateString('sv-SE', {timeZone: 'Asia/Seoul'});
  const closed = [...document.querySelectorAll('#view details:not([open])')];
  closed.forEach(x => x.open = true);
  document.title = `통신대시보드_${tab}_${d}`;
  const done = () => { document.title = t0; closed.forEach(x => x.open = false); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 120);
};
addEventListener('hashchange', render);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 150); });
load().catch(e => { $('#view').innerHTML = `<div class="empty">데이터를 불러오지 못했습니다: ${esc(e.message)}</div>`; });
