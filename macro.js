'use strict';
// 통신장비 탭 — ① 미국 7GHz(FR3) 경매 ② 글로벌 통신 Macro Index(미국 통신장비 출하·재고·수주·가격) ③ 관련 종목
// 데이터: manual/us_spectrum.csv · data/uscensus.json의 macro(collect/uscensus.py, FRED) · prices · snapshot
// app.js 전역(S, $, esc, nf, pct, pp, sgn, col, ym, addMonths, lineChart, ret, fmtCap)만 쓴다.
(function () {
  // ── 국내 장비사 역할(iM증권 2026-12-14 표2) + 대시보드 분류 보완
  const ROLE = [
    ['218410', 'RFHIC', '기지국 RU 송신용 GaN 전력증폭기(PA)', '고출력 PA 비중 확대 (O)', 'iM'],
    ['032500', '케이엠더블유', '기지국 RU 내 RF 필터·안테나', '고집적 다중안테나 (O)', 'iM'],
    ['230240', '에치에프알', 'RU–DU 연결 프론트홀', '기지국 수 증가 시 회선 증가 (추론)', 'iM'],
    ['073490', 'LIG아큐버', '무선망 품질 계측장비·인빌딩 스몰셀', '커버리지 보완 수요 (O)', 'iM'],
    ['050890', '쏠리드', '도심 밀집·인빌딩 DAS 중계기', '커버리지 보완 수요 (O)', 'iM'],
    ['088800', '에이스테크', '기지국 안테나·RF 부품', '대시보드 분류(추가)', 'DB'],
    ['049080', '기가레인', 'RF 커넥터·케이블 어셈블리', '대시보드 분류(추가)', 'DB'],
  ];
  // ── 매크로 지표별 관련 종목(대시보드 분류 · 연결은 사업 노출 기준, 인과 아님)
  const LINK = [
    {k: '무선 장비 출하·수주', ser: ['A34XVS', 'A34XNO', 'PCU334220334220'], ids: ['218410', '032500', '050890', '088800', '230240', '073490', '049080', 'NOK', 'ERIC']},
    {k: '유선·광 장비 출하·가격', ser: ['A34XVS', 'A34XUO', 'PCU334210334210', 'IZ3342'], ids: ['039560', '115440', '056360', '138080', '046970', 'CSCO', 'ANET', 'CIEN', 'LITE']},
    {k: '전선·케이블 가격', ser: ['PCU3359233592', 'PCU3359293359291'], ids: ['010170', 'GLW']},
    {k: '고객(미국 통신사 Capex 주체)', ser: ['A34XNO'], ids: ['T', 'VZ', 'TMUS']},
  ];
  const NAME = {A34XVS: '출하', A34XTI: '재고', A34XNO: '신규수주', A34XUO: '수주잔고', IZ3342: '수입물가', PCU33423342: '통신장비 PPI', PCU334210334210: '유선장비 PPI', PCU334220334220: '무선장비 PPI', PCU3359233592: '통신·에너지 전선 PPI', PCU3359293359291: '비철 전력 전선 PPI'};

  const fm = d => d ? d.slice(2, 4) + '.' + d.slice(5, 7) : '—';
  const sorted = o => Object.entries(o || {}).filter(e => e[1] != null && isFinite(e[1])).sort((a, b) => a[0] < b[0] ? -1 : 1);
  function yoyMap(o) { const m = new Map(sorted(o)), out = new Map(); for (const [d, v] of m) { const v0 = m.get(addMonths(d, -12)); if (v0) out.set(d, (v / v0 - 1) * 100); } return out; }
  const ma = (m, d, n) => { const a = []; for (let i = 0; i < n; i++) { const x = m.get(addMonths(d, -i)); if (x == null) return null; a.push(x); } return a.reduce((s, x) => s + x, 0) / n; };
  const pctile = (arr, v) => arr.length ? arr.filter(x => x <= v).length / arr.length * 100 : null;
  const tag = (t, hot) => `<span class="tag ${hot ? 'high' : ''}">${esc(t)}</span>`;
  const memberOf = id => { for (const g of S.data.universe.groups) { const m = g.members.find(x => x.id === id); if (m) return {m, g}; } return null; };

  // ───────── ① 7GHz
  function spectrumHTML() {
    const R = (S.data.manual.us_spectrum || []).filter(r => /7GHz|7\.125|어퍼 C밴드|Auction 115|C밴드\(3\.7|Pdium|WRC-27/.test(r.title + r.detail)).sort((a, b) => a.date < b.date ? -1 : 1);
    const today = new Date().toISOString().slice(0, 10);
    const dd = d => { const n = Math.round((Date.parse(d) - Date.parse(today)) / 864e5); return n > 0 ? `D-${n}` : n === 0 ? 'D-day' : ''; };
    const near = (R.find(r => r.date >= addMonths(today, -1)) || {}).date;
    const rows = R.map(r => `<tr${r.date === near ? ' id="mc-near"' : ''}><td class="l" style="white-space:nowrap">${esc(r.date.slice(2).replace(/-/g, '.'))}<div class="sub">${esc(dd(r.date))}</div></td><td class="l"><b>${esc(r.title)}</b><div class="sub">${esc(r.detail)}</div>${r.impact && r.impact !== '—' ? `<div class="sub" style="color:var(--ink2)">→ ${esc(r.impact)}</div>` : ''}</td><td class="l">${tag(r.status, /예정|진행/.test(r.status))}</td></tr>`).join('');
    const snap = S.data.snapshot?.items || {};
    const role = ROLE.map(([id, nm, what, why, src]) => { const s = snap[id] || {}; const r = k => ret(id, k); return `<tr><td class="l"><b>${esc(nm)}</b> <span class="sub">${id}</span></td><td class="l">${esc(what)}<div class="sub">${esc(why)}${src === 'DB' ? '' : ' · iM증권'}</div></td><td>${fmtCap(s.mcap, s.currency)}</td>${['1W', '1M', 'YTD'].map(k => `<td class="${sgn(r(k))}">${pct(r(k))}</td>`).join('')}</tr>`; }).join('');
    return `<h2>미국 7GHz(FR3) 경매 — 6G 주파수 일정과 장비 수요 경로</h2>
    <div class="grid2">
      <section class="card"><h3>일정 — 어퍼 C밴드 → 7GHz</h3><div class="sub">manual/us_spectrum.csv 중 7GHz·어퍼 C밴드·C밴드 거래 행 · 지난 일정은 결과 확인 후 상태 변경</div>
        <div id="mc-tl" style="overflow:auto;max-height:430px;margin-top:6px"><table class="wrap"><tbody>${rows || '<tr><td class="l sub">해당 행 없음</td></tr>'}</tbody></table></div></section>
      <section class="card"><h3>왜 장비 수요인가 — 대역 특성</h3>
        <table class="wrap" style="margin-top:6px"><thead><tr><th class="l">구분</th><th class="l">저대역 (700~800MHz)</th><th class="l">고대역 (3.5~28GHz, 7GHz 포함)</th></tr></thead><tbody>
        ${[['용도', '라디오·항공·저대역 통신·TV', '5G~6G·초고속 통신·산업용 Private 5G'], ['속도', '낮음', '빠름'], ['도달거리', '긺', '짧음'], ['건물 투과', '우수', '낮음'], ['대역폭 확보', '어려움', '유리'], ['기지국 밀도', '낮음', '높음']].map(r => `<tr><td class="l">${r[0]}</td><td class="l sub">${r[1]}</td><td class="l">${r[2]}</td></tr>`).join('')}</tbody></table>
        <div class="note">(F) 7GHz는 3.5GHz 대비 대역폭이 넓지만 장애물에 약하고 도달거리가 짧다. 삼성전자는 2026-02 KT·키사이트와 7GHz 최대 3Gbps를 검증했고, 12-09 6G 비전 페스트에서 7GHz 지원 기지국을 공개했다(iM증권). · (O, iM증권) 미국 장비 투자 사이클이 2027 어퍼 C밴드 → 2028 7GHz로 길어질 가능성, 동일 커버리지에 고출력 PA·고집적 다중안테나·스몰셀·중계기 수요 증가</div>
        <h3 style="margin-top:12px">국내 장비사 역할과 주가</h3>
        <div style="overflow:auto"><table class="wrap"><thead><tr><th class="l">종목</th><th class="l">기지국 내 역할 · 연결 근거</th><th>시총</th><th>1W</th><th>1M</th><th>YTD</th></tr></thead><tbody>${role}</tbody></table></div>
        <div class="note">역할: iM증권 통신 Weekly(2026-12-14) 표2, 에이스테크·기가레인은 대시보드 분류로 추가 · 수익률은 대시보드 시세(${esc(S.data.snapshot?.updated || '')}) · 매수·매도 의견 아님</div></section>
    </div>`;
  }

  // ───────── ② Macro Index
  function macroCalc() {
    const M = S.data.uscensus?.macro || {};
    if (!M.A34XVS || !M.A34XTI) return null;
    const Y = {}; for (const k of Object.keys(M)) Y[k] = yoyMap(M[k].points);
    const spread = new Map(); for (const [d, a] of Y.A34XVS) { const b = Y.A34XTI.get(d); if (b != null) spread.set(d, a - b); }
    const bb = new Map(); const vs = new Map(sorted(M.A34XVS.points)), no = new Map(sorted(M.A34XNO?.points));
    for (const d of vs.keys()) { const a = ma(no, d, 3), b = ma(vs, d, 3); if (a != null && b) bb.set(d, a / b); }
    return {M, Y, spread, bb};
  }
  function macroHTML(C) {
    if (!C) return `<h2>글로벌 통신 Macro Index — 미국 통신장비 출하·재고·수주·가격</h2><div class="empty">data/uscensus.json에 macro 없음 — 전체 갱신 후 표시</div>`;
    const {M, Y, spread, bb} = C, last = [...spread.keys()].at(-1);
    const sp = spread.get(last), sp3 = [...spread.keys()].slice(-4, -3).map(d => spread.get(d))[0];
    const hist = [...spread.values()];
    const kpi = (lab, val, chg, foot) => `<div class="kpi" style="min-height:96px"><div class="lab">${lab}</div><div class="val">${val}</div><div class="chg">${chg}</div><div class="foot">${foot}</div></div>`;
    const ylast = k => { const m = Y[k]; if (!m || !m.size) return [null, null]; const d = [...m.keys()].at(-1); return [m.get(d), d]; };
    const [ys, ds] = ylast('A34XVS'), [yi] = ylast('A34XTI'), [yn] = ylast('A34XNO'), [yu] = ylast('A34XUO'), [yp, dp] = ylast('PCU33423342'), [yw] = ylast('PCU334220334220');
    const bbl = bb.get(last), bb12 = bb.get(addMonths(last, -12));
    // 표
    const rows = Object.keys(NAME).filter(k => M[k]).map(k => {
      const P = sorted(M[k].points), [d1, v1] = P.at(-1), m = new Map(P), v0 = m.get(addMonths(d1, -1)), y = Y[k].get(d1), y3 = ma(Y[k], d1, 3);
      const yh = [...Y[k].entries()].filter(e => e[0] >= addMonths(d1, -120)).map(e => e[1]);
      const pk = P.filter(e => e[0] >= addMonths(d1, -120)).reduce((a, e) => e[1] > a[1] ? e : a, P.at(-1));
      const unit = /백만달러/.test(M[k].unit) ? '$m' : 'pt';
      return `<tr><td class="l">${esc(M[k].name)}<div class="sub"><a href="${esc(M[k].url)}" target="_blank" rel="noopener">${k}</a></div></td><td>${nf(v1, unit === '$m' ? 0 : 1)} <span class="sub">${unit} ${fm(d1)}</span></td><td class="${sgn(v0 ? v1 / v0 - 1 : null)}">${v0 ? pct((v1 / v0 - 1) * 100) : '—'}</td><td class="${sgn(y)}"><b>${pct(y)}</b></td><td class="${sgn(y3)}">${pct(y3)}</td><td>${nf(pctile(yh, y), 0)}<span class="sub">%ile</span></td><td>${pct((v1 / pk[1] - 1) * 100, 0)}<div class="sub">고점 ${fm(pk[0])}</div></td></tr>`;
    }).join('');
    return `<h2>글로벌 통신 Macro Index — 미국 통신장비 출하·재고·수주·가격</h2>
    <div class="kpis">
      ${kpi('출하−재고 YoY', `${pp(sp)}`, `3개월 전 ${pp(sp3)} · 1993년 이후 ${nf(pctile(hist, sp), 0)}백분위`, `비방산 통신장비 · ${fm(last)} · 양수 = 출하가 재고보다 빠르게 증가`)}
      ${kpi('출하 · 재고 YoY', `${pct(ys)} <span class="sub">/ ${pct(yi)}</span>`, `신규수주 ${pct(yn)} · 수주잔고 ${pct(yu)}`, `Census M3 34X · ${fm(ds)}`)}
      ${kpi('수주/출하 (3개월 평균)', nf(bbl, 2), `1년 전 ${nf(bb12, 2)} · 1 초과 = 수주가 출하보다 많음`, '신규수주 ÷ 출하액')}
      ${kpi('통신장비 PPI YoY', pct(yp), `무선장비 PPI ${pct(yw)} · 수입물가 ${pct(ylast('IZ3342')[0])}`, `BLS · ${fm(dp)}`)}
    </div>
    <div class="grid2" style="margin-top:12px">
      <section class="card"><h3>출하−재고 YoY (장기, 1993~)</h3><div id="mc-sp-l"></div><div class="note">재고 사이클 지표 — 출하 증가율이 재고 증가율을 웃돌면 재고 소진 국면 (F: 계산식 · 해석 O)</div></section>
      <section class="card"><h3>출하−재고 YoY (단기, 2022~) · 수주/출하</h3><div id="mc-sp-s"></div><div class="note">점선 = (신규수주 ÷ 출하, 3개월 평균 − 1) × 100 · 0 = 수주와 출하 균형, 양수 = 수주 우위</div></section>
      <section class="card"><h3>출하·재고·신규수주 (백만달러, 계절조정)</h3><div id="mc-lv"></div></section>
      <section class="card"><h3>출하·재고·신규수주·수주잔고 YoY</h3><div id="mc-yoy"></div></section>
      <section class="card"><h3>통신장비 가격 YoY — 수입물가·PPI</h3><div id="mc-px"></div><div class="note">수입물가 = 수입 통신장비 가격(NAICS 3342) · 유선 = 전화·유선 데이터 네트워크장비(334210) · 무선 = 방송·무선통신장비(334220)</div></section>
      <section class="card"><h3>전선·케이블 PPI YoY</h3><div id="mc-wire"></div><div class="note">비철금속 전력 전선은 구리 가격 영향이 크다 (F) · 광케이블 PPI(335921)는 2025-06 이후 발표 중단</div></section>
    </div>
    <section class="card" style="margin-top:12px"><h3>지표 요약</h3><div style="overflow:auto"><table><thead><tr><th class="l">지표</th><th>최신</th><th>전월 대비</th><th>전년 대비</th><th>3개월 평균 YoY</th><th>YoY 10년 백분위</th><th>10년 고점 대비</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="note">출처: US Census Bureau M3(제조업 출하·재고·수주), BLS PPI·수입물가 — FRED 경유 자동 수집(collect/uscensus.py, 평일 09:20) · 34X = 비방산 통신장비 · iM증권 통신 Weekly '글로벌 통신 Macro Index'와 같은 계열 · 갱신 ${esc(S.data.uscensus?.updated || '')}${S.data.uscensus?.errors?.macro ? ' · <span class="dn">일부 수집 실패</span>' : ''}</div></section>`;
  }
  function macroCharts(C) {
    if (!C) return;
    const {M, Y, spread, bb} = C;
    const line = (el, from, list, extra = {}) => {
      const e = $(el); if (!e) return;
      const xs = [...new Set(list.flatMap(s => [...s.m.keys()]))].filter(d => d >= from).sort();
      lineChart(e, {x: xs, height: 230, yfmt: extra.yfmt || (v => nf(v, 0)), series: list.map((s, i) => ({name: s.name, color: s.color || col(i), dash: s.dash, values: xs.map(d => s.m.get(d) ?? null)}))});
    };
    const zero = m => new Map([...m.keys()].map(d => [d, 0]));
    line('#mc-sp-l', '1993-01-01', [{name: '출하−재고 YoY(%p)', m: spread, color: col(0)}, {name: '0', m: zero(spread), color: '#b9c3c6', dash: true}], {yfmt: v => nf(v, 0)});
    const bbs = new Map([...bb].map(([d, v]) => [d, (v - 1) * 100]));
    line('#mc-sp-s', '2022-01-01', [{name: '출하−재고 YoY(%p)', m: spread, color: col(0)}, {name: '(수주/출하 − 1)×100', m: bbs, color: col(3), dash: true}, {name: '0', m: zero(spread), color: '#b9c3c6', dash: true}]);
    const lv = k => new Map(sorted(M[k]?.points));
    line('#mc-lv', '2010-01-01', [{name: '출하', m: lv('A34XVS')}, {name: '총재고', m: lv('A34XTI')}, {name: '신규수주', m: lv('A34XNO'), dash: true}], {yfmt: v => nf(v / 1000, 1) + 'k'});
    line('#mc-yoy', '2010-01-01', ['A34XVS', 'A34XTI', 'A34XNO', 'A34XUO'].filter(k => Y[k]).map((k, i) => ({name: NAME[k], m: Y[k], dash: i === 3})));
    line('#mc-px', '2010-01-01', ['IZ3342', 'PCU33423342', 'PCU334210334210', 'PCU334220334220'].filter(k => Y[k]).map(k => ({name: NAME[k], m: Y[k]})));
    line('#mc-wire', '2010-01-01', ['PCU3359233592', 'PCU3359293359291'].filter(k => Y[k]).map(k => ({name: NAME[k], m: Y[k]})));
  }

  // ───────── ③ 관련 종목
  function stocksHTML(C) {
    const snap = S.data.snapshot?.items || {}, Ks = ['1W', '1M', '6M', '1Y', 'YTD'];
    const sig = k => { if (!C || !C.Y[k]) return ''; const m = C.Y[k], d = [...m.keys()].at(-1), y = m.get(d), y3 = m.get(addMonths(d, -3)); return `<span class="tag" title="${esc(C.M[k].name)} ${fm(d)} YoY">${esc(NAME[k])} ${pct(y, 0)}${y3 != null ? (y > y3 ? ' ↑' : ' ↓') : ''}</span>`; };
    const body = LINK.map(L => {
      const rs = L.ids.map(id => { const x = memberOf(id); if (!x) return ''; const s = snap[id] || {}, bm = x.g.bm;
        return `<tr><td class="l"><b>${esc(x.m.name)}</b> <span class="sub">${esc(x.g.name)}</span></td><td>${fmtCap(s.mcap, s.currency)}</td>${Ks.map(k => { const v = ret(id, k); return `<td class="${sgn(v)}">${pct(v)}</td>`; }).join('')}<td class="${sgn(ret(id, '3M', bm))}">${pct(ret(id, '3M', bm))}<div class="sub">vs ${esc(bm)}</div></td><td>${s.per == null || !isFinite(s.per) ? '—' : s.per < 0 ? '<span class="sub">적자</span>' : nf(s.per, 1)}</td></tr>`; }).join('');
      return `<tr><td class="l" colspan="9" style="background:var(--chip);font-weight:600">${esc(L.k)} <span style="font-weight:400">${L.ser.map(sig).join(' ')}</span></td></tr>${rs}`;
    }).join('');
    return `<section class="card" style="margin-top:12px"><h3>관련 종목 — 매크로 지표 노출별</h3><div class="sub">묶음 머리의 태그 = 연결 지표의 최신 YoY와 3개월 전 대비 방향(↑ 개선·↓ 둔화) · 연결은 사업 노출 기준이며 인과 관계가 아님 · 매수·매도 의견 아님</div>
    <div style="overflow:auto;margin-top:6px"><table><thead><tr><th class="l">종목</th><th>시총</th>${Ks.map(k => `<th>${k}</th>`).join('')}<th>3M 상대</th><th>PER</th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="note">시세 ${esc(S.data.snapshot?.updated || '')} 기준(국내 KIS·해외 Yahoo, 가격수익률) · PER은 스냅샷 값(국내 KIS, 해외 Yahoo trailing) · 지표–주가 선행 상관은 위 '투자 신호판' 겹쳐보기에서 '미국 통신장비' 지표를 선택</div></section>`;
  }

  window.renderMacro = function (el) {
    if (!el || !S.data) return;
    let C = null; try { C = macroCalc(); } catch (e) { console.error('macro calc', e); }
    let h = '';
    try { h += spectrumHTML(); } catch (e) { h += `<div class="empty">7GHz 섹션 오류: ${esc(e.message)}</div>`; }
    try { h += macroHTML(C); } catch (e) { h += `<div class="empty">Macro Index 오류: ${esc(e.message)}</div>`; }
    try { h += stocksHTML(C); } catch (e) { h += `<div class="empty">관련 종목 오류: ${esc(e.message)}</div>`; }
    el.innerHTML = h;
    try { const tl = el.querySelector('#mc-tl'), nr = el.querySelector('#mc-near'); if (tl && nr) tl.scrollTop = nr.offsetTop - 4; } catch (e) {}
    try { macroCharts(C); } catch (e) { console.error('macro charts', e); }
  };
})();
