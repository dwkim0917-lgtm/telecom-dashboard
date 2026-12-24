// ───────── 우주 탭: 위성·발사·궤도 데이터센터·위성통신 수요 ─────────
// app.js의 전역(S, $, esc, nf, card, barChart, lineChart, col, css, srcLink, tag, safe)을 사용한다.
// 데이터: manual/space_stats.csv · space_starship.csv · space_odc_filings.csv · space_odc_params.csv · space_comm_demand.csv · space_launch_model.csv · space_d2d.csv
const SPM = n => (S.data.manual[n] || []);
const spNum = v => v === '' || v == null || !isFinite(+v) ? null : +v;
const spConf = c => c === 'F' ? '<span class="tag">F</span>' : c ? `<span class="tag high">${esc(c)}</span>` : '';
const spTag = t => `<span class="tag">${esc(t)}</span>`;
const spYear = p => String(p || '').slice(0, 4);

// 지표·대상별 연도 시계열: {years, series:[{name, values}]}
function spSeries(metric, {kinds = ['actual'], entities = null, from = 0} = {}) {
  const R = SPM('space_stats').filter(r => r.metric === metric && kinds.includes(r.kind || 'actual') && /^\d{4}/.test(r.period) && +spYear(r.period) >= from);
  const years = [...new Set(R.map(r => r.period))].sort();
  const ents = entities || [...new Set(R.map(r => r.entity))];
  return {years, rows: R, series: ents.map((e, i) => ({name: e, color: col(i), values: years.map(y => { const r = R.find(x => x.entity === e && x.period === y); return r ? spNum(r.value) : null; })}))};
}
const spLatest = (metric, entity, kinds = ['actual']) => SPM('space_stats').filter(r => r.metric === metric && (!entity || r.entity === entity) && kinds.includes(r.kind || 'actual')).sort((a, b) => String(a.period).localeCompare(String(b.period))).at(-1);
function spSrcTable(rows, cols) {
  return `<table class="wrap"><thead><tr>${cols.map(c => `<th class="${c[2] || 'l'}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] || 'l'}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function renderSpace(v) {
  v.innerHTML = `<div id="sp-topics"></div><div id="sp-appendix"></div><h1>Appendix — 기존 자료: 위성·발사·궤도 데이터센터</h1>
  <div class="sub">궤도 투입 위성 · 사업자별 위성 · SpaceX 발사 · 궤도 데이터센터 FCC 신청 · 작동 원리(전력·열·데이터) · 위성통신 수요 산출 · 표의 F는 1차 자료 또는 2곳 일치, 추정·추론·계산은 별도 표시 · manual/space_*.csv</div>
  <div class="kpis" id="sp-kpi"></div>
  <h2>궤도 투입 위성 수</h2>
  <div class="grid2">${card('연간 궤도 투입 위성 (기)', 'SIA·BryceTech 「State of the Satellite Industry」와 McDowell 집계 — 정의가 달라 값이 다름(아래 주)', '<div id="sp-c-sats"></div><div class="note" id="sp-n-sats"></div>')}${card('사업자별 연간 발사 위성 (기)', 'Starlink 포함 · 연도별 누적 막대 · 2026은 연초 이후(YTD)', '<div id="sp-c-ops"></div><div class="note" id="sp-n-ops"></div>')}</div>
  <h2>SpaceX 발사 횟수</h2>
  <div class="grid2" style="grid-template-columns:1.2fr 1fr">${card('SpaceX 연간 발사 (회) — 발사체별', '실적은 궤도 발사 시도 기준 · 목표치는 회사·경영진 발언(달성 여부와 무관) · 발사 모델은 아래 「SpaceX 발사 모델」 참조', '<div id="sp-c-lch"></div><div id="sp-t-lch" style="margin-top:6px"></div>')}${card('Starship 비행 이력', '통합 비행시험(IFT) · 궤도 도달·Starlink 배치·부스터 캐치 여부', '<div id="sp-t-ship" style="max-height:420px;overflow:auto"></div>')}</div>
  <h2>SpaceX 발사 모델 — 메리츠 vs 외사 공개 전망</h2>
  <div class="grid2">${card('메리츠 모델: 발사체별 (회)', '메리츠 SPACE WAR vol.7 (2026-06-09, 정지수) · 2023~25 실적 · 2027~29E Starship은 차트 라벨이 없어 보간(추정)', '<div id="sp-c-lm1"></div>')}${card('시나리오별 SpaceX 전체 발사 (회)', '2030E 메리츠 248 · 외사 중앙값 약 1,300 · 외사 상단(GS) 2,808 — 10배 이상 차이', '<div id="sp-c-lm2"></div>')}</div>
  <section class="card" style="margin-top:12px"><h3>모델 표 · 근거</h3><div id="sp-t-lm" style="overflow:auto"></div></section>
  <div class="grid2" style="margin-top:12px">${card('증권사·기관별 발사 전망', '메리츠는 PDF 직접 확인(F) · 외사는 원문 미열람, 보도 인용(추정)', '<div id="sp-t-lf" style="max-height:420px;overflow:auto"></div>')}${card('kg당 발사비 전망 · 궤도 DC 손익분기 발사비', '손익분기 = 궤도 DC가 지상 DC와 비용이 같아지는 발사비', '<div id="sp-t-cost"></div>')}</div>
  <h2>SpaceX 기업가치·자금조달 · 실적 전망</h2>
  <div class="grid2">${card('SpaceX 기업가치 ($bn)', '메리츠 정지수 데이터(2025-09-23 수령, 원자료 Golden) · 해당 연도 최근 라운드·텐더 기준 · 2026 상장(Nasdaq SPCX) 이후는 시가총액으로 별도', '<div id="sp-c-val"></div><div class="note" id="sp-n-val"></div>')}${card('메리츠 SpaceX 실적·적정가치 전망', 'SPACE WAR vol.7 (2026-06-09)', '<div id="sp-t-sxf"></div>')}</div>
  <h2>궤도(우주) 데이터센터 — FCC 신청·발표</h2>
  <section class="card"><div class="sub">FCC 신청(ICFS·ECFS)은 신청 위성 수이며 승인·발사 수가 아님 · 만기 = 10,000기 · kind: 신청(filing) / 발표(announcement)</div><div id="sp-c-odc" style="margin-top:6px"></div><div id="sp-t-odc" style="overflow:auto;margin-top:8px"></div></section>
  <section class="card" style="margin-top:12px"><h3>증권사·기관 궤도 DC 전망</h3><div class="sub">GW = 궤도에 배치된 컴퓨트 전력 · 비용은 W·년 또는 GW·년 기준 · 보도 인용은 추정</div><div id="sp-t-odcf"></div></section>
  <h2>위성 데이터센터 작동 원리 — 전력 · 열 · 데이터</h2>
  <section class="card"><div id="sp-dia"></div></section>
  <div class="grid2" style="margin-top:12px">${card('방열판 — 우주에서는 복사로만 열을 버린다', '슈테판-볼츠만 법칙 q = εσT⁴ · 양면 방열 기준 · 지구 적외선·알베도·태양 흡수는 제외(실제 면적은 더 커짐)', '<div id="sp-rad"></div>')}${card('지상 데이터센터와의 차이', '', '<div id="sp-diff"></div>')}</div>
  <h2>위성 추론 작동 원리 — 상향 경로 → 계산 → 하향 경로</h2>
  <section class="card"><div id="sp-inf"></div></section>
  <section class="card" style="margin-top:12px"><h3>작동 원리 수치 근거</h3><div class="sub">manual/space_odc_params.csv · 계산값은 (계산) 표시</div><div id="sp-t-par" style="max-height:420px;overflow:auto"></div></section>
  <h2>SpaceX 지상망·D2D — 국내 통신장비 연결고리</h2>
  <div class="sub">메리츠 「SpaceX 지상망 구축에 따른 수혜 점검」(2026-11-10) · 「2027 Outlook Blurred Lines」(2026-11-09) 중심 · manual/space_d2d.csv</div>
  <div class="kpis" id="sp-kpi-d2d"></div>
  <section class="card"><h3>타임라인 · 유사 사례</h3><div id="sp-t-d2d" style="overflow:auto"></div></section>
  <div class="grid2" style="margin-top:12px">${card('국내 수혜 후보', '주가 = 대시보드 스냅샷(KIS) · 수혜 여부는 SpaceX 조달 방식(삼성 장비 채택 vs 부품 단위 입찰)에 좌우', '<div id="sp-t-ben"></div>')}${card('메리츠 수혜 구분표 · 시장 규모', '2027 Outlook Blurred Lines p.4', '<div id="sp-t-exp"></div>')}</div>
  <h2>위성통신 수요 산출 (연간 추정)</h2>
  <div class="grid2" style="grid-template-columns:1fr 1.3fr">${card('필요 용량 vs 공급 용량 (Tbps)', '필요 용량 = 피크 시간 트래픽 ÷ 목표 이용률 · 공급 = 궤도상 위성 × 위성당 용량 × 서비스 가능 비율', '<div id="sp-c-dem"></div>')}${card('가입자 × 사용량 → 트래픽 → 필요 용량', '가입자(백만) · 가입자당 월 사용량(GB) · 연간 트래픽(EB) · 평균 Tbps = 월 바이트×8÷초 · 가정은 표 아래', '<div id="sp-t-dem" style="overflow:auto"></div>')}</div>
  <div class="grid2" style="margin-top:12px">${card('1인당 사용량이란? — 위성 인터넷 가입자 1명의 월 데이터량', 'Starlink 공식 GB/월은 미공개(S-1에도 없음) → 범위로 추정 · 비교 기준 = 유선·모바일 1인당 사용량', '<div id="sp-usage"></div>')}${card('Starlink 가입자 전망 (2030E) · ARPU', '모델(2030E 3,400만)은 외사 전망(4,600만~1.16억)보다 보수적', '<div id="sp-t-slf"></div>')}</div>
  <div id="sp-foot"></div>`;
  if (typeof renderSpaceTopics === 'function') safe('우주 3대 주제', () => renderSpaceTopics(v.querySelector('#sp-topics')), v.querySelector('#sp-topics'));
  safe('sp-kpi', spKpi, '#sp-kpi'); safe('sp-sats', spSats, '#sp-c-sats'); safe('sp-lch', spLaunch, '#sp-c-lch'); safe('sp-odc', spOdc, '#sp-t-odc');
  safe('sp-dia', spDiagram, '#sp-dia'); safe('sp-rad', spRadiator, '#sp-rad'); safe('sp-inf', spInference, '#sp-inf'); safe('sp-par', spParams, '#sp-t-par'); safe('sp-dem', spDemand, '#sp-t-dem');
  safe('sp-lm', spLaunchModel, '#sp-t-lm'); safe('sp-lf', spLaunchFcst, '#sp-t-lf'); safe('sp-val', spValuation, '#sp-c-val'); safe('sp-odcf', spOdcFcst, '#sp-t-odcf'); safe('sp-d2d', spD2D, '#sp-t-d2d'); safe('sp-use', spUsage, '#sp-usage'); safe('sp-slf', spStarlinkFcst, '#sp-t-slf');
}

