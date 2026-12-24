// ───────── 우주 탭 상단: 3대 주제 — ① 위성 간 레이저 통신 ② LEO D2C ③ LEO 지상국 ─────────
// app.js 전역(S, $, esc, nf, card, barChart, lineChart, col, css, srcLink, safe)과 space.js의 spConf·spTag·spSrcTable을 쓴다.
// 데이터: manual/space_topic_{tech,supply,events,metrics}.csv (주간 점검이 갱신) + data/spacewatch.json (매일 자동 수집)
const ST = {
  cur: 'isl',
  topics: [
    {id: 'isl', no: '①', name: '위성 간 레이저 통신', en: 'Optical Inter-Satellite Link (OISL)',
     one: '위성끼리 레이저로 데이터를 주고받아, 지상국이 안 보이는 바다·극지 상공에서도 트래픽을 우주에서 중계한다.'},
    {id: 'd2c', no: '②', name: 'LEO D2C 위성통신', en: 'Direct-to-Cell / Direct-to-Device',
     one: '개조하지 않은 일반 스마트폰이 저궤도 위성과 직접 통신한다. 위성이 "우주에 뜬 기지국" 역할을 한다.'},
    {id: 'gs', no: '③', name: 'LEO 지상국 위성통신', en: 'Gateway · Ground Segment',
     one: '위성이 받은 트래픽을 게이트웨이(지상국)로 내려 광케이블·인터넷에 연결한다. 위성망 용량은 결국 지상국 수와 대역에서 정해진다.'}],
};
const stM = n => (S.data.manual['space_topic_' + n] || []);
const stW = () => S.data.spacewatch || {};
const stSnap = k => (stW().snapshot || {})[k] || {};
const stMax = rows => rows.map(r => r.updated || '').filter(Boolean).sort().at(-1) || '';
const stStamp = (cad, rows) => `<span class="st-stamp" title="갱신 주기와 마지막 갱신일">갱신 ${esc(cad)}${rows && stMax(rows) ? ' · 최근 ' + esc(stMax(rows)) : ''}</span>`;
const stKr = r => /^(한국|KR|대한민국)$/.test((r.country || '').trim()) || /^\d{6}$/.test((r.ticker || '').trim());
const stNum = v => v === '' || v == null || !isFinite(+String(v).replace(/,/g, '')) ? null : +String(v).replace(/,/g, '');
const stLatest = (topic, metric, entity) => stM('metrics').filter(r => r.topic === topic && r.metric === metric && (!entity || r.entity === entity) && stNum(r.value) != null).sort((a, b) => String(a.period).localeCompare(String(b.period))).at(-1);

function renderSpaceTopics(host) {
  const q = (location.hash.split('?')[1] || '').match(/t=(\w+)/); if (q && ST.topics.some(t => t.id === q[1])) ST.cur = q[1];
  host.innerHTML = `<div class="st-nav" id="st-nav">${ST.topics.map(t => `<button data-t="${t.id}"><b>${t.no} ${esc(t.name)}</b><span>${esc(t.en)}</span></button>`).join('')}<a class="st-app" href="#space" id="st-toapp">Appendix — 기존 자료 ↓</a></div>
  <div class="note" id="st-auto"></div><div id="st-body"></div>`;
  $('#st-nav').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) { ST.cur = b.dataset.t; history.replaceState(null, '', '#space?t=' + ST.cur); stRender(); } });
  $('#st-toapp').addEventListener('click', e => { e.preventDefault(); const a = $('#sp-appendix'); if (a) a.scrollIntoView({behavior: 'smooth', block: 'start'}); });
  const w = stW();
  $('#st-auto').innerHTML = `자동 갱신 — <b>매일</b>: 궤도상 위성 수·뉴스 후보(collect/spacewatch.py${w.updated ? ', 최근 ' + esc(w.updated) : ', 아직 수집 전'}) · <b>매주 월</b>: 이벤트 타임라인 · <b>매월</b>: 공급망·지표 · <b>분기</b>: 핵심 기술·원부자재 (Claude 주간 점검이 사실 확인 후 반영, manual/update_plan.csv)`;
  stRender();
}

function stRender() {
  const id = ST.cur, T = ST.topics.find(t => t.id === id);
  document.querySelectorAll('#st-nav button').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  const tech = stM('tech').filter(r => r.topic === id), sup = stM('supply').filter(r => r.topic === id), ev = stM('events').filter(r => r.topic === id);
  $('#st-body').innerHTML = `<div class="st-head"><h1>${T.no} ${esc(T.name)} <span class="sub">${esc(T.en)}</span></h1><div class="st-one">${esc(T.one)}</div></div>
  <div class="kpis" id="st-kpi"></div>
  <h2>1. 주요 원리</h2>
  <section class="card st-scene"><div id="st-scene"></div><div class="note">개념 일러스트(가상 이미지 · 축척 아님). 수치는 아래 「단계별 원리」 표의 출처 기준.</div></section>
  <section class="card" style="margin-top:12px"><h3>단계별 원리 ${stStamp('분기', tech.filter(r => r.block === 'principle'))}</h3><div id="st-prin" style="overflow:auto"></div></section>
  <h2>2. 핵심 기술 · 핵심 원부자재</h2>
  <section class="card"><h3>꼭 필요한 기술요소 ${stStamp('분기', tech.filter(r => r.block === 'tech'))}</h3><div class="sub">없으면 서비스가 성립하지 않는 요소만 · 정의 → 왜 필수인지 → 핵심 사양 → 난이도 → 선도 업체</div><div id="st-tech" style="overflow:auto;margin-top:6px"></div></section>
  <section class="card" style="margin-top:12px"><h3>핵심 원부자재·부품 ${stStamp('분기', tech.filter(r => r.block === 'material'))}</h3><div class="sub">병목 = 공급사가 적거나 증설이 느린 품목 · 국내 공급사는 근거가 확인된 곳만</div><div id="st-mat" style="overflow:auto;margin-top:6px"></div></section>
  <h2>3. 주요 공급망</h2>
  <section class="card"><h3>공급망 지도 ${stStamp('매월', sup)}</h3><div class="sub">단계별 주요 업체 · <span class="st-chip kr" style="cursor:default">국내</span> 표시 · 칩에 마우스를 올리면 역할</div><div id="st-map" style="margin-top:8px"></div></section>
  <div class="grid2" style="margin-top:12px;grid-template-columns:1.6fr 1fr">${card('업체별 상세', '역할 · 단계(양산/실증/계획) · 고객', '<div id="st-sup" style="max-height:520px;overflow:auto"></div>')}${card('국내 관련 종목 시세', '대시보드 스냅샷(KIS) · 공급망 표에 종목코드가 있는 국내 상장사', '<div id="st-px"></div>')}</div>
  <h2>4. 이벤트 타임라인</h2>
  <div class="grid2" style="grid-template-columns:1.5fr 1fr"><section class="card"><h3>확인된 이벤트 ${stStamp('매주', ev)}</h3><div class="sub">예정 → 최근 순 · F = 1차 자료 또는 2곳 일치</div><div id="st-ev" style="max-height:640px;overflow:auto;margin-top:6px"></div></section>
  <section class="card"><h3>자동 수집 뉴스 후보 <span class="st-stamp">갱신 매일(자동)</span></h3><div class="sub">전문지 RSS·Google 뉴스를 주제어로 거른 제목 · <b>미검증</b> — 주간 점검에서 사실 확인 후 왼쪽 표로 옮긴다</div><div id="st-news" style="max-height:640px;overflow:auto;margin-top:6px"></div></section></div>
  <h2>5. 그래프 · 계산</h2>
  <div id="st-charts"></div>
  <section class="card" style="margin-top:12px"><h3>지표 전체 표 ${stStamp('매월', stM('metrics').filter(r => r.topic === id))}</h3><div class="sub">그래프에 쓰지 않은 값까지 전부 · 실적/전망/사양 구분 · F = 1차 자료 또는 2곳 일치, 추정 = 단일·2차 자료</div><div id="st-all"></div></section>
  <h2>6. 다음에 확인할 것</h2>
  <section class="card"><div class="sub">조사에서 풀리지 않은 질문(의견) — 주간 점검에서 답이 나오면 이벤트·지표로 옮긴다</div><div id="st-chk" style="margin-top:6px"></div></section>`;
  safe('st-kpi', () => stKpi(id), '#st-kpi');
  safe('st-scene', () => { $('#st-scene').innerHTML = ({isl: stSceneISL, d2c: stSceneD2C, gs: stSceneGS})[id](); }, '#st-scene');
  safe('st-prin', () => stPrinciple(tech), '#st-prin'); safe('st-tech', () => stTech(tech), '#st-tech'); safe('st-mat', () => stMat(tech), '#st-mat');
  safe('st-map', () => stSupply(sup), '#st-map'); safe('st-ev', () => stEvents(ev), '#st-ev'); safe('st-news', () => stNews(id), '#st-news');
  safe('st-charts', () => ({isl: stChartsISL, d2c: stChartsD2C, gs: stChartsGS})[id](), '#st-charts');
  safe('st-all', () => stAllMetrics(id), '#st-all'); safe('st-chk', () => stChecks(tech), '#st-chk');
}

// ── KPI ──
function stKpi(id) {
  const w = stW(), s = stSnap, k = [], src = x => x && x.url ? `McDowell 통계${srcLink(x.url)}` : '';
  const A = (lab, val, chg, foot) => { if (val != null) k.push([lab, val, chg, foot]); };
  if (id === 'isl') {
    const st = s('starlink'), ku = s('kuiper'), sd = s('sda'), ke = s('kepler');
    A('레이저 탑재 Starlink 위성 (작동)', st.laser_sats_working != null ? nf(st.laser_sats_working) + '기' : null, `레이저 약 ${nf(st.laser_est)}개 — 위성당 3개 가정(추정)`, src(st));
    const lz = stLatest('isl', 'isl_lasers_in_orbit', 'Starlink');
    if (lz) A('Starlink 레이저 수 (회사 공개)', nf(stNum(lz.value)) + '개 이상', esc(lz.period) + ' · 2024-01 9,000개 → 2024년 13,000개', esc(lz.source || '') + srcLink(lz.url));
    A('미 우주개발청(SDA) PWSA 궤도상', sd.in_orbit != null ? nf(sd.in_orbit) + '기' : null, '레이저 단말 표준(OCT)의 기준 고객 · Amazon Leo ' + (ku.in_orbit != null ? nf(ku.in_orbit) + '기' : '—'), src(sd));
    const rs = stM('metrics').filter(x => x.topic === 'isl' && x.metric === 'isl_rate_gbps' && x.kind !== 'forecast' && x.confidence === 'F' && stNum(x.value) != null).sort((a, b) => stNum(b.value) - stNum(a.value))[0];
    if (rs) A('링크당 최고 속도 (운용 중 사양)', nf(stNum(rs.value)) + ' Gbps', esc(rs.entity) + ' · 400Gbps 업그레이드 예고', esc(rs.source || '') + srcLink(rs.url));
  } else if (id === 'd2c') {
    const st = s('starlink'), a = s('ast'), l = s('lynk');
    A('Starlink D2C 위성 (궤도상)', st.dtc_in_orbit != null ? nf(st.dtc_in_orbit) + '기' : null, `발사 누계 ${nf(st.dtc_launched)}기`, src(st));
    A('AST SpaceMobile (궤도상)', a.in_orbit != null ? nf(a.in_orbit) + '기' : null, 'BlueWalker 3 포함', a.url ? `CelesTrak${srcLink(a.url)}` : '');
    A('Lynk (궤도상)', l.in_orbit != null ? nf(l.in_orbit) + '기' : null, '', src(l));
    const u = stM('metrics').filter(r => r.topic === 'd2c' && r.metric === 'd2c_users_m' && r.kind === 'actual' && stNum(r.value) != null).sort((x, y) => String(x.period).localeCompare(String(y.period))).at(-1) || stLatest('d2c', 'd2c_mno_partners', null);
    if (u) A(u.metric === 'd2c_users_m' ? 'D2C 월 이용자' : '제휴 이동통신사', nf(stNum(u.value), 0) + ' ' + esc(u.unit || ''), esc(u.entity) + ' · ' + esc(u.period), esc(u.source || '') + srcLink(u.url));
  } else {
    const st = s('starlink'), ku = s('kuiper'), ow = s('oneweb');
    A('Starlink 궤도상 위성', st.in_orbit != null ? nf(st.in_orbit) + '기' : null, `운용 궤도 ${nf(st.operational)}기`, src(st));
    A('Amazon Leo(Kuiper) · OneWeb', ku.in_orbit != null ? `${nf(ku.in_orbit)} · ${nf(ow.in_orbit)}기` : null, '궤도상', src(ku));
    const g = stLatest('gs', 'gs_gateways', 'Starlink (미국)') || stLatest('gs', 'gs_gateways', null);
    if (g) A('게이트웨이 수', nf(stNum(g.value)) + esc(g.unit || '곳'), esc(g.entity) + ' · ' + esc(g.period), esc(g.source || '') + srcLink(g.url));
    const u = stLatest('gs', 'starlink_subs_m', null);
    if (u) A('Starlink 가입자', nf(stNum(u.value), 1) + '백만', esc(u.period), esc(u.source || '') + srcLink(u.url));
  }
  $('#st-kpi').innerHTML = k.map(([l, v, c, f]) => `<div class="kpi"><div class="lab">${esc(l)}</div><div class="val">${v}</div><div class="chg">${c || ''}</div><div class="foot">${f || ''}</div></div>`).join('') || '<div class="empty">자동 수집 전 — 전체 갱신을 한 번 실행하면 채워진다</div>';
}

