// DC 지도 — 국내 데이터센터(운영·건설·계획) · 클러스터 · 해저케이블 육양국. app.js의 헬퍼($, esc, nf, col, card, showTip…)를 사용한다.
'use strict';
const DCG = {   // 사업자 그룹 → 색
  'SKT·SKB': '--s1', 'KT': '--s2', 'LGU+': '--s3', '네이버·카카오': '--s5', 'IT서비스': '--s4',   // 통신3사 색은 다른 탭(OPCOL)과 동일
  '글로벌·클라우드': '--s7', '코로케이션': '--s8', '공공·국가AI': '--s6', '에너지파크·기타': null,
};
const DCST = {operating: '운영', under_construction: '건설 중', planned: '계획', mou: 'MOU', proposed: '제안'};
const isOp = s => s === 'operating', isUc = s => s === 'under_construction';
const gcol = g => DCG[g] ? css(DCG[g]) : '#8a979c';
const cabRows = () => (S.data.manual.subsea_cables || []).filter(c => c.status !== 'retired');
const intl = () => cabRows().filter(c => c.scope !== 'domestic' && c.scope !== 'program');   // KT 자가용량 확보 계획 등 '프로그램'은 케이블 수에서 제외
const BB_ALL = [124.3, 33.0, 131.2, 38.65], BB_CAP = [126.45, 37.15, 127.45, 37.78];

async function dcGeo() {
  if (!S.geo) S.geo = await (await fetch('kr-provinces.json')).json();
  return S.geo;
}
const mwOf = r => +r.mw || 0, mwTgt = r => Math.max(+r.mw_target || 0, +r.mw || 0);

function dcFiltered() {
  const f = S.dcf, R = (S.data.manual.dc_sites || []).filter(r => r.lat && r.lon);
  return R.filter(r => (f.st === 'all' || (f.st === 'op' ? isOp(r.status) : !isOp(r.status))) && !f.off.has(r.group || '에너지파크·기타'));
}