function spKpi() {
  const k = [];
  const s1 = SPM('space_stats').filter(r => r.metric === 'sats_launched' && r.entity === '전체 (McDowell)' && /^\d{4}$/.test(r.period)).sort((a, b) => a.period.localeCompare(b.period)), s1l = s1.at(-1), s1p = s1.at(-2), s1y = spLatest('sats_launched', '전체 (McDowell)');
  if (s1l) k.push(['연간 궤도 투입 위성', nf(+s1l.value) + '기', `${esc(s1l.period)} · 전년 대비 ${s1p ? nf((s1l.value / s1p.value - 1) * 100, 0) + '%' : '—'}${s1y && s1y.period !== s1l.period ? ` · ${esc(s1y.period)} ${nf(+s1y.value)}기` : ''}`, s1l]);
  const s2 = spLatest('sats_in_orbit', 'Starlink'); if (s2) k.push(['Starlink 궤도상 위성', nf(+s2.value) + '기', esc(s2.period), s2]);
  const s3 = SPM('space_stats').filter(r => r.metric === 'launches' && r.entity === 'SpaceX 합계' && (r.kind || 'actual') === 'actual').sort((a, b) => a.period.localeCompare(b.period));
  const l = s3.at(-1), p = s3.at(-2); if (l) k.push(['SpaceX 발사', nf(+l.value) + '회', `${esc(l.period)}${p ? ` · 전년 ${nf(+p.value)}회` : ''}`, l]);
  const F = SPM('space_odc_filings').filter(r => r.kind === 'filing' && spNum(r.sats)); const tot = F.reduce((a, r) => a + +r.sats, 0);
  if (F.length) k.push(['궤도 DC FCC 신청 위성', nf(tot / 1e4, 1) + '만기', `${F.length}건 합계 · 최대 ${esc(F.slice().sort((a, b) => b.sats - a.sats)[0].filer)}`, F[0]]);
  $('#sp-kpi').innerHTML = k.map(([lab, val, chg, r]) => `<div class="kpi"><div class="lab">${esc(lab)}</div><div class="val">${val}</div><div class="chg">${chg}</div><div class="foot">${esc(r.source || '')}${srcLink(r.url)}</div></div>`).join('') || '<div class="empty">manual/space_stats.csv 없음</div>';
}

