'use strict';
// 갱신 일정 — data/freshness.json(collect/freshness.py)을 홈 한 줄 요약과 Appendix 표로 보여준다.
// app.js 전역(S, $, esc)만 쓴다. 데이터가 없으면 아무것도 그리지 않는다.
(function () {
  const BAD = ['수집 실패', '일부 실패', '파일 없음', '미실행', '지연'];
  const tagOf = s => `<span class="tag ${BAD.includes(s) ? 'high' : ''}" ${s === '임박' ? 'style="background:#f3ecd6;color:#6b5514"' : ''}>${esc(s)}</span>`;
  const md = d => d ? d.slice(2, 10).replace(/-/g, '.') : '—';
  let owner = '전체', onlyBad = false;

  function taskLine(F) {
    return Object.entries(F.tasks || {}).map(([k, t]) => {
      const nm = k === 'weekly' ? '주간 점검' : '실적 감지';
      const txt = t.last_done ? `${md(t.last_done)} 완료(${t.age_days}일 전)` : '완료 기록 없음';
      return `${nm}(${esc(t.schedule)}) ${txt} ${t.status === '정상' ? '' : tagOf(t.status === '기록 없음' ? '미실행' : t.status)}`;
    }).join(' · ');
  }

  function home(el, F) {
    const R = F.rows || [], auto = R.filter(r => r.owner === 'auto'), man = R.filter(r => r.owner !== 'auto');
    const aBad = auto.filter(r => r.status !== '정상'), mBad = man.filter(r => BAD.includes(r.status)), soon = man.filter(r => r.status === '임박');
    const names = a => a.slice(0, 4).map(r => esc(r.label.split('(')[0])).join(', ') + (a.length > 4 ? ` 외 ${a.length - 4}` : '');
    el.innerHTML = `<section class="card" style="margin-top:10px;padding:9px 14px"><div class="row" style="justify-content:space-between;gap:6px 14px">
      <div style="font-size:11.5px;line-height:1.7"><b>데이터 상태</b> <span class="sub">${esc(F.updated || '')}</span><br>
      자동 수집 ${auto.length}개 중 이상 ${aBad.length} ${aBad.length ? `<span class="sub">(${names(aBad)})</span>` : ''} ·
      조사형 ${man.length}개 중 지연 ${mBad.length} ${mBad.length ? `<span class="sub">(${names(mBad)})</span>` : ''} · 7일 내 점검 ${soon.length}<br>
      <span class="sub">${taskLine(F)}</span></div>
      <a href="#appendix" class="sub" style="white-space:nowrap">갱신 일정 전체 →</a></div></section>`;
  }

  function appendix(el, F) {
    const R = F.rows || [], owners = ['전체', ...new Set(R.map(r => r.owner_ko))];
    const cnt = o => R.filter(r => r.owner === o);
    const k = (lab, val, chg, foot) => `<div class="kpi" style="min-height:92px"><div class="lab">${lab}</div><div class="val">${val}</div><div class="chg">${chg}</div><div class="foot">${foot}</div></div>`;
    const a = cnt('auto'), w = cnt('claude-weekly'), e = cnt('claude-earnings'), u = cnt('user');
    const bad = x => x.filter(r => BAD.includes(r.status)).length;
    const T = F.tasks || {};
    const fl = R.filter(r => (owner === '전체' || r.owner_ko === owner) && (!onlyBad || r.status !== '정상'));
    el.innerHTML = `<h2>갱신 일정 — 데이터별 주기 · 다음 점검일</h2>
    <div class="kpis">
      ${k('자동 수집', `${a.length - bad(a)}<span class="sub"> / ${a.length} 정상</span>`, 'Windows 작업 스케줄러 · 평일 09:20 전체 · 15:50 시세', `이상 ${bad(a)}건`)}
      ${k('주간 점검 (Claude)', `${bad(w)}<span class="sub"> / ${w.length} 지연</span>`, `마지막 완료 ${T.weekly?.last_done ? md(T.weekly.last_done) + ` (${T.weekly.age_days}일 전)` : '기록 없음'}`, '매주 월 08:30 · 주기가 돌아온 데이터만 조사')}
      ${k('실적 감지 (Claude)', `${bad(e)}<span class="sub"> / ${e.length} 지연</span>`, `마지막 완료 ${T.earnings?.last_done ? md(T.earnings.last_done) + ` (${T.earnings.age_days}일 전)` : '기록 없음'}`, '평일 19:00 · 실적·정기보고서 공시가 있을 때만 갱신')}
      ${k('사용자 자료 필요', `${bad(u)}<span class="sub"> / ${u.length} 지연</span>`, '증권사 모델 · 블룸버그 터미널', '원자료를 넣고 요청하면 반영')}
    </div>
    <section class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between">
      <div class="seg" id="fr-owner">${owners.map(o => `<button data-o="${esc(o)}" class="${o === owner ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>
      <div class="seg" id="fr-bad"><button class="${onlyBad ? 'on' : ''}">정상 제외</button></div></div>
    <div style="overflow:auto;margin-top:8px"><table class="wrap"><thead><tr><th class="l" style="width:21%">데이터</th><th class="l">탭</th><th class="l">담당</th><th class="l">주기</th><th class="l">마지막 점검</th><th class="l">최신 관측</th><th class="l">다음 점검일</th><th class="l">상태</th><th class="l" style="width:24%">갱신 계기 · 비고</th></tr></thead><tbody>
    ${fl.map(r => `<tr><td class="l">${esc(r.label)}<div class="sub">${esc(r.files?.length ? r.files.join(' · ') : r.dataset)}</div></td><td class="l sub">${esc(r.tab)}</td><td class="l sub">${esc(r.owner_ko)}${r.procedure ? ` · ${esc(r.procedure)}` : ''}</td><td class="l">${esc(r.cadence)}<span class="sub"> ${r.cadence_days}일</span></td>
      <td class="l">${md(r.last_touch)}${r.last_check && r.last_check === r.last_touch ? `<div class="sub">${esc(r.last_check_result || '')}</div>` : ''}</td><td class="l sub">${esc(r.last_obs ? String(r.last_obs).slice(0, 10) : '—')}</td><td class="l">${r.owner === 'auto' ? '<span class="sub">다음 수집</span>' : md(r.next_due)}</td>
      <td class="l">${tagOf(r.status)}<div class="sub">${esc(r.why || '')}</div></td><td class="l sub">${esc([r.trigger, r.note].filter(Boolean).join(' · '))}</td></tr>`).join('') || '<tr><td colspan="9" class="l sub">해당 없음</td></tr>'}
    </tbody></table></div>
    <div class="note">기준 ${esc(F.updated || '')} · 주기와 담당은 manual/update_plan.csv · 조사형 데이터의 '마지막 점검' = 파일 수정일과 점검 완료 기록(manual/update_checks.csv) 중 늦은 날 · 값이 바뀌지 않아도 점검을 마치면 기록이 남는다 · 예약 작업 완료 여부는 이 기록으로 판정한다(작업 목록의 성공 표시는 승인 대기로 멈춘 경우에도 뜬다) · '최신 관측'은 파일 안의 가장 최근 기준 시점(오늘 이전)
    ${F.unregistered?.length ? ` · <b>일정 미등록 파일</b>: ${esc(F.unregistered.join(', '))}` : ''}</div></section>
    <h2>데이터 출처</h2>`;
    el.querySelectorAll('#fr-owner button').forEach(b => b.onclick = () => { owner = b.dataset.o; appendix(el, F); });
    el.querySelector('#fr-bad button').onclick = () => { onlyBad = !onlyBad; appendix(el, F); };
  }

  window.renderFreshness = function (el, tab) {
    const F = S.data && (S.data.freshness || (S.data.status && S.data.status.freshness));
    if (!el || !F || !Array.isArray(F.rows)) return;
    (tab === 'home' ? home : appendix)(el, F);
  };
})();