// ── 표 ──
const stSrc = r => `${spConf(r.confidence)} <span class="sub">${esc(r.source)}</span>${srcLink(r.url)}`;
function stPrinciple(tech) {
  const R = tech.filter(r => r.block === 'principle').sort((a, b) => (+a.seq || 0) - (+b.seq || 0));
  $('#st-prin').innerHTML = R.length ? spSrcTable(R, [['#', (r, i) => `<b>${esc(r.seq)}</b>`], ['단계', r => `<b>${esc(r.item)}</b>`], ['어떻게 작동하나', r => esc(r.definition)], ['핵심 수치', r => `<span class="st-num">${esc(r.spec)}</span>`], ['출처', stSrc]]) : '<div class="empty">manual/space_topic_tech.csv (block=principle) 없음</div>';
}
function stTech(tech) {
  const R = tech.filter(r => r.block === 'tech');
  $('#st-tech').innerHTML = R.length ? spSrcTable(R, [['기술요소', r => `<b>${esc(r.item)}</b>`], ['정의', r => esc(r.definition)], ['왜 꼭 필요한가', r => esc(r.why)], ['핵심 사양', r => `<span class="st-num">${esc(r.spec)}</span>`], ['난이도·병목', r => `<span class="sub">${esc(r.difficulty)}</span>`], ['선도 업체', r => esc(r.players) + (r.kr_players ? `<div class="st-krl">국내: ${esc(r.kr_players)}</div>` : '')], ['출처', stSrc]]) : '<div class="empty">manual/space_topic_tech.csv (block=tech) 없음</div>';
}
function stMat(tech) {
  const R = tech.filter(r => r.block === 'material');
  $('#st-mat').innerHTML = R.length ? spSrcTable(R, [['품목', r => `<b>${esc(r.item)}</b>`], ['쓰이는 곳', r => esc(r.definition)], ['사양', r => `<span class="st-num">${esc(r.spec)}</span>`], ['해외 공급사', r => esc(r.players)], ['국내 공급사', r => r.kr_players && !/미확보|없음/.test(r.kr_players) ? `<span class="st-krl">${esc(r.kr_players)}</span>` : `<span class="sub">${esc(r.kr_players || '—')}</span>`], ['병목', r => `<span class="sub">${esc(r.why)}</span>`], ['출처', stSrc]]) : '<div class="empty">manual/space_topic_tech.csv (block=material) 없음</div>';
}
function stSupply(sup) {
  if (!sup.length) { $('#st-map').innerHTML = $('#st-sup').innerHTML = '<div class="empty">manual/space_topic_supply.csv 없음</div>'; $('#st-px').innerHTML = ''; return; }
  const layers = [...new Set(sup.map(r => r.layer))];
  const stc = {'양산': 'ok', '상용': 'ok', '초도생산': 'mid', '베타': 'mid', '개발·실증': 'dev', '계획': 'plan'};
  $('#st-map').innerHTML = `<div class="st-map">${layers.map(L => `<div class="st-layer"><div class="st-lname">${esc(L)}</div><div class="st-lchips">${sup.filter(r => r.layer === L).map(r => `<span class="st-chip ${stKr(r) ? 'kr' : ''} ${stc[r.status] || ''}" data-tip="${esc(r.company)}" title="${esc(r.role)}${r.status ? ' · ' + esc(r.status) : ''}">${esc(r.company)}${r.ticker ? `<i>${esc(r.ticker)}</i>` : ''}</span>`).join('')}</div></div>`).join('')}</div>
  <div class="st-leg"><span class="st-dot ok"></span>양산·상용 <span class="st-dot mid"></span>초도생산·베타 <span class="st-dot dev"></span>개발·실증 <span class="st-dot plan"></span>계획</div>`;
  $('#st-sup').innerHTML = spSrcTable(sup, [['단계', r => `<span class="sub">${esc(r.layer)}</span>`], ['업체', r => `<b>${esc(r.company)}</b> <span class="sub">${esc(r.country)}${r.ticker ? ' · ' + esc(r.ticker) : ''}</span>`], ['역할·근거', r => esc(r.role)], ['단계', r => r.status ? spTag(r.status) : ''], ['고객', r => `<span class="sub">${esc(r.customers)}</span>`], ['출처', stSrc]]);
  const it = (S.data.snapshot && S.data.snapshot.items) || {}, kq = stW().kr || {}, K = [], seen = new Set();
  sup.forEach(r => ((r.ticker || '').match(/(?<!\d)\d{6}(?!\d)/g) || []).forEach(c => { if (!seen.has(c)) { seen.add(c); K.push({code: c, row: r, q: it[c] && it[c].price ? it[c] : kq[c]}); } }));
  K.sort((a, b) => ((b.q && b.q.mcap) || 0) - ((a.q && a.q.mcap) || 0));
  $('#st-px').innerHTML = K.length ? `<div style="max-height:520px;overflow:auto">${spSrcTable(K, [['종목', k => `<b>${esc((kq[k.code] && kq[k.code].name) || k.row.company)}</b> <span class="sub">${k.code}</span>`], ['현재가', k => k.q && k.q.price ? nf(+k.q.price) + '원' : '<span class="sub">수집 전</span>', ''], ['등락', k => k.q && k.q.chg_pct != null ? `<span class="${k.q.chg_pct >= 0 ? 'pos' : 'neg'}">${nf(+k.q.chg_pct, 1)}%</span>` : '—', ''], ['시총(십억)', k => k.q && k.q.mcap ? nf(k.q.mcap / 1e9) : '—', ''], ['PER', k => k.q && k.q.per ? nf(+k.q.per, 1) : '—', ''], ['단계', k => k.row.status ? spTag(k.row.status) : '']])}</div><div class="note">KIS 현재가${(Object.values(kq)[0] || {}).asof ? ' · ' + esc(Object.values(kq)[0].asof) : ''} (전체 갱신 때 수집) · 표에 있다는 것은 왼쪽 「업체별 상세」의 근거만큼만 연결된다는 뜻이며 매수 의견이 아님 · "공시 근거 미확인" 업체 포함</div>` : '<div class="empty">종목코드가 있는 국내 상장사 없음</div>';
}
function stEvents(ev) {
  if (!ev.length) { $('#st-ev').innerHTML = '<div class="empty">manual/space_topic_events.csv 없음</div>'; return; }
  const today = new Date().toISOString().slice(0, 10), key = r => String(r.date || '').padEnd(10, r.status === '예정' ? '9' : '0');
  const fut = ev.filter(r => r.status === '예정' || key(r) > today).sort((a, b) => key(a).localeCompare(key(b))), past = ev.filter(r => !fut.includes(r)).sort((a, b) => key(b).localeCompare(key(a)));
  const row = (r, f) => `<div class="tl ${f ? 'fut' : ''}"><div class="d">${esc(r.date)}</div><div>${spTag(r.status || (f ? '예정' : '완료'))}</div><div><div class="ti">${esc(r.title)}</div><div class="de">${esc(r.detail)}</div>${r.implication ? `<div class="de st-imp">→ ${esc(r.implication)}</div>` : ''}<div class="src">${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}</div></div></div>`;
  $('#st-ev').innerHTML = `<div class="timeline">${fut.length ? `<div class="today">예정 ${fut.length}건</div>` + fut.map(r => row(r, 1)).join('') : ''}<div class="today">오늘 ${today} · 지난 이벤트 ${past.length}건</div>${past.map(r => row(r, 0)).join('')}</div>`;
}
function stNews(id) {
  const N = ((stW().news || {})[id] || []);
  $('#st-news').innerHTML = N.length ? N.map(x => `<div class="st-news"><span class="d">${esc(x.d || x.seen || '')}</span><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a><span class="sub"> ${esc(x.s || '')}</span></div>`).join('') : '<div class="empty">수집된 후보 없음 — 전체 갱신(매일 09:20) 때 채워진다</div>';
}

