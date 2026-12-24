'use strict';
// 통신장비 탭 — 국내 전송장비 교체 점검(우리넷·코위버 품목 매출 + 양자보안(PQC·QKD) 적용 현황)
// 데이터: manual/kr_transport_sales.csv(DART 정기보고서 '매출실적'·'주요 제품' 표, 누적 기준) · manual/kr_qsafe_deploy.csv · data/financials.json · snapshot
// app.js 전역(S, $, esc, nf, pct, sgn, col, barChart, ret, fmtCap)만 쓴다.
(function () {
  const ORDER = {Q1: 1, H1: 2, Q3YTD: 3, FY: 4};
  const GRP = {
    '코위버': ['PTN', 'WDM·송변전', 'MSPP·MUX 등', '기타·상품'],
    '우리넷': ['PTN', 'SPN(암호화)', 'MSPP', 'AGW'],
  };
  const CODE = {'코위버': '056360', '우리넷': '115440'};
  const STOCKS = [['115440', '전송장비(PTN·POTN·암호화 SPN) · KT·SKB·국방'], ['056360', '전송장비(PTN·WDM·ROADM·QKD) · LGU+·KT·한전'], ['039560', '액세스·스위치 (비교용)'], ['046970', '광부품(PLC·PD) — 전송장비 아님, 양자 테마 연결뿐'], ['138080', '광트랜시버 (비교용)']];

  // {company: {period: {grp: 값(십억원)}}}
  function load() {
    const R = S.data.manual.kr_transport_sales;
    if (!R) return null;
    const M = {};
    for (const r of R) {
      const v = +r.value_bn; if (!isFinite(v)) continue;
      const c = (M[r.company] ||= {}), p = (c[r.period] ||= {});
      p[r.grp] = (p[r.grp] || 0) + v;
    }
    return M;
  }
  const yp = p => [p.slice(0, 4), p.slice(4)];
  // 누적 → 분기: Q1, H1−Q1, Q3YTD−H1, FY−Q3YTD (양쪽 다 있을 때만)
  function quarters(c, g) {
    const out = [];
    const years = [...new Set(Object.keys(c).map(p => p.slice(0, 4)))].sort();
    for (const y of years) {
      const v = k => c[y + k]?.[g] ?? (c[y + k] && g !== '합계' && c[y + k]['합계'] != null ? 0 : null);
      const q = [v('Q1'), v('H1') != null && v('Q1') != null ? v('H1') - v('Q1') : null, v('Q3YTD') != null && v('H1') != null ? v('Q3YTD') - v('H1') : null, v('FY') != null && v('Q3YTD') != null ? v('FY') - v('Q3YTD') : null];
      q.forEach((x, i) => out.push([`${y}-${String(i * 3 + 1).padStart(2, '0')}-01`, x]));
    }
    return out;
  }
  const yoy = (a, b) => a != null && b ? (a / b - 1) * 100 : null;
  const tag = (t, hot) => `<span class="tag ${hot ? 'high' : ''}">${esc(t)}</span>`;

  function compareHTML(M) {
    const latest = c => Object.keys(M[c]).filter(p => /Q3YTD|H1|Q1/.test(p)).sort((a, b) => a.slice(0, 4) - b.slice(0, 4) || ORDER[yp(a)[1]] - ORDER[yp(b)[1]]).at(-1);
    let body = '', kp = [];
    for (const c of Object.keys(GRP)) {
      const C = M[c]; if (!C) continue;
      const lp = latest(c), [ly, lk] = yp(lp), pp = (+ly - 1) + lk;
      const cols = [`${+ly - 2}FY`, `${+ly - 1}FY`, pp, lp];
      const grs = [...GRP[c], '합계'];
      body += `<tr><td class="l" colspan="7" style="background:var(--chip);font-weight:600">${esc(c)} <span class="sub">${CODE[c]}</span></td></tr>` + grs.map(g => {
        const v = p => C[p] ? (C[p][g] ?? (g !== '합계' && C[p]['합계'] != null ? 0 : null)) : null;
        const y = yoy(v(lp), v(pp));
        return `<tr${g === '합계' ? ' style="font-weight:600"' : ''}><td class="l">${esc(g)}</td>${cols.map(p => `<td>${v(p) == null ? '—' : nf(v(p), 1)}</td>`).join('')}<td class="${sgn(y)}">${y == null ? '—' : pct(y, 0)}</td><td>${v(lp) != null && C[lp]['합계'] && g !== '합계' ? nf(v(lp) / C[lp]['합계'] * 100, 0) + '%' : ''}</td></tr>`;
      }).join('');
      const lab = lk === 'Q3YTD' ? `${ly.slice(2)}년 1~9월` : lk === 'H1' ? `${ly.slice(2)}년 상반기` : `${ly.slice(2)}년 1Q`;
      const g1 = c === '코위버' ? ['PTN', 'WDM·송변전'] : ['PTN', 'SPN(암호화)'];
      for (const g of g1) { const a = C[lp]?.[g] ?? 0, b = C[pp]?.[g] ?? 0; kp.push([`${c} ${g}`, `${nf(a, 1)}<span style="font-size:13px"> 십억원</span>`, `<span class="${sgn(yoy(a, b))}">${pct(yoy(a, b), 0)}</span> YoY (전년 ${nf(b, 1)})`, `${lab} 누적 · DART`]); }
      body += '';
    }
    const kpi = k => `<div class="kpi" style="min-height:92px"><div class="lab">${esc(k[0])}</div><div class="val">${k[1]}</div><div class="chg">${k[2]}</div><div class="foot">${esc(k[3])}</div></div>`;
    return `<div class="kpis">${kp.map(kpi).join('')}</div>
    <div class="grid2" style="margin-top:12px;grid-template-columns:1.05fr 1fr">
      <section class="card"><h3>품목 묶음별 매출 (십억원, 누적)</h3><div class="sub">DART 정기보고서 '매출실적'·'주요 제품' 표 · YoY = 최신 누적 vs 전년 동기 누적</div>
        <div style="overflow:auto;margin-top:6px"><table><thead><tr><th class="l">품목</th><th>전전년</th><th>전년</th><th>전년 동기</th><th>최신 누적</th><th>YoY</th><th>비중</th></tr></thead><tbody>${body}</tbody></table></div>
        <div class="note">(F) 코위버는 보고서마다 품목 라벨이 뒤바뀌어 기재됨 — 사업보고서와 분기보고서 간 WDM↔송변전용, MSPP↔MUX↔CCTV. 같은 값(예: 2024년 3,996백만원)이 보고서별로 MSPP·CCTV·MUX로 표기 → 묶음 합계로만 비교. PTN 라벨은 일관. 1Q25 보고서는 당기 품목 칸이 공란 [미확보]. 우리넷 POTN·WDM은 별도 품목으로 공시되지 않음.</div></section>
      <section class="card"><h3>분기 매출 추이 (누적 차감)</h3><div class="sub">Q2 = 반기 − 1Q, Q3 = 3Q 누적 − 반기, Q4 = 연간 − 3Q 누적 · 공란 = 원자료 없음</div>
        <div id="tp-c-kw" style="margin-top:6px"></div><div id="tp-c-wn" style="margin-top:10px"></div></section>
    </div>`;
  }

  function deployHTML() {
    const R = (S.data.manual.kr_qsafe_deploy || []).slice().sort((a, b) => a.date < b.date ? 1 : -1);
    if (!R.length) return '';
    const hot = s => /상용/.test(s);
    const bucket = s => /상용/.test(s) ? '상용(일부 구간·회선·자가망)' : /시범|실증|시험망|테스트베드/.test(s) ? '시범·실증' : /정책|계획/.test(s) ? '정책·계획' : '기타(개발·회선 사업)';
    const cnt = {}; R.forEach(r => { if (r.stage !== '체크포인트') { const b = bucket(r.stage); cnt[b] = (cnt[b] || 0) + 1; } });
    const rows = R.map(r => {
      const src = [r.source_url, r.second_source_url].filter(Boolean).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">${i ? '보조' : '출처'}</a>`).join(' · ');
      return `<tr${r.stage === '체크포인트' ? ' style="background:var(--chip)"' : ''}><td class="l" style="white-space:nowrap">${esc(r.date.slice(2).replace(/-/g, '.'))}</td><td class="l"><b>${esc(r.actor)}</b></td><td class="l">${esc(r.item)}<div class="sub">${esc(r.scale)}${r.vendor && r.vendor !== '—' ? ' · 장비: ' + esc(r.vendor) : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></td><td class="l">${tag(r.stage, hot(r.stage))}<div class="sub">${esc(r.network)}</div></td><td>${esc(r.confidence || '')}</td><td class="l" style="white-space:nowrap">${src}</td></tr>`;
    }).join('');
    return `<section class="card" style="margin-top:12px"><h3>양자보안(PQC·QKD)·전송망 교체 적용 현황</h3>
      <div class="sub">단계 집계: ${Object.entries(cnt).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')} · 신뢰도 H/M/L(L = 단일출처·회사 발표) · 음영 = 향후 체크포인트</div>
      <div style="max-height:380px;overflow:auto;margin-top:6px"><table class="wrap"><thead><tr><th class="l">일자</th><th class="l">주체</th><th class="l">내용·규모</th><th class="l">단계</th><th>신뢰</th><th class="l">출처</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function viewHTML(M) {
    const k = M['코위버'], w = M['우리넷'];
    const ly = Object.keys(k || {}).filter(p => /Q3YTD/.test(p)).sort().at(-1);
    const py = ly ? (+ly.slice(0, 4) - 1) + 'Q3YTD' : null;
    const s = (C, p, gs) => gs.reduce((a, g) => a + (C?.[p]?.[g] || 0), 0);
    const tr = ['PTN', 'WDM·송변전', 'MSPP·MUX 등'], trw = ['PTN', 'SPN(암호화)', 'MSPP'];
    const a = ly ? s(k, ly, tr) + s(w, ly, trw) : null, b = py ? s(k, py, tr) + s(w, py, trw) : null;
    const sp = p => w?.[p]?.['SPN(암호화)'] || 0;
    const cs = ['SKT', 'KT', 'LGU+'].map(o => S.data.ir?.series?.['ir.capex_ppe.' + o]?.points?.slice(-4) || []);
    const cap = cs.every(p => p.length === 4 && p[0][0] === cs[0][0][0]) ? cs.flat().reduce((t, p) => t + p[1], 0) : null;   // 3사 유형자산 취득, 최근 4개 분기 합(십억원)
    return `<section class="card" style="margin-top:12px"><h3>판단 요약</h3>
      <ul style="margin:6px 0 0 18px;line-height:1.7">
        <li>(F) 두 회사 전송 품목 합계(코위버 PTN·WDM·송변전·MSPP·MUX + 우리넷 PTN·SPN·MSPP): ${ly ? `${ly.slice(2, 4)}년 1~9월 <b>${nf(a, 1)}</b>십억원, 전년 동기 ${nf(b, 1)}십억원 대비 <b class="${sgn(yoy(a, b))}">${pct(yoy(a, b), 0)}</b> · SPN 제외 시 ${nf(a - sp(ly), 1)} vs ${nf(b - sp(py), 1)}십억원(${pct(yoy(a - sp(ly), b - sp(py)), 0)})` : '—'}.</li>
        <li>(F) 우리넷 암호화 전송장비(SPN) 매출은 2023~24년 국방광대역통합망 구축 시기에 집중됐고(2023년 ${nf(w?.['2023FY']?.['SPN(암호화)'], 1)} · 2024년 ${nf(w?.['2024FY']?.['SPN(암호화)'], 1)}십억원), 이후 급감했음 → 통신사 백본의 암호화 장비 교체는 매출로 확인되지 않음.</li>
        <li>(O) 일반 세대교체(MSPP → PTN·POTN·ROADM)는 코위버 LGU+향 PTN과 공공 자가망 교체로 점진 진행. 업체당 연 수백억원 규모로 3사 설비투자(${cap ? `최근 4개 분기 ${nf(cap / 1000, 1)}조원, DART 현금흐름표` : '[미확보]'}) 대비 작음 (추론).</li>
        <li>(O) PQC·QKD 백본 전면 교체는 시범·실증 단계(수십~수백 km). 매출화 조건 = 국정원 기준 확정(2027 상반기) · 공공·국방망 발주(2031 전환 목표) · 2028 전국 양자망 예산 → 2027~28년 이후 가능성.</li>
      </ul>
      <div class="note">매수·매도 의견 아님 · 조회 기준 DART 2026년 3분기 보고서 · 세부 근거: 아래 적용 현황 표의 출처 링크</div></section>`;
  }

  function stocksHTML() {
    const snap = S.data.snapshot?.items || {}, Ks = ['1W', '1M', '6M', 'YTD'];
    const memberOf = id => { for (const g of S.data.universe.groups) { const m = g.members.find(x => x.id === id); if (m) return {m, g}; } return null; };
    const fin = S.data.financials?.items || {};
    const rows = STOCKS.map(([id, what]) => { const x = memberOf(id); if (!x) return ''; const s = snap[id] || {}, bm = x.g.bm;
      const f = (fin[id] || []).slice(-5), q = f.at(-1), q0 = f[0];
      return `<tr><td class="l"><b>${esc(x.m.name)}</b> <span class="sub">${id}</span><div class="sub">${esc(what)}</div></td><td>${fmtCap(s.mcap, s.currency)}</td>${Ks.map(k => { const v = ret(id, k); return `<td class="${sgn(v)}">${pct(v)}</td>`; }).join('')}<td class="${sgn(ret(id, '3M', bm))}">${pct(ret(id, '3M', bm))}<div class="sub">vs ${esc(bm)}</div></td><td>${q ? `${nf(q.rev, 1)}<div class="sub">${esc(q.q)} · YoY ${q0 && q0.q.slice(5) === q.q.slice(5) ? pct(yoy(q.rev, q0.rev), 0) : '—'}</div>` : '—'}</td><td>${q && q.op != null ? nf(q.op, 1) : '—'}</td></tr>`; }).join('');
    return `<section class="card" style="margin-top:12px"><h3>관련 종목</h3><div class="sub">전송장비 실노출은 우리넷·코위버 · 우리로·파이버프로는 양자 테마로 묶이나 매출 구조상 백본 전송장비와 무관(파이버프로는 방산 관성항법·광계측, 유니버스 밖) · 분기 손익은 DART 주요계정(십억원)</div>
      <div style="overflow:auto;margin-top:6px"><table><thead><tr><th class="l">종목</th><th>시총</th>${Ks.map(k => `<th>${k}</th>`).join('')}<th>3M 상대</th><th>최근 분기 매출</th><th>영업이익</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="note">시세 ${esc(S.data.snapshot?.updated || '')} 기준 · 매수·매도 의견 아님</div></section>`;
  }

  function charts(M) {
    const draw = (c, el) => {
      const C = M[c]; if (!C || !el) return;
      const gs = GRP[c];
      const tot = quarters(C, '합계');
      const lastD = tot.filter(t => t[1] != null).map(t => t[0]).at(-1);
      const x = tot.map(t => t[0]).filter(d => d >= '2024-01-01' && d <= lastD);
      const series = gs.map((g, i) => { const m = new Map(quarters(C, g)); return {name: g, color: col(i), values: x.map(d => m.get(d) ?? null)}; });
      const tm = new Map(tot), sum = d => gs.reduce((a, g) => a + (new Map(quarters(C, g)).get(d) || 0), 0);
      series.push({name: '기타', color: 'var(--ink3, #999)', values: x.map(d => tm.get(d) != null ? Math.max(0, tm.get(d) - sum(d)) : null)});
      el.insertAdjacentHTML('beforebegin', `<div class="sub" style="margin-top:4px"><b>${esc(c)}</b> 분기 매출(십억원, 누적 차감)</div>`);
      barChart(el, {x, stacked: true, height: 190, xfmt: d => d.slice(2, 4) + '.' + ({'01': 'Q1', '04': 'Q2', '07': 'Q3', '10': 'Q4'}[d.slice(5, 7)]), yfmt: v => nf(v, 0), series});
    };
    draw('코위버', document.getElementById('tp-c-kw'));
    draw('우리넷', document.getElementById('tp-c-wn'));
  }

  window.renderTransport = function (el) {
    if (!el || !S.data) return;
    const M = load();
    let h = `<h2>국내 전송장비 교체 점검 — 백본·전용회선 (우리넷·코위버)</h2><div class="sub" style="margin-bottom:8px">질문: 전송장비 교체·양자보안(PQC·QKD) 적용이 실제 매출로 나타나는가 · 분기보고서 품목 매출(분기, claude-earnings) + 적용 사례(주간, claude-weekly)</div>`;
    if (!M) { el.innerHTML = h + '<div class="empty">kr_transport_sales.csv가 응답에 없음 — 대시보드 서버 재시작 후 표시(server.mjs 목록에 추가됨)</div>'; return; }
    try { h += compareHTML(M); } catch (e) { h += `<div class="empty">품목 매출 오류: ${esc(e.message)}</div>`; }
    try { h += viewHTML(M); } catch (e) { h += `<div class="empty">판단 요약 오류: ${esc(e.message)}</div>`; }
    try { h += deployHTML(); } catch (e) { h += `<div class="empty">적용 현황 오류: ${esc(e.message)}</div>`; }
    try { h += stocksHTML(); } catch (e) { h += `<div class="empty">관련 종목 오류: ${esc(e.message)}</div>`; }
    el.innerHTML = h;
    try { charts(M); } catch (e) { console.error('transport charts', e); }
  };
})();