function spSats() {
  const A = spSeries('sats_launched', {from: 2015}); A.years = A.years.filter(y => /^\d{4}$/.test(y)); A.series.forEach(s => s.values = s.values.slice(0, A.years.length));
  if (A.years.length) lineChart($('#sp-c-sats'), {x: A.years.map(y => spYear(y) + '-07-01'), series: A.series, yfmt: v => nf(v), height: 240, zero: true});
  else $('#sp-c-sats').innerHTML = '<div class="empty">데이터 없음</div>';
  const notes = [...new Set(A.rows.map(r => r.note).filter(Boolean))].slice(0, 3);
  const ytd = spLatest('sats_launched', '전체 (McDowell)');
  $('#sp-n-sats').innerHTML = 'McDowell = 궤도에 들어간 모든 탑재체 · SIA = 상업위성(연도별 정의 변동) · BryceTech = 1,200kg 이하 소형위성 · ' + (ytd && /YTD/.test(ytd.period) ? `2026년 연초 이후 ${nf(+ytd.value)}기(${esc(ytd.note)}) · ` : '') + esc(notes.join(' · ')) + ' · 출처: ' + [...new Map(A.rows.map(r => [r.source, r])).values()].map(r => esc(r.source) + srcLink(r.url)).join(' · ');
  const B = spSeries('sats_by_operator', {from: 2019});
  const tot = B.series.map(s => [s.name, s.values.reduce((a, v) => a + (v || 0), 0)]).sort((a, b) => b[1] - a[1]);
  const order = [...tot.map(t => t[0]).filter(n => n !== '기타'), ...tot.map(t => t[0]).filter(n => n === '기타')]; let ci = 1; const ser = order.map(n => ({...B.series.find(s => s.name === n), color: n === 'Starlink' ? col(0) : n === '기타' ? '#b8b8b8' : col(ci++)}));
  if (B.years.length) barChart($('#sp-c-ops'), {x: B.years, series: ser, stacked: true, height: 240, yfmt: v => nf(v)});
  else $('#sp-c-ops').innerHTML = '<div class="empty">데이터 없음</div>';
  const last = B.years.filter(y => !/YTD/i.test(y)).at(-1);
  if (last) { const i = B.years.indexOf(last), sum = ser.reduce((a, s) => a + (s.values[i] || 0), 0), sl = ser.find(s => s.name === 'Starlink'); $('#sp-n-ops').innerHTML = `${esc(last)} Starlink 비중 ${sl && sum ? nf(sl.values[i] / sum * 100, 0) : '—'}% (표시된 사업자 합계 대비, 계산) · 출처: ` + [...new Map(B.rows.map(r => [r.source, r])).values()].slice(0, 4).map(r => esc(r.source) + srcLink(r.url)).join(' · '); }
}