// ── 그래프 공통 ──
// 대상별 최신 값 — 가로 막대(이름이 길어도 겹치지 않음) · 전망·사양은 옅은 색 + 꼬리표
function stEntityBar(el, topic, metric, {kinds = null, yfmt = v => nf(v), lab = r => r.entity, sort = true} = {}) {
  let R = stM('metrics').filter(r => r.topic === topic && r.metric === metric && stNum(r.value) != null && (!kinds || kinds.includes(r.kind)));
  const last = new Map(); R.sort((a, b) => String(a.period).localeCompare(String(b.period))).forEach(r => last.set(r.entity, r)); R = [...last.values()];
  if (!R.length) { el.innerHTML = '<div class="empty">지표 없음 (' + esc(metric) + ')</div>'; return R; }
  if (sort) R.sort((a, b) => stNum(b.value) - stNum(a.value));
  const mx = Math.max(...R.map(r => stNum(r.value))) || 1;
  el.innerHTML = `<div class="st-hb">${R.map(r => { const soft = r.kind !== 'actual' && r.kind !== 'spec'; return `<div class="st-hbr" title="${esc(r.note || '')}"><div class="n">${esc(lab(r))}<span class="p">${esc(r.period)}${r.kind && r.kind !== 'actual' ? ' · ' + esc(ST_KIND[r.kind] || r.kind) : ''}${/추정/.test(r.confidence) ? ' · 추정' : ''}</span></div><div class="b"><i style="width:${Math.max(1, stNum(r.value) / mx * 100).toFixed(1)}%;${soft ? 'opacity:.45' : ''}"></i></div><div class="v">${esc(yfmt(stNum(r.value)))}</div></div>`; }).join('')}</div>`;
  return R;
}
const stDate = p => { p = String(p); return /^\d{4}$/.test(p) ? p + '-12-31' : /^\d{4}-\d{2}$/.test(p) ? p + '-01' : /^\dQ\d{2}$/.test(p) ? `20${p.slice(2)}-${String(+p[0] * 3).padStart(2, '0')}-28` : p; };
function stSeriesLine(el, topic, metric, {kinds = ['actual'], entities = null, yfmt = v => nf(v), height = 240, bar = false} = {}) {
  const R = stM('metrics').filter(r => r.topic === topic && r.metric === metric && stNum(r.value) != null && (!kinds || kinds.includes(r.kind)));
  const ents = entities || [...new Set(R.map(r => r.entity))], x = [...new Set(R.map(r => r.period))].sort();
  if (!x.length) { el.innerHTML = '<div class="empty">지표 없음 (' + esc(metric) + ')</div>'; return R; }
  const series = ents.map((e, i) => ({name: e, color: col(i), values: x.map(p => { const r = R.find(q => q.entity === e && q.period === p); return r ? stNum(r.value) : null; })}));
  const line = !bar && x.length >= 3 && x.every(p => /^\d{4}-\d{2}-\d{2}$/.test(stDate(p)));
  line ? lineChart(el, {x: x.map(stDate), series, yfmt, height}) : barChart(el, {x, series, yfmt, height});
  return R;
}
// 여러 지표·대상을 한 막대 그래프로: defs = [{metric, ent(정규식), name, kinds}] · per = 기간 → x 라벨
function stMulti(el, topic, defs, {per = p => p, keep = () => true, yfmt = v => nf(v), height = 240, stacked = false} = {}) {
  const M = stM('metrics').filter(r => r.topic === topic && stNum(r.value) != null && keep(r)), used = [];
  const pick = d => M.filter(r => r.metric === d.metric && (!d.ent || d.ent.test(r.entity)) && (!d.kinds || d.kinds.includes(r.kind)));
  const x = [...new Set(defs.flatMap(d => pick(d).map(r => per(r.period))))].sort();
  if (!x.length) { el.innerHTML = '<div class="empty">지표 없음</div>'; return used; }
  const series = defs.map((d, i) => ({name: d.name, color: col(i), values: x.map(p => { const rs = pick(d).filter(r => per(r.period) === p); if (!rs.length) return null; used.push(...rs); return d.sum ? rs.reduce((a, r) => a + stNum(r.value), 0) : stNum(rs.at(-1).value); })}));
  barChart(el, {x, series, yfmt, height, stacked});
  return used;
}
// 주제의 모든 지표 표 (그래프에 안 쓴 값 포함)
const ST_LAB = {isl_lasers_in_orbit: '궤도상 레이저 단말 수', isl_traffic_pb_per_day: '레이저 망 전송량', isl_lasers_per_satellite: '위성당 레이저 수', isl_rate_gbps: '링크당 속도', s2g_rate_gbps: '위성→지상 광링크 속도', isl_range_km: '링크 거리', sda_satellite_count: 'SDA 트랜치별 위성 수', sda_oct_count: 'SDA 레이저 단말 수(계산)', sda_laser_capabilities_demonstrated: 'SDA T0 레이저 능력 실증(8개 중)', sda_contract_value_usd_m: 'SDA 트랜치 계약액', oct_units_delivered: '단말 납품 대수', oct_units_ordered: '단말 발주 대수', isl_market_usd_bn: '광 위성통신 시장', oct_unit_price_usd_k: '단말 단가',
  d2c_sats_in_orbit: 'D2C 위성 수', d2c_antenna_m2: '위성 안테나 면적', d2c_users_m: 'D2C 이용자', d2c_mno_partners: '제휴 통신사', d2c_countries: '서비스·인가 국가', d2c_peak_mbps: '최고 속도', d2c_us_aggregate_gbps: '미국 합계 하향 용량', d2c_spectrum_mhz: '보유·사용 주파수', d2c_market_usd_bn: 'D2D 시장 전망', d2c_mau_m_forecast: '월 이용자 전망', d2c_price_usd_month: '월 요금', ast_revenue_usd_m: 'AST 매출', ast_contracted_revenue_usd_m: 'AST 계약 약정 매출', ast_capex_per_sat_usd_m: 'AST 위성 1기당 원가', ast_cash_usd_m: 'AST 현금', spacex_terrestrial_sites_cum: 'SpaceX 지상 기지국(누계)',
  gs_gateways: '게이트웨이 수', gs_gateway_antennas: '게이트웨이 안테나 수', gs_pops: 'PoP 도시', gs_peeringdb_facilities: 'PeeringDB 등록 시설', gs_gbps_per_antenna: '안테나당 용량', gs_antennas_per_site: '사이트당 안테나', gs_antenna_diameter_m: '안테나 지름', sat_downlink_gbps: '위성 하향 용량', sat_uplink_gbps: '위성 상향 용량', laser_link_gbps: '레이저 링크 속도', starlink_subs_m: 'Starlink 가입자', starlink_countries: 'Starlink 서비스 국가', starlink_consumer_arpu_usd: 'Starlink 소비자 ARPU', ut_cost_usd: '단말 제조원가', ut_price_usd: '단말 판매가', ut_capacity_m_per_year: '단말 생산능력', beamformer_chips_cum_bn: '빔포머 칩 누적 출하', filtronic_spacex_order_usd_m: 'Filtronic의 SpaceX 수주', gsaas_antennas: 'GSaaS 안테나·지상국', ground_segment_market_usd_bn: '지상 세그먼트 시장', intellian_revenue_krw_bn: '인텔리안테크 매출', intellian_gateway_contract_krw_bn: '인텔리안테크 게이트웨이 신규 계약', intellian_leo_terminal_contract_krw_bn: '인텔리안테크 저궤도 단말 신규 계약'};
const stLab = m => ST_LAB[m] || m;
const ST_KIND = {actual: '실적', forecast: '전망·계획', spec: '사양', target: '목표', estimate: '추정'};
function stAllMetrics(id) {
  const M = stM('metrics').filter(r => r.topic === id), ms = [...new Set(M.map(r => r.metric))], el = $('#st-all');
  if (!M.length) { el.innerHTML = '<div class="empty">manual/space_topic_metrics.csv 없음</div>'; return; }
  el.innerHTML = `<div class="st-calc"><label class="st-in">지표 <select id="st-all-f"><option value="">전체 (${M.length}행)</option>${ms.map(m => `<option value="${esc(m)}">${esc(stLab(m))} (${M.filter(r => r.metric === m).length})</option>`).join('')}</select></label></div><div id="st-all-t" style="max-height:460px;overflow:auto"></div>`;
  const draw = () => { const f = $('#st-all-f').value, R = M.filter(r => !f || r.metric === f);
    $('#st-all-t').innerHTML = spSrcTable(R, [['지표', r => esc(stLab(r.metric))], ['대상', r => `<b>${esc(r.entity)}</b>`], ['시점', r => esc(r.period)], ['값', r => `<b>${nf(stNum(r.value), Math.abs(stNum(r.value)) < 100 && stNum(r.value) % 1 ? 1 : 0)}</b> ${esc(r.unit)}`, ''], ['구분', r => esc(ST_KIND[r.kind] || r.kind)], ['비고', r => `<span class="sub">${esc(r.note)}</span>`], ['출처', stSrc]]); };
  $('#st-all-f').addEventListener('change', draw); draw();
}
function stChecks(tech) {
  const C = tech.filter(r => r.block === 'check').sort((a, b) => +a.seq - +b.seq);
  $('#st-chk').innerHTML = C.length ? `<ol class="st-check">${C.map(r => `<li>${esc(r.item)}</li>`).join('')}</ol>` : '<div class="empty">등록된 확인 포인트 없음</div>';
}
const stSrcNote = R => { const m = new Map(); (R || []).forEach(r => r.source && m.set(r.source, r.url)); return [...m].slice(0, 6).map(([s, u]) => `${esc(s)}${srcLink(u)}`).join(' · '); };
// 자동 수집 이력(매일 누적) — 점이 2개 미만이면 현재 값 막대
function stAutoHist(el, keys, labels, {height = 240} = {}) {
  const H = stW().history || [];
  if (H.length >= 2) lineChart(el, {x: H.map(h => h.d), series: keys.map((k, i) => ({name: labels[i], color: col(i), values: H.map(h => h[k] ?? null)})), yfmt: v => nf(v), height});
  else if (H.length) barChart(el, {x: labels, series: [{name: H[0].d, color: col(0), values: keys.map(k => H[0][k] ?? null)}], yfmt: v => nf(v), height});
  else el.innerHTML = '<div class="empty">자동 수집 전</div>';
  return `자동 수집 ${H.length}일치(${H.length ? esc(H[0].d) + ' ~ ' + esc(H.at(-1).d) : '—'}) · 매일 1점씩 누적 · McDowell 군집위성 통계 / CelesTrak`;
}
const stIn = (id, lab, v, min, max, step, unit) => `<label class="st-in">${esc(lab)} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><b id="${id}-v">${v}</b>${esc(unit)}</label>`;
const stBind = (ids, fn) => { ids.forEach(i => { const e = $('#' + i); if (e) e.addEventListener('input', () => { $('#' + i + '-v').textContent = e.value; fn(); }); }); fn(); };
const stV = i => +$('#' + i).value;