function drawDcMap(el, bb, opt) {
  const geo = S.geo || [], W = Math.max(300, el.clientWidth || 600);
  const kx = Math.cos(36 * Math.PI / 180), w = (bb[2] - bb[0]) * kx, h = bb[3] - bb[1];
  const H = Math.round(W * h / w), sc = W / w;
  const X = lon => (lon - bb[0]) * kx * sc, Y = lat => (bb[3] - lat) * sc;
  const pxKm = sc / 111;
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" style="background:var(--sea,#eef3f6);border-radius:8px;overflow:hidden;display:block">`;
  // 시·도
  for (const p of geo) {
    const d = p.rings.map(r => 'M' + r.map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join('L') + 'Z').join('');
    svg += `<path d="${d}" fill="var(--paper2,#fff)" stroke="#c5d0d4" stroke-width="${opt.zoom ? 1 : .7}"><title>${esc(p.name)}</title></path>`;
  }
  // 해저케이블
  if (S.dcf.cab) {
    const gj = S.data.manual.cables_geo?.features || [];
    for (const f of gj) {
      const dom = /^(Jeju|Ulleung)/.test(f.properties?.name || '');
      const st = f.properties?.status || 'operating', lines = f.geometry?.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry?.coordinates || []];
      const d = lines.map(l => 'M' + l.map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join('L')).join('');
      svg += `<path class="cab" data-n="${esc(f.properties?.name || '')}" d="${d}" fill="none" stroke="${dom ? '#9aa8ad' : st === 'operating' ? '#5b8fb0' : '#d07a2b'}" stroke-width="${dom ? .8 : st === 'operating' ? 1.4 : 1.8}" ${st === 'operating' ? '' : 'stroke-dasharray="5 4"'} opacity=".75"/>`;
    }
    const lp = {};
    for (const c of intl()) if (c.lat && c.lon) (lp[c.short || c.landing_ko] ||= {lat: +c.lat, lon: +c.lon, list: []}).list.push(c);
    for (const [k, v] of Object.entries(lp)) {
      const x = X(v.lon), y = Y(v.lat); if (x < 0 || y < 0 || x > W || y > H) continue;
      const plan = v.list.some(c => c.status !== 'operating');
      svg += `<rect class="lp" data-k="${esc(k)}" x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${plan ? '#d07a2b' : '#1f5f86'}" stroke="#fff" stroke-width="1.2" transform="rotate(45 ${x} ${y})"/>`;
    }
    // 라벨은 도시 단위로 묶어 한 번만 (부산 3~4개 육양국 겹침 방지)
    const city = {};
    for (const [k, v] of Object.entries(lp)) { const c = k.split(/[ (]/)[0]; const o = city[c] ||= {lat: 0, lon: 0, n: 0, cab: new Set(), plan: new Set()}; o.lat += v.lat; o.lon += v.lon; o.n++; v.list.forEach(x => (x.status === 'operating' ? o.cab : o.plan).add(x.cable_name)); }
    if (!opt.zoom) for (const [c, o] of Object.entries(city)) {
      const x = X(o.lon / o.n), y = Y(o.lat / o.n);
      svg += `<text x="${x + 9}" y="${y + 14}" font-size="10.5" fill="#1f5f86" font-weight="700" paint-order="stroke" stroke="#eef3f6" stroke-width="3">${esc(c)} ${o.cab.size ? '운영 ' + o.cab.size : ''}${o.plan.size ? (o.cab.size ? ' · ' : '') + '신규 ' + o.plan.size : ''}</text>`;
    }
  }
  // 클러스터
  const CL = S.data.manual.dc_clusters || [];
  if (S.dcf.cl && !opt.zoom) for (const c of CL) {
    const x = X(+c.lon), y = Y(+c.lat), r = (+c.radius_km || 30) * pxKm, t = S.dcClu?.[c.id] || {};
    svg += `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--accent,#427967)" fill-opacity=".06" stroke="var(--accent,#427967)" stroke-opacity=".45" stroke-dasharray="3 3"/>`;
    const lx = +c.label_dx || 0, ly = +c.label_dy || 0;
    svg += `<text x="${x + lx}" y="${y - r - 6 + ly}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--accent,#427967)" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(c.name)}</text><text x="${x + lx}" y="${y - r + 6 + ly}" text-anchor="middle" font-size="9.5" fill="var(--ink2,#556)" paint-order="stroke" stroke="#fff" stroke-width="3">착공 ${nf(t.uc || 0)} · 계획 ${nf(t.plan || 0)} · MOU ${nf(t.mou || 0)}MW</text>`;
  }
  // DC (큰 것부터 그려 작은 점이 위에 오게)
  const k = opt.zoom ? 1.25 : 0.85;
  const R = dcFiltered().filter(r => { const x = X(+r.lon), y = Y(+r.lat); return x >= 0 && y >= 0 && x <= W && y <= H; })
    .sort((a, b) => mwTgt(b) - mwTgt(a));
  for (const r of R) {
    const x = X(+r.lon), y = Y(+r.lat), m = isOp(r.status) ? mwOf(r) || mwTgt(r) : mwTgt(r) || mwOf(r), rad = m ? Math.max(3, Math.sqrt(m) * k) : 3, c = gcol(r.group || '에너지파크·기타');
    const fill = isOp(r.status) ? `fill="${c}" fill-opacity=".72"` : isUc(r.status) ? `fill="${c}" fill-opacity=".28"` : 'fill="#fff" fill-opacity=".55"';
    svg += `<circle class="dc" data-id="${esc(r.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" ${fill} stroke="${c}" stroke-width="${isOp(r.status) ? 1 : 1.6}" ${isOp(r.status) || isUc(r.status) ? '' : 'stroke-dasharray="3 2"'}/>`;
  }
  if (opt.zoom) svg += `<text x="8" y="${H - 8}" font-size="10" fill="#7a8a90">수도권 확대 (원 크기 배율 ↑)</text>`;
  else svg += `<rect x="${X(BB_CAP[0])}" y="${Y(BB_CAP[3])}" width="${X(BB_CAP[2]) - X(BB_CAP[0])}" height="${Y(BB_CAP[1]) - Y(BB_CAP[3])}" fill="none" stroke="#7a8a90" stroke-dasharray="2 3"/>`;
  svg += '</svg>';
  el.innerHTML = svg;
  const byId = Object.fromEntries((S.data.manual.dc_sites || []).map(r => [r.id, r]));
  el.querySelectorAll('.dc').forEach(c => {
    c.addEventListener('pointermove', ev => {
      const r = byId[c.dataset.id];
      showTip(ev, r.name, [{c: gcol(r.group), n: r.operator, v: r.group}, {c: '', n: '상태', v: `${DCST[r.status] || r.status}${r.open_year ? ' · ' + r.open_year : ''}`},
        {c: '', n: '용량', v: `${r.mw ? nf(+r.mw) + (r.capacity_basis === 'mva' ? 'MVA' : 'MW') : '—'}${+r.mw_target > +r.mw ? ' → ' + nf(+r.mw_target) + 'MW' : ''} · 기준 ${({it: 'IT', grid: '수전', mva: '피상전력', excluded: 'DC 용량 아님', unknown: '미상'})[r.capacity_basis] || '미상'}${r.mw_basis ? ' (' + r.mw_basis + ')' : ''}`},
        {c: '', n: '위치', v: r.address || ''}, ...(r.notes ? [{c: '', n: '비고', v: r.notes.slice(0, 80)}] : []), {c: '', n: '신뢰도', v: r.confidence || ''}]);
    });
    c.addEventListener('pointerleave', hideTip);
  });
  el.querySelectorAll('.lp').forEach(p => {
    p.addEventListener('pointermove', ev => {
      const L = intl().filter(c => (c.short || c.landing_ko) === p.dataset.k);
      showTip(ev, `${p.dataset.k} 육양국`, L.map(c => ({c: c.status === 'operating' ? '#1f5f86' : '#d07a2b', n: c.cable_name, v: `${c.status === 'operating' ? '' : (DCST[c.status] || c.status) + ' · '}${c.rfs_year || ''}${c.design_capacity_tbps ? ' · ' + c.design_capacity_tbps + 'Tbps' : ''}`})));
    });
    p.addEventListener('pointerleave', hideTip);
  });
  el.querySelectorAll('.cab').forEach(p => { p.addEventListener('pointermove', ev => showTip(ev, p.dataset.n, [])); p.addEventListener('pointerleave', hideTip); });
}

// 용량 집계 — 같은 기준끼리만 합산(Codex 리뷰 반영): 운영은 IT·수전 따로, 착공은 착공 단계(1단계) MW, 후속 단계·증설·MOU 분리
const isMou = st => st === 'mou' || st === 'proposed';
function dcAgg(rows) {
  const o = {it: 0, itN: 0, grid: 0, gridN: 0, mva: 0, opUnk: 0, op: 0, uc: 0, ucN: 0, ucUnk: 0, ucUnkMW: 0, ucB: {grid: 0, it: 0, unknown: 0}, plan: 0, mou: 0, n: rows.length, names: []};
  for (const r of rows) {
    if (isOp(r.status)) {
      o.op++;
      if (r.it_mw) { o.it += +r.it_mw; o.itN++; }
      if (r.grid_mw) { o.grid += +r.grid_mw; o.gridN++; }
      if (r.capacity_basis === 'mva') o.mva++;
      if (!r.it_mw && !r.grid_mw && r.capacity_basis !== 'mva') o.opUnk++;
      if (+r.mw_target > +r.mw) o.plan += +r.mw_target - +r.mw;              // 운영 사이트 증설 계획
    } else if (isUc(r.status)) {
      if (r.capacity_basis === 'excluded') continue;
      o.ucN++;
      if (r.capacity_basis === 'excluded') { /* DC 용량 아님(예: 클러스터 전력) */ }
      else if (+r.mw) { o.uc += +r.mw; o.ucB[r.capacity_basis === 'grid' || r.capacity_basis === 'it' ? r.capacity_basis : 'unknown'] += +r.mw; if (mwTgt(r) > +r.mw) o.plan += mwTgt(r) - +r.mw; }   // 착공 단계 = 착공한 1단계 MW, 후속 단계는 계획
      else { o.ucUnk++; o.ucUnkMW += mwTgt(r); }                            // 착공 단계 MW 미공개 → 헤드라인 제외, 목표만 별도 표시
    } else if (r.capacity_basis === 'excluded') { }
    else if (isMou(r.status)) o.mou += mwTgt(r);
    else o.plan += mwTgt(r);
    if (!isOp(r.status) && mwTgt(r) >= 40) o.names.push(`${r.name}(${isUc(r.status) ? (+r.mw ? `착공 ${nf(+r.mw)}/목표 ${nf(mwTgt(r))}` : `착공·단계 미공개/목표 ${nf(mwTgt(r))}`) : isMou(r.status) ? 'MOU ' + nf(mwTgt(r)) : nf(mwTgt(r))})`);
  }
  return o;
}
function dcClusterTotals() {
  const by = {};
  for (const r of S.data.manual.dc_sites || []) (by[r.cluster || 'etc'] ||= []).push(r);
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, dcAgg(v)]));
}