function spLaunch() {
  const ents = ['Falcon 9', 'Falcon Heavy', 'Starship'];
  const A = spSeries('launches', {entities: ents, from: 2015});
  if (A.years.length) barChart($('#sp-c-lch'), {x: A.years, series: A.series.map((s, i) => ({...s, color: [css('--s1'), css('--s3'), css('--accent')][i]})), stacked: true, height: 230, yfmt: v => nf(v)});
  const T = SPM('space_stats').filter(r => r.metric === 'launches' && ['target', 'forecast', 'estimate'].includes(r.kind) || r.metric === 'launch_target');
  const G = SPM('space_stats').filter(r => r.metric === 'launches' && /전세계|global/i.test(r.entity) && (r.kind || 'actual') === 'actual').sort((a, b) => a.period.localeCompare(b.period)).slice(-4);
  const sx = p => SPM('space_stats').find(r => r.metric === 'launches' && r.entity === 'SpaceX 합계' && r.period === p);
  $('#sp-t-lch').innerHTML = (G.length ? `<table class="wrap"><thead><tr><th class="l">연도</th><th>전세계 궤도 발사</th><th>SpaceX</th><th>SpaceX 비중</th></tr></thead><tbody>${G.map(g => { const s = sx(g.period); return `<tr><td class="l">${esc(g.period)}</td><td>${nf(+g.value)}</td><td>${s ? nf(+s.value) : '—'}</td><td>${s ? nf(s.value / g.value * 100, 0) + '%' : '—'}</td></tr>`; }).join('')}</tbody></table>` : '')
    + (T.length ? `<div class="sub" style="margin-top:8px"><b>목표·전망 (실적 아님)</b></div>` + spSrcTable(T, [['기간', r => esc(r.period)], ['대상', r => esc(r.entity)], ['값', r => `<b>${esc(r.value)}</b> ${esc(r.unit)}`, ''], ['구분', r => spTag(r.kind)], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${esc(r.source)}${srcLink(r.url)}`]]) : '');
  const F = SPM('space_starship').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $('#sp-t-ship').innerHTML = F.length ? spSrcTable(F, [['#', r => esc(r.flight)], ['날짜', r => esc(r.date)], ['기체', r => `<span class="sub">${esc(r.vehicle)}</span>`], ['결과', r => esc(r.outcome)], ['궤도', r => esc(r.orbit)], ['탑재', r => `<span class="sub">${esc(r.payload)}</span>`], ['캐치', r => esc(r.catch) + srcLink(r.url)]]) : '<div class="empty">manual/space_starship.csv 없음</div>';
}

function spOdc() {
  const F = SPM('space_odc_filings').slice().sort((a, b) => (spNum(b.sats) || 0) - (spNum(a.sats) || 0));
  if (!F.length) { $('#sp-t-odc').innerHTML = '<div class="empty">manual/space_odc_filings.csv 없음</div>'; return; }
  const C = F.filter(r => spNum(r.sats) >= 1000 && ['filing', 'announcement'].includes(r.kind));
  barChart($('#sp-c-odc'), {x: C.map(r => r.filer + (r.kind === 'filing' ? '' : '*')), series: [{name: '위성 수(만기)', color: css('--accent'), values: C.map(r => +r.sats / 1e4)}], height: 200, yfmt: v => nf(v, v < 10 ? 1 : 0)});
  $('#sp-t-odc').innerHTML = spSrcTable(F, [['신청·발표 주체', r => `<b>${esc(r.filer)}</b><div class="sub">${esc(r.system)}</div>`], ['구분', r => spTag({filing: 'FCC 신청', 'filing?': '신청 미확인', announcement: '발표', related: '참고(통신)', itu: 'ITU 신청'}[r.kind] || r.kind)], ['일자', r => esc(r.filing_date)], ['위성 수', r => spNum(r.sats) ? `<b>${nf(+r.sats)}</b><div class="sub">${nf(r.sats / 1e4, 2)}만기</div>` : '—', ''], ['궤도', r => `<span class="sub">${esc(r.orbit)}</span>`], ['위성당 전력', r => spNum(r.power_kw_per_sat) ? nf(+r.power_kw_per_sat) + ' kW' : '—', ''], ['상태', r => esc(r.status)], ['문서번호·근거', r => `<span class="sub">${esc(r.file_id)} ${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]])
    + '<div class="note">차트는 데이터센터 목적 1,000기 이상만(* = FCC 미신청 발표) · 신청 위성 수는 허가 상한이며 실제 배치·자금 조달과 별개(O) · SpaceX 승인 조건: 1기 2033-11, 10%(10만 기) 2035-11, 50% 2038-11, 100% 2040-11 · 위성당 전력은 SpaceX 175kW(평균, 회사 전망), Cowboy 1MW·Orbital 100kW는 회사 발언 · 국내 증권사 참고: 한국투자증권 SpaceX 커버리지(ODC 제외 위성 발사 수요 2026 4,123기 → 2030 10,757기, 아시아경제 2026-11-01 보도) — 우주 DC 전용 리포트 원문은 [미확보]</div>';
}

// ── 도식: 위성 데이터센터 (SVG, 색은 CSS 변수) ──
function spDiagram() {
  const P = {sun: '#e8a33d', pv: '#3b6fb6', rad: '#c96f3b', ink: 'var(--ink)', mut: 'var(--muted)', line: 'var(--line)', data: '#2a9d8f', heat: '#d1495b'};
  const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 12}" ${o.b ? 'font-weight="700"' : ''} fill="${o.c || P.ink}" text-anchor="${o.a || 'start'}">${s}</text>`;
  const arrow = (x1, y1, x2, y2, c, w = 2.5, dash = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} marker-end="url(#ah-${c.replace('#', '')})"/>`;
  const mk = c => `<marker id="ah-${c.replace('#', '')}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
  // 위성 본체 중심 (460, 230)
  const cx = 460, cy = 220;
  let g = `<svg viewBox="0 0 1200 600" style="width:100%;height:auto" role="img" aria-label="위성 데이터센터 작동 원리"><defs>${[P.sun, P.pv, P.rad, P.data, P.heat].map(mk).join('')}</defs>`;
  // 태양
  g += `<circle cx="70" cy="80" r="38" fill="${P.sun}" opacity=".9"/>` + t(70, 140, '태양', {a: 'middle', b: 1});
  g += arrow(115, 95, 255, 170, P.sun) + arrow(115, 70, 255, 120, P.sun) + t(130, 60, '1,361 W/m² (궤도상 태양상수)', {fs: 11, c: P.mut});
  // 태양전지판 (좌우)
  for (const [x0, lab] of [[265, '태양전지판'], [560, '']]) {
    g += `<g>${[0, 1, 2, 3].map(i => `<rect x="${x0 + i * 33}" y="${cy - 95}" width="30" height="70" fill="${P.pv}" opacity="${.85 - i * .05}" rx="2"/>`).join('')}</g>`;
    if (lab) g += t(x0, cy - 105, lab, {b: 1, fs: 12});
  }
  g += `<line x1="397" y1="${cy - 60}" x2="420" y2="${cy - 60}" stroke="${P.ink}" stroke-width="3"/><line x1="500" y1="${cy - 60}" x2="560" y2="${cy - 60}" stroke="${P.ink}" stroke-width="3"/>`;
  // 본체 (컴퓨트)
  g += `<rect x="420" y="${cy - 90}" width="80" height="110" rx="6" fill="var(--card)" stroke="${P.ink}" stroke-width="2"/>`;
  g += [0, 1, 2].map(i => `<rect x="432" y="${cy - 78 + i * 30}" width="56" height="20" rx="3" fill="#333"/><text x="460" y="${cy - 64 + i * 30}" font-size="10" fill="#fff" text-anchor="middle">${['GPU/TPU', 'GPU/TPU', '메모리'][i]}</text>`).join('');
  g += t(460, cy - 98, '컴퓨트 모듈 (밀폐·방사선 차폐)', {a: 'middle', b: 1, fs: 11.5});
  // 방열판 (아래로, 태양과 나란히 = 측면)
  g += `<line x1="460" y1="${cy + 20}" x2="460" y2="${cy + 70}" stroke="${P.heat}" stroke-width="4"/>`;
  g += `<rect x="350" y="${cy + 70}" width="220" height="14" fill="${P.rad}" rx="2"/><rect x="350" y="${cy + 92}" width="220" height="14" fill="${P.rad}" rx="2" opacity=".8"/>`;
  g += t(460, cy + 172, '방열판 — 태양을 옆면으로 받도록 배치', {b: 1, fs: 12, a: 'middle'}) + t(460, cy + 188, '양면에서 적외선으로 열 방출 → 우주 배경 약 3K', {fs: 11, c: P.mut, a: 'middle'});
  g += [380, 430, 480, 530].map(x => `<path d="M${x},${cy + 112} q6,10 0,20 q-6,10 0,20" fill="none" stroke="${P.heat}" stroke-width="1.6" opacity=".8"/>`).join('');
  g += t(450, cy + 52, '열: 펌프 유체 루프·히트파이프', {fs: 11, c: P.heat, a: 'end'});
  // 레이저 위성간 링크
  g += `<rect x="1040" y="${cy - 70}" width="40" height="30" rx="4" fill="var(--card)" stroke="${P.ink}"/><rect x="1010" y="${cy - 62}" width="28" height="14" fill="${P.pv}"/><rect x="1082" y="${cy - 62}" width="28" height="14" fill="${P.pv}"/>`;
  g += arrow(705, cy - 55, 1000, cy - 55, P.data, 2.5, '6 4') + t(850, cy - 66, '위성간 레이저 링크(ISL)', {a: 'middle', fs: 12, b: 1, c: P.data}) + t(850, cy - 36, '광통신 · 다른 위성·Starlink망으로 중계', {a: 'middle', fs: 10.5, c: P.mut});
  g += t(1060, cy - 82, '이웃 위성 / Starlink', {a: 'middle', fs: 11});
  // 지구·지상국
  g += `<path d="M0,600 Q600,430 1200,600 z" fill="#cfe3f3" opacity=".7"/>`;
  g += `<g transform="translate(760,505)"><path d="M-14,0 a14,14 0 0 1 28,0 z" fill="#888"/><line x1="0" y1="0" x2="0" y2="14" stroke="#888" stroke-width="3"/></g>` + t(760, 545, '지상 게이트웨이', {a: 'middle', fs: 11, b: 1});
  g += arrow(502, cy - 15, 752, 490, P.data, 2.5) + arrow(770, 490, 515, cy - 20, P.data, 1.6, '3 3');
  g += t(790, 400, '하향: 결과(토큰·처리 영상)', {fs: 11, c: P.data, b: 1}) + t(790, 416, '상향: 요청·모델 업데이트', {fs: 11, c: P.data});
  g += t(790, 432, 'Ka·E대역 또는 광 지상링크 · LEO 지연 약 30ms (GEO 약 240ms)', {fs: 10.5, c: P.mut});
  // 궤도 주석
  g += t(40, 300, '궤도: 여명-황혼 태양동기궤도', {b: 1, fs: 12}) + t(40, 316, '지구 그림자에 거의 들어가지 않아', {fs: 11, c: P.mut}) + t(40, 331, '배터리 부담이 작고 발전이 연속적', {fs: 11, c: P.mut});
  // 하단 범례 4블록
  const box = (x, title, lines, c) => `<rect x="${x}" y="455" width="0" height="0"/>` + t(x, 470, title, {b: 1, fs: 13, c}) + lines.map((s, i) => t(x, 488 + i * 16, s, {fs: 11})).join('');
  g += box(40, '① 전력', ['태양광 → 전력변환 → 칩', '셀 효율 22~30% → m²당 270~400W', '1MW ≈ 패널 2,500~3,700m² (계산) · JPL 5,640m²'], P.pv);
  g += box(330, '② 열', ['칩 전력 = 거의 전부 열 · 복사로만 배출', '1MW ≈ 방열판 650~1,200m² (이상적 계산)', '환경 열 포함 1,600~2,500m² (Starcloud·JPL)'], P.heat);
  g += box(960, '③ 데이터', ['요청·결과는 작고 계산은 큼', '추론은 대역폭보다 전력·열이 제약', '학습은 대량 데이터 이동이 부담'], P.data);
  g += '</svg>';
  $('#sp-dia').innerHTML = g + '<div class="note">도식(축척 아님) · 태양상수 1,361 W/m² · 방열판 면적은 슈테판-볼츠만 계산(300~350K, 방사율 0.9, 양면) · LEO 30ms·GEO 240ms는 SpaceX 전 임원 비공개 미팅 발언(외부 공유 금지 자료, 사내 참고용) · 열 관리가 가장 큰 기술 과제라는 평가도 같은 자료(O)</div>';
}