// ── ① 레이저: 그래프·계산 ──
function stChartsISL() {
  $('#st-charts').innerHTML = `<div class="grid2">${card('링크당 데이터 속도 (Gbps) — 공개 사양', '시스템별 최신 값 · spec = 회사·기관 공개 사양', '<div id="st-c1"></div><div class="note" id="st-n1"></div>')}${card('레이저 링크를 쓰는 군집 — 궤도상 위성 수', 'Starlink는 규모가 달라 KPI로 표시 · 여기는 그 밖의 군집', '<div id="st-c2"></div><div class="note" id="st-n2"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('미 우주개발청(SDA) 트랜치별 위성 수 (기)', '외부 판매 단말 시장의 기준 수요 · Transport 위성은 동시 레이저 링크 3~4개 이상 요구', '<div id="st-c3"></div><div class="note" id="st-n3"></div>')}${card('계산기 — 왜 레이저인가: 빔 퍼짐과 수신 전력', '회절 한계 θ ≈ 1.22λ/D · 빔 지름 ≈ 2θL · 수신 비율 ≈ (수신 구경 ÷ 빔 지름)² (계산, 광학 손실·조준 오차 제외)', `<div class="st-calc">${stIn('isl-d', '송수신 구경', 8, 3, 30, 1, 'cm')}${stIn('isl-l', '거리', 4000, 500, 8000, 100, 'km')}${stIn('isl-p', '송신 출력', 2, 0.5, 20, 0.5, 'W')}</div><div id="st-calc-isl"></div>`)}</div>
  <div class="grid2" style="margin-top:12px">${card('시장 규모 전망 (십억달러)', '조사기관 전망 — 정의가 기관마다 달라 수준 비교는 주의 (forecast)', '<div id="st-c4"></div><div class="note" id="st-n4"></div>')}${card('레이저 단말 단가 (천달러)', '공개된 가격점만 · 단가 하락이 군집 채택의 전제', '<div id="st-c5"></div><div class="note" id="st-n5"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('Starlink 궤도상 레이저 수 (개) — 회사 공개', 'Starlink Progress Report 기준 "이상" 수치의 하한 · 위성당 3개(V2 Mini)', '<div id="st-c6"></div><div class="note" id="st-n6"></div>')}${card('링크 거리 (km) — 실증·사양', '거리가 길수록 송신 출력·조준 정밀도 요구가 커진다', '<div id="st-c7"></div><div class="note" id="st-n7"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('단말 발주·납품 대수 (대)', '공개된 건만 · SpaceX·Amazon 내재화분 제외', '<div id="st-c8"></div><div class="note" id="st-n8"></div>')}${card('SDA 트랜치 계약액 · T0 레이저 실증 결과', 'GAO-25-106838 — 8개 레이저 능력 중 실증한 수', '<div id="st-c9"></div>')}</div>`;
  $('#st-n1').innerHTML = stSrcNote(stEntityBar($('#st-c1'), 'isl', 'isl_rate_gbps', {yfmt: v => nf(v) + 'G'}));
  $('#st-n2').innerHTML = stAutoHist($('#st-c2'), ['kuiper.in_orbit', 'sda.in_orbit', 'kepler.in_orbit', 'guowang.in_orbit', 'qianfan.in_orbit'], ['Amazon Leo', 'SDA PWSA', 'Kepler', 'GuoWang', 'Qianfan']) + ' · GuoWang·Qianfan의 레이저 탑재 범위는 공개 자료가 제한적(추정)';
  $('#st-n3').innerHTML = stSrcNote(stEntityBar($('#st-c3'), 'isl', 'sda_satellite_count', {yfmt: v => nf(v) + '기', sort: false})) + ' · 레이저 단말 수(계산·추정): ' + stM('metrics').filter(r => r.topic === 'isl' && r.metric === 'sda_oct_count').map(r => `${esc(r.entity)} ${nf(stNum(r.value))}대`).join(' / ');
  $('#st-n6').innerHTML = stSrcNote(stMulti($('#st-c6'), 'isl', [{metric: 'isl_lasers_in_orbit', ent: /^Starlink$/, name: 'Starlink 레이저 수'}], {yfmt: v => nf(v), height: 220}));
  $('#st-n7').innerHTML = stSrcNote(stEntityBar($('#st-c7'), 'isl', 'isl_range_km', {yfmt: v => nf(v) + 'km'}).slice(0, 5)) + ' · Tesat SCOT135(80,000km)·EDRS(45,000km)는 중·정지궤도용';
  const OU = stM('metrics').filter(r => r.topic === 'isl' && /^oct_units_/.test(r.metric) && stNum(r.value) != null);
  $('#st-c8').innerHTML = OU.length ? spSrcTable(OU, [['구분', r => esc(r.metric === 'oct_units_ordered' ? '발주' : '납품')], ['대상', r => `<b>${esc(r.entity)}</b>`], ['시점', r => esc(r.period)], ['대수', r => `<b>${nf(stNum(r.value))}</b> ${esc(r.unit)}`, ''], ['비고', r => `<span class="sub">${esc(r.note)}</span>`], ['출처', stSrc]]) : '<div class="empty">지표 없음</div>';
  const SC = stM('metrics').filter(r => r.topic === 'isl' && /^sda_(contract_value|laser_capabilities)/.test(r.metric) && stNum(r.value) != null);
  $('#st-c9').innerHTML = SC.length ? spSrcTable(SC, [['지표', r => esc(stLab(r.metric))], ['대상', r => `<b>${esc(r.entity)}</b>`], ['시점', r => esc(r.period)], ['값', r => `<b>${nf(stNum(r.value))}</b> ${esc(r.unit)}`, ''], ['출처', stSrc]]) : '<div class="empty">지표 없음</div>';
  $('#st-n4').innerHTML = stSrcNote(stSeriesLine($('#st-c4'), 'isl', 'isl_market_usd_bn', {kinds: null, yfmt: v => '$' + nf(v, 1) + 'B', bar: true}));
  $('#st-n5').innerHTML = stSrcNote(stEntityBar($('#st-c5'), 'isl', 'oct_unit_price_usd_k', {yfmt: v => '$' + nf(v) + 'K'}));
  stBind(['isl-d', 'isl-l', 'isl-p'], () => {
    const D = stV('isl-d') / 100, L = stV('isl-l') * 1e3, P = stV('isl-p');
    const f = (lam, d) => { const th = 1.22 * lam / d, spot = Math.max(d, 2 * th * L), frac = Math.min(1, (d / spot) ** 2); return {th, spot, frac}; };
    const las = f(1.55e-6, D), rf = f(3e8 / 26e9, 0.6), rfP = 50;
    const row = (n, o, p, note) => `<tr><td class="l"><b>${n}</b><div class="sub">${note}</div></td><td>${o.th < 1e-3 ? nf(o.th * 1e6, 1) + ' µrad' : nf(o.th * 1e3, 1) + ' mrad'}</td><td><b>${o.spot < 1e3 ? nf(o.spot, 0) + ' m' : nf(o.spot / 1e3, 0) + ' km'}</b></td><td>${nf(10 * Math.log10(o.frac), 1)} dB</td><td>${(p * o.frac) >= 1e-3 ? nf(p * o.frac * 1e3, 2) + ' mW' : nf(p * o.frac * 1e6, 3) + ' µW'}</td></tr>`;
    $('#st-calc-isl').innerHTML = `<table><thead><tr><th class="l">링크</th><th>빔 퍼짐각</th><th>${nf(L / 1e3)}km 뒤 빔 지름</th><th>기하 손실</th><th>수신 전력</th></tr></thead><tbody>${row('레이저 1,550nm', las, P, `구경 ${nf(D * 100)}cm · 출력 ${P}W`)}${row('전파 Ka 26GHz (비교)', rf, rfP, '접시 60cm · 출력 50W 가정')}</tbody></table>
    <div class="note">같은 거리에서 레이저 빔은 전파보다 약 ${nf(rf.spot / las.spot, 0)}배 좁다 → 에너지가 수신 망원경에 모여 작은 구경·낮은 전력으로 수십~수백 Gbps가 가능하고, 옆 위성에 간섭이 없어 주파수 면허가 필요 없다. 대신 빔이 좁아 조준 정밀도(µrad 단위)가 핵심 난제가 된다. (계산)</div>`;
  });
}

// ── ② D2C: 그래프·계산 ──
function stChartsD2C() {
  $('#st-charts').innerHTML = `<div class="grid2">${card('D2C 위성 수 — 사업자별 (궤도상)', '자동 수집 · Starlink는 D2C(DTC) 탑재 위성만', '<div id="st-c1"></div><div class="note" id="st-n1"></div>')}${card('위성 안테나 면적 (m²)', '스마트폰 출력이 약해 위성 안테나가 커야 한다 — 면적이 곧 속도', '<div id="st-c2"></div><div class="note" id="st-n2"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('연도별 D2C 위성 수 (기) — 실적·계획', 'actual = 궤도상 실적 · forecast = 회사 계획', '<div id="st-c3"></div><div class="note" id="st-n3"></div>')}${card('보유 주파수 (MHz) — 위성 전용(MSS)·자가 보유', '이동통신사 주파수를 빌리는 방식(SCS)과 달리, 자가 주파수는 통신사 없이도 서비스할 수 있는 근거', '<div id="st-c4"></div><div class="note" id="st-n4"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('계산기 — 스마트폰 신호를 받으려면 위성 안테나가 얼마나 커야 하나', '자유공간 손실 FSPL = 32.45 + 20·log(거리 km) + 20·log(주파수 MHz) · 필요 이득 = FSPL − 단말 출력 + 잡음 + 목표 SNR + 여유 · 면적 = Gλ²/(4π·0.6) (계산)', `<div class="st-calc">${stIn('d2c-f', '주파수', 1900, 700, 2200, 50, 'MHz')}${stIn('d2c-r', '경사 거리', 800, 350, 1500, 50, 'km')}${stIn('d2c-m', '여유(인체·페이딩)', 8, 0, 15, 1, 'dB')}</div><div id="st-calc-d2c"></div>`)}${card('빔당 최고 속도 (Mbps) · 이용자·제휴', '시험·발표 값 — 측정 조건이 달라 수준 비교는 주의', '<div id="st-c5"></div><div class="note" id="st-n5"></div><div id="st-c6" style="margin-top:8px"></div>')}</div>`;
  $('#st-n1').innerHTML = stAutoHist($('#st-c1'), ['starlink.dtc_in_orbit', 'ast.in_orbit', 'lynk.in_orbit'], ['Starlink D2C', 'AST SpaceMobile', 'Lynk']);
  $('#st-n2').innerHTML = stSrcNote(stEntityBar($('#st-c2'), 'd2c', 'd2c_antenna_m2', {yfmt: v => nf(v) + '㎡'}));
  $('#st-n3').innerHTML = stSrcNote(stMulti($('#st-c3'), 'd2c', [{metric: 'd2c_sats_in_orbit', ent: /^Starlink D2C/, name: 'Starlink 1세대(실적)'}, {metric: 'd2c_sats_in_orbit', ent: /Starlink Mobile V2/, name: 'Starlink V2(계획)'}, {metric: 'd2c_sats_in_orbit', ent: /^AST/, name: 'AST SpaceMobile'}], {keep: r => String(r.period) <= '2027-12'})) + ' · Starlink V2 인가 기한: 2032-10까지 7,500기, 2035-10까지 15,000기(FCC DA 26-1078) — 축척상 그래프에서 제외';
  $('#st-n4').innerHTML = stSrcNote(stEntityBar($('#st-c4'), 'd2c', 'd2c_spectrum_mhz', {yfmt: v => nf(v) + 'MHz'}));
  $('#st-n5').innerHTML = stSrcNote(stEntityBar($('#st-c5'), 'd2c', 'd2c_peak_mbps', {yfmt: v => nf(v, 0) + ' Mbps'}));
  const U = stM('metrics').filter(r => r.topic === 'd2c' && /^(d2c_(users_m|mno_partners|countries|price_usd_month|us_aggregate_gbps)|ast_)/.test(r.metric));
  $('#st-c6').innerHTML = U.length ? spSrcTable(U, [['지표', r => esc(stLab(r.metric))], ['대상', r => esc(r.entity)], ['시점', r => esc(r.period)], ['값', r => `<b>${nf(stNum(r.value), stNum(r.value) % 1 ? 1 : 0)}</b> ${esc(r.unit)}`, ''], ['출처', stSrc]]) : '<div class="empty">지표 없음</div>';
  stBind(['d2c-f', 'd2c-r', 'd2c-m'], () => {
    const f = stV('d2c-f'), d = stV('d2c-r'), m = stV('d2c-m'), fspl = 32.45 + 20 * Math.log10(d) + 20 * Math.log10(f), lam = 300 / f;
    const rows = [['문자·긴급 SOS', 0.18, -3], ['음성·저속 데이터', 1.4, 0], ['광대역 5MHz', 5, 3], ['광대역 10MHz', 10, 5]].map(([n, bw, snr]) => { const N = -174 + 10 * Math.log10(bw * 1e6) + 3, G = fspl - 23 + N + snr + m, A = Math.pow(10, G / 10) * lam * lam / (4 * Math.PI * 0.6); return {n, bw, snr, N, G, A}; });
    $('#st-calc-d2c').innerHTML = `<table><thead><tr><th class="l">서비스</th><th>대역폭</th><th>목표 SNR</th><th>필요 안테나 이득</th><th>필요 면적</th></tr></thead><tbody>${rows.map(r => `<tr><td class="l"><b>${r.n}</b></td><td>${r.bw} MHz</td><td>${r.snr} dB</td><td>${nf(r.G, 1)} dBi</td><td><b>${r.A < 1 ? nf(r.A, 2) : nf(r.A, 0)} m²</b></td></tr>`).join('')}</tbody></table>
    <div class="note">상향(단말 → 위성) 기준 · 단말 출력 23dBm(0.2W)·안테나 0dBi · 위성 수신 잡음지수 3dB · 경로 손실 ${nf(fspl, 1)}dB. 문자는 1m² 미만으로도 되지만 광대역은 수십~수백 m²가 필요하다 → 대형 전개형 위상배열 안테나가 속도를 좌우한다. 실제 설계는 빔 수·간섭·하향 전력 제한(PFD)으로 더 커진다. (계산)</div>`;
  });
}

