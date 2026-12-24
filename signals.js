// ───────── 투자 신호판: 지표 방향 × 종목군 주가 (통신장비·AIDC·홈) ─────────
// 대시보드가 이미 가진 /api/data 만 사용한다(추가 수집·네트워크 호출 없음).
// app.js 전역은 차트·툴팁(spark, lineChart, css, col)만 빌려 쓰고, 계산은 SIGNALS.compute(D) 순수 함수로 분리해 node에서 검증한다.
//   window.renderSignals(container, tab)   tab: 'trade' | 'aidc' | 'home'
//   window.SIGNALS = {indicators, compute(D, {today}), overlay(R, ind, grp), html:{...}}
// 표기 원칙: 통계는 사실(F), 분류·해석은 (O). 매수·매도 의견이 아니다. 계산·추정 값은 (계산)·(추정) 표시.
(function () {
'use strict';

// ───────── 날짜·숫자 ─────────
const DAY = 864e5;
const tms = s => Date.parse(s + 'T00:00:00Z');
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const addD = (s, n) => iso(tms(s) + n * DAY);
const addM = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const fin = v => typeof v === 'number' && isFinite(v);
const num = v => { if (v == null) return null; if (typeof v === 'string') { v = v.trim(); if (v === '') return null; } const n = +v; return isFinite(n) ? n : null; };
const normD = s => { s = String(s == null ? '' : s).trim(); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); if (/^\d{4}-\d{2}$/.test(s)) return s + '-01'; if (/^\d{4}$/.test(s)) return s + '-12-31'; return null; };
// [[d,v],…] 또는 {d:v} → 날짜순 [[YYYY-MM-DD, number]] (숫자가 아닌 값·빈 값 제거)
function pairs(x) {
  const a = Array.isArray(x) ? x : x && typeof x === 'object' ? Object.entries(x) : [];
  const out = [];
  for (const e of a) { if (!Array.isArray(e)) continue; const d = normD(e[0]), v = num(e[1]); if (d && v != null) out.push([d, v]); }
  return out.sort((p, q) => p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0);
}
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const todayKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// 표시용 (app.js의 nf·pct·pp·sgn·esc와 같은 규칙)
const esc_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf_ = (v, d = 0) => !fin(v) ? '—' : v.toLocaleString('ko-KR', {minimumFractionDigits: d, maximumFractionDigits: d});
const pct_ = (v, d) => !fin(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(d == null ? (Math.abs(v) >= 1000 ? 0 : 1) : d) + '%';
const pp_ = (v, d = 1) => !fin(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(d) + '%p';
const sgn_ = v => !fin(v) ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const fval = (v, dec) => !fin(v) ? '—' : nf_(v, dec != null ? dec : Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 1 : 2);

// ───────── 주기 ─────────
const PM = {M: 1, Q: 3, H: 6, Y: 12};                       // 한 주기의 개월 수
const NAT = {D: 1, W: 7, M: 30.44, Q: 91.31, H: 182.62, Y: 365.25};   // 자연 주기(일)
const FREQ_KO = {D: '일', W: '주', M: '월', Q: '분기', H: '반기', Y: '연'};
// 날짜 → 주기 번호. 분기는 회계분기 말일을 달력 분기에 근사 정렬(말일−45일이 속한 분기, app.js calQm과 같은 규칙). kind 'start'는 분기 첫날 표기.
function pidx(freq, d, kind) {
  let x = d; if (freq === 'Q' && kind !== 'start') x = addD(d, -45);
  return Math.floor((+x.slice(0, 4) * 12 + (+x.slice(5, 7) - 1)) / PM[freq]);
}
const pEndMi = (freq, i) => (i + 1) * PM[freq] - 1;         // 주기 마지막 달의 월 번호(연×12+월−1)
const miEnd = mi => iso(Date.UTC(Math.floor(mi / 12), mi % 12 + 1, 0));
const miStart = mi => `${Math.floor(mi / 12)}-${String(mi % 12 + 1).padStart(2, '0')}-01`;
const miOf = d => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);
const pEnd = (freq, i) => miEnd(pEndMi(freq, i));
function pLabel(freq, i) {
  const mi = pEndMi(freq, i), y = Math.floor(mi / 12), m = mi % 12 + 1, yy = String(y).slice(2);
  if (freq === 'M') return `${yy}.${String(m).padStart(2, '0')}`;
  if (freq === 'Q') return `${m / 3}Q${yy}`;
  if (freq === 'H') return `${m / 6}H${yy}`;
  return String(y);
}
const dLabel = d => `${d.slice(2, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}`;
const mLabel = d => `${d.slice(2, 4)}.${d.slice(5, 7)}`;

// 여러 계열의 합 — 모든 구성원이 보고한 주기만 합산한다. 반환 날짜는 주기 말일.
function sumCommon(freq, lists, kind) {
  const maps = lists.map(l => { const m = new Map(); for (const [d, v] of pairs(l)) m.set(pidx(freq, d, kind), v); return m; });
  if (!maps.length || maps.some(m => !m.size)) return [];
  return [...maps[0].keys()].filter(i => maps.every(m => m.has(i))).sort((a, b) => a - b).map(i => [pEnd(freq, i), maps.reduce((s, m) => s + m.get(i), 0)]);
}
const diffSeries = l => { const p = pairs(l); return p.slice(1).map((e, k) => [e[0], e[1] - p[k][1]]); };

// ───────── 지표 레지스트리 ─────────
// {id, tab[], sec, label, unit, freq, agg, goodUp(true|false|null), groups[], src, href, get(D), srcYoy?(D), dateKind?, diff?, irr?, dec?, note?}
const M_ = D => (D && D.manual) || {};
const TW = (D, ids) => ids.map(i => D.leading?.taiwan?.series?.[i]?.points || []);
const SEC = (D, ids) => ids.map(i => D.leading?.sec?.series?.[i]?.points || []);
const kpiQ = (D, co, metric) => (M_(D).aidc_kpi || []).filter(r => r.company === co && r.metric === metric).map(r => { const m = /^(\d)Q(\d\d)$/.exec(r.period || ''); return m ? [`20${m[2]}-${String(m[1] * 3 - 2).padStart(2, '0')}-01`, r.value] : null; }).filter(Boolean);
const halfRows = (D, market, metric) => (M_(D).dc_rents || []).filter(r => r.market === market && r.metric === metric).map(r => { const m = /^(\d{4})H([12])$/.exec(r.period || ''); return m ? [`${m[1]}-${m[2] === '1' ? '06-30' : '12-31'}`, r.value] : null; }).filter(Boolean);
// 중국 광트랜시버 월 수출(억위안): 월 공표값 + 누계(YTD) 차분으로 한 달만 비는 구간을 채움(계산)
function cnOptMonthly(D) {
  const R = D.china?.series?.cn_optmod_export_total_cny || [], mv = new Map(), ytd = {};
  for (const r of R) {
    const v = num(r.value); if (v == null) continue;
    let m = /^(\d{4})-(\d{2})$/.exec(r.period || '');
    if (m && r.basis === 'monthly') { mv.set(`${m[1]}-${m[2]}`, v); continue; }
    m = /^(\d{4})-(\d{2})-YTD$/.exec(r.period || '');
    if (m && r.basis === 'ytd') (ytd[m[1]] = ytd[m[1]] || []).push([+m[2], v]);
  }
  for (const y of Object.keys(ytd)) {
    const pts = [[0, 0], ...ytd[y].sort((a, b) => a[0] - b[0])];
    for (let pass = 0; pass < 3; pass++) for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
      const miss = []; let known = 0;
      for (let mm = pts[a][0] + 1; mm <= pts[b][0]; mm++) { const k = `${y}-${String(mm).padStart(2, '0')}`; if (mv.has(k)) known += mv.get(k); else miss.push(k); }
      if (miss.length === 1) { const v = +(pts[b][1] - pts[a][1] - known).toFixed(2); if (v > 0) mv.set(miss[0], v); }
    }
  }
  return [...mv.entries()];
}
function dcReitIndex(D) {
  const st = D.dcproxy?.stocks || {}, a = new Map(pairs(st.EQIX?.points)), b = new Map(pairs(st.DLR?.points));
  const ds = [...a.keys()].filter(d => b.has(d)).sort(); if (ds.length < 2) return [];
  const a0 = a.get(ds[0]), b0 = b.get(ds[0]);
  return ds.map(d => [d, (a.get(d) / a0 + b.get(d) / b0) / 2 * 100]);
}
function kinxPorts(D) {
  const seed = (M_(D).ai_traffic || []).filter(r => r.series === 'kinx_ix_member_port_capacity').map(r => [r.date, r.value]);
  const pdb = Object.entries(D.aitraffic?.peeringdb || {}).map(([d, v]) => [d, v?.KINX?.gbps]);
  return [...new Map([...pairs(seed), ...pairs(pdb)]).entries()];
}
const KR = D => D.trade?.series || {};
const kexp = (id, label, k, groups) => ({id, tab: ['trade'], sec: '수출·출하', label, unit: '백만달러', freq: 'M', agg: 'sum', goodUp: true, groups, src: '관세청 수출입무역통계(HS10 합산)', href: 'https://tradedata.go.kr/cts/index.do', get: D => KR(D)[k]?.points});
const gpu = (id, g) => ({id, tab: ['aidc'], sec: '가격', label: `GPU 임대가: ${g} 온디맨드`, unit: 'USD/GPU-hr', freq: 'W', agg: 'avg', goodUp: null, groups: ['gl_aidc'], src: 'GetDeploying(제공사 중앙값, CC BY 4.0)', href: 'https://getdeploying.com/gpus', get: D => D.computeidx?.getdeploying?.[g]?.points});
const kaidc = (id, co, label) => ({id, tab: ['aidc'], sec: '매출·출하', label, unit: '십억원', freq: 'Q', agg: 'sum', goodUp: true, groups: ['kr_tel'], src: '회사 IR(manual/aidc_kpi.csv)', dateKind: 'start', srcYoyOnly: co === 'SKT', note: co === 'SKT' ? '정의 변경(2025·2026 기준) → YoY는 회사 공표치만 사용' : 'YoY는 회사 공표치 우선', get: D => kpiQ(D, co, 'aidc_revenue'), srcYoy: D => kpiQ(D, co, 'aidc_revenue_yoy')});

const INDICATORS = [
  // ── 통신장비: 수출·출하
  kexp('kr_exp_bw', '국내 수출: 기지국·무선 장비', 'kr.exp.base_wireless', ['kr_rf']),
  kexp('kr_exp_rf', '국내 수출: 안테나·부분품', 'kr.exp.antenna_rf', ['kr_rf', 'kr_opt']),
  kexp('kr_exp_wo', '국내 수출: 유선·광전송 장비', 'kr.exp.wired_optical', ['kr_opt']),
  kexp('kr_exp_fb', '국내 수출: 광섬유·광케이블', 'kr.exp.fiber', ['kr_opt']),
  {id: 'tw_rev_net', tab: ['trade'], sec: '수출·출하', label: '대만 월매출: 스위치·광부품 4사 합', unit: '십억NT$', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_net', 'gl_opt', 'kr_opt'], src: 'MOPS 월매출(Accton·Landmark·Browave·LuxNet)', href: 'https://mopsov.twse.com.tw/mops/web/t21sc04_ifrs', get: D => sumCommon('M', TW(D, ['2345', '3081', '3163', '4979']))},
  {id: 'tw_rev_pcb', tab: ['trade'], sec: '수출·출하', label: '대만 월매출: 기판·CCL 2사 합', unit: '십억NT$', freq: 'M', agg: 'sum', goodUp: true, groups: ['kr_opt', 'gl_aidc'], src: 'MOPS 월매출(Gold Circuit·EMC)', href: 'https://mopsov.twse.com.tw/mops/web/t21sc04_ifrs', get: D => sumCommon('M', TW(D, ['2368', '2383']))},
  {id: 'tw_rev_gaas', tab: ['trade'], sec: '수출·출하', label: '대만 월매출: WIN Semi(GaAs 파운드리)', unit: '십억NT$', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_rf', 'kr_rf'], src: 'MOPS 월매출', href: 'https://mopsov.twse.com.tw/mops/web/t21sc04_ifrs', get: D => D.leading?.taiwan?.series?.['3105']?.points},
  {id: 'tw_exp_sw', tab: ['trade'], sec: '수출·출하', label: '대만 수출: 스위치·라우터(HS 851762)', unit: '백만달러', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_net', 'gl_opt'], src: '대만 재정부 해관 통계', href: 'https://web02.mof.gov.tw/njswww/WebMain.aspx?sys=100&funid=defjsptgl', get: D => D.twtrade?.series?.['sw.world']?.points},
  {id: 'tw_ord_ict', tab: ['trade', 'aidc'], sec: '수출·출하', secAidc: '고객 Capex·수주', label: '대만 수출주문: 정보통신(資訊通信)', unit: '억달러', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_net', 'gl_aidc'], src: '대만 경제부 外銷訂單(언론 보도 수기)', note: 'YoY는 원천 공표치 우선', get: D => (M_(D).tw_orders || []).filter(r => r.series === 'MOEA_orders|ICT').map(r => [r.date, r.value]), srcYoy: D => (M_(D).tw_orders || []).filter(r => r.series === 'MOEA_orders|ICT|yoy').map(r => [r.date, r.value])},
  {id: 'cn_optmod', tab: ['trade'], sec: '수출·출하', label: '중국 광트랜시버 수출(HS 85177950)', unit: '억위안', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_opt', 'kr_opt'], src: '중국 해관(증권사·매체 인용 수기)', note: '월 공표 + 누계 차분(계산) · 26.08·26.10은 환산·역산 (추정), 달러 기준 10월 YoY +176.1%', get: cnOptMonthly},
  {id: 'ai_net_rev', tab: ['trade', 'aidc'], sec: '수출·출하', secAidc: '매출·출하', label: 'AI 네트워킹 8사 매출 합', unit: '십억달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_opt', 'gl_aidc'], src: 'SEC XBRL(Ciena·Arista·Credo·Lumentum·Coherent·Fabrinet·Astera·Marvell)', href: 'https://data.sec.gov/api/xbrl/companyfacts/', note: '회계분기를 달력 분기에 근사 정렬 · 8사 모두 보고한 분기만', get: D => sumCommon('Q', Object.values(D.aitraffic?.revenue || {}).filter(r => r && r.basket).map(r => r.q))},
  // ── 통신장비: 고객 Capex
  {id: 'us_tel_capex', tab: ['trade'], sec: '고객 Capex', label: '미국 통신 3사 Capex 합', unit: '십억달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_net', 'gl_rf', 'kr_rf'], src: 'SEC XBRL 현금흐름(T·VZ·TMUS)', href: 'https://data.sec.gov/api/xbrl/companyconcept/', get: D => sumCommon('Q', SEC(D, ['T', 'VZ', 'TMUS']))},
  {id: 'jp_tel_capex', tab: ['trade'], sec: '고객 Capex', label: '일본 통신 4사 Capex 합', unit: '십억엔', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_net', 'kr_rf'], src: 'Yahoo 현금흐름(NTT·KDDI·SoftBank·Rakuten)', note: '4사 모두 보고한 분기만 · 이력 짧음', get: D => sumCommon('Q', ['NTT', 'KDDI', 'SoftBank', 'Rakuten'].map(k => D.jpcapex?.series?.[k]?.quarterlyCapitalExpenditure))},
  {id: 'kr_tel_capex', tab: ['trade'], sec: '고객 Capex', label: '국내 통신 3사 유형자산 취득 합', unit: '십억원', freq: 'Q', agg: 'sum', goodUp: true, groups: ['kr_rf', 'kr_opt'], src: 'DART 연결 현금흐름표(누적→분기)', get: D => sumCommon('Q', ['SKT', 'KT', 'LGU+'].map(o => D.ir?.series?.['ir.capex_ppe.' + o]?.points), 'start')},
  {id: 'hyper_capex', tab: ['trade', 'aidc'], sec: '고객 Capex', secAidc: '고객 Capex·수주', label: '하이퍼스케일러 5사 Capex 합', unit: '십억달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_opt', 'gl_aidc', 'kr_opt'], src: 'SEC XBRL 현금흐름(MSFT·AMZN·GOOGL·META·ORCL)', href: 'https://data.sec.gov/api/xbrl/companyconcept/', note: '현금 유형자산 취득(금융리스 제외) · 달력 분기 근사 정렬', get: D => sumCommon('Q', SEC(D, ['MSFT', 'AMZN', 'GOOGL', 'META', 'ORCL']))},
  {id: 'us_comm_ship', tab: ['trade'], sec: '수출·출하', label: '미국 비방산 통신장비 출하(Census M3)', unit: '십억달러', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_net', 'kr_rf', 'kr_opt'], src: 'Census M3 · FRED A34DVS', href: 'https://fred.stlouisfed.org/series/A34DVS', note: '계절조정', get: D => pairs(D.uscensus?.macro?.A34DVS?.points).map(([d, v]) => [d, v / 1000])},
  {id: 'us_comm_no', tab: ['trade'], sec: '수출·출하', label: '미국 비방산 통신장비 신규수주(Census M3)', unit: '십억달러', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_net', 'kr_rf', 'gl_opt'], src: 'Census M3 · FRED A34DNO', href: 'https://fred.stlouisfed.org/series/A34DNO', note: '계절조정', get: D => pairs(D.uscensus?.macro?.A34DNO?.points).map(([d, v]) => [d, v / 1000])},
  {id: 'us_comm_bl', tab: ['trade'], sec: '수출·출하', label: '미국 비방산 통신장비 수주잔고(Census M3)', unit: '십억달러', freq: 'M', agg: 'last', goodUp: true, groups: ['gl_net', 'kr_rf'], src: 'Census M3 · FRED A34DUO', href: 'https://fred.stlouisfed.org/series/A34DUO', note: '월말 잔고', get: D => pairs(D.uscensus?.macro?.A34DUO?.points).map(([d, v]) => [d, v / 1000])},
  {id: 'us_comm_ppi', tab: ['trade'], sec: '가격', label: '미국 통신장비 제조업 PPI', unit: '지수', freq: 'M', agg: 'avg', goodUp: null, groups: ['gl_net', 'kr_rf'], src: 'BLS · FRED PCU33423342', href: 'https://fred.stlouisfed.org/series/PCU33423342', get: D => pairs(D.uscensus?.macro?.PCU33423342?.points)},
  {id: 'us_wire_ppi', tab: ['trade'], sec: '가격', label: '미국 통신·에너지 전선·케이블 PPI', unit: '지수', freq: 'M', agg: 'avg', goodUp: null, groups: ['kr_opt', 'gl_opt'], src: 'BLS · FRED PCU3359233592', href: 'https://fred.stlouisfed.org/series/PCU3359233592', get: D => pairs(D.uscensus?.macro?.PCU3359233592?.points)},
  {id: 'us_comcons', tab: ['trade'], sec: '고객 Capex', label: '미국 통신 건설투자(계절조정 연율)', unit: '십억달러', freq: 'M', agg: 'avg', goodUp: true, groups: ['gl_opt', 'gl_net'], src: 'Census · FRED TLCOMCONS', href: 'https://fred.stlouisfed.org/series/TLCOMCONS', get: D => pairs(D.uscensus?.fred?.TLCOMCONS?.points).map(([d, v]) => [d, v / 1000])},
  // ── 통신장비: 가격·설치
  {id: 'fiber_px', tab: ['trade'], sec: '가격', label: '광섬유 가격: G.652.D 중국(CRU)', unit: 'USD/fkm', freq: 'M', irr: true, agg: 'last', goodUp: true, groups: ['kr_opt', 'gl_opt'], src: 'CRU 인용 공개자료(manual/fiber_price.csv)', note: 'USD 환산값 · 단일출처 행 포함(추정)', get: D => (M_(D).fiber_price || []).filter(r => r.product === 'G.652.D' && r.region === 'China' && /^CRU$|^Broker cite \(大和→CRU/.test(r.series)).map(r => [String(r.date || '').slice(0, 7), r.value_usd_fkm])},
  {id: 'kr_5g_rs', tab: ['trade'], sec: '수요·설치', label: '국내 5G 무선국 수', unit: '국', freq: 'Q', agg: 'last', goodUp: true, groups: ['kr_rf'], src: '전파누리 무선국 현황', href: 'https://spectrummap.kr', dateKind: 'start', dec: 0, note: '누적 재고 지표 — YoY의 가속·둔화를 본다', get: D => D.leading?.stations?.series?.['rs.5G']?.points},
  {id: 'ran_mkt', tab: ['trade'], sec: '수요·설치', label: '글로벌 RAN 시장 규모(Omdia)', unit: '십억달러', freq: 'Y', agg: 'last', goodUp: true, groups: ['gl_net', 'kr_rf'], src: 'Omdia 공개치(manual/ran_share.csv)', dec: 0, note: '어림값(추정 포함)', get: D => (M_(D).ran_share || []).filter(r => r.section === 'market' && r.scope === '글로벌 RAN 시장' && r.metric === '시장 규모 $B (Omdia)' && /^\d{4}$/.test(r.period || '')).map(r => [r.period, r.share_pct])},
  // ── AIDC: 고객 Capex·수주
  {id: 'crwv_capex', tab: ['aidc'], sec: '고객 Capex·수주', label: 'CoreWeave Capex', unit: '백만달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_aidc'], src: 'SEC XBRL', get: D => D.neocloud?.xbrl?.CRWV?.capex_q},
  {id: 'crwv_rpo', tab: ['aidc'], sec: '고객 Capex·수주', label: 'CoreWeave 수주잔고(RPO)', unit: '백만달러', freq: 'Q', agg: 'last', goodUp: true, groups: ['gl_aidc'], src: 'SEC 10-Q/10-K', get: D => D.neocloud?.xbrl?.CRWV?.rpo_total},
  // ── AIDC: 매출·출하
  {id: 'nvda_rev', tab: ['aidc'], sec: '매출·출하', label: 'NVIDIA 매출', unit: '십억달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_aidc', 'gl_opt'], src: 'SEC XBRL', note: '회계분기를 달력 분기에 근사 정렬', get: D => D.aitraffic?.revenue?.NVIDIA?.q},
  {id: 'crwv_rev', tab: ['aidc'], sec: '매출·출하', label: 'CoreWeave 매출', unit: '백만달러', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_aidc'], src: 'SEC XBRL', get: D => D.neocloud?.xbrl?.CRWV?.revenue_q},
  {id: 'tw_exp_srv', tab: ['aidc'], sec: '매출·출하', label: '대만 수출: 서버·컴퓨터(HS 8471)', unit: '백만달러', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_aidc'], src: '대만 재정부 해관 통계', href: 'https://web02.mof.gov.tw/njswww/WebMain.aspx?sys=100&funid=defjsptgl', get: D => D.twtrade?.series?.['srv.world']?.points},
  {id: 'tw_rev_srv', tab: ['aidc'], sec: '매출·출하', label: '대만 월매출: AI 서버 2사 합', unit: '십억NT$', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_aidc'], src: 'MOPS 월매출(Quanta·Wiwynn)', href: 'https://mopsov.twse.com.tw/mops/web/t21sc04_ifrs', get: D => sumCommon('M', TW(D, ['2382', '6669']))},
  {id: 'eqix_rev', tab: ['aidc'], sec: '매출·출하', label: 'Equinix 매출', unit: '십억달러', freq: 'Q', agg: 'sum', goodUp: true, groups: [], src: 'SEC XBRL', get: D => D.aitraffic?.revenue?.Equinix?.q},
  kaidc('kr_aidc_skt', 'SKT', 'SKT AI DC 매출'),
  kaidc('kr_aidc_kt', 'kt cloud', 'kt cloud 매출'),
  kaidc('kr_aidc_lgu', 'LGU+', 'LGU+ AIDC 매출'),
  // ── AIDC: 가격 (방향 중립)
  gpu('gpu_h100', 'H100'), gpu('gpu_h200', 'H200'), gpu('gpu_b200', 'B200'),
  {id: 'aws_h100', tab: ['aidc'], sec: '가격', label: '클라우드 GPU 정가: AWS H100(p5.48xlarge, 미국 동부)', unit: 'USD/GPU-hr', freq: 'M', agg: 'last', goodUp: null, groups: ['gl_aidc'], src: 'AWS Price List API(온디맨드 ÷8GPU)', get: D => D.cloudgpu?.series?.['AWS|H100|미국 동부|온디맨드|p5.48xlarge']?.points},
  {id: 'tok_px', tab: ['aidc'], sec: '가격', label: '토큰 단가: 출시 반기별 모델 중앙값', unit: 'USD/1M토큰', freq: 'H', agg: 'last', goodUp: null, groups: ['gl_aidc'], src: 'OpenRouter 모델 API(3:1 혼합, 현재 정가)', href: 'https://openrouter.ai/api/v1/models', note: '현재 등재 모델만(생존 편향) · 최근 반기는 진행 중', get: D => D.tokeff?.series?.openrouter_cohort_median_blended_price?.points},
  {id: 'pjm', tab: ['aidc'], sec: '가격', label: '전력가: 미국 PJM West 실시간 피크', unit: 'USD/MWh', freq: 'D', agg: 'avg', goodUp: null, groups: [], src: 'EIA 도매전력(ICE)', href: 'https://www.eia.gov/electricity/wholesale/', get: D => D.dcproxy?.pjm?.points},
  {id: 'jepx', tab: ['aidc'], sec: '가격', label: '전력가: 일본 JEPX 도쿄 일평균', unit: 'JPY/kWh', freq: 'D', agg: 'avg', goodUp: null, groups: [], src: 'JEPX 스팟', href: 'https://www.jepx.jp/electricpower/market-data/spot/', get: D => D.dcproxy?.jepx?.tokyo},
  {id: 'us_dc_rent', tab: ['aidc'], sec: '가격', label: '미국 주요시장 DC 임대료(호가)', unit: 'USD/kW/월', freq: 'H', agg: 'last', goodUp: true, groups: [], src: 'CBRE 북미 DC 동향(manual/dc_rents.csv)', get: D => halfRows(D, 'US Primary', 'rent_kw_month_usd')},
  {id: 'us_dc_vac', tab: ['aidc'], sec: '가격', label: '미국 주요시장 DC 공실률', unit: '%', freq: 'H', agg: 'last', diff: true, goodUp: false, groups: [], src: 'CBRE 북미 DC 동향(manual/dc_rents.csv)', note: '변화는 %p · 낮을수록 수급 타이트', get: D => halfRows(D, 'US Primary', 'vacancy')},
  {id: 'dc_reit', tab: ['aidc'], sec: '가격', label: 'DC 리츠 주가(EQIX·DLR 동일가중)', unit: '지수', freq: 'D', agg: 'avg', goodUp: true, groups: [], src: 'Yahoo 종가', note: '첫 공통 거래일=100(계산)', get: dcReitIndex},
  // ── AIDC: 수요
  {id: 'g_api_tok', tab: ['aidc'], sec: '수요', label: 'Google API 토큰 처리량', unit: '십억 토큰/분', freq: 'M', irr: true, agg: 'last', goodUp: true, groups: ['gl_aidc'], src: 'Alphabet 실적 발표(manual/ai_traffic.csv)', note: '실적 발표 때만 공표', get: D => (M_(D).ai_traffic || []).filter(r => r.series === 'google_api_tokens_per_min').map(r => [String(r.date || '').slice(0, 7), r.value])},
  {id: 'ai_chip_mw', tab: ['aidc'], sec: '수요', label: 'AI 칩 분기 출하(전력 환산)', unit: 'MW', freq: 'Q', agg: 'sum', goodUp: true, groups: ['gl_aidc'], src: 'Epoch AI 칩 판매 추정', href: 'https://epoch.ai/data/ai-chip-sales', dec: 0, note: '누적 추정치의 분기 차분(계산·추정)', get: D => diffSeries(D.tokeff?.series?.epoch_ai_chip_cum_power_mw?.points)},
  {id: 'amsix', tab: ['aidc'], sec: '수요', label: 'IX 트래픽: AMS-IX 월 교환량', unit: 'PB', freq: 'M', agg: 'sum', goodUp: true, groups: ['gl_opt', 'gl_net'], src: 'AMS-IX 통계', href: 'https://stats.ams-ix.net/historical.html', dec: 0, get: D => D.wired?.amsix},
  {id: 'decix', tab: ['aidc'], sec: '수요', label: 'IX 트래픽: DE-CIX 프랑크푸르트 월평균', unit: 'Tbps', freq: 'M', agg: 'avg', goodUp: true, groups: ['gl_opt', 'gl_net'], src: 'DE-CIX 트래픽 API', href: 'https://www.de-cix.net', note: '진행 중인 달 제외', get: D => Object.entries(D.wired?.decix_monthly || {}).filter(e => e[1] && !e[1].partial).map(e => [e[0], e[1].avg])},
  {id: 'kinx_port', tab: ['aidc'], sec: '수요', label: 'KINX 회원망 포트 용량', unit: 'Gbps', freq: 'D', agg: 'last', goodUp: true, groups: [], src: 'PeeringDB · ISOC Pulse', href: 'https://www.peeringdb.com', dec: 0, note: '용량이며 트래픽이 아님 · 이력 1년 미만', get: kinxPorts},
];
const SEC_ORDER = {trade: ['수출·출하', '고객 Capex', '가격', '수요·설치'], aidc: ['고객 Capex·수주', '매출·출하', '가격', '수요']};
const secOf = (ind, tab) => tab === 'aidc' && ind.secAidc ? ind.secAidc : ind.sec;

// ───────── 상태 ─────────
// key: ea 확장·가속 / ed 확장·둔화 / ci 수축·개선 / cw 수축·악화 / e·c 방향만(추세 비교 불가) / flat 보합 / na 판단 불가
function statusOf(yoy, mom, goodUp) {
  if (!fin(yoy)) return {key: 'na', text: '판단 불가'};
  if (Math.abs(yoy) < 0.05) return {key: 'flat', text: '보합'};
  const up = yoy > 0, neutral = goodUp !== true;
  const dir = neutral ? (up ? '상승' : '하락') : (up ? '확장' : '수축');
  if (!fin(mom)) return {key: up ? 'e' : 'c', text: dir + '·추세 미확보'};
  const rose = mom > 0;
  if (up) return {key: rose ? 'ea' : 'ed', text: dir + (rose ? '·가속' : '·둔화')};
  return {key: rose ? 'ci' : 'cw', text: dir + (neutral ? (rose ? '·축소' : '·확대') : (rose ? '·개선' : '·악화'))};
}
const REF_ORDER = [3, 2, 4, 1];   // YoY 추세 비교 시점: 3기 전 우선, 없으면 2·4·1기 전
const MAXBACK = {M: 6, Q: 2, H: 1, Y: 1};

// ───────── 지표 계산: 정기(월·분기·반기·연) ─────────
function calcReg(ind, raw, srcY, today) {
  const f = ind.freq, L = 12 / PM[f], B = new Map();
  for (const [d, v] of raw) { const i = pidx(f, d, ind.dateKind); (B.get(i) || B.set(i, []).get(i)).push(v); }
  const agg = a => ind.agg === 'sum' ? a.reduce((s, v) => s + v, 0) : ind.agg === 'avg' ? mean(a) : a[a.length - 1];
  const idx = [...B.keys()].sort((a, b) => a - b), V = new Map(idx.map(i => [i, agg(B.get(i))]));
  const SY = new Map(srcY.map(([d, v]) => [pidx(f, d, ind.dateKind), v]));
  const calc = i => { const a = V.get(i), b = V.get(i - L); if (a == null || b == null) return null; if (ind.diff) return a - b; return b > 0 ? (a / b - 1) * 100 : null; };
  const yoyAt = i => SY.has(i) ? SY.get(i) : ind.srcYoyOnly ? null : calc(i);
  const iL = idx[idx.length - 1], vL = V.get(iL);
  const r = {n: idx.length, last: {d: pEnd(f, iL), label: pLabel(f, iL), v: vL}, prev: null, yoy: null, mom: null};
  if (V.has(iL - 1)) { const p = V.get(iL - 1); r.prev = {label: pLabel(f, iL - 1), v: p, chg: ind.diff ? vL - p : p > 0 ? (vL / p - 1) * 100 : null}; }
  let iY = null;
  for (let k = 0; k <= MAXBACK[f]; k++) if (fin(yoyAt(iL - k))) { iY = iL - k; break; }
  if (iY != null) {
    const src = SY.has(iY);
    r.yoy = {v: yoyAt(iY), label: pLabel(f, iY), asof: iY !== iL, mode: src ? '원천 공표' : '전년 동기', base: !src && V.has(iY - L) ? {label: pLabel(f, iY - L), v: V.get(iY - L)} : null};
    for (const k of REF_ORDER) { const y0 = yoyAt(iY - k); if (fin(y0)) { r.mom = {v: r.yoy.v - y0, lag: k, refLabel: pLabel(f, iY - k), refYoy: y0}; break; } }
  }
  r.ys = idx.concat([...SY.keys()].filter(i => !V.has(i))).sort((a, b) => a - b).map(i => [pEndMi(f, i), yoyAt(i)]).filter(e => fin(e[1]));
  r.sp = idx.slice(-24).map(i => V.get(i));
  r.age = Math.max(0, Math.round((tms(today) - tms(r.last.d)) / DAY));
  r.stale = r.age > 2.5 * NAT[f];
  return r;
}

// ───────── 지표 계산: 일·주 (후행 4주 평균 비교) ─────────
function calcDW(ind, raw, today) {
  const T = raw.map(p => tms(p[0])), Vv = raw.map(p => p[1]);
  const win = (a, b) => { const x = []; for (let k = 0; k < T.length; k++) if (T[k] > a && T[k] <= b) x.push(Vv[k]); return x.length ? mean(x) : null; };   // (a, b]
  const locf = (t, maxAge) => { let r = null; for (let k = 0; k < T.length; k++) if (T[k] <= t) r = k; return r != null && t - T[r] <= maxAge * DAY ? r : null; };
  const W4 = 28 * DAY, tL = T[T.length - 1];
  const measure = (t, mode) => {
    const cur = win(t - W4, t); if (cur == null) return null;
    let base = null, bl = null;
    if (mode === 'y') base = win(t - 365 * DAY - W4, t - 365 * DAY);
    else if (mode === 'q') base = win(t - 91 * DAY - W4, t - 91 * DAY);
    else { const k = locf(t - 91 * DAY, 120); if (k != null) { base = Vv[k]; bl = dLabel(raw[k][0]); } }
    if (base == null) return null;
    return {v: ind.diff ? cur - base : base > 0 ? (cur / base - 1) * 100 : null, cur, base, bl};
  };
  const mode = ['y', 'q', 'l'].find(m => { const x = measure(tL, m); return x && fin(x.v); });
  const cur = win(tL - W4, tL), pv = win(tL - 2 * W4, tL - W4);
  const r = {n: raw.length, last: {d: raw[raw.length - 1][0], label: dLabel(raw[raw.length - 1][0]), v: Vv[Vv.length - 1], avg4: cur}, prev: null, yoy: null, mom: null};
  if (pv != null && cur != null) r.prev = {label: '직전 4주 평균', v: pv, chg: ind.diff ? cur - pv : pv > 0 ? (cur / pv - 1) * 100 : null};
  if (mode) {
    const x = measure(tL, mode);
    r.yoy = {v: x.v, label: r.last.label, asof: false, short: mode !== 'y', mode: mode === 'y' ? '4주 평균 · 전년 동기 대비' : mode === 'q' ? '4주 평균 · 13주 전 대비(이력 1년 미만)' : `4주 평균 · ${x.bl} 관측 대비(이력 1년 미만)`, base: {label: mode === 'y' ? '전년 동기 4주 평균' : mode === 'q' ? '13주 전 4주 평균' : x.bl, v: x.base}};
    for (const k of REF_ORDER) { const y0 = measure(tL - k * W4, mode); if (y0 && fin(y0.v)) { r.mom = {v: x.v - y0.v, lag: k, refLabel: `${k * 4}주 전`, refYoy: y0.v}; break; } }
  }
  // 월 재표본 → YoY (겹쳐보기·상관용)
  const MB = new Map(); for (const [d, v] of raw) { const mi = miOf(d); (MB.get(mi) || MB.set(mi, []).get(mi)).push(v); }
  const MV = new Map([...MB.entries()].map(([mi, a]) => [mi, ind.agg === 'last' ? a[a.length - 1] : mean(a)]));
  r.ys = [...MV.keys()].sort((a, b) => a - b).map(mi => { const a = MV.get(mi), b = MV.get(mi - 12); return [mi, b == null ? null : ind.diff ? a - b : b > 0 ? (a / b - 1) * 100 : null]; }).filter(e => fin(e[1]));
  // 스파크: 최근 24주 주간 평균
  const sp = []; for (let k = 23; k >= 0; k--) { const v = win(tL - (k + 1) * 7 * DAY, tL - k * 7 * DAY); if (v != null) sp.push(v); }
  r.sp = sp;
  r.age = Math.max(0, Math.round((tms(today) - tL) / DAY));
  r.stale = r.age > Math.max(2.5 * NAT[ind.freq], 5);   // 일별은 주말·공휴일을 감안해 최소 5일
  return r;
}

// ───────── 지표 계산: 부정기 관측(가격·발표치) — 12개월 전 시점의 직전 관측과 비교 ─────────
function calcIrr(ind, raw, today) {
  const M = new Map(); for (const [d, v] of raw) M.set(d.slice(0, 7) + '-01', v);
  const P = [...M.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1);
  const at = (d, lo) => { let r = null; for (const p of P) if (p[0] <= d && p[0] >= lo) r = p; return r; };
  const yoyAt = k => { const b = at(addM(P[k][0], -12), addM(P[k][0], -18)); if (!b) return null; const v = ind.diff ? P[k][1] - b[1] : b[1] > 0 ? (P[k][1] / b[1] - 1) * 100 : null; return fin(v) ? {v, b} : null; };
  const kL = P.length - 1, r = {n: P.length, last: {d: miEnd(miOf(P[kL][0])), label: mLabel(P[kL][0]), v: P[kL][1]}, prev: null, yoy: null, mom: null};
  if (kL > 0) { const p = P[kL - 1]; r.prev = {label: mLabel(p[0]) + ' 관측', v: p[1], chg: ind.diff ? P[kL][1] - p[1] : p[1] > 0 ? (P[kL][1] / p[1] - 1) * 100 : null}; }
  const y = yoyAt(kL);
  if (y) {
    r.yoy = {v: y.v, label: r.last.label, asof: false, mode: `${mLabel(y.b[0])} 관측 대비`, base: {label: mLabel(y.b[0]), v: y.b[1]}};
    for (let k = kL - 1; k >= 0; k--) { if (P[k][0] > addM(P[kL][0], -3)) continue; if (P[k][0] < addM(P[kL][0], -9)) break; const y0 = yoyAt(k); if (y0) { r.mom = {v: y.v - y0.v, lag: null, refLabel: mLabel(P[k][0]), refYoy: y0.v}; } break; }
  }
  r.ys = []; r.sp = P.slice(-24).map(p => p[1]);
  r.age = Math.max(0, Math.round((tms(today) - tms(r.last.d)) / DAY));
  r.stale = r.age > 2.5 * NAT.Q;   // 부정기 — 분기 주기를 가정
  return r;
}

function evalInd(ind, D, today) {
  const base = {id: ind.id, tab: ind.tab, label: ind.label, unit: ind.unit, freq: ind.freq, irr: !!ind.irr, diff: !!ind.diff, goodUp: ind.goodUp, groups: ind.groups || [], src: ind.src, href: ind.href || null, note: ind.note || '', dec: ind.dec, sec: ind.sec, secAidc: ind.secAidc};
  try {
    const raw = pairs(ind.get(D));
    if (raw.length < 2) return {...base, dropped: true, reason: raw.length ? '관측치 1개' : '데이터 없음'};
    const srcY = ind.srcYoy ? pairs(ind.srcYoy(D)) : [];
    const r = ind.freq === 'D' || ind.freq === 'W' ? calcDW(ind, raw, today) : ind.irr ? calcIrr(ind, raw, today) : calcReg(ind, raw, srcY, today);
    const st = statusOf(r.yoy && r.yoy.v, r.mom && r.mom.v, ind.goodUp);
    // 종목군 점수용: 방향(좋은 쪽이면 +1)·추세(좋아지면 +1), 중립 지표는 null
    let fav = null, favMom = null;
    if (ind.goodUp != null && r.yoy && fin(r.yoy.v) && st.key !== 'flat') { fav = (r.yoy.v > 0) === ind.goodUp; if (r.mom && fin(r.mom.v) && r.mom.v !== 0) favMom = (r.mom.v > 0) === ind.goodUp; }
    return {...base, ...r, status: st.text, sk: st.key, fav, favMom};
  } catch (e) { return {...base, dropped: true, reason: '계산 오류: ' + (e && e.message)}; }
}

// ───────── 시세: 종목군 수익률·월별 상대수익률 ─────────
function closeAt_(p, date) { const d = p.d; let lo = 0, hi = d.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m] <= date) { r = m; lo = m + 1; } else hi = m - 1; } return r >= 0 ? p.c[r] : null; }
const startOf_ = (last, key) => key === 'YTD' ? (+last.slice(0, 4) - 1) + '-12-31' : addM(last, key === '1M' ? -1 : key === '3M' ? -3 : key === '6M' ? -6 : -12);
// app.js ret()와 같은 정의: 종목 마지막 거래일 기준, 상대 = (1+종목)/(1+BM)−1
function ret_(D, id, key, bmCode) {
  const p = D.prices && D.prices[id]; if (!p || !p.d || p.d.length < 2) return null;
  const last = p.d[p.d.length - 1], start = startOf_(last, key); if (start < p.d[0]) return null;
  const c0 = closeAt_(p, start), c1 = p.c[p.c.length - 1]; if (!c0) return null;
  const r = (c1 / c0 - 1) * 100; if (!bmCode) return r;
  const b = D.prices[bmCode]; if (!b) return null;
  const b0 = closeAt_(b, start), b1 = closeAt_(b, last);
  return b0 && b1 ? ((1 + r / 100) / (b1 / b0) - 1) * 100 : null;
}
const meanNN = a => { const v = a.filter(fin); return v.length ? mean(v) : null; };
function pearson(x, y) {
  const n = x.length; if (n < 3) return null;
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}
const KEYS = ['1M', '3M', 'YTD'];

function compute(D, opts) {
  D = D || {};
  const today = (opts && opts.today) || todayKst();
  const res = INDICATORS.map(ind => evalInd(ind, D, today));
  const ok = res.filter(r => !r.dropped), byId = {}; ok.forEach(r => { byId[r.id] = r; });
  const U = D.universe || {}, bms = U.benchmarks || [], prices = D.prices || {};
  const bmOf = id => bms.find(b => b.id === id);
  // 종목군 수익률
  const groups = {};
  for (const g of U.groups || []) {
    try {
      const bm = bmOf(g.bm), bc = bm && bm.code, o = {id: g.id, name: g.name, kind: g.kind, bm: g.bm, bmName: bm ? bm.name : g.bm, n: (g.members || []).length, abs: {}, bmr: {}, rel: {}, last: null};
      for (const k of KEYS) { o.abs[k] = meanNN((g.members || []).map(m => ret_(D, m.id, k))); o.rel[k] = meanNN((g.members || []).map(m => ret_(D, m.id, k, bc))); o.bmr[k] = bc ? ret_(D, bc, k) : null; }
      o.last = (g.members || []).map(m => prices[m.id] && prices[m.id].d[prices[m.id].d.length - 1]).filter(Boolean).sort().pop() || null;
      groups[g.id] = o;
    } catch (e) { groups[g.id] = {id: g.id, name: g.name, bm: g.bm, bmName: g.bm, n: 0, abs: {}, bmr: {}, rel: {}, err: e.message}; }
  }
  // 월말 종가(해당 월 마지막 거래일) — 진행 중인 달 제외
  const lastMi = miOf(today) - 1, mcCache = {};
  const mc = id => { if (mcCache[id]) return mcCache[id]; const m = new Map(), p = prices[id]; if (p && p.d) for (let k = 0; k < p.d.length; k++) m.set(miOf(p.d[k]), p.c[k]); return (mcCache[id] = m); };
  const frames = {};
  const frame = gid => {
    if (frames[gid]) return frames[gid];
    const g = (U.groups || []).find(x => x.id === gid), bm = g && bmOf(g.bm), B = bm ? mc(bm.code) : new Map(), Ms = g ? g.members.map(m => mc(m.id)) : [];
    // m월 말 → m+k월 말 동일가중 상대수익률(%) = 평균[(P_i(m+k)/P_i(m)) / (B(m+k)/B(m))] − 1
    const rel = (m, k) => { if (m + k > lastMi) return null; const b0 = B.get(m), b1 = B.get(m + k); if (!b0 || !b1) return null; const v = []; for (const M2 of Ms) { const p0 = M2.get(m), p1 = M2.get(m + k); if (p0 && p1) v.push((p1 / p0) / (b1 / b0) - 1); } return v.length ? mean(v) * 100 : null; };
    return (frames[gid] = {rel});
  };
  const pairStats = (r, gid) => {
    const F = frame(gid), o = {ind: r.id, grp: gid};
    for (const [key, k] of [['f1', 1], ['f3', 3], ['f6', 6]]) { const x = [], y = []; for (const [mi, v] of r.ys) { const q = F.rel(mi, k); if (q != null) { x.push(v); y.push(q); } } o[key] = {r: pearson(x, y), n: x.length}; }
    const x = [], y = []; for (const [mi, v] of r.ys) { const q = F.rel(mi - 12, 12); if (q != null) { x.push(v); y.push(q); } } o.c0 = {r: pearson(x, y), n: x.length};
    return o;
  };
  // 탭별 요약
  const tabs = {};
  for (const tab of ['trade', 'aidc']) {
    const inds = ok.filter(r => r.tab.includes(tab));
    const gids = (U.groups || []).map(g => g.id).filter(id => inds.some(r => r.groups.includes(id)));
    const matrix = gids.map(gid => {
      const g = groups[gid], L = inds.filter(r => r.groups.includes(gid)), dir = L.filter(r => r.fav != null), mo = L.filter(r => r.favMom != null);
      const nExp = dir.filter(r => r.fav).length, nAcc = mo.filter(r => r.favMom).length;
      const share = mo.length ? nAcc / mo.length : dir.length ? nExp / dir.length : null, basis = mo.length ? '추세' : dir.length ? '방향' : null;
      const rel3 = g && g.rel['3M'];
      const cls = share == null || !fin(rel3) ? '판단 불가' : `지표 ${share >= 0.5 ? '개선' : '둔화'} · 주가 ${rel3 > 0 ? '강세' : '부진'}`;
      return {gid, linked: L.map(r => r.id), nDir: dir.length, nExp, nMom: mo.length, nAcc, share, basis, cls, improving: mo.filter(r => r.favMom).map(r => r.id), deteriorating: mo.filter(r => !r.favMom).map(r => r.id), noMom: L.filter(r => r.favMom == null).map(r => r.id)};
    });
    const dirI = inds.filter(r => r.goodUp === true), yv = inds.filter(r => r.yoy && fin(r.yoy.v) && !r.diff).sort((a, b) => b.yoy.v - a.yoy.v), neu = inds.filter(r => r.goodUp !== true);
    const kpi = {n: inds.length, nDir: dirI.length, ea: dirI.filter(r => r.sk === 'ea').length, ed: dirI.filter(r => r.sk === 'ed').length, ci: dirI.filter(r => r.sk === 'ci').length, cw: dirI.filter(r => r.sk === 'cw').length,
      other: dirI.filter(r => !['ea', 'ed', 'ci', 'cw'].includes(r.sk)).length, top: yv[0] ? yv[0].id : null, bottom: yv.length > 1 ? yv[yv.length - 1].id : null, stale: inds.filter(r => r.stale).map(r => r.id),
      neuN: neu.length, neuUp: neu.filter(r => r.yoy && r.yoy.v > 0.05).length, neuDown: neu.filter(r => r.yoy && r.yoy.v < -0.05).length};
    const prs = [];
    for (const r of inds) for (const gid of r.groups) if (gids.includes(gid) && r.ys.length >= 3) { try { prs.push(pairStats(r, gid)); } catch (e) { /* 한 쌍 실패는 건너뜀 */ } }
    const elig = prs.filter(p => p.f3.n >= 24 && fin(p.f3.r)).sort((a, b) => Math.abs(b.f3.r) - Math.abs(a.f3.r));
    const best = elig[0] || prs[0] || (inds[0] && gids[0] ? {ind: inds[0].id, grp: gids[0]} : null);
    tabs[tab] = {inds: inds.map(r => r.id), groups: gids, matrix, kpi, pairs: prs, top: elig.slice(0, 5), best: best ? {ind: best.ind, grp: best.grp} : null};
  }
  // 국내 종목 표 (통신장비 탭)
  const members = [], fi = (D.financials && D.financials.items) || {}, sn = (D.snapshot && D.snapshot.items) || {};
  for (const gid of ['kr_rf', 'kr_opt']) {
    const g = (U.groups || []).find(x => x.id === gid); if (!g) continue;
    for (const m of g.members || []) {
      try {
        const s = sn[m.id] || {}, q = Array.isArray(fi[m.id]) ? fi[m.id].filter(x => x && x.q).slice().sort((a, b) => String(a.q).localeCompare(String(b.q))) : [];
        const lq = q[q.length - 1] || null, pq = lq ? q.find(x => x.q === (+String(lq.q).slice(0, 4) - 1) + String(lq.q).slice(4)) : null;
        members.push({gid, group: g.name, id: m.id, name: m.name, mcap: fin(s.mcap) ? s.mcap / 1e9 : null, cur: s.currency || 'KRW', per: fin(s.per) ? s.per : null, r: Object.fromEntries(KEYS.map(k => [k, ret_(D, m.id, k)])), q: lq ? lq.q : null, rev: lq ? num(lq.rev) : null, op: lq ? num(lq.op) : null, rev0: pq ? num(pq.rev) : null, op0: pq ? num(pq.op) : null});
      } catch (e) { members.push({gid, group: g.name, id: m.id, name: m.name, r: {}, err: e.message}); }
    }
  }
  return {asof: today, lastMi, ind: ok, byId, dropped: res.filter(r => r.dropped), groups, tabs, members, _frame: frame, _pair: pairStats};
}

// 겹쳐보기: 지표 YoY(월) vs 종목군 BM 대비 동일가중 상대주가 지수(구간 시작=100)
function overlay(R, indId, gid, maxMonths) {
  const r = R.byId[indId]; if (!r || !R.groups[gid]) return null;
  const F = R._frame(gid), Y = new Map(r.ys), last = R.lastMi, hold = r.freq in PM && !r.irr ? PM[r.freq] - 1 : 0;
  if (!Y.size) return {ind: r, grp: R.groups[gid], months: [], yoy: [], idx: [], stats: R._pair(r, gid), hold};
  let s = Math.min(...Y.keys()); s = Math.max(s, last - (maxMonths || 72) + 1);
  while (s < last && F.rel(s, 1) == null) s++;
  const months = [], yoy = [], idx = []; let I = 100, carry = null, left = 0;
  for (let mi = s; mi <= last; mi++) {
    months.push(mi);
    if (Y.has(mi)) { carry = Y.get(mi); left = hold; yoy.push(carry); } else if (carry != null && left > 0) { left--; yoy.push(carry); } else { carry = null; yoy.push(null); }
    idx.push(I);
    if (mi < last && I != null) { const q = F.rel(mi, 1); I = q == null ? null : I * (1 + q / 100); }
  }
  return {ind: r, grp: R.groups[gid], months, yoy, idx, stats: R._pair(r, gid), hold};
}

// ───────── 화면 ─────────
const CSS = `
.sg-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin:10px 0 12px}
@media (max-width:1500px){.sg-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:800px){.sg-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.sg .kpi{min-height:96px}.sg .kpi .val{font-size:20px}.sg .kpi .val small{font-size:11px;font-weight:500;color:var(--ink2);letter-spacing:0}
.sg table td{vertical-align:middle}.sg table.wrap td{vertical-align:middle}
.sg td .sub{display:block;line-height:1.35}
.sg-st{display:inline-block;padding:2px 7px;border-radius:3px;font-size:10px;font-weight:600;white-space:nowrap;border:1px solid transparent}
.sg-st.ea{background:#f6e3df;color:#8a3a2e}.sg-st.ed,.sg-st.e{background:#fbf1ee;color:#a5675b}
.sg-st.ci,.sg-st.c{background:#edf2f8;color:#5d7fa6}.sg-st.cw{background:#dbe6f2;color:#2f5a88}
.sg-st.na,.sg-st.flat{background:var(--mid);color:var(--muted)}
.sg-st.neu{background:#fff;border-color:var(--line);color:var(--ink2)}
.sg-st.late{background:#fbf6e9;color:#6b5320;margin-left:4px}
.sg-chip{display:inline-block;margin:1px 4px 1px 0;padding:2px 7px;border:1px solid var(--line);border-radius:3px;background:#fff;font-size:10px;white-space:nowrap;cursor:pointer;color:var(--ink2)}
.sg-chip:hover{background:#edf4f0}.sg-chip b{font-weight:600}
.sg-cls{display:inline-block;padding:2px 8px;border-radius:3px;font-size:10.5px;font-weight:600;background:var(--chip);color:var(--ink)}
.sg-cls.q1{background:#e6efea}.sg-cls.q2{background:#f6e3df;color:#8a3a2e}.sg-cls.q3{background:#fbf6e9;color:#6b5320}.sg-cls.q4{background:#dbe6f2;color:#2f5a88}.sg-cls.q0{background:var(--mid);color:var(--muted)}
.sg-row{cursor:pointer}.sg-home{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
@media (max-width:1100px){.sg-home{grid-template-columns:1fr}}
.sg-sel{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0 8px}.sg-sel select{max-width:360px}
.sg-spark{width:120px;min-width:100px}
.sg-t td:nth-child(1){min-width:230px}.sg-t td:nth-child(2),.sg-t td:nth-child(3),.sg-t td:nth-child(6){white-space:nowrap}
.sg-t td:nth-child(4){min-width:200px}.sg-t td:nth-child(8){max-width:240px}
.sg-m td:nth-child(1){min-width:150px}.sg-m td:nth-child(2),.sg-m td:nth-child(3),.sg-m td:nth-child(4),.sg-m td:nth-child(5),.sg-m td:nth-child(6){white-space:nowrap}
.sg-m td:nth-child(7){min-width:150px}.sg-m td:nth-child(8),.sg-m td:nth-child(9){min-width:200px}
`;
function injectCss() { if (typeof document === 'undefined' || !document.head || (document.getElementById && document.getElementById('sg-style'))) return; const s = document.createElement('style'); s.id = 'sg-style'; s.textContent = CSS; document.head.appendChild(s); }
const cssVar = (n, fb) => { try { if (typeof css === 'function') { const v = css(n); if (v) return v; } } catch (e) { /* 폴백 사용 */ } return fb; };
const sparkOf = r => { try { if (typeof spark !== 'function' || !r.sp || r.sp.length < 2) return ''; const y = r.yoy && r.yoy.v; return spark(r.sp, !fin(y) ? cssVar('--muted', '#74858d') : y >= 0 ? cssVar('--up', '#b55b4e') : cssVar('--down', '#547ca7')); } catch (e) { return ''; } };
const chgTxt = (r, v) => r.diff ? pp_(v) : pct_(v);
const stTag = r => `<span class="sg-st ${r.goodUp === true || r.sk === 'na' || r.sk === 'flat' ? r.sk : 'neu'}">${esc_(r.status)}</span>`;
const srcCell = r => `${esc_(r.src || '')}${r.href ? ` <a href="${esc_(r.href)}" target="_blank" rel="noopener" title="출처">↗</a>` : ''}`;
const tabName = t => t === 'aidc' ? 'AIDC' : '통신장비';

function rowHtml(r, R) {
  const v = r.last, y = r.yoy, m = r.mom;
  const yoySub = !y ? '비교 시점 관측 없음' : [y.asof ? `${y.label} 기준` : '', y.mode !== '전년 동기' ? y.mode : '', m ? `추세 ${pp_(m.v)} (${m.refLabel} 대비)` : '추세 비교 불가'].filter(Boolean).join(' · ');
  const chips = r.groups.map(gid => { const g = R.groups[gid]; if (!g) return ''; return `<span class="sg-chip" data-sg-ind="${esc_(r.id)}" data-sg-grp="${esc_(gid)}" title="겹쳐보기에서 이 지표·종목군 선택 · 동일가중 절대수익률">${esc_(g.name)} <b class="${sgn_(g.abs['1M'])}">1M ${pct_(g.abs['1M'])}</b> · <b class="${sgn_(g.abs['3M'])}">3M ${pct_(g.abs['3M'])}</b></span>`; }).join('') || '<span class="sub">—</span>';
  return `<tr><td class="l"><b>${esc_(r.label)}</b><span class="sub">${esc_(r.unit)} · ${r.irr ? '부정기' : FREQ_KO[r.freq]}${r.note ? ' · ' + esc_(r.note) : ''}</span></td>
<td><b>${fval(v.v, r.dec)}</b><span class="sub">${esc_(v.label)}${fin(v.avg4) ? ` · 4주 평균 ${fval(v.avg4, r.dec)}` : ''}</span></td>
<td class="${sgn_(r.prev && r.prev.chg)}">${r.prev ? chgTxt(r, r.prev.chg) : '—'}<span class="sub">${r.prev ? esc_(r.prev.label) + ' 대비' : '직전 주기 관측 없음'}</span></td>
<td class="${sgn_(y && y.v)}"><b>${y ? chgTxt(r, y.v) : '—'}</b><span class="sub">${esc_(yoySub)}</span></td>
<td class="sg-spark">${sparkOf(r)}</td>
<td class="l">${stTag(r)}${r.stale ? `<span class="sg-st late" title="최신 관측이 자연 주기의 2.5배보다 오래됨">지연 ${r.age}일</span>` : `<span class="sub">${r.age}일 전</span>`}</td>
<td class="l">${chips}</td><td class="l sub">${srcCell(r)}</td></tr>`;
}
function tableHtml(R, tab) {
  const T = R.tabs[tab]; if (!T || !T.inds.length) return '<div class="empty">표시할 지표 없음</div>';
  const inds = T.inds.map(id => R.byId[id]), secs = SEC_ORDER[tab].concat([...new Set(inds.map(r => secOf(r, tab)))].filter(s => !SEC_ORDER[tab].includes(s)));
  let body = '';
  for (const s of secs) {
    const L = inds.filter(r => secOf(r, tab) === s); if (!L.length) continue;
    body += `<tr class="grp"><td colspan="8">${esc_(s)}${L.some(r => r.goodUp !== true) ? ' <span class="sub" style="font-weight:400">— 오르는 것이 업황에 유리하다고 볼 수 없는 지표는 상승·하락으로 표기</span>' : ''}</td></tr>`;
    for (const r of L) { try { body += rowHtml(r, R); } catch (e) { body += `<tr><td class="l">${esc_(r.label)}</td><td colspan="7" class="l sub">행 오류: ${esc_(e.message)}</td></tr>`; } }
  }
  return `<div style="overflow:auto"><table class="wrap sg-t"><thead><tr><th class="l">지표</th><th>최신값 (기준 시점)</th><th>전기 대비</th><th>전년 대비</th><th class="l">추세</th><th class="l">상태</th><th class="l">연결 종목군 (동일가중 1M · 3M)</th><th class="l">출처</th></tr></thead><tbody>${body}</tbody></table></div>
<div class="note">상태(F, 기계적 규칙): 전년 대비(YoY) 부호로 확장/수축, YoY가 3기 전 YoY보다 높으면 가속(수축이면 개선), 낮으면 둔화(악화). 3기 전 YoY가 없으면 2·4·1기 전 순으로 대체하고 비교 시점을 표기, 그래도 없으면 '추세 미확보'. 일·주 지표는 후행 4주 평균을 전년 동기 4주 평균과 비교(이력 1년 미만이면 13주 전과 비교, 칸에 표기)하고 추세는 12주 전 값과 비교. 부정기 지표는 12개월 전 시점의 직전 관측과 비교. 최신 시점의 전년 동기 관측이 없으면 YoY가 계산되는 가장 최근 시점 값을 쓰고 시점을 병기. 지연 = 최신 관측이 자연 주기의 2.5배(일별은 최소 5일)보다 오래됨. 종목군 칩 수익률은 구성 종목 단순평균(현지 통화). 기준일 ${esc_(R.asof)}.</div>`;
}
function kpiHtml(R, tab) {
  const T = R.tabs[tab]; if (!T) return ''; const k = T.kpi, lab = id => R.byId[id] ? R.byId[id].label : '—';
  const yo = id => { const r = R.byId[id]; return r && r.yoy ? `${pct_(r.yoy.v)} <small>${esc_(r.yoy.label)}</small>` : '—'; };
  const tiles = [
    ['확장·가속 지표', `${k.ea}<small> / ${k.nDir}개</small>`, `확장·둔화 ${k.ed}개`, '방향성 지표(오를수록 업황에 유리) 기준'],
    ['수축·악화 지표', `${k.cw}<small> / ${k.nDir}개</small>`, `수축·개선 ${k.ci}개 · 그 외 ${k.other}개`, '그 외 = 보합·추세 미확보·판단 불가'],
    ['전년 대비 최고', k.top ? yo(k.top) : '—', esc_(k.top ? lab(k.top) : ''), '%p 지표 제외'],
    ['전년 대비 최저', k.bottom ? yo(k.bottom) : '—', esc_(k.bottom ? lab(k.bottom) : ''), '%p 지표 제외'],
    ['지연 지표', `${k.stale.length}<small> / ${k.n}개</small>`, esc_(k.stale.map(lab).join(' · ') || '없음'), '최신 관측이 자연 주기의 2.5배 초과'],
    k.neuN ? ['가격·중립 지표', `${k.neuUp}<small> 상승 · </small>${k.neuDown}<small> 하락</small>`, `대상 ${k.neuN}개`, '오르는 것이 유리하다고 볼 수 없는 지표'] : ['추세 개선 지표', `${k.ea + k.ci}<small> / ${k.nDir}개</small>`, `확장·가속 ${k.ea} + 수축·개선 ${k.ci}`, 'YoY가 비교 시점 YoY보다 높은 지표'],
  ];
  return `<div class="sg-kpis">${tiles.map(t => `<div class="kpi"><div class="lab">${t[0]}</div><div class="val">${t[1]}</div><div class="chg">${t[2]}</div><div class="foot">${t[3]}</div></div>`).join('')}</div>`;
}
const CLS_Q = {'지표 개선 · 주가 부진': 'q1', '지표 개선 · 주가 강세': 'q2', '지표 둔화 · 주가 강세': 'q3', '지표 둔화 · 주가 부진': 'q4'};
function matrixHtml(R, tab) {
  const T = R.tabs[tab]; if (!T || !T.matrix.length) return '<div class="empty">연결된 종목군 없음</div>';
  const cell = (g, k) => `<td><b class="${sgn_(g.abs[k])}">${pct_(g.abs[k])}</b><span class="sub">BM ${pct_(g.bmr[k])}</span><span class="sub">상대 <span class="${sgn_(g.rel[k])}">${pct_(g.rel[k])}</span></span></td>`;
  const names = ids => ids.map(id => { const r = R.byId[id]; return r ? `${esc_(r.label)} <span class="sub" style="display:inline">${r.yoy ? chgTxt(r, r.yoy.v) : '—'}</span>` : ''; }).join('<br>') || '<span class="sub">—</span>';
  const rows = T.matrix.map(m => { const g = R.groups[m.gid]; return `<tr><td class="l"><b>${esc_(g.name)}</b><span class="sub">${g.n}종목 · BM ${esc_(g.bmName)}</span></td>${KEYS.map(k => cell(g, k)).join('')}
<td>${m.nDir ? `${m.nExp}/${m.nDir}` : '—'}<span class="sub">${m.nDir ? nf_(m.nExp / m.nDir * 100) + '%' : ''}</span></td><td>${m.nMom ? `${m.nAcc}/${m.nMom}` : '—'}<span class="sub">${m.nMom ? nf_(m.nAcc / m.nMom * 100) + '%' : ''}</span></td>
<td class="l"><span class="sg-cls ${CLS_Q[m.cls] || 'q0'}">${esc_(m.cls)}</span>${m.basis === '방향' ? '<span class="sub">추세 판단 가능한 지표 없음 → 확장 비중 기준</span>' : ''}</td>
<td class="l">${names(m.improving)}</td><td class="l">${names(m.deteriorating)}</td></tr>`; }).join('');
  return `<div style="overflow:auto"><table class="wrap sg-m"><thead><tr><th class="l">종목군</th><th>1M</th><th>3M</th><th>YTD</th><th>확장</th><th>추세 개선</th><th class="l">기계적 분류(O) — 매수·매도 의견 아님</th><th class="l">추세 개선 지표 (YoY)</th><th class="l">추세 둔화·악화 지표 (YoY)</th></tr></thead><tbody>${rows}</tbody></table></div>
<div class="note">수익률(F): 굵은 값은 구성 종목 동일가중 절대수익률, 상대 = (1+종목)/(1+BM)−1의 종목 평균, 각 종목 마지막 거래일 기준(현지 통화). 분류 규칙(O): 연결된 방향성 지표 중 추세가 좋아진 지표 비중이 50% 이상이면 '지표 개선', 미만이면 '지표 둔화'; BM 대비 3개월 상대수익률이 0보다 크면 '주가 강세', 아니면 '주가 부진'. 지표 수가 적은 종목군은 한두 지표에 따라 분류가 바뀐다. 가격·중립 지표는 점수에서 제외. 지표와 주가의 인과·시차는 보장되지 않는다.</div>`;
}
const opTxt = (a, b) => !fin(a) || !fin(b) ? '—' : b > 0 && a > 0 ? pct_((a / b - 1) * 100) : b <= 0 && a > 0 ? '흑전' : b > 0 && a <= 0 ? '적전' : '적지';
function membersHtml(R) {
  if (!R.members.length) return '';
  const anyFin = R.members.some(m => m.q);
  const rows = R.members.map(m => { const ry = fin(m.rev) && fin(m.rev0) && m.rev0 > 0 ? (m.rev / m.rev0 - 1) * 100 : null; return `<tr><td class="l"><b>${esc_(m.name)}</b> <span class="sub" style="display:inline">${esc_(m.id)}</span></td><td class="l sub">${esc_(m.group)}</td><td>${fin(m.mcap) ? nf_(m.mcap, m.mcap < 100 ? 1 : 0) : '—'}</td>${KEYS.map(k => `<td class="${sgn_(m.r && m.r[k])}">${pct_(m.r && m.r[k])}</td>`).join('')}<td>${!fin(m.per) ? '—' : m.per < 0 ? '적자' : nf_(m.per, 1)}</td><td>${m.q ? esc_(String(m.q).replace(/^(\d{2})(\d{2})Q(\d)$/, '$3Q$2')) : '—'}</td><td class="${sgn_(ry)}">${m.q ? pct_(ry) : '—'}<span class="sub">${fin(m.rev) ? nf_(m.rev, 1) : ''}</span></td><td>${m.q ? opTxt(m.op, m.op0) : '—'}<span class="sub">${fin(m.op) ? nf_(m.op, 1) : ''}</span></td></tr>`; }).join('');
  return `<h3 style="margin-top:14px">국내 종목 — RF·기지국 / 광통신·네트워크</h3><div class="sub">시총·매출·영업이익 십억원 · 수익률은 각 종목 마지막 거래일 기준 · PER은 KIS 현재가 스냅샷(음수는 적자로 표기)${anyFin ? '' : ' · 분기 재무 [미확보] — 수집기 복구 후 자동 표시'}</div>
<div style="overflow:auto;margin-top:6px"><table><thead><tr><th class="l">종목</th><th class="l">종목군</th><th>시총</th><th>1M</th><th>3M</th><th>YTD</th><th>PER</th><th>최근 분기</th><th>매출 YoY</th><th>영업이익 YoY</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
const corrCell = c => !c || !fin(c.r) ? `<td>—<span class="sub">n=${c ? c.n : 0}${!c || c.n < 24 ? ' · 표본 부족' : ''}</span></td>` : `<td class="${sgn_(c.r)}"><b>${(c.r > 0 ? '+' : '') + c.r.toFixed(2)}</b><span class="sub">n=${c.n}${c.n < 24 ? ' · 표본 부족' : ''}</span></td>`;
function overlayHtml(R, tab, sel) {
  const T = R.tabs[tab]; if (!T || !T.inds.length || !T.groups.length) return '<div class="empty">겹쳐볼 지표·종목군 없음</div>';
  const io = T.inds.map(id => R.byId[id]).map(r => `<option value="${esc_(r.id)}" ${r.id === sel.ind ? 'selected' : ''}>${esc_(r.label)}${r.ys.length < 3 ? ' (월별 YoY 없음)' : ''}</option>`).join('');
  const go = T.groups.map(g => `<option value="${esc_(g)}" ${g === sel.grp ? 'selected' : ''}>${esc_(R.groups[g].name)}</option>`).join('');
  const O = overlay(R, sel.ind, sel.grp), s = O && O.stats;
  const li = O && O.yoy.map((v, i) => [v, i]).filter(e => e[0] != null).pop(), lx = O && O.idx.map((v, i) => [v, i]).filter(e => e[0] != null).pop();
  const info = O && O.months.length ? `구간 ${mLabel(miStart(O.months[0]))}~${mLabel(miStart(O.months[O.months.length - 1]))} · 지표 YoY 최신 ${li ? chgTxt(O.ind, li[0]) + ' (' + mLabel(miStart(O.months[li[1]])) + ')' : '—'} · 상대주가 지수 최신 ${lx ? nf_(lx[0], 1) + ' (' + mLabel(miStart(O.months[lx[1]])) + ', 구간 시작=100)' : '—'}` : '월별 YoY 계열이 없어 차트를 그릴 수 없음(이력 부족 또는 부정기 지표)';
  const top = T.top.length ? `<div class="sub" style="margin-top:10px">연결된 지표–종목군 쌍 중 n≥24, |3개월 선행 상관| 상위 (행을 누르면 선택)</div><table style="margin-top:4px"><thead><tr><th class="l">지표</th><th class="l">종목군</th><th>동행(12M)</th><th>+1M</th><th>+3M</th><th>+6M</th></tr></thead><tbody>${T.top.map(p => `<tr class="sg-row" data-sg-ind="${esc_(p.ind)}" data-sg-grp="${esc_(p.grp)}"><td class="l">${esc_(R.byId[p.ind].label)}</td><td class="l">${esc_(R.groups[p.grp].name)}</td>${corrCell(p.c0)}${corrCell(p.f1)}${corrCell(p.f3)}${corrCell(p.f6)}</tr>`).join('')}</tbody></table>` : '<div class="sub" style="margin-top:10px">n≥24인 연결 쌍 없음</div>';
  return `<div class="sg-sel"><span class="sub">지표</span><select data-sg-sel="ind">${io}</select><span class="sub">종목군</span><select data-sg-sel="grp">${go}</select></div>
<div data-sg-chart></div><div class="note">${esc_(info)} · 두 계열은 단위가 달라 구간 평균 0·표준편차 1로 표준화(z-점수)해 한 축에 표시${O && O.hold ? ' · 분기·반기·연 지표는 주기 말월 값을 다음 관측 전까지 유지(계단형)' : ''} · 상대주가 지수 = BM 대비 월별 동일가중 상대수익률 누적</div>
<table style="margin-top:8px"><thead><tr><th class="l">지표 YoY(t월) vs 종목군 상대수익률</th><th>동행: t월까지 12개월</th><th>선행: 이후 1개월</th><th>이후 3개월</th><th>이후 6개월</th></tr></thead><tbody><tr><td class="l">Pearson 상관계수 (n = 관측 월 수)</td>${s ? corrCell(s.c0) + corrCell(s.f1) + corrCell(s.f3) + corrCell(s.f6) : '<td colspan="4">—</td>'}</tr></tbody></table>
${top}
<div class="note">상관은 인과가 아니며 표본이 짧다 · 과거 통계(F), 해석은 의견(O). 지표 시점은 관측월 기준이며 발표 시차(월 지표 2~6주, 분기 지표 4~8주)를 반영하지 않았다. 수익률 구간이 겹쳐 유효 표본은 n보다 적다. n&lt;24는 '표본 부족'.</div>`;
}
function drawOverlay(root, R, tab, sel) {
  const el = root.querySelector('[data-sg-chart]'); if (!el) return;
  try {
    const O = overlay(R, sel.ind, sel.grp);
    if (!O || !O.months.length || typeof lineChart !== 'function') { el.innerHTML = '<div class="empty">차트 데이터 없음</div>'; return; }
    const z = a => { const v = a.filter(fin); if (v.length < 2) return a.map(() => null); const mu = mean(v), sd = Math.sqrt(mean(v.map(x => (x - mu) * (x - mu)))); return a.map(x => fin(x) && sd > 0 ? (x - mu) / sd : null); };
    const c0 = typeof col === 'function' ? col(0) : '#2a78d6', c1 = typeof col === 'function' ? col(1) : '#eb6834';
    lineChart(el, {x: O.months.map(miStart), height: 250, zero: true, yfmt: v => nf_(v, 1) + 'σ', series: [{name: `지표 YoY · ${O.ind.label}`, color: c0, values: z(O.yoy)}, {name: `상대주가 지수 · ${O.grp.name} / ${O.grp.bmName}`, color: c1, values: z(O.idx)}]});
  } catch (e) { el.innerHTML = `<div class="empty">차트 오류: ${esc_(e.message)}</div>`; }
}
function homeHtml(R) {
  const colHtml = tab => {
    const T = R.tabs[tab]; if (!T) return '';
    const k = T.kpi, L = T.inds.map(id => R.byId[id]).filter(r => r.favMom != null && r.mom && fin(r.mom.v));
    const score = r => r.goodUp ? r.mom.v : -r.mom.v;   // 좋아지는 쪽이 +
    const imp = L.filter(r => r.favMom).sort((a, b) => score(b) - score(a)).slice(0, 3), det = L.filter(r => !r.favMom).sort((a, b) => score(a) - score(b)).slice(0, 3);
    const row = r => `<tr class="sg-row" data-sg-tab="${tab}" title="${tabName(tab)} 탭으로 이동"><td class="l">${esc_(r.label)}</td><td class="${sgn_(r.yoy.v)}">${chgTxt(r, r.yoy.v)}<span class="sub" style="display:inline"> ${esc_(r.yoy.label)}</span></td><td>${pp_(r.mom.v)}</td><td class="l">${stTag(r)}</td></tr>`;
    const blk = (t, a) => `<tr class="grp"><td colspan="4">${t}</td></tr>${a.map(row).join('') || '<tr><td colspan="4" class="l sub">해당 없음</td></tr>'}`;
    return `<div><div class="sg-row" data-sg-tab="${tab}"><b>${tabName(tab)}</b> <span class="sub">방향성 지표 ${k.nDir}개 — 확장·가속 ${k.ea} · 확장·둔화 ${k.ed} · 수축·개선 ${k.ci} · 수축·악화 ${k.cw} · 그 외 ${k.other} · 지연 ${k.stale.length}</span></div>
<table style="margin-top:6px"><thead><tr><th class="l">지표</th><th>전년 대비</th><th>YoY 변화</th><th class="l">상태</th></tr></thead><tbody>${blk('추세 개선 상위 3', imp)}${blk('추세 둔화·악화 상위 3', det)}</tbody></table></div>`;
  };
  return `<section class="card sg"><h3>투자 신호판 요약</h3><div class="sub">지표의 전년 대비 방향과 추세(F, 기계적 규칙) · YoY 변화 = 현재 YoY − 비교 시점 YoY(원칙 3기 전, %p) · 행을 누르면 해당 탭으로 이동 · 매수·매도 의견 아님 · 기준일 ${esc_(R.asof)}</div><div class="sg-home" style="margin-top:8px">${colHtml('trade')}${colHtml('aidc')}</div></section>`;
}

// ───────── 진입점 ─────────
let cache = {D: null, day: null, R: null};
const selState = {};
function getR(D) { const day = todayKst(); if (cache.D !== D || cache.day !== day || !cache.R) cache = {D, day, R: compute(D, {today: day})}; return cache.R; }
function getSel(R, tab) {
  const store = typeof S !== 'undefined' && S ? (S.sig = S.sig || {}) : selState, T = R.tabs[tab];
  let s = store[tab];
  if (!s || !T.inds.includes(s.ind) || !T.groups.includes(s.grp)) s = store[tab] = T.best ? {ind: T.best.ind, grp: T.best.grp} : {ind: T.inds[0], grp: T.groups[0]};
  return s;
}
function renderSignals(container, tab, opts) {
  const el = typeof container === 'string' ? document.querySelector(container) : container; if (!el) return;
  try {
    injectCss();
    const D = (opts && opts.data) || (typeof S !== 'undefined' && S ? S.data : null);
    if (!D) { el.innerHTML = '<div class="empty">데이터 없음</div>'; return; }
    const R = getR(D);
    if (tab === 'home') {
      el.innerHTML = homeHtml(R);
      el.querySelectorAll('[data-sg-tab]').forEach(n => n.addEventListener('click', () => { location.hash = '#' + n.dataset.sgTab; }));
      return;
    }
    if (tab !== 'aidc') tab = 'trade';
    const sel = getSel(R, tab), part = fn => { try { return fn(); } catch (e) { if (typeof console !== 'undefined') console.error('signals', e); return `<div class="empty">섹션 오류: ${esc_(e.message)}</div>`; } };
    el.innerHTML = `<div class="sg">${opts && opts.heading === false ? '' : '<h2>투자 신호판 — 지표 방향과 주가</h2>'}
<div class="sub">${tabName(tab)} 탭의 기존 수집 데이터로 계산 · 지표 ${R.tabs[tab].inds.length}개 · 종목군 ${R.tabs[tab].groups.length}개 · 통계는 사실(F), 분류·해석은 의견(O) · 매수·매도 의견 아님</div>
${part(() => kpiHtml(R, tab))}
<section class="card"><h3>지표 신호 표</h3>${part(() => tableHtml(R, tab))}</section>
<section class="card" style="margin-top:12px"><h3>종목군 × 지표 — 지표 방향 vs 주가</h3>${part(() => matrixHtml(R, tab))}${tab === 'trade' ? part(() => membersHtml(R)) : ''}</section>
<section class="card" style="margin-top:12px"><h3>겹쳐보기 · 선행성 점검</h3><div data-sg-ov>${part(() => overlayHtml(R, tab, sel))}</div></section></div>`;
    const ov = el.querySelector('[data-sg-ov]');
    const bindOv = () => {
      ov.querySelectorAll('[data-sg-sel]').forEach(s => s.addEventListener('change', () => { sel[s.dataset.sgSel] = s.value; redraw(); }));
      ov.querySelectorAll('tr[data-sg-ind]').forEach(n => n.addEventListener('click', () => { sel.ind = n.dataset.sgInd; sel.grp = n.dataset.sgGrp; redraw(); }));
      drawOverlay(ov, R, tab, sel);
    };
    const redraw = () => { ov.innerHTML = part(() => overlayHtml(R, tab, sel)); bindOv(); };
    el.querySelectorAll('.sg-chip[data-sg-ind]').forEach(n => n.addEventListener('click', () => { sel.ind = n.dataset.sgInd; sel.grp = n.dataset.sgGrp; redraw(); if (ov.scrollIntoView) ov.scrollIntoView({behavior: 'smooth', block: 'center'}); }));
    bindOv();
  } catch (e) {
    if (typeof console !== 'undefined') console.error('signals', e);
    el.innerHTML = `<div class="empty">투자 신호판 오류: ${esc_(e && e.message)}</div>`;
  }
}

const api = {indicators: INDICATORS, compute, overlay, html: {table: tableHtml, kpi: kpiHtml, matrix: matrixHtml, members: membersHtml, overlay: overlayHtml, home: homeHtml}, _util: {pairs, sumCommon, pidx, pLabel, statusOf, pearson}};
const root = typeof window !== 'undefined' ? window : globalThis;
root.SIGNALS = api; root.renderSignals = renderSignals;
})();