async function renderDcMap(v) {
  S.dcf ||= {st: 'all', off: new Set(), cl: true, cab: true};
  const R = S.data.manual.dc_sites || [], CL = S.data.manual.dc_clusters || [], CB = intl();
  if (!R.length) { v.innerHTML = '<h2>국내 데이터센터 지도</h2><div class="empty">manual/dc_sites.csv 없음</div>'; return; }
  S.dcClu = dcClusterTotals();
  const op = R.filter(r => isOp(r.status)), pl = R.filter(r => !isOp(r.status));
  const A = dcAgg(R), Cap = dcAgg(R.filter(r => r.cluster === 'capital'));
  const lps = [...new Set(CB.filter(c => c.status === 'operating').map(c => c.short))], busan = CB.filter(c => c.status === 'operating' && /부산/.test(c.short));
  const groups = Object.keys(DCG);
  v.innerHTML = `<h2>국내 데이터센터 지도</h2><div class="sub" style="margin:-4px 0 0">운영 ${op.length}곳 · 건설·계획 ${pl.length}곳 · 해저케이블 ${new Set(CB.map(c => c.cable_name)).size}개 · 기준 ${esc(S.data.manual.dc_meta?.as_of || '')} · MW는 사업자별로 수전용량/IT부하 기준이 섞여 있음(툴팁 표시)</div>
  <div class="kpis" style="margin-top:12px;grid-template-columns:repeat(4,minmax(0,1fr))">
    <div class="kpi"><div class="lab">운영 용량 — 공개분만</div><div class="val" style="font-size:20px">IT ${nf(A.it)}MW · 수전 ${nf(A.grid)}MW</div><div class="chg">IT ${A.itN}곳 · 수전 ${A.gridN}곳 · MVA ${A.mva}곳 · 미공개·기준불명 ${A.opUnk}곳 / 운영 ${A.op}곳</div><div class="foot">기준이 다른 용량은 합산하지 않음 · 통신3사 대부분 미공개</div></div>
    <div class="kpi"><div class="lab">착공 단계 (발표 MW, 기준별)</div><div class="val" style="font-size:20px">수전 ${nf(A.ucB.grid)} · IT ${nf(A.ucB.it)} · 미상 ${nf(A.ucB.unknown)}MW</div><div class="chg">${A.ucN}곳 ${A.ucUnk ? ` · 착공 MW 미공개 ${A.ucUnk}곳(목표 합 ${nf(A.ucUnkMW)}MW, 제외)` : ''} · 수도권 ${A.uc ? nf(Cap.uc / A.uc * 100, 0) : '—'}%(MW) · ${Cap.ucN}/${A.ucN}곳(사이트 수)</div><div class="foot">착공한 단계의 발표 MW(기준 미상) · 후속 단계는 계획으로</div></div>
    <div class="kpi"><div class="lab">계획 (협약·인허가·후속 단계·증설)</div><div class="val">${nf(A.plan / 1000, 1)}GW</div><div class="chg">MOU·제안 별도 ${nf(A.mou / 1000, 1)}GW · 계획 중 수도권 ${A.plan ? nf(Cap.plan / A.plan * 100, 0) : '—'}%</div><div class="foot">최종 목표 MW · 실현율 할인 필요</div></div>
    <div class="kpi"><div class="lab">국제 해저케이블 육양국</div><div class="val">${lps.length}곳</div><div class="chg">운영 ${new Set(CB.filter(c => c.status === 'operating').map(c => c.cable_name)).size}개 중 부산 ${new Set(busan.map(c => c.cable_name)).size}개 · 계획 ${new Set(CB.filter(c => c.status !== 'operating').map(c => c.cable_name)).size}개</div><div class="foot">과기정통부 집계 기준(EAC·C2C 별도 계산) · submarinecablemap·사업자 발표</div></div>
  </div>
  <div class="filters" style="margin-top:12px"><span class="sub">상태</span><div class="seg" id="dst">${[['all', '전체'], ['op', '운영'], ['plan', '건설·계획']].map(([k, n]) => `<button data-k="${k}" class="${S.dcf.st === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="chips" id="dgr">${groups.map(g => `<span class="chip ${S.dcf.off.has(g) ? 'off' : ''}" data-g="${esc(g)}"><i class="key" style="background:${gcol(g)}"></i>${esc(g)} ${R.filter(r => (r.group || '에너지파크·기타') === g).length}</span>`).join('')}</div>
    <div class="seg" id="dly"><button data-l="cl" class="${S.dcf.cl ? 'on' : ''}">클러스터</button><button data-l="cab" class="${S.dcf.cab ? 'on' : ''}">해저케이블</button></div></div>
  <div class="grid2" style="margin-top:10px;grid-template-columns:1.15fr 1fr">
    <section class="card"><h3>전국</h3><div class="sub">원 면적 ∝ MW(운영=현재, 계획=최종 목표) · 채움=운영 · 반투명=건설 중 · 점선=계획/MOU · ◆ 육양국(주황=신규 계획)</div><div id="m-all"></div></section>
    <section class="card"><h3>수도권 확대</h3><div class="sub">서울 서남(가산·구로)·상암·목동·분당/판교·안양·평촌·김포·인천에 밀집</div><div id="m-cap"></div><div id="t-clu" style="margin-top:10px"></div></section>
  </div>
  <section class="card" style="margin-top:14px"><h3>클러스터 전망</h3><div id="t-clv"></div></section>
  <div class="grid2" style="margin-top:14px">
    <section class="card"><h3>사이트 목록</h3><div class="sub">MW 큰 순 · 현재 필터 적용</div><div id="t-dc" style="max-height:520px;overflow:auto"></div></section>
    <section class="card"><h3>해저케이블 (국내 육양)</h3><div id="t-cab" style="max-height:520px;overflow:auto"></div></section>
  </div>
  <div class="note">${esc(S.data.manual.dc_meta?.note || '')} · 원자료 manual/dc_sites.csv · dc_clusters.csv · subsea_cables.csv</div>`;
  $('#dst').onclick = e => { const k = e.target.dataset.k; if (k) { S.dcf.st = k; render(); } };
  $('#dgr').onclick = e => { const g = e.target.closest('.chip')?.dataset.g; if (g) { S.dcf.off.has(g) ? S.dcf.off.delete(g) : S.dcf.off.add(g); render(); } };
  $('#dly').onclick = e => { const l = e.target.dataset.l; if (l) { S.dcf[l] = !S.dcf[l]; render(); } };
  await dcGeo();
  drawDcMap($('#m-all'), BB_ALL, {});
  drawDcMap($('#m-cap'), BB_CAP, {zoom: true});
  // 클러스터 요약(우측)
  const T = S.dcClu;
  $('#t-clu').innerHTML = `<table><thead><tr><th class="l">클러스터</th><th>운영 IT</th><th>운영 수전</th><th>착공 단계</th><th>계획</th><th>MOU·제안</th><th>사이트</th></tr></thead><tbody>${[...CL, {id: 'etc', name: '기타 지역'}].map(c => { const t = T[c.id] || {}; return `<tr><td class="l">${esc(c.name)}</td><td>${t.itN ? nf(t.it) + `<span class="sub"> (${t.itN})</span>` : '—'}</td><td>${t.gridN ? nf(t.grid) + `<span class="sub"> (${t.gridN})</span>` : '—'}</td><td>${nf(t.uc || 0)}</td><td>${nf(t.plan || 0)}</td><td>${nf(t.mou || 0)}</td><td>${t.n || 0}</td></tr>`; }).join('')}</tbody></table><div class="note">MW · 괄호는 공개 사이트 수 · 운영 IT와 수전은 기준이 달라 합산 불가 · 착공 단계 = 착공한 1단계 · 계획 = 협약·인허가 단계 + 착공 사업의 후속 단계 + 운영 사이트 증설</div>`;
  $('#t-clv').innerHTML = `<table class="wrap" style="table-layout:fixed;width:100%"><colgroup><col style="width:13%"><col style="width:27%"><col style="width:25%"><col style="width:17%"><col style="width:18%"></colgroup><thead><tr><th class="l">클러스터</th><th class="l">역할</th><th class="l">주요 신규 프로젝트 (MW)</th><th class="l">해저케이블</th><th class="l">제약·변수</th></tr></thead><tbody>${CL.map(c => `<tr><td class="l"><b>${esc(c.name)}</b></td><td class="l">${esc(c.role)}</td><td class="l sub">${esc((T[c.id]?.names || []).slice(0, 6).join(' · ') || '—')}</td><td class="l sub">${esc(c.cable || '')}</td><td class="l sub">${esc(c.constraint)}</td></tr>`).join('')}</tbody></table>`;
  const F = dcFiltered().sort((a, b) => mwTgt(b) - mwTgt(a));
  $('#t-dc').innerHTML = `<table><thead><tr><th class="l">사이트</th><th class="l">사업자</th><th class="l">지역</th><th class="l">상태</th><th>MW</th><th>목표</th><th class="l">출처</th></tr></thead><tbody>${F.map(r => `<tr><td class="l"><i class="key" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${gcol(r.group)};margin-right:5px"></i>${esc(r.name)}</td><td class="l sub">${esc(r.operator)}</td><td class="l sub">${esc((r.address || '').split(' ').slice(0, 2).join(' '))}</td><td class="l">${esc(DCST[r.status] || r.status)}${r.open_year ? ' ' + esc(r.open_year) : ''}</td><td>${r.mw ? nf(+r.mw) + (r.capacity_basis === 'mva' ? '<span class="sub"> MVA</span>' : '') : '—'}</td><td>${+r.mw_target > +r.mw ? nf(+r.mw_target) : ''}</td><td class="l sub">${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.confidence || '출처')}</a>` : ''}</td></tr>`).join('')}</tbody></table>`;
  const cabs = Object.values(CB.reduce((m, c) => { const o = m[c.cable_name] ||= {...c, lands: []}; o.lands.push(c.short || c.landing_ko); return m; }, {})).sort((a, b) => (a.status === 'operating') - (b.status === 'operating') || (+b.rfs_year || 0) - (+a.rfs_year || 0));
  $('#t-cab').innerHTML = `<table><thead><tr><th class="l">케이블</th><th class="l">국내 육양</th><th class="l">국내 사업자</th><th class="l">상대 지역</th><th>Tbps</th><th class="l">RFS</th></tr></thead><tbody>${cabs.map(c => `<tr><td class="l">${c.source_url ? `<a href="${esc(c.source_url)}" target="_blank" rel="noopener">${esc(c.cable_name)}</a>` : esc(c.cable_name)}</td><td class="l">${esc([...new Set(c.lands)].join(', '))}</td><td class="l sub">${esc(c.owners_korean_party)}</td><td class="l sub">${esc(c.other_endpoints)}</td><td>${esc(c.design_capacity_tbps || '—')}</td><td class="l">${c.status === 'operating' ? '' : `<span class="tag">${esc(DCST[c.status] || c.status)}</span> `}${esc(c.rfs_year)}</td></tr>`).join('')}</tbody></table>`;
}