// ── ③ 지상국: 그래프·계산 ──
function stChartsGS() {
  $('#st-charts').innerHTML = `<div class="grid2">${card('저궤도 통신 군집 — 궤도상 위성 수', '자동 수집 · 지상국 수요의 선행 변수(위성이 늘면 게이트웨이·단말이 따라 늘어난다)', '<div id="st-c1"></div><div class="note" id="st-n1"></div>')}${card('게이트웨이 수 — 사업자별', '사업자 공개·FCC 허가 기준 · 정의(사이트/안테나)가 다를 수 있음', '<div id="st-c2"></div><div class="note" id="st-n2"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('Starlink 가입자 (백만)', 'SpaceX 공개 수치', '<div id="st-c3"></div><div class="note" id="st-n3"></div>')}${card('안테나 1기당 용량 (Gbps) · 사이트당 안테나 수', '대역이 높을수록(Ka → E대역) 안테나당 용량이 커진다 (spec)', '<div id="st-c4"></div><div class="note" id="st-n4"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('계산기 — 게이트웨이 1곳이 위성을 볼 수 있는 반경', '지상 거리 = R·[acos(R·cos ε ÷ (R+h)) − ε] · R = 6,371km · ε = 최소 앙각 (계산)', `<div class="st-calc">${stIn('gs-h', '위성 고도', 550, 300, 1300, 10, 'km')}${stIn('gs-e', '최소 앙각', 25, 5, 60, 1, '°')}</div><div id="st-calc-gs"></div>`)}${card('사용자 단말 가격·원가 (달러) · 지상국 서비스(GSaaS) 안테나 수', '단말 원가 하락이 가입자 확대의 전제', '<div id="st-c5"></div><div class="note" id="st-n5"></div><div id="st-c6" style="margin-top:8px"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('지상 세그먼트 시장 전망 (십억달러)', '조사기관 전망 (forecast)', '<div id="st-c7"></div><div class="note" id="st-n7"></div>')}${card('인텔리안테크 — 매출·저궤도 관련 수주 (십억원)', 'DART 기준', '<div id="st-c8"></div><div class="note" id="st-n8"></div>')}</div>`;
  $('#st-n1').innerHTML = stAutoHist($('#st-c1'), ['starlink.in_orbit', 'oneweb.in_orbit', 'kuiper.in_orbit', 'guowang.in_orbit', 'qianfan.in_orbit'], ['Starlink', 'OneWeb', 'Amazon Leo', 'GuoWang', 'Qianfan']);
  $('#st-n2').innerHTML = stSrcNote(stEntityBar($('#st-c2'), 'gs', 'gs_gateways', {yfmt: v => nf(v) + '곳'}));
  $('#st-n3').innerHTML = stSrcNote(stSeriesLine($('#st-c3'), 'gs', 'starlink_subs_m', {yfmt: v => nf(v, 1)}));
  const A = stM('metrics').filter(r => r.topic === 'gs' && /gs_gbps_per_antenna|gs_antennas_per_site|gs_antenna_diameter_m|gs_gateway_antennas/.test(r.metric) && stNum(r.value) != null);
  $('#st-c4').innerHTML = A.length ? spSrcTable(A, [['지표', r => esc(stLab(r.metric))], ['대상', r => esc(r.entity)], ['시점', r => esc(r.period)], ['값', r => `<b>${nf(stNum(r.value), stNum(r.value) % 1 ? 2 : 0)}</b> ${esc(r.unit)}`, ''], ['출처', stSrc]]) : '<div class="empty">지표 없음</div>';
  $('#st-n5').innerHTML = stSrcNote(stMulti($('#st-c5'), 'gs', [{metric: 'ut_cost_usd', name: '제조원가'}, {metric: 'ut_price_usd', name: '판매가(미국 정가)'}], {per: p => String(p).slice(0, 4), yfmt: v => '$' + nf(v), height: 200}));
  const G = stM('metrics').filter(r => r.topic === 'gs' && r.metric === 'gsaas_antennas' && stNum(r.value) != null);
  $('#st-c6').innerHTML = G.length ? spSrcTable(G, [['GSaaS 사업자', r => `<b>${esc(r.entity)}</b>`], ['시점', r => esc(r.period)], ['안테나·지상국', r => `<b>${nf(stNum(r.value))}</b> ${esc(r.unit)}`, ''], ['출처', stSrc]]) : '';
  $('#st-n7').innerHTML = stSrcNote(stSeriesLine($('#st-c7'), 'gs', 'ground_segment_market_usd_bn', {kinds: null, yfmt: v => '$' + nf(v, 0) + 'B', bar: true})) + ' · 기관마다 범위 정의가 달라 수준 비교 불가';
  $('#st-n8').innerHTML = stSrcNote(stMulti($('#st-c8'), 'gs', [{metric: 'intellian_revenue_krw_bn', name: '매출(연결)'}, {metric: 'intellian_gateway_contract_krw_bn', name: '게이트웨이 신규 계약'}, {metric: 'intellian_leo_terminal_contract_krw_bn', name: '저궤도 단말 신규 계약'}], {per: p => String(p).slice(0, 4), yfmt: v => nf(v)}).filter((r, i, a) => a.findIndex(q => q.source === r.source) === i).slice(0, 3)) + ' · 2026년 매출은 1~3분기 누적, 계약은 12-24까지 공시 기준(게이트웨이 신규 0)';
  stBind(['gs-h', 'gs-e'], () => {
    const R = 6371, calc = (h, e) => { const er = e * Math.PI / 180; return R * (Math.acos(R * Math.cos(er) / (R + h)) - er); };
    const h = stV('gs-h'), e = stV('gs-e'), g = calc(h, e), slant = Math.sqrt((R + h) ** 2 - (R * Math.cos(e * Math.PI / 180)) ** 2) - R * Math.sin(e * Math.PI / 180);
    const tbl = [340, 550, 630, 1200].map(H => `<tr><td class="l">${H}km ${({340: '(Starlink 저고도·V3)', 550: '(Starlink)', 630: '(Amazon Leo)', 1200: '(OneWeb)'})[H]}</td>${[25, 40].map(E => `<td>${nf(calc(H, E))} km</td>`).join('')}</tr>`).join('');
    $('#st-calc-gs').innerHTML = `<div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi"><div class="lab">가시 반경(지상 거리)</div><div class="val">${nf(g)} km</div></div><div class="kpi"><div class="lab">최대 경사 거리</div><div class="val">${nf(slant)} km</div></div><div class="kpi"><div class="lab">한 곳이 덮는 면적</div><div class="val">${nf(Math.PI * g * g / 1e4, 0)} 만km²</div></div></div>
    <table style="margin-top:6px"><thead><tr><th class="l">고도</th><th>앙각 25°</th><th>앙각 40°</th></tr></thead><tbody>${tbl}</tbody></table>
    <div class="note">레이저 링크가 없던 초기에는 사용자와 게이트웨이가 같은 위성을 동시에 봐야 해서, 게이트웨이가 약 ${nf(calc(550, 25), 0)}km 간격으로 촘촘히 필요했다. 위성 간 레이저가 생기면서 이 제약이 풀려 바다·오지도 서비스된다. 고도가 낮아질수록(V3·VLEO) 가시 반경이 줄어 게이트웨이나 레이저 중계가 더 필요하다. (계산)</div>`;
  });
}