function spRadiator() {
  const sig = 5.670e-8, eps = 0.9, rows = [250, 280, 300, 330, 350, 400].map(T => { const q = eps * sig * T ** 4 * 2; return {T, C: T - 273, q, a: 1e6 / q}; });
  $('#sp-rad').innerHTML = `<table class="wrap"><thead><tr><th>방열판 온도</th><th>양면 방열량 (W/m²)</th><th>1MW당 필요 면적 (m²)</th><th>참고</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.T}K (${r.C}°C)</td><td>${nf(r.q)}</td><td><b>${nf(r.a)}</b></td><td class="l sub">${r.T === 300 ? '칩 냉각수 수준 — 칩과 온도차 확보 쉬움' : r.T === 350 ? '고온 운전 — 면적 절반, 칩 접합온도 여유 축소' : r.T <= 280 ? '저온 — 면적 급증' : ''}</td></tr>`).join('')}</tbody></table>
  <div class="note">계산: q = 2 × ε σ T⁴ (ε=0.9, σ=5.67×10⁻⁸) · 면적은 온도의 4제곱에 반비례 → 방열판을 뜨겁게 운전할수록 작아짐 · 실제는 지구 적외선·알베도·태양 흡수로 더 큼 — Starcloud 백서: 20°C 방열판 순방출 633 W/m² → 1MW당 약 1,580m², JPL(Turyshev): 1MW ODC 방열판 2,500m²·태양전지판 5,640m² · 방열판 면밀도 ISS 7.8kg/m², 탄소복합재 2.2kg/m² · 방열판 질량(m²당 수 kg)이 발사비를 좌우 — 1MW 위성이면 방열판이 태양전지판과 비슷한 크기(O)</div>`;
  const D = [['전력원', '전력망·자가발전 (PPA)', '태양광 (궤도에 따라 거의 연속)'], ['냉각', '공기·수냉 → 냉각탑 증발, PUE 1.1~1.5', '복사 방열판만 · 물 사용 0'], ['부지·인허가', '토지·전력 인입·지역 반대', '궤도·주파수 인허가(FCC·ITU)'], ['유지보수', '부품 교체 가능', '사실상 불가 — 고장 시 위성 단위 교체'], ['방사선', '해당 없음', '단일사건장애(SEU)·누적선량 → 차폐·오류정정'], ['비용 핵심', '전력·건설비', '발사비($/kg) — Falcon 9 약 $2,800/kg, Starship 목표 약 $200/kg'], ['지연·연결', '광케이블', '레이저 위성간 링크 + 지상 게이트웨이']];
  $('#sp-diff').innerHTML = `<table class="wrap"><thead><tr><th class="l">항목</th><th class="l">지상 DC</th><th class="l">궤도 DC</th></tr></thead><tbody>${D.map(r => `<tr><td class="l"><b>${r[0]}</b></td><td class="l sub">${r[1]}</td><td class="l">${r[2]}</td></tr>`).join('')}</tbody></table><div class="note">발사비 $/kg는 SpaceX 전 임원 비공개 미팅 발언(외부 공유 금지 자료) · 나머지는 일반 공학 사실과 표 아래 근거 자료</div>`;
}

function spInference() {
  const P = {up: '#3b6fb6', cmp: '#d1495b', dn: '#2a9d8f', ink: 'var(--ink)', mut: 'var(--muted)'};
  const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 12}" ${o.b ? 'font-weight="700"' : ''} fill="${o.c || P.ink}" text-anchor="${o.a || 'middle'}">${s}</text>`;
  const stage = (x, w, c, title, l) => `<rect x="${x}" y="40" width="${w}" height="150" rx="8" fill="${c}" opacity=".10" stroke="${c}"/>` + t(x + w / 2, 64, title, {b: 1, fs: 14, c}) + l.map((s, i) => t(x + w / 2, 88 + i * 18, s, {fs: 11.5})).join('');
  const ar = (x1, x2, c) => `<line x1="${x1}" y1="115" x2="${x2}" y2="115" stroke="${c}" stroke-width="3" marker-end="url(#ia-${c.slice(1)})"/>`;
  let g = `<svg viewBox="0 0 1200 300" style="width:100%;height:auto" role="img" aria-label="위성 추론 데이터 경로"><defs>${[P.up, P.cmp, P.dn].map(c => `<marker id="ia-${c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('')}</defs>`;
  g += stage(10, 170, P.ink, '① 사용자', ['스마트폰·PC·기업 서버', '프롬프트 1,000토큰', '≈ 4KB 텍스트 (계산)']);
  g += ar(185, 225, P.up);
  g += stage(230, 230, P.up, '② 상향 경로', ['단말 → Starlink(Ku/Ka) → 레이저 ISL', '4KB ÷ 100Gbps ≈ 0.3µs (전송 무시)', '전파지연 편도 1.8~8.3ms (계산)', '모델 가중치는 사전 탑재(수백 GB)']);
  g += ar(465, 505, P.cmp);
  g += stage(510, 210, P.cmp, '③ 궤도상 계산', ['GPU/TPU 추론', 'SpaceX 위성당 175kW(전망)', '방사선 연 150rad → ECC', '배치 처리로 이용률↑']);
  g += ar(725, 765, P.dn);
  g += stage(770, 230, P.dn, '④ 하향 경로', ['광 ISL → Starlink → 지상', '응답 500토큰 ≈ 2KB (계산)', 'Starmind RF는 백업 관제용만(FCC)']);
  g += ar(1005, 1045, P.ink);
  g += stage(1050, 140, P.ink, '⑤ 사용자', ['결과 수신', 'Starlink 피크 왕복', '중앙값 25.7ms (F)']);
  g += t(600, 225, '지구관측(역방향): Sentinel-2 원시 1.6TB/궤도 ÷ X대역 560Mbps ≈ 6.3시간(계산) vs 지상국 통과 수 분 → 궤도에서 처리해 탐지 결과 KB만 하향', {fs: 12, b: 1});
  g += t(600, 248, '→ 추론은 "통신량은 작고 계산·전력이 큰" 작업이라 궤도 배치에 상대적으로 유리, 학습(대규모 데이터·GPU 간 초고속 연결)은 불리 (O)', {fs: 12, c: P.mut});
  g += t(600, 272, '학습은 위성 간 이분 대역폭이 지상 Clos 대비 2,880~12,880배 불리(van Berkel, 추정) · 한국투자증권 우주 DC 전용 자료 원문 [미확보] — 전달 시 반영', {fs: 11, c: P.mut});
  g += '</svg>';
  $('#sp-inf').innerHTML = g + '<div class="note">토큰→바이트: 영문 1토큰 ≈ 4자 ≈ 4바이트(추정), 한글은 1.5~3배(추론) · 전파지연: 550km 수직 1.8ms, 2,500km 사선 8.3ms(계산), ISL 최장 5,400km 18ms · Starmind는 사용자 데이터를 광 ISL로 Starlink에 넘기고 Ka 대역은 백업 관제(TT&C)만 승인(FCC DA 26-1273) · 방사선·ECC: Google Suncatcher 논문(HBM 오류 약 1천만 추론당 1회) · 궤도 처리 실증: Φ-sat-1 구름 영상 폐기로 대역폭 약 30% 절감 · 모델 가중치 = 파라미터 × 정밀도(700억 × 1바이트 ≈ 70GB)</div>';
}

function spParams() {
  const R = SPM('space_odc_params');
  $('#sp-t-par').innerHTML = R.length ? spSrcTable(R, [['구분', r => `<span class="tag">${esc(r.topic)}</span>`], ['항목', r => `<b>${esc(r.item)}</b>`], ['값', r => `<b>${esc(r.value)}</b> ${esc(r.unit)}`, ''], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]]) : '<div class="empty">manual/space_odc_params.csv 없음</div>';
}

function spDemand() {
  const R = SPM('space_comm_demand').slice().sort((a, b) => String(a.year).localeCompare(String(b.year)));
  if (!R.length) { $('#sp-t-dem').innerHTML = '<div class="empty">manual/space_comm_demand.csv 없음</div>'; return; }
  const x = R.map(r => String(r.year));
  barChart($('#sp-c-dem'), {x, series: [{name: '필요 용량', color: css('--s4'), values: R.map(r => spNum(r.required_capacity_tbps))}, {name: '공급 용량', color: css('--accent'), values: R.map(r => spNum(r.supply_capacity_tbps))}], height: 250, yfmt: v => nf(v)});
  $('#sp-t-dem').innerHTML = spSrcTable(R, [['연도', r => `${esc(r.year)} ${r.kind === 'actual' ? '' : `<span class="sub">(${esc(r.kind || '추정')})</span>`}`], ['가입자(백만)', r => nf(spNum(r.subs_m), 1), ''], ['GB/월/가입자', r => nf(spNum(r.gb_per_month)), ''], ['연간 트래픽(EB)', r => nf(spNum(r.annual_eb), 1), ''], ['평균 Tbps', r => nf(spNum(r.avg_tbps), 0), ''], ['피크 Tbps', r => nf(spNum(r.busy_hour_tbps), 0), ''], ['필요 용량 Tbps', r => `<b>${nf(spNum(r.required_capacity_tbps), 0)}</b>`, ''], ['공급 Tbps', r => nf(spNum(r.supply_capacity_tbps), 0), ''], ['연도별 가정', r => `<span class="sub">${esc(r.assumptions)}</span>`]])
    + `<div class="note">Starlink 소비자 기준 모델(D2C·기업·해상·항공 제외) · 연간 EB = 연초·연말 평균 가입자 × GB × 12 · 평균 Tbps = 연말 가입자 × GB × 8 ÷ 2,629,800초 · 피크 = 평균 × 2.0 (NASA 위성 트렁킹 2.2~2.3배, Cisco VNI 6배는 상한) · 필요 용량 = 피크 ÷ 목표 이용률 70% ÷ 지상 유효비율 20% (ABI: 명목 용량의 약 21%가 육지 상공) · 공급 = Starlink 명목 하향 용량 · 1인당 GB/월은 공식치 없음 [미확보] — 미국 약 400GB(Farrar, 추정)·미국 유선 평균 711GB(OpenVault 2Q26)보다 낮은 전세계 혼합 가정 · 민감도: 가입자당 피크 5Mbps(20:1 과다가입)면 필요 용량 1.4~2배 · 시사점(O): 총량은 공급 과잉, 병목은 빔·셀 밀도(빔당 약 6Gbps)·게이트웨이 같은 국지 요인 · 위성 트래픽은 전세계 인터넷의 0.5% 미만(2026, 계산)</div>`;
  const facts = SPM('space_stats').filter(r => /^(subs|usage|capacity)/.test(r.metric));
  const ML = {subs: '가입자', subs_d2c: '위성 직접통신 이용자', usage: '사용량', capacity: '용량'};
  if (facts.length) $('#sp-foot').innerHTML = `<section class="card" style="margin-top:12px"><h3>수요·공급 산출 근거</h3>${spSrcTable(facts, [['구분', r => `<span class="tag">${esc(ML[r.metric] || r.metric)}</span>`], ['대상', r => esc(r.entity)], ['기간', r => esc(r.period)], ['값', r => `<b>${nf(+r.value, +r.value % 1 ? 1 : 0)}</b> ${esc(r.unit)}`, ''], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]])}</section>`;
}