// ───────── 개념 일러스트 (SVG · 가상 이미지 · 축척 아님) ─────────
const stRnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function stStars(n, w, h, seed) { const r = stRnd(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.1 + .25).toFixed(2)}" fill="#fff" opacity="${(r() * .7 + .15).toFixed(2)}"/>`; return s; }
function stDefs(p, extra = '') {
  return `<defs>
  <linearGradient id="${p}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02040b"/><stop offset=".65" stop-color="#061226"/><stop offset="1" stop-color="#0d2445"/></linearGradient>
  <radialGradient id="${p}earth" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#4a9be0"/><stop offset=".18" stop-color="#2468b8"/><stop offset=".6" stop-color="#0c2f66"/><stop offset="1" stop-color="#05142e"/></radialGradient>
  <linearGradient id="${p}pv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b4c9a"/><stop offset=".5" stop-color="#14265a"/><stop offset="1" stop-color="#3059b0"/></linearGradient>
  <linearGradient id="${p}gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7dd92"/><stop offset=".5" stop-color="#b78729"/><stop offset="1" stop-color="#f3d27a"/></linearGradient>
  <linearGradient id="${p}metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f8fc"/><stop offset="1" stop-color="#8794aa"/></linearGradient>
  <radialGradient id="${p}dome" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#cfd6e2"/><stop offset="1" stop-color="#7f8a9e"/></radialGradient>
  <linearGradient id="${p}panel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9eef7"/><stop offset=".5" stop-color="#aab6ca"/><stop offset="1" stop-color="#dfe6f2"/></linearGradient>
  <filter id="${p}glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="${p}haze" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="${p}sh" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".55"/></filter>${extra}</defs>`;
}
// 위성: 금박 본체 + 양쪽 태양전지판 (o.array = D2C 위상배열판, o.dish = 접시, o.laser = 레이저 헤드)
function stSat(p, x, y, s = 1, rot = 0, o = {}) {
  const cells = x0 => [1, 2, 3, 4, 5].map(i => `<line x1="${x0 + i * 13}" y1="-13" x2="${x0 + i * 13}" y2="13" stroke="#7d9cec" stroke-width=".5" opacity=".7"/>`).join('') + `<line x1="${x0}" y1="0" x2="${x0 + 78}" y2="0" stroke="#7d9cec" stroke-width=".5" opacity=".7"/>`;
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})" filter="url(#${p}sh)">
    <rect x="-112" y="-13" width="78" height="26" rx="1.5" fill="url(#${p}pv)" stroke="#a9c0f7" stroke-width=".7"/>${cells(-112)}
    <rect x="34" y="-13" width="78" height="26" rx="1.5" fill="url(#${p}pv)" stroke="#a9c0f7" stroke-width=".7"/>${cells(34)}
    <rect x="-36" y="-3" width="72" height="6" fill="#9aa6b8"/>
    <rect x="-26" y="-19" width="52" height="38" rx="4" fill="url(#${p}gold)" stroke="#fff3c4" stroke-width=".8"/>
    <path d="M-26,-6 h52 M-26,7 h52 M-8,-19 v38 M10,-19 v38" stroke="#0000002e" stroke-width="1"/>
    ${o.laser ? `<circle cx="-27" cy="-17" r="5.5" fill="#1c2535" stroke="#dfe7f5" stroke-width="1.2"/><circle cx="-27" cy="-17" r="2" fill="#ff6b7d"/><circle cx="27" cy="-17" r="5.5" fill="#1c2535" stroke="#dfe7f5" stroke-width="1.2"/><circle cx="27" cy="-17" r="2" fill="#ff6b7d"/>` : ''}
    ${o.dish ? `<path d="M-12,22 q12,12 24,0 z" fill="url(#${p}metal)" stroke="#5d6b80" stroke-width=".7"/><line x1="0" y1="19" x2="0" y2="24" stroke="#5d6b80" stroke-width="1.5"/>` : ''}
    ${o.array ? `<g transform="translate(0,34)"><rect x="-30" y="-9" width="60" height="26" rx="1.5" fill="url(#${p}panel)" stroke="#f4f7fd" stroke-width=".8"/>${[1, 2, 3, 4, 5].map(i => `<line x1="${-30 + i * 10}" y1="-9" x2="${-30 + i * 10}" y2="17" stroke="#6c7a92" stroke-width=".5"/>`).join('')}<line x1="-30" y1="0" x2="30" y2="0" stroke="#6c7a92" stroke-width=".5"/><line x1="-30" y1="8" x2="30" y2="8" stroke="#6c7a92" stroke-width=".5"/></g>` : ''}
  </g>`;
}
const stT = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 12}" ${o.b ? 'font-weight="700"' : ''} fill="${o.c || '#eef4ff'}" text-anchor="${o.a || 'start'}" paint-order="stroke" stroke="#020611" stroke-width="${o.sw ?? 3}" stroke-linejoin="round">${s}</text>`;
// 반투명 설명 상자: 첫 줄은 제목
function stBox(x, y, w, lines, o = {}) {
  const lh = 15, h = 12 + lines.length * lh + 4;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="rgba(6,13,28,.8)" stroke="${o.c || 'rgba(255,255,255,.28)'}" stroke-width="1"/>${lines.map((s, i) => `<text x="${x + 9}" y="${y + 18 + i * lh}" font-size="${i ? 11 : 12}" ${i ? '' : 'font-weight="700"'} fill="${i ? '#cbd8ee' : (o.tc || '#ffffff')}">${s}</text>`).join('')}</g>`;
}
const stNo = (x, y, n, c = '#ffd166') => `<g><circle cx="${x}" cy="${y}" r="10" fill="${c}" stroke="#101828" stroke-width="1.5"/><text x="${x}" y="${y + 4}" font-size="12" font-weight="700" text-anchor="middle" fill="#101828">${n}</text></g>`;
// 빛줄기: 번진 광선 + 밝은 심 + 흐르는 점선
const stBeam = (p, x1, y1, x2, y2, c, w = 3, flow = 1) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w * 3}" opacity=".45" filter="url(#${p}glow)" stroke-linecap="round"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" opacity=".9" stroke-linecap="round"/>${flow ? `<line class="st-flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="${Math.max(1, w * .45)}" stroke-dasharray="3 16" stroke-linecap="round" opacity=".95"/>` : ''}`;
const stCone = (x, y, gx, gy, rx, c, op = .22) => `<path d="M${x},${y} L${gx - rx},${gy} L${gx + rx},${gy} z" fill="${c}" opacity="${op}"/><ellipse cx="${gx}" cy="${gy}" rx="${rx}" ry="${Math.max(5, rx * .16)}" fill="${c}" opacity="${op + .18}" stroke="${c}" stroke-width="1"/>`;
function stRadome(p, x, y, r = 15) { return `<g><rect x="${x - r * .55}" y="${y - r * .2}" width="${r * 1.1}" height="${r * .9}" fill="#5b6678" stroke="#2b3443" stroke-width=".8"/><circle cx="${x}" cy="${y - r * .75}" r="${r}" fill="url(#${p}dome)" stroke="#59657a" stroke-width=".8"/><path d="M${x - r * .9},${y - r * .45} q${r * .9},${r * .35} ${r * 1.8},0" fill="none" stroke="#7c889c" stroke-width=".6" opacity=".7"/></g>`; }
const stDish = (p, x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><line x1="0" y1="0" x2="0" y2="-16" stroke="#aeb8c9" stroke-width="3"/><path d="M-16,-22 q16,16 32,-6 q-18,-2 -32,6 z" fill="url(#${p}metal)" stroke="#4f5c70" stroke-width=".8"/><rect x="-8" y="0" width="16" height="4" fill="#6a7588"/></g>`;

// ① 위성 간 레이저 통신
function stSceneISL() {
  const p = 'si-', W = 1200, H = 600, ex = 420, ey = 1800, er = 1400, R2 = 1590;
  const oy = x => ey - Math.sqrt(R2 * R2 - (x - ex) ** 2), gy = x => ey - Math.sqrt(er * er - (x - ex) ** 2);
  const S1 = [130, oy(130)], S2 = [420, oy(420)], S3 = [710, oy(710)], S4 = [285, 92], S5 = [590, 98], U = [95, gy(95)], G = [745, gy(745)];
  let g = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;border-radius:8px;display:block" role="img" aria-label="위성 간 레이저 통신 개념도">${stDefs(p, `<clipPath id="${p}clip"><circle cx="${ex}" cy="${ey}" r="${er}"/></clipPath><clipPath id="${p}scene"><rect x="0" y="0" width="850" height="${H}"/></clipPath>`)}
  <rect width="${W}" height="${H}" fill="url(#${p}sky)"/>${stStars(170, 850, 400, 7)}<g clip-path="url(#${p}scene)">
  <circle cx="${ex}" cy="${ey}" r="${er + 10}" fill="none" stroke="#7cc4ff" stroke-width="22" opacity=".5" filter="url(#${p}haze)"/>
  <circle cx="${ex}" cy="${ey}" r="${er}" fill="url(#${p}earth)"/>
  <g clip-path="url(#${p}clip)"><path d="M-20,470 q60,-50 140,-40 q70,10 90,50 q20,50 -30,90 q-90,60 -200,40 z" fill="#3e7d4f" opacity=".75"/><path d="M40,500 q40,-20 80,0 q10,30 -40,50 q-50,0 -40,-50 z" fill="#b59a62" opacity=".5"/>
  <path d="M640,440 q90,-45 190,-20 q60,30 40,110 q-90,70 -220,40 q-60,-70 -10,-130 z" fill="#3e7d4f" opacity=".75"/><path d="M700,470 q60,-20 100,10 q0,40 -60,50 q-50,-10 -40,-60 z" fill="#b59a62" opacity=".45"/>
  <g fill="#fff" filter="url(#${p}haze)" opacity=".55"><ellipse cx="330" cy="455" rx="110" ry="16"/><ellipse cx="500" cy="500" rx="140" ry="20"/><ellipse cx="180" cy="560" rx="120" ry="18"/><ellipse cx="620" cy="560" rx="90" ry="14"/></g></g>
  <circle cx="${ex}" cy="${ey}" r="${er}" fill="none" stroke="#bfe3ff" stroke-width="1.5" opacity=".8"/>
  <circle cx="${ex}" cy="${ey}" r="${R2}" fill="none" stroke="#8fb4ff" stroke-width="1" stroke-dasharray="2 7" opacity=".45"/>
  <path d="M40,150 Q430,20 830,150" fill="none" stroke="#8fb4ff" stroke-width="1" stroke-dasharray="2 7" opacity=".3"/></g>`;
  // 교차 궤도면 링크(옅게) → 같은 궤도면 링크(굵게)
  for (const [a, b] of [[S1, S4], [S2, S4], [S2, S5], [S3, S5], [S4, S5]]) g += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#ff7a8a" stroke-width="1.4" opacity=".5"/>`;
  g += stBeam(p, U[0], U[1] - 8, S1[0] - 4, S1[1] + 20, '#5fb0ff', 2.5) + stBeam(p, S1[0] + 30, S1[1] - 14, S2[0] - 30, S2[1] - 14, '#ff4d63', 3.5) + stBeam(p, S2[0] + 30, S2[1] - 14, S3[0] - 30, S3[1] - 14, '#ff4d63', 3.5) + stBeam(p, S3[0] + 4, S3[1] + 20, G[0], G[1] - 14, '#ffb347', 2.5);
  g += stSat(p, S4[0], S4[1], .5, -4, {laser: 1}) + stSat(p, S5[0], S5[1], .5, 4, {laser: 1}) + stSat(p, S1[0], S1[1], .8, -10, {laser: 1, dish: 1}) + stSat(p, S2[0], S2[1], .9, 0, {laser: 1, dish: 1}) + stSat(p, S3[0], S3[1], .8, 10, {laser: 1, dish: 1});
  // 지상: 사용자 단말·게이트웨이
  g += `<g transform="translate(${U[0]},${U[1]})"><rect x="-13" y="-8" width="26" height="5" rx="1" fill="url(#${p}panel)" transform="rotate(-18)"/><line x1="0" y1="-3" x2="0" y2="6" stroke="#c9d3e3" stroke-width="2"/></g>` + stRadome(p, G[0] - 16, G[1] + 2, 11) + stRadome(p, G[0] + 12, G[1] + 4, 11);
  g += stNo(U[0] + 34, U[1] - 62, 1) + stNo(275, S1[1] - 44, 2, '#ff8fa0') + stNo(565, S2[1] - 40, 3, '#ff8fa0') + stNo(G[0] + 6, G[1] - 92, 4);
  g += stT(20, 30, '위성 간 레이저 통신 — 데이터가 우주에서 중계되는 길', {fs: 16, b: 1}) + stT(20, 50, '지상국이 안 보이는 바다·오지 상공에서도, 위성끼리 레이저로 이어 받아 먼 게이트웨이까지 보낸다', {fs: 11.5, c: '#b9c9e6'});
  g += stT(420, 498, '바다·오지 — 주변에 지상국 없음', {a: 'middle', fs: 12.5, b: 1, c: '#d6ecff'});
  g += stBox(14, 468, 196, ['① 사용자 단말 → 위성', '전파(Ku 대역)로 위성에 올린다']) + stBox(214, 296, 232, ['②③ 위성 ↔ 위성 레이저', '적외선 1,550nm · 눈에 보이지 않음', '빔이 매우 좁아 간섭·면허 부담 없음', '앞·뒤(같은 궤도면) + 좌·우(이웃 궤도면)'], {c: '#ff8fa0'}) + stBox(596, 500, 240, ['④ 위성 → 게이트웨이 → 인터넷', '전파(Ka·E 대역)로 내려 광케이블에 연결'], {c: '#ffd166'});
  g += stT(S4[0], S4[1] - 22, '이웃 궤도면 위성', {a: 'middle', fs: 10.5, c: '#b9c9e6'}) + stT(S2[0], S2[1] + 52, '초속 약 7.6km로 이동하며 서로 조준', {a: 'middle', fs: 11, c: '#ffd9de'});
  // 오른쪽: 레이저 단말 내부(개념 단면)
  const px = 862, pw = 326;
  const blk = (x, y, w, h, t, s, c = '#1a2740', sc = '#7f93b8') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${c}" stroke="${sc}" stroke-width="1.1"/><text x="${x + w / 2}" y="${y + (s ? h / 2 - 2 : h / 2 + 4)}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#fff">${t}</text>${s ? `<text x="${x + w / 2}" y="${y + h / 2 + 12}" font-size="9.5" text-anchor="middle" fill="#b9c9e6">${s}</text>` : ''}`;
  const ar = (x1, y1, x2, y2, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2.2" marker-end="url(#${p}ah${c === '#ff6b7d' ? 'r' : 'b'})"/>`;
  g += `<defs><marker id="${p}ahr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ff6b7d"/></marker><marker id="${p}ahb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6fb6ff"/></marker></defs>
  <rect x="${px}" y="12" width="${pw}" height="576" rx="10" fill="rgba(5,11,24,.9)" stroke="rgba(255,255,255,.25)"/>` + `<text x="${px + 14}" y="36" font-size="13.5" font-weight="700" fill="#fff">레이저 단말 내부 (개념 단면)</text><text x="${px + 14}" y="53" font-size="10.5" fill="#b9c9e6">위성 1기에 3~4개 탑재 · 송신(빨강)·수신(파랑) 겸용</text>`;
  // 망원경(경통)과 나가는 빔
  g += `<line x1="${px - 40}" y1="100" x2="${px + 60}" y2="100" stroke="#ff4d63" stroke-width="12" opacity=".4" filter="url(#${p}glow)"/><line x1="${px - 60}" y1="100" x2="${px + 60}" y2="100" stroke="#ff6b7d" stroke-width="3"/>
  <rect x="${px + 50}" y="72" width="120" height="56" rx="6" fill="#26344f" stroke="#9fb2d6" stroke-width="1.2"/><ellipse cx="${px + 54}" cy="100" rx="7" ry="27" fill="#8fd0ff" opacity=".55" stroke="#dff1ff"/><path d="M${px + 160},78 q-14,22 0,44" fill="none" stroke="#e8eefb" stroke-width="3"/><rect x="${px + 96}" y="94" width="6" height="12" fill="#e8eefb"/>
  <text x="${px + 112}" y="66" font-size="11" font-weight="700" text-anchor="middle" fill="#fff">망원경 (구경 수 cm~10cm대)</text>
  <g transform="translate(${px + 212},100)"><rect x="-22" y="-16" width="44" height="32" rx="5" fill="#1a2740" stroke="#ffd166" stroke-width="1.3"/><rect x="-12" y="-3" width="24" height="5" fill="#e8eefb" transform="rotate(-35)"/></g><text x="${px + 212}" y="134" font-size="10.5" font-weight="700" text-anchor="middle" fill="#ffd166">고속조향거울(FSM)</text><text x="${px + 212}" y="147" font-size="9.5" text-anchor="middle" fill="#b9c9e6">µrad 단위로 빔을 고정</text>
  <line x1="${px + 170}" y1="100" x2="${px + 190}" y2="100" stroke="#ff6b7d" stroke-width="2.2"/>`;
  // 송신 체인
  const bx = px + 18, bw = 136;
  g += `<text x="${bx}" y="182" font-size="11" font-weight="700" fill="#ff8fa0">송신: 빛을 만들고 → 데이터를 싣고 → 키운다</text>`
    + blk(bx, 192, bw, 40, '시드 레이저', '1,550nm 기준 빛') + blk(bx + bw + 18, 192, bw, 40, '변조기', '데이터를 빛에 싣는다')
    + blk(bx + bw + 18, 256, bw, 46, '광증폭기 (EDFA)', '와트급으로 증폭', '#3a1d28', '#ff8fa0') + blk(bx, 256, bw, 46, '펌프 레이저', '9xx nm · 이중화', '#3b3013', '#ffd166')
    + ar(bx + bw, 212, bx + bw + 16, 212, '#ff6b7d') + ar(bx + bw + 18 + bw / 2, 232, bx + bw + 18 + bw / 2, 254, '#ff6b7d') + `<line x1="${bx + bw}" y1="279" x2="${bx + bw + 16}" y2="279" stroke="#ffd166" stroke-width="2.2" stroke-dasharray="4 3"/>`
    + `<path d="M${bx + bw + 18 + bw},279 h14 v-150" fill="none" stroke="#ff6b7d" stroke-width="2.2"/><path d="M${bx + bw + 32 + bw},129 l-5,9 h10 z" fill="#ff6b7d"/>`
    + `<text x="${bx}" y="318" font-size="9.5" fill="#ffd166">↑ 펌프 레이저가 증폭기에 에너지를 공급 (가장 많이 닳는 부품)</text>`;
  // 수신 체인
  g += `<text x="${bx}" y="348" font-size="11" font-weight="700" fill="#8ec5ff">수신: 약해진 빛을 → 키우고 → 데이터로 되돌린다</text>`
    + blk(bx, 358, bw, 40, '저잡음 전치증폭기', '수십 nW급 신호를 증폭', '#162a44', '#6fb6ff') + blk(bx + bw + 18, 358, bw, 40, '수신기 · 모뎀', '코히어런트 검출·오류정정', '#162a44', '#6fb6ff') + ar(bx + bw, 378, bx + bw + 16, 378, '#6fb6ff');
  // 빔 폭 비교
  const cy0 = 470;
  g += `<text x="${bx}" y="428" font-size="11" font-weight="700" fill="#fff">왜 레이저인가 — 같은 거리에서의 빔 폭</text>
  <path d="M${bx + 6},${cy0 + 40} L${bx + 286},${cy0 - 22} L${bx + 286},${cy0 + 102} z" fill="#5fb0ff" opacity=".22" stroke="#5fb0ff" stroke-width=".8"/>
  <path d="M${bx + 6},${cy0 + 40} L${bx + 286},${cy0 + 38} L${bx + 286},${cy0 + 42} z" fill="#ff4d63" stroke="#ff6b7d" stroke-width="1.2"/>
  <circle cx="${bx + 6}" cy="${cy0 + 40}" r="4" fill="#fff"/>
  <text x="${bx + 150}" y="${cy0 - 2}" font-size="10.5" fill="#a9d3ff" text-anchor="middle">전파(Ka): 수십 km로 퍼짐</text><text x="${bx + 150}" y="${cy0 + 62}" font-size="10.5" fill="#ffb3bd" text-anchor="middle">레이저: 수십~수백 m (아래 계산기)</text>
  <text x="${bx}" y="${cy0 + 108}" font-size="9.5" fill="#b9c9e6">빔이 좁을수록 수신 전력↑ · 간섭↓ → 고속·저전력, 대신 조준이 어렵다</text>`;
  return g + '</svg>';
}

// ② LEO D2C
function stSceneD2C() {
  const p = 'sd-', W = 1200, H = 600, GY = 478;
  let g = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;border-radius:8px;display:block" role="img" aria-label="LEO D2C 위성통신 개념도">${stDefs(p, `<linearGradient id="${p}dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02040b"/><stop offset=".45" stop-color="#081a3a"/><stop offset=".78" stop-color="#1d4a80"/><stop offset=".93" stop-color="#5c8fc0"/><stop offset="1" stop-color="#c9a27a"/></linearGradient><radialGradient id="${p}cov" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#57e39a" stop-opacity=".55"/><stop offset="1" stop-color="#57e39a" stop-opacity="0"/></radialGradient><linearGradient id="${p}gnd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3a33"/><stop offset="1" stop-color="#0b1714"/></linearGradient>`)}
  <rect width="${W}" height="${GY + 10}" fill="url(#${p}dusk)"/>${stStars(150, W, 300, 23)}`;
  // 빔(원뿔)과 지상 셀
  g += stCone(330, 132, 470, GY + 34, 150, '#5fb0ff', .16) + stCone(850, 150, 800, GY + 50, 210, '#ffb347', .14);
  // 산·도시·지면
  g += `<path d="M0,${GY} L60,430 L120,455 L210,380 L290,440 L360,400 L430,452 L520,360 L600,430 L690,385 L770,448 L860,372 L950,440 L1040,410 L1120,450 L1200,420 L1200,${GY + 10} L0,${GY + 10} z" fill="#1c3552"/>
  <path d="M520,360 l-22,24 l14,-4 l10,12 l12,-14 l14,6 z M860,372 l-20,22 l13,-3 l9,10 l11,-12 l12,5 z M210,380 l-18,20 l12,-3 l8,9 l9,-10 l11,5 z" fill="#eaf2fb" opacity=".9"/>
  <path d="M0,${GY + 4} L140,452 L260,470 L400,446 L560,472 L700,450 L880,474 L1020,452 L1200,470 L1200,${H} L0,${H} z" fill="url(#${p}gnd)"/>
  <ellipse cx="470" cy="${GY + 36}" rx="150" ry="22" fill="none" stroke="#9fd0ff" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/><ellipse cx="800" cy="${GY + 52}" rx="210" ry="30" fill="none" stroke="#ffd08a" stroke-width="1" stroke-dasharray="4 4" opacity=".8"/>`;
  // 도시 + 기지국 커버리지
  g += `<ellipse cx="112" cy="${GY + 6}" rx="150" ry="120" fill="url(#${p}cov)"/><g fill="#0d1b2d" stroke="#2c4566" stroke-width=".6">${[[18, 62], [44, 88], [72, 54], [150, 70], [178, 46]].map(([x, h]) => `<rect x="${x}" y="${GY + 4 - h}" width="22" height="${h}"/>`).join('')}</g>
  <g fill="#ffd77a">${[[23, 430], [31, 442], [49, 404], [57, 420], [57, 446], [77, 438], [155, 422], [163, 440], [183, 444]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="4"/>`).join('')}</g>
  <g stroke="#dfe7f5" stroke-width="1.6" fill="none"><path d="M112,${GY + 4} L120,${GY - 86} L128,${GY + 4} M114,${GY - 20} h12 M116,${GY - 46} h8 M114,${GY - 20} L126,${GY - 46} M126,${GY - 20} L116,${GY - 46}"/></g><rect x="113" y="${GY - 96}" width="14" height="10" rx="1" fill="#f4f7fd"/>
  <path d="M96,${GY - 96} q-12,10 0,22 M144,${GY - 96} q12,10 0,22" fill="none" stroke="#57e39a" stroke-width="1.6"/>`;
  // 위성: Starlink D2C(좌) · 중계 Starlink · AST 대형 배열(우)
  g += stBeam(p, 356, 96, 560, 62, '#ff4d63', 2.5);
  g += stSat(p, 330, 100, .85, -6, {laser: 1, array: 1}) + stSat(p, 590, 58, .45, 4, {laser: 1});
  g += `<g transform="translate(850,128) rotate(-7)" filter="url(#${p}sh)"><path d="M-150,-30 L150,-46 L170,30 L-130,46 z" fill="url(#${p}panel)" stroke="#f4f7fd" stroke-width="1"/>${[...Array(11)].map((_, i) => `<line x1="${-150 + i * 30 + 2 * i}" y1="${-30 - i * 1.6}" x2="${-130 + i * 30 + 2 * i}" y2="${46 - i * 1.6}" stroke="#6c7a92" stroke-width=".6"/>`).join('')}${[1, 2, 3].map(i => `<line x1="${-150 + i * 5}" y1="${-30 + i * 19}" x2="${150 + i * 5}" y2="${-46 + i * 19}" stroke="#6c7a92" stroke-width=".6"/>`).join('')}<rect x="-14" y="-12" width="28" height="18" rx="3" fill="url(#${p}gold)" stroke="#fff3c4" stroke-width=".7"/></g>`;
  g += `<line x1="960" y1="150" x2="1082" y2="${GY - 26}" stroke="#ffb347" stroke-width="2.2" stroke-dasharray="7 5"/>`;
  // 게이트웨이 + 통신사 코어
  g += stRadome(p, 1066, GY - 2, 13) + stRadome(p, 1098, GY, 13) + `<rect x="1126" y="${GY - 34}" width="52" height="38" fill="#12233a" stroke="#5a7399"/><g fill="#7fd0ff">${[0, 1, 2].map(i => `<rect x="1132" y="${GY - 28 + i * 10}" width="40" height="3"/>`).join('')}</g>`;
  // 등산객과 스마트폰 (음영지역)
  g += `<g transform="translate(500,${GY + 30})"><circle cx="0" cy="-58" r="8" fill="#0a121d"/><path d="M-8,-48 q8,-6 16,0 l4,30 l-6,2 l-2,26 h-8 l-2,-26 l-6,-2 z" fill="#0a121d"/><path d="M8,-44 l16,-14" stroke="#0a121d" stroke-width="5" stroke-linecap="round"/><rect x="20" y="-70" width="9" height="15" rx="2" fill="#dfe7f5" stroke="#0a121d" stroke-width="1"/></g>`
    + stBeam(p, 526, GY - 40, 338, 150, '#9fe8ff', 1.6);
  g += `<g transform="translate(596,${GY - 22})" filter="url(#${p}sh)"><rect x="0" y="0" width="74" height="128" rx="11" fill="#0b0f18" stroke="#cfd8e6" stroke-width="1.6"/><rect x="5" y="9" width="64" height="110" rx="6" fill="#132a48"/><rect x="26" y="4" width="22" height="3" rx="1.5" fill="#39465a"/>
  <g fill="#7fe3a8">${[0, 1, 2, 3].map(i => `<rect x="${12 + i * 7}" y="${30 - i * 4}" width="5" height="${6 + i * 4}" rx="1"/>`).join('')}</g><text x="44" y="33" font-size="10" font-weight="700" fill="#7fe3a8">SAT</text>
  <text x="37" y="58" font-size="10" font-weight="700" text-anchor="middle" fill="#fff">위성 연결됨</text><rect x="11" y="68" width="52" height="16" rx="8" fill="#2a78d6"/><text x="37" y="80" font-size="9" text-anchor="middle" fill="#fff">문자 전송 중…</text><text x="37" y="102" font-size="8.5" text-anchor="middle" fill="#9fb4d6">개조 없는 일반 폰</text></g>`;
  // 글자
  g += stT(20, 30, 'LEO D2C — 일반 스마트폰이 위성과 직접 통신', {fs: 16, b: 1}) + stT(20, 50, '기지국이 닿지 않는 곳에서 위성이 기지국 역할을 한다 · 두 가지 방식이 경쟁', {fs: 11.5, c: '#b9c9e6'});
  g += stBox(20, 178, 268, ['방식 A — 우주 기지국 (Starlink)', '위성에 기지국(eNodeB) 탑재 · 신호를 위성이 처리', '안테나 2.7×2.3m (약 6.2㎡)', '백홀: 위성 간 레이저 → Starlink 망 → 게이트웨이'], {c: '#7db8ff'})
    + stBox(912, 196, 272, ['방식 B — 우주 중계기 (AST SpaceMobile)', '위성은 신호만 중계 · 기지국은 지상 게이트웨이에', '초대형 위상배열 약 223㎡ (Block 2)', '백홀: 피더 링크(전파) → 게이트웨이 → 통신사 코어'], {c: '#ffd08a'});
  g += stBox(690, GY - 8, 262, ['단말이 약하다 → 위성 안테나가 커야 한다', '폰 출력 0.2W · 거리 350~650km', '경로 손실 약 149~154dB (1.9GHz, 계산)'], {c: '#9fe8ff'})
    + stBox(690, GY + 62, 262, ['위성이 빠르다 → 주파수·시간 보정', '초속 7.7km · 도플러 최대 ±48kHz(2GHz)', '1회 통과 약 2.5분(계산) → 위성 간 핸드오버']);
  g += stT(112, GY + 30, '지상 기지국 범위 (수 km)', {a: 'middle', fs: 11, c: '#9ff0c2'}) + stT(470, GY + 76, '음영지역 — 위성 빔이 셀 역할', {a: 'middle', fs: 11.5, b: 1, c: '#d6ecff'}) + stT(1098, GY + 30, '게이트웨이 · 통신사 코어망', {a: 'middle', fs: 11, c: '#ffe0b0'})
    + stT(330, 68, 'Starlink D2C 위성', {a: 'middle', fs: 11.5, b: 1}) + stT(850, 76, 'AST BlueBird (대형 평판 배열)', {a: 'middle', fs: 11.5, b: 1}) + stT(590, 34, '이웃 Starlink 위성', {a: 'middle', fs: 10.5, c: '#b9c9e6'}) + stT(590, 92, '→ 먼 곳의 게이트웨이로 전달', {a: 'middle', fs: 10, c: '#ffb3bd'}) + stT(462, 62, '레이저 백홀', {a: 'middle', fs: 10.5, c: '#ffb3bd'}) + stT(1040, 300, '피더 링크', {a: 'middle', fs: 10.5, c: '#ffd08a'});
  return g + '</svg>';
}

// ③ LEO 지상국
function stSceneGS() {
  const p = 'sg-', W = 1200, H = 600, GY = 452;
  let g = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;border-radius:8px;display:block" role="img" aria-label="LEO 지상국 위성통신 개념도">${stDefs(p, `<linearGradient id="${p}dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030713"/><stop offset=".5" stop-color="#0c2148"/><stop offset=".82" stop-color="#3a5f96"/><stop offset=".94" stop-color="#d98b5a"/><stop offset="1" stop-color="#f3c07a"/></linearGradient><linearGradient id="${p}gnd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22362b"/><stop offset="1" stop-color="#0a130e"/></linearGradient>`)}
  <rect width="${W}" height="${GY + 6}" fill="url(#${p}dusk)"/>${stStars(140, W, 280, 51)}
  <path d="M0,${GY} L90,418 L190,440 L300,410 L420,442 L560,424 L700,444 L840,416 L960,440 L1080,420 L1200,438 L1200,${GY + 8} L0,${GY + 8} z" fill="#1b2f4a"/>
  <rect x="0" y="${GY}" width="${W}" height="${H - GY}" fill="url(#${p}gnd)"/>`;
  const S1 = [350, 96], S2 = [700, 70], S3 = [1040, 56];
  // 빔: 사용자(파랑) · 게이트웨이 피더(주황) · 레이저(빨강) · 다음 위성(점선)
  g += stCone(S1[0], S1[1] + 20, 118, GY + 6, 46, '#5fb0ff', .12);
  g += stBeam(p, 118, GY - 44, S1[0] - 10, S1[1] + 22, '#5fb0ff', 2.4) + [0, 1, 2].map(i => stBeam(p, 470 + i * 44, GY - 34, S1[0] + 8, S1[1] + 24, '#ffb347', 1.8, i === 1)).join('') + [0, 1].map(i => stBeam(p, 536 + i * 44, GY - 62, S2[0] - 6, S2[1] + 24, '#ffb347', 1.8, i === 0)).join('')
    + `<line x1="130" y1="${GY - 46}" x2="${S2[0] - 20}" y2="${S2[1] + 22}" stroke="#9fd0ff" stroke-width="1.4" stroke-dasharray="5 6" opacity=".8"/>` + stBeam(p, S2[0] + 30, S2[1] - 12, S3[0] - 28, S3[1] - 8, '#ff4d63', 2.6);
  g += `<path d="M250,150 Q700,-10 1150,120" fill="none" stroke="#8fb4ff" stroke-width="1" stroke-dasharray="2 7" opacity=".4"/>` + stSat(p, S1[0], S1[1], .8, -8, {laser: 1, dish: 1}) + stSat(p, S2[0], S2[1], .8, 2, {laser: 1, dish: 1}) + stSat(p, S3[0], S3[1], .55, 9, {laser: 1});
  // 집 + 사용자 단말
  g += `<g transform="translate(70,${GY})"><rect x="0" y="-40" width="96" height="46" fill="#162536" stroke="#3b5578"/><path d="M-10,-40 L48,-74 L106,-40 z" fill="#22364f" stroke="#3b5578"/><rect x="14" y="-26" width="18" height="16" fill="#ffd77a"/><rect x="60" y="-22" width="16" height="28" fill="#0c1622"/><g transform="translate(56,-70) rotate(-24)"><rect x="-17" y="-4" width="34" height="8" rx="1.5" fill="url(#${p}panel)" stroke="#f4f7fd" stroke-width=".8"/></g><line x1="56" y1="-66" x2="56" y2="-56" stroke="#c9d3e3" stroke-width="2"/></g>`;
  // 게이트웨이 사이트: 울타리 + 레이돔 2열 + 장비실
  g += `<path d="M420,${GY + 18} L700,${GY + 18} L724,${GY - 6} L444,${GY - 6} z" fill="#2c3b33" stroke="#6f8172" stroke-width="1"/>`
    + [0, 1, 2, 3, 4].map(i => stRadome(p, 492 + i * 44, GY - 48, 14)).join('') + [0, 1, 2, 3, 4].map(i => stRadome(p, 470 + i * 44, GY - 20, 16)).join('')
    + `<rect x="690" y="${GY - 32}" width="40" height="26" fill="#1a2a3d" stroke="#5a7399"/><rect x="696" y="${GY - 26}" width="10" height="20" fill="#0b131d"/><g stroke="#8fa39a" stroke-width="1">${[...Array(15)].map((_, i) => `<line x1="${420 + i * 20}" y1="${GY + 18}" x2="${420 + i * 20}" y2="${GY + 8}"/>`).join('')}<line x1="420" y1="${GY + 10}" x2="700" y2="${GY + 10}"/></g>`;
  // 광케이블 → PoP → 도시
  g += `<path d="M730,${GY + 2} Q790,${GY + 60} 900,${GY + 44} T1010,${GY + 4}" fill="none" stroke="#ff9a3c" stroke-width="3" opacity=".9"/><path class="st-flow" d="M730,${GY + 2} Q790,${GY + 60} 900,${GY + 44} T1010,${GY + 4}" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="3 16"/>
  <g transform="translate(1000,${GY})"><rect x="0" y="-52" width="96" height="58" fill="#101d30" stroke="#5a7399"/><g fill="#6fd0ff">${[0, 1, 2, 3].map(i => `<rect x="8" y="${-44 + i * 11}" width="80" height="3.5" opacity=".9"/>`).join('')}</g></g>
  <g fill="#0d1b2d" stroke="#2c4566" stroke-width=".6">${[[1106, 78], [1130, 110], [1156, 64], [1178, 92]].map(([x, h]) => `<rect x="${x}" y="${GY + 4 - h}" width="20" height="${h}"/>`).join('')}</g><g fill="#ffd77a">${[[1111, 392], [1135, 360], [1143, 384], [1161, 404], [1183, 378], [1183, 398]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="4"/>`).join('')}</g>`;
  // 먼 게이트웨이 + 비구름 (사이트 다이버시티)
  g += `<g opacity=".95"><g fill="#56637a" filter="url(#${p}haze)"><ellipse cx="880" cy="258" rx="80" ry="22"/></g><g fill="#7c8aa3"><ellipse cx="850" cy="256" rx="38" ry="16"/><ellipse cx="892" cy="248" rx="44" ry="20"/><ellipse cx="928" cy="260" rx="32" ry="14"/></g><g stroke="#9fd0ff" stroke-width="1.2" opacity=".8">${[...Array(9)].map((_, i) => `<line x1="${832 + i * 13}" y1="278" x2="${826 + i * 13}" y2="300"/>`).join('')}</g></g>`
    + stRadome(p, 872, GY - 18, 9) + stRadome(p, 894, GY - 16, 9) + `<line x1="884" y1="${GY - 34}" x2="${S2[0] + 14}" y2="${S2[1] + 24}" stroke="#ffb347" stroke-width="1.4" stroke-dasharray="3 5" opacity=".55"/>`;
  // 글자
  g += stT(20, 30, 'LEO 지상국 — 위성과 인터넷을 잇는 관문', {fs: 16, b: 1}) + stT(20, 50, '사용자 단말 → 위성 → 게이트웨이 → 광케이블 → 인터넷 · 위성은 몇 분마다 바뀐다', {fs: 11.5, c: '#b9c9e6'});
  g += stNo(214, 300, 1, '#9fd0ff') + stNo(424, 300, 2) + stNo(560, GY + 40, 3) + stNo(880, GY + 78, 4, '#ffb37a') + stNo(868, 70, 5, '#ff8fa0');
  g += stBox(14, 486, 252, ['① 사용자 링크 (Ku 대역)', '평판 위상배열 단말이 위성을 전자식으로 추적', '수신 10.7~12.75 / 송신 13.75~14.5GHz'], {c: '#7db8ff'})
    + stBox(276, 312, 268, ['② 피더 링크 (Ka·E 대역)', 'Ka 17.8~18.6↓ / 27.5~30.0↑ GHz', 'E대역 71~76↓ / 81~86↑ GHz — 용량 확대용'], {c: '#ffd08a'})
    + stBox(408, 500, 300, ['③ 게이트웨이 사이트', '접시(레이돔) 여러 대가 각각 다른 위성을 추적', '기존 약 1.85m × 평균 15대(추정) · 신형 1.99m × 40대'], {c: '#ffd08a'})
    + stBox(760, 516, 232, ['④ 광케이블 백홀 → PoP', '인터넷 교환점(IXP)에서 다른 망과 연결'], {c: '#ffb37a'})
    + stBox(900, 96, 284, ['⑤ 위성 간 레이저 중계', '근처에 게이트웨이가 없으면 다른 위성으로 넘긴다'], {c: '#ff8fa0'});
  g += stT(880, 322, '비 — 높은 주파수는 약해진다', {a: 'middle', fs: 10.5, c: '#cfe6ff'}) + stT(880, 336, '→ 맑은 쪽 게이트웨이로 전환', {a: 'middle', fs: 10.5, c: '#cfe6ff'}) + stT(S2[0], S2[1] - 28, '다음 위성 (핸드오버)', {a: 'middle', fs: 10.5, c: '#b9c9e6'}) + stT(118, GY + 28, '가정 · 선박 · 항공기', {a: 'middle', fs: 11, c: '#cfe0f7'}) + stT(1048, GY + 26, 'PoP · 데이터센터', {a: 'middle', fs: 11, c: '#cfe0f7'});
  return g + '</svg>';
}