// ───── 발사 모델(메리츠 vs 외사) ─────
const SP_SC = ['메리츠', '외사 중앙값', '외사 상단(GS)'];
function spLaunchModel() {
  const M = SPM('space_launch_model'); if (!M.length) { $('#sp-t-lm').innerHTML = '<div class="empty">manual/space_launch_model.csv 없음</div>'; return; }
  const yrs = [...new Set(M.map(r => String(r.year)))].sort();
  const g = (y, sc) => M.find(r => String(r.year) === y && r.scenario === sc) || {};
  const lab = y => y + (g(y, '메리츠').kind === 'actual' ? '' : 'E');
  barChart($('#sp-c-lm1'), {x: yrs.map(lab), series: [{name: 'Falcon 9·Heavy', color: css('--s1'), values: yrs.map(y => spNum(g(y, '메리츠').falcon))}, {name: 'Starship', color: css('--accent'), values: yrs.map(y => spNum(g(y, '메리츠').starship))}], stacked: true, height: 240, yfmt: v => nf(v)});
  lineChart($('#sp-c-lm2'), {x: yrs.map(y => y + '-07-01'), series: SP_SC.map((sc, i) => ({name: sc, color: [css('--accent'), col(1), col(3)][i], values: yrs.map(y => spNum(g(y, sc).total))})), yfmt: v => nf(v), height: 240, zero: true});
  const cell = (y, sc) => { const r = g(y, sc); return r.total ? `<b>${nf(+r.total)}</b> <span class="sub">${nf(+r.falcon)} / ${nf(+r.starship)}</span>` : '—'; };
  $('#sp-t-lm').innerHTML = `<table class="wrap"><thead><tr><th class="l">연도</th>${SP_SC.map(sc => `<th>${esc(sc)}<br><span class="sub">합계 · Falcon / Starship</span></th>`).join('')}</tr></thead><tbody>${yrs.map(y => `<tr><td class="l">${lab(y)}${g(y, '메리츠').kind === 'actual' ? ' <span class="sub">실적</span>' : ''}</td>${SP_SC.map(sc => `<td>${cell(y, sc)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    + `<div class="note">${SP_SC.map(sc => `<b>${esc(sc)}</b>: ${esc((M.find(r => r.scenario === sc && r.kind !== 'actual') || {}).basis || '')}`).join('<br>')}<br>해석(O): 메리츠는 Falcon 9 감소(2025 165회 → 2030E 74회)와 Starship 점진 증가(2030E 174회)를 가정한 보수적 경로. 외사 상단은 Starship이 AI 위성(궤도 DC) 배치 수요로 일 단위 발사에 도달하는 경로. 차이의 핵심 변수는 Starship 재사용 주기와 궤도 DC 발사 수요(GS: 2030년 말 AI 위성 17.5만기 누적).</div>`;
}
function spLaunchFcst() {
  const F = SPM('space_stats').filter(r => r.metric === 'launch_fcst');
  $('#sp-t-lf').innerHTML = F.length ? spSrcTable(F, [['기관 · 대상', r => esc(r.entity)], ['기간', r => esc(r.period)], ['값', r => `<b>${nf(+r.value)}</b> ${esc(r.unit)}`, ''], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]]) : '<div class="empty">launch_fcst 없음</div>';
  const C = SPM('space_stats').filter(r => r.metric === 'cost_fcst');
  $('#sp-t-cost').innerHTML = C.length ? spSrcTable(C, [['기관 · 항목', r => esc(r.entity)], ['시점', r => esc(r.period)], ['$/kg', r => `<b>${esc(r.value)}</b>`, ''], ['구분', r => spTag({actual: '실적', target: '회사 목표', forecast: '전망', threshold: '손익분기'}[r.kind] || r.kind)], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]])
    + '<div class="note">비교: SpaceX 전 임원 비공개 미팅 — Falcon 9 약 $2,800/kg → Starship 목표 약 $200/kg (비공개 미팅, 외부 공유 금지·사내 참고용) · 손익분기 $50~300/kg 범위는 2030E 전망치($100~500/kg)와 겹침 → 궤도 DC 경제성은 2030년 전후 발사비 하락 속도에 좌우(O)</div>' : '';
}
function spValuation() {
  const V = SPM('space_stats').filter(r => r.metric === 'spacex_valuation').sort((a, b) => a.period.localeCompare(b.period));
  const Fd = SPM('space_stats').filter(r => r.metric === 'spacex_funding');
  if (V.length) barChart($('#sp-c-val'), {x: V.map(r => r.period), series: [{name: '기업가치', color: css('--accent'), values: V.map(r => spNum(r.value))}], height: 220, yfmt: v => nf(v)});
  const tot = Fd.reduce((a, r) => a + (+r.value || 0), 0), last = V.at(-1);
  $('#sp-n-val').innerHTML = V.length ? `${esc(last.period)} 기업가치 $${nf(+last.value)}bn · 2020 $46bn 대비 ${nf(last.value / 46, 1)}배 · 2008~2025 지분 조달 합계 약 $${nf(tot, 1)}bn(2024~25는 신규 조달 0, 텐더 위주) · 자료: ${esc(last.source)} — 원파일 통신서비스/자료_우주/` : '';
  const X = SPM('space_stats').filter(r => r.metric === 'spacex_fcst');
  $('#sp-t-sxf').innerHTML = X.length ? spSrcTable(X, [['항목', r => esc(r.entity.replace('메리츠 · ', ''))], ['기간', r => esc(r.period)], ['값', r => `<b>${esc(r.value)}</b> ${esc(r.unit)}`, ''], ['비고', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)}${srcLink(r.url)}`]]) : '';
}
function spOdcFcst() {
  const O = SPM('space_stats').filter(r => r.metric === 'odc_fcst');
  $('#sp-t-odcf').innerHTML = O.length ? spSrcTable(O, [['기관', r => esc(r.entity)], ['시점', r => esc(r.period)], ['값', r => `<b>${esc(r.value)}</b> ${esc(r.unit)}`, ''], ['근거', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)} ${esc(r.source)}${srcLink(r.url)}`]])
    + '<div class="note">규모 감: 2030~31E 궤도 컴퓨트 20~75GW(GS·Bernstein·JPM) vs ABI 2035E 1.5GW — 50배 차이 · 1GW ≈ 1MW급 위성 1,000기 또는 100kW급 1만기(계산) · FCC 신청 위성 수(위 표)는 허가 상한이라 실제 배치와 구분</div>' : '<div class="empty">odc_fcst 없음</div>';
}
function spD2D() {
  const D = SPM('space_d2d'); if (!D.length) { $('#sp-t-d2d').innerHTML = '<div class="empty">manual/space_d2d.csv 없음</div>'; return; }
  const k = [['SpaceX 지상망 RAN 시장 (메리츠)', '$6B', '약 8조원 · 2027~29 연 약 2.7조원'], ['지상 사이트', '8만 곳', '기존 셀사이트 임차 협상 · 사이트당 RAN $75K'], ['D2D 위성 FCC 승인', '15,000기', '2026-10-07 · 2035-10 배치 기한'], ['주파수 투자', '$17B + $8B', 'EchoStar AWS-4·H(2025-09) · Grain 800MHz(심사 중)']];
  $('#sp-kpi-d2d').innerHTML = k.map(([l, v, c]) => `<div class="kpi"><div class="lab">${esc(l)}</div><div class="val">${esc(v)}</div><div class="chg">${esc(c)}</div></div>`).join('');
  const E = D.filter(r => r.type === 'event' || r.type === 'case');
  $('#sp-t-d2d').innerHTML = spSrcTable(E, [['시점', r => esc(r.date)], ['구분', r => spTag(r.type === 'case' ? '사례' : '사건')], ['내용', r => `<b>${esc(r.item)}</b><br><span class="sub">${esc(r.detail)}</span>`], ['시사점', r => esc(r.implication)], ['출처', r => `${spConf(r.confidence)} <span class="sub">${esc(r.source)}</span>${srcLink(r.url)}`]]);
  const it = (S.data.snapshot && S.data.snapshot.items) || {};
  const B = D.filter(r => r.type === 'beneficiary');
  $('#sp-t-ben').innerHTML = spSrcTable(B, [['종목', r => `<b>${esc(r.item)}</b> <span class="sub">${esc(r.ticker)}</span>`], ['현재가', r => { const q = it[r.ticker]; return q && q.price ? `${nf(+q.price)}원${q.chg_pct != null ? ` <span class="sub">${nf(+q.chg_pct, 1)}%</span>` : ''}` : '—'; }, ''], ['연결고리', r => `<span class="sub">${esc(r.detail)}</span>`], ['판단', r => `${esc(r.implication)} ${spConf(r.confidence)}`]])
    + '<div class="note">현재가 기준일은 홈 탭 스냅샷 시각 · 삼성전자는 스냅샷 미포함 · 수혜는 메리츠 의견(O)이며 SpaceX 조달처 확정 공시 없음</div>';
  const X = D.filter(r => r.type === 'exposure' || r.type === 'market');
  $('#sp-t-exp').innerHTML = spSrcTable(X, [['구분', r => esc(r.type === 'market' ? r.item : r.date)], ['내용', r => `<b>${esc(r.type === 'market' ? r.detail : r.item)}</b>`], ['비고', r => `<span class="sub">${esc(r.implication)}</span> ${spConf(r.confidence)}${srcLink(r.url)}`]])
    + '<div class="note">통신장비 탭 「무선 기지국 수요 — 북미」에 2027~29E 연 2.7만 사이트·$2.0bn(메리츠 추정)을 전망 막대로 반영</div>';
}
function spUsage() {
  const U = SPM('space_stats').filter(r => r.metric === 'usage_bench' && /GB\/월/.test(r.unit)).sort((a, b) => a.value - b.value);
  const mx = Math.max(...U.map(r => +r.value));
  $('#sp-usage').innerHTML = `<div class="note" style="margin-top:0"><b>뜻</b>: 위성 인터넷(Starlink) 가입자 1명 = 단말 1대가 한 달에 주고받는 데이터량(GB/월). 통신 사용량이며, 대부분 가정용 고정 인터넷이라 휴대폰보다는 <b>집 유선 인터넷</b>에 가까움. <b>용도</b>: 가입자 × 1인당 사용량 = 월 트래픽 → 피크 시간 Tbps → 필요한 위성 용량.</div>
  <div style="margin-top:8px">${U.map(r => { const st = /Starlink/.test(r.entity); return `<div style="display:grid;grid-template-columns:170px 1fr 70px;gap:6px;align-items:center;margin:3px 0"><span class="sub">${esc(r.entity)}</span><div style="background:var(--line,#eee);height:12px;border-radius:2px"><div style="width:${(r.value / mx * 100).toFixed(1)}%;height:12px;border-radius:2px;background:${st ? css('--accent') : '#b8b8b8'}"></div></div><b style="text-align:right">${nf(+r.value, r.value < 100 ? 1 : 0)}</b></div>`; }).join('')}</div>
  <div class="note"><b>추정 근거</b>: ① SpaceX(2022) "1TB 초과 사용자 10% 미만" vs 미국 유선 1TB 초과 18.7%·평균 587GB(OpenVault 2022-Q4) → 북미 주거용 350~550GB(추론) ② 가입자 구성이 해외·저가 요금제로 이동(ARPU $99→$66) → 전체 혼합 평균 200~400GB(2025), 150~400GB(2026)(추론) ③ 정합성: 890만 × 400GB ≈ 평균 11Tbps · 피크 22~33Tbps = 공급 600Tbps의 4~6% — 바다·사막 상공 용량을 감안하면 모순 없음(계산) · 모델 값: 2025 280GB → 2026 280GB(유지) → 2030 370GB · 항공은 승객 1인당 약 1.4GB/비행(30PB ÷ 2,100만 명) · D2C(휴대폰 직접)는 문자·일부 앱 위주라 1인당 사용량 매우 작음 [미확보] · 출처는 하단 「수요·공급 산출 근거」</div>`;
}
function spStarlinkFcst() {
  const F = SPM('space_stats').filter(r => r.metric === 'starlink_fcst').sort((a, b) => b.value - a.value);
  const A = SPM('space_stats').filter(r => r.metric === 'arpu');
  const D = SPM('space_comm_demand'); const d30 = D.find(r => String(r.year) === '2030');
  const sens = d30 && F.length ? `모델 2030E 필요 용량 ${nf(+d30.required_capacity_tbps)}Tbps(가입자 ${nf(+d30.subs_m)}M) → 외사 가입자(${nf(+F.at(-1).value)}~${nf(+F[0].value)}M) 적용 시 약 ${nf(d30.required_capacity_tbps * F.at(-1).value / d30.subs_m)}~${nf(d30.required_capacity_tbps * F[0].value / d30.subs_m)}Tbps(계산) — 여전히 공급 ${nf(+d30.supply_capacity_tbps)}Tbps 이하` : '';
  $('#sp-t-slf').innerHTML = spSrcTable(F, [['기관', r => esc(r.entity)], ['2030E 가입자', r => `<b>${nf(+r.value)}</b>백만`, ''], ['비고', r => `<span class="sub">${esc(r.note)}</span> ${spConf(r.confidence)}${srcLink(r.url)}`]])
    + (A.length ? `<div class="sub" style="margin-top:8px"><b>Starlink ARPU ($/월)</b> — ${A.map(r => `${esc(r.period)} <b>${nf(+r.value)}</b>`).join(' → ')} ${srcLink(A[0].url)}</div>` : '')
    + `<div class="note">${sens}<br>외사 2030E 전망은 TMF Associates 비교표(2026-07) 재인용 · 메리츠 2030E Connectivity 매출 $51.1B(가입자 전망은 요약본에 없음 [미확보])</div>`;
}
