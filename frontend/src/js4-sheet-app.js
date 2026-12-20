/* ═════════════ detail sheet, route viewer, exports, methods, events, startup ═════════════ */
state.sheet = null; state.routeStep = 0;
const candBy = (smi) => runCands().find((c) => c.smiles === smi);
const liftIf1 = (c, tm) => (tm.v == null || tm.v >= 0.9995 ? 0 : c.score / Math.pow(Math.max(tm.v, 1e-6), tm.w) - c.score);

function propsTable(c) {
  const p = c.props || {};
  const rows = LIP.map((r) => { const v = p[r.k]; const bad = v != null && r.test(v); const lim = { molecular_weight: '≤ 500', logp: '≤ 5', h_bond_donors: '≤ 5', h_bond_acceptors: '≤ 10' }[r.k];
    return `<tr><td>${esc(r.rule.replace(/ ≤.*/, ''))}</td><td class="num"><b>${v == null ? '–' : (+v).toFixed(r.dec)}</b></td><td class="num muted">${lim}</td><td class="num"><span class="rule" style="justify-content:flex-end">${bad ? icon.cross + '<span>breaks</span>' : icon.tick + '<span>ok</span>'}</span></td></tr>`; }).join('');
  return `<table class="terms"><thead><tr><th>Rule</th><th class="num">Value</th><th class="num">Limit</th><th class="num">Result</th></tr></thead><tbody>${rows}<tr><td>TPSA (not scored)</td><td class="num"><b>${p.tpsa != null ? (+p.tpsa).toFixed(1) : '–'}</b></td><td class="num muted">–</td><td></td></tr></tbody></table>
  <p class="hint" style="margin-top:6px">Lipinski term = 1.0 − 0.34 × ${c.violations} violation${c.violations === 1 ? '' : 's'} = <b>${f2(c.lipinski)}</b>${lipTerm(c.violations) === 0 && c.violations >= 3 ? ' (never below 0)' : ''}.</p>`;
}
function termsTable(c) {
  const cap = { sig_sim: 't_sig', geometry_sim: 't_geo', qed: 't_qed', lipinski: 't_lip' };
  return `<table class="terms"><thead><tr><th>Term</th><th class="num">Value</th><th class="num">Weight</th><th class="num">If perfect</th></tr></thead><tbody>${termList(c).map((tm) => {
    const lift = liftIf1(c, tm);
    return `<tr><td><b>${esc(tm.long)}</b><span class="why">${esc(t(cap[tm.k]))}</span></td><td class="num">${tm.v == null ? '<span class="muted">not computed</span>' : `<b>${f2(tm.v)}</b>`}</td><td class="num">${pct(tm.w)}%</td><td class="num">${tm.v == null ? '–' : lift > 0.0005 ? `+${lift.toFixed(3)}` : '–'}</td></tr>`; }).join('')}</tbody></table>
    <p class="hint" style="margin-top:6px">“If perfect” is the score gain if that one term alone were 1.0. It shows where the weakness costs most.</p>`;
}
async function ensureRouteSvgs(res) {
  const run = state.run; if (!run || !res || !res.route) return;
  const need = new Set(); res.route.forEach((s) => { need.add(s.product); s.precursors.forEach((p) => need.add(p.smiles)); });
  const miss = [...need].filter((s) => s && run.routeSvgs[s] == null);
  if (!miss.length || run.source !== 'live') return;
  await Promise.all(miss.map(async (s) => { run.routeSvgs[s] = ''; try { const d = await api('molecule', { params: { smiles: s, size: 200 } }); run.routeSvgs[s] = d.svg; } catch { run.routeSvgs[s] = ''; } }));
  if (state.sheet) refreshRoute();
}
function routeHTML(res) {
  const route = res.route || [];
  if (!route.length) return `<p class="hint">The check returned no step-by-step route to show${res.buildable ? ' (the target is itself purchasable)' : ''}.</p>`;
  const k = clamp(state.routeStep, 0, route.length - 1), s = route[k], svgs = state.run.routeSvgs || {};
  const madeIn = new Map(route.map((x, i) => [x.product, i + 1]));
  const tile = (smi, extra = '', note = '') => `<div class="tile ${extra}">${svgs[smi] ? molHTML(svgs[smi]) : '<div class="mol mol-empty" style="font-size:11px;padding:4px">no drawing</div>'}<div class="t"><code>${esc(smi)}</code>${note}</div></div>`;
  const stockNote = (p) => p.in_stock ? `<span class="stock">${icon.tick} purchasable</span>` : (madeIn.has(p.smiles) && madeIn.get(p.smiles) < k + 1 ? `<span class="stock">made in step ${madeIn.get(p.smiles)}</span>` : `<span class="stock">${icon.cross} not in stock</span>`);
  return `<div class="route" id="route-viewer">
    <div class="route-head"><span class="ttl">Route in bench order: building blocks first, target last</span>
      <button type="button" class="btn sm q" id="rt-prev" ${k === 0 ? 'disabled' : ''} aria-label="Previous step">←</button><button type="button" class="btn sm q" id="rt-next" ${k === route.length - 1 ? 'disabled' : ''} aria-label="Next step">→</button></div>
    <div class="route-map" role="group" aria-label="Route steps">${route.map((x, i) => `<button type="button" class="rstep-pill" data-rs="${i}" ${i === k ? 'aria-current="true"' : ''}>Step ${i + 1}${i === route.length - 1 ? ' · target' : ''}</button>`).join('')}</div>
    <div class="route-stage"><div class="pre-col">${s.precursors.map((p) => tile(p.smiles, '', stockNote(p))).join('') || '<p class="hint">No precursors listed.</p>'}</div><div class="arrow">${icon.arrow}</div><div>${tile(s.product, 'prod', `<span class="stock"><b>${k === route.length - 1 ? 'the candidate' : 'intermediate'}</b></span>`)}</div></div>
    ${s.template ? `<p class="rtmpl">Reaction template: <code>${esc(String(s.template).slice(0, 60))}</code></p>` : ''}
    ${res.n_steps != null && res.n_steps > route.length ? `<p class="rtmpl">Showing the first ${route.length} of ${res.n_steps} reactions.</p>` : ''}
  </div>`;
}
function buildSection(c) {
  const s = statusOf(c), k = checkOf(c), res = k && k.result;
  if (s === 'makeable' || s === 'unmakeable') {
    const bb = res.building_blocks || [];
    return `<div class="kv"><div><b>${res.buildable ? 'Yes' : 'No'}</b><span>makeable</span></div><div><b>${res.score != null ? f2(res.score) : '–'}</b><span>route score</span></div><div><b>${res.n_steps != null ? res.n_steps : '–'}</b><span>reaction step${res.n_steps === 1 ? '' : 's'}</span></div><div><b>${bb.length}</b><span>purchasable building block${bb.length === 1 ? '' : 's'}${bb.length >= 6 ? ' (first 6 listed)' : ''}</span></div></div>
      ${res.buildable ? '' : `<p class="verdict"><b>Stopped here.</b> The search found ${res.n_routes ? `${res.n_routes} partial route${res.n_routes > 1 ? 's' : ''}, none` : 'no route'} whose every starting material passes the purchasable filter within about 8 s. That is not proof it can’t be made.</p>`}
      ${bb.length ? `<h3 style="margin:14px 0 6px;font-size:16px">Purchasable building blocks</h3><div class="blocks">${bb.map((b) => `<code>${esc(b)}</code>`).join('')}</div>` : ''}
      <h3 style="margin:16px 0 8px;font-size:16px">Retrosynthesis route</h3><div id="route-slot">${routeHTML(res)}</div>`;
  }
  if (s === 'error') return `<div class="err">${icon.warn}<div><b>The check could not finish</b>${esc((k && (k.message || (res && res.error))) || 'Unknown error')}. This candidate is not counted as a winner. It has not been shown to be unmakeable either.</div></div>${state.mode === 'live' ? `<div class="btns" style="margin-top:10px"><button class="btn sm" type="button" data-check="${esc(c.smiles)}">Check again</button></div>` : ''}`;
  if (s === 'queued' || s === 'checking') return `<p>${s === 'queued' ? 'Waiting in line for the retrosynthesis search.' : 'The retrosynthesis search is running now, about 9 s.'}</p>`;
  return `<p><b>Not checked.</b> Only the top ${CHECK_TOP} are checked in the full pipeline, so this says nothing about whether it can be made.</p>${state.mode === 'live' ? `<div class="btns" style="margin-top:10px"><button class="btn sm" type="button" data-check="${esc(c.smiles)}">Check if it can be made (about 9 s)</button></div>` : '<p class="hint" style="margin-top:6px">This recording has no makeability result for it.</p>'}`;
}
function sheetBodyHTML(c) {
  const s = statusOf(c);
  return `<div class="sheet-top"><div class="mol" id="sheet-mol"></div><div>
      <span class="score-num" id="sheet-num" style="font-size:clamp(56px,16vw,96px)">${f3(c.score)}</span><span class="score-cap">${STATUS_TEXT[s][1]}</span></div></div>
    <div data-reach="${REACH[s]}" data-status="${s}" role="img" aria-label="Journey: ${esc(STATUS_TEXT[s][1])}">${journeySVG(true)}${journeyLabels()}</div>
    <p class="words">${explain(c)}</p>
    <div><h3>How the score is built</h3>${anatomy(c)}<div style="margin-top:8px">${termsTable(c)}</div></div>
    <div id="sheet-props"><h3>Lipinski rules</h3>${propsTable(c)}</div>
    <div id="sheet-route"><h3>Can it be made?</h3>${buildSection(c)}</div>
    <div><h3>SMILES</h3><div class="smiles"><code>${esc(c.smiles)}</code><button type="button" class="btn sm q" data-copytext="${esc(c.smiles)}">Copy</button></div></div>`;
}
function mountSheetMol(c) { const el = $('#sheet-mol'); if (el) mountMol(el, c.svg, { fam: true, label: `Candidate ${rankOf(c)} drawing, pharmacophore features highlighted` }); }
function refreshSheet() { const c = candBy(state.sheet); const body = $('#sheet-body'); if (!c || !body) return; const y = body.scrollTop, had = $('#sheet').contains(document.activeElement); body.innerHTML = sheetBodyHTML(c); mountSheetMol(c); body.scrollTop = y; if (had && !$('#sheet').contains(document.activeElement)) $('#sheet-close').focus({ preventScroll: true }); const k = checkOf(c); if (k && k.result) ensureRouteSvgs(k.result); }
function refreshRoute() { const c = candBy(state.sheet), slot = $('#route-slot'); const k = c && checkOf(c); if (slot && k && k.result) slot.innerHTML = routeHTML(k.result); }

let sheetOpener = null, sheetCancel = null;
function ensureSheetShell() {
  if ($('#sheet')) return;
  $('#sheet-root').innerHTML = `<div class="scrim" id="scrim"></div>
    <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="sheet-grab" id="sheet-grab"><i></i></div>
      <div class="sheet-head" id="sheet-headbar"><h2 id="sheet-title"></h2><button class="ibtn" id="sheet-close" type="button" aria-label="Close details"><svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l10 10M14 4L4 14"/></svg></button></div>
      <div class="sheet-body" id="sheet-body"></div></div>`;
  $('#scrim').addEventListener('click', closeSheet);
  $('#sheet-close').addEventListener('click', closeSheet);
  // drag to dismiss
  let drag = null;
  const down = (e) => { if (e.button > 0) return; drag = { y0: e.clientY, t0: performance.now(), dy: 0, last: [e.clientY, performance.now()], v: 0 }; e.currentTarget.setPointerCapture(e.pointerId); if (sheetCancel) sheetCancel(); };
  const move = (e) => { if (!drag) return; const dy = e.clientY - drag.y0; drag.dy = dy > 0 ? dy : dy / 6; const now = performance.now(); drag.v = (e.clientY - drag.last[0]) / Math.max(1, now - drag.last[1]); drag.last = [e.clientY, now]; setSheetY(drag.dy); };
  const up = () => { if (!drag) return; const d = drag; drag = null; const h = $('#sheet').offsetHeight; if (d.dy > h * 0.28 || d.v > 0.7) closeSheet(d.dy, d.v * 1000); else sheetCancel = spring({ from: d.dy, to: 0, v: d.v * 1000, onUpdate: setSheetY }); };
  for (const el of [$('#sheet-grab'), $('#sheet-headbar')]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.sheet && !$('#sheet').contains(e.target)) { e.preventDefault(); closeSheet(); } });
  $('#sheet').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
    if (e.key === 'Tab') { const f = $$('button:not([disabled]),[href],input,[tabindex]:not([tabindex="-1"])', $('#sheet')).filter((x) => x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    if (e.target.closest('#route-viewer') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepRoute(e.key === 'ArrowRight' ? 1 : -1); }
  });
}
function setSheetY(y) { const sh = $('#sheet'), h = sh.offsetHeight || 1; sh.style.transform = `translateY(${y}px)`; $('#scrim').style.opacity = String(clamp(1 - y / h, 0, 1)); }
function setBackgroundInert(on) { $$('.top,main,.foot,#fixture-bar').forEach((n) => { if (on) n.setAttribute('inert', ''); else n.removeAttribute('inert'); }); }
function openSheet(smi, anchor) {
  const c = candBy(smi); if (!c) return;
  ensureSheetShell(); sheetOpener = document.activeElement; state.sheet = smi; state.routeStep = 0;
  const sh = $('#sheet'); $('#sheet-title').textContent = `Candidate #${rankOf(c)}`;
  $('#sheet-body').innerHTML = sheetBodyHTML(c); mountSheetMol(c);
  sh.classList.add('on'); $('#scrim').classList.add('on'); setBackgroundInert(true);
  if (sheetCancel) sheetCancel();
  const h = sh.offsetHeight; setSheetY(h);
  sheetCancel = spring({ from: h, to: 0, k: 210, c: 22, onUpdate: setSheetY });
  countTo($('#sheet-num'), c.score, { dec: 3, dur: 700, from: 0 });
  $('#sheet-close').focus({ preventScroll: true });
  const k = checkOf(c); if (k && k.result) ensureRouteSvgs(k.result);
  if (anchor) setTimeout(() => { const t0 = $('#sheet-' + anchor); if (t0) t0.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }, 260);
}
function closeSheet(fromY = 0, v = 0) {
  const sh = $('#sheet'); if (!sh || !state.sheet) return;
  state.sheet = null; if (sheetCancel) sheetCancel();
  const h = sh.offsetHeight;
  sheetCancel = spring({ from: typeof fromY === 'number' ? fromY : 0, to: h + 20, v, k: 220, c: 30, onUpdate: setSheetY, onDone: () => { sh.classList.remove('on'); $('#scrim').classList.remove('on'); } });
  setBackgroundInert(false);
  if (sheetOpener && document.contains(sheetOpener)) sheetOpener.focus({ preventScroll: true });
  else { const row = rowEls.get(sh.dataset.smi); if (row) row.focus({ preventScroll: true }); }
}
function stepRoute(d) { const c = candBy(state.sheet), k = c && checkOf(c); if (!k || !k.result) return; state.routeStep = clamp(state.routeStep + d, 0, (k.result.route || []).length - 1); refreshRoute(); const pill = $(`[data-rs="${state.routeStep}"]`); if (pill) pill.scrollIntoView({ inline: 'center', block: 'nearest' }); }

/* single on-demand check (live mode) */
async function checkSingle(smi) {
  const run = state.run, c = candBy(smi); if (!run || !c || run.source !== 'live') return;
  run.checks[smi] = { status: 'queued' }; renderLive(); if (state.sheet) refreshSheet();
  await checkOne(run, c, new AbortController().signal);
  if (state.sheet) refreshSheet(); renderStatus();
}

/* ── exports ── */
function reportRows() {
  const rows = [...runCands()].sort((a, b) => b.score - a.score).map((c) => {
    const k = checkOf(c), res = k && k.result, s = statusOf(c);
    return { rank: rankOf(c), smiles: c.smiles, score: c.score, pattern_match: c.sig_sim, geometry_match: c.geometry_sim == null ? '' : +(+c.geometry_sim).toFixed(3), qed: c.qed, lipinski: c.lipinski, lipinski_violations: c.violations, mol_weight: c.props && c.props.molecular_weight, logp: c.props && c.props.logp, makeable: s === 'makeable' ? 'yes' : s === 'unmakeable' ? 'no' : s === 'error' ? 'check error' : 'not checked', route_score: res && res.score != null ? res.score : '', steps: res && res.n_steps != null ? res.n_steps : '', building_blocks: res && res.building_blocks ? res.building_blocks.join(' ') : '' };
  });
  return rows;
}
function downloadCSV() {
  const meta = { run_source: state.run.source === 'recorded' ? 'recorded run' : 'live run', run_time: state.run.source === 'recorded' ? (state.run.meta && state.run.meta.recordedAt || '') : new Date().toISOString(), reference_smiles: state.ref.smiles || '' };
  const rows = reportRows().map((r) => ({ ...r, ...meta })); if (!rows.length) return;
  const cols = Object.keys(rows[0]); const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  // one header row, then data. An empty geometry_match means "3D not computed" (never 0).
  const csv = '\ufeff' + [cols.join(','), ...rows.map((r) => cols.map((cname) => q(r[cname])).join(','))].join('\r\n') + '\r\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `ranked-report-${(state.ref.label || 'molecule').replace(/[^A-Za-z0-9._-]+/g, '-')}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('CSV downloaded');
}
function buildPrintReport() {
  const box = $('#print-report'), r = state.run; if (!r) { box.innerHTML = ''; return; }
  const rows = [...runCands()].sort((a, b) => b.score - a.score);
  const order = { makeable: 0, queued: 1, checking: 1, notchecked: 2, unmakeable: 3, error: 3 };
  rows.sort((a, b) => order[statusOf(a)] - order[statusOf(b)] || b.score - a.score);
  box.innerHTML = `<h1>Ranked candidates</h1><p class="muted">Reference ${esc(state.ref.label || '')} <code>${esc(state.ref.smiles || '')}</code><br>${r.source === 'recorded' ? `Recorded run saved ${esc(r.meta && r.meta.recordedAt || '')}` : 'Live run'} · printed ${new Date().toLocaleString()} · pragmatic approximations, not production rules</p>
  <table><thead><tr><th>#</th><th>Structure</th><th>SMILES</th><th>Score</th><th>Pattern</th><th>3D</th><th>QED</th><th>Lipinski</th><th>Makeable</th></tr></thead><tbody>${rows.map((c) => { const s = statusOf(c), k = checkOf(c), res = k && k.result;
    return `<tr class="${s === 'unmakeable' || s === 'error' ? 'pstop' : ''}"><td>${rankOf(c)}</td><td>${molHTML(c.svg)}</td><td><code>${esc(c.smiles)}</code></td><td><b>${f3(c.score)}</b></td><td>${f2(c.sig_sim)}</td><td>${c.geometry_sim == null ? 'not computed' : f2(c.geometry_sim)}</td><td>${f2(c.qed)}</td><td>${f2(c.lipinski)} (${c.violations} broken)</td><td>${s === 'makeable' ? `yes · ${res.n_steps} step${res.n_steps === 1 ? '' : 's'}${res.score != null ? ' · route ' + f2(res.score) : ''}` : s === 'unmakeable' ? 'no (stopped)' : s === 'error' ? 'check error (stopped)' : 'not checked'}</td></tr>`; }).join('')}</tbody></table>`;
}

/* ── Methods page ── */
function renderMethods() {
  $('#m-weight-rows').innerHTML = TERMS.map((tm) => `<tr><td><b>${tm.long}</b><br><span class="muted small">${esc(t({ sig_sim: 't_sig', geometry_sim: 't_geo', qed: 't_qed', lipinski: 't_lip' }[tm.k]))}</span></td><td class="num w">${pct(WEIGHTS[tm.k])}%</td><td class="small muted">${{ sig_sim: 'Feature counts against the reference', geometry_sim: `3D distances. Top ${GEOMETRY_TOP_N} only (or the top N shown, if N is larger). Otherwise “not computed”, never 0`, qed: 'RDKit QED', lipinski: '1.0 − 0.34 × violations, min 0' }[tm.k]}</td></tr>`).join('');
  $('#m-lip-table').innerHTML = `<thead><tr><th>Violations</th><th class="num">Lipinski term</th></tr></thead><tbody>${[0, 1, 2, 3, 4].map((n) => `<tr><td>${n}</td><td class="num w">${lipTerm(n).toFixed(2)}</td></tr>`).join('')}</tbody>`;
  $('#m-fam-rows').innerHTML = FAMS.map((f) => `<div class="swatch-row"><i style="background:rgb(${f.rgb.map((v) => Math.round(v * 255)).join(',')})"></i><div><b>${f.label}</b><br><span class="muted small">(${f.rgb.join(', ')})</span></div><div class="small">${esc(f.says)}<br>${f.smarts.map((s) => `<code>${esc(s)}</code>`).join(' ')}</div></div>`).join('');
  // 3D credit curve, straight from exp(-d^2 / (2 sigma^2)), sigma = 1.5 A
  const g = (d) => Math.exp(-(d * d) / (2 * 1.5 * 1.5)), W = 420, H = 190, X = (d) => 36 + (d / 4) * (W - 52), Y = (v) => 14 + (1 - v) * (H - 52);
  const pts = Array.from({ length: 81 }, (_, i) => { const d = i * 0.05; return `${X(d).toFixed(1)},${Y(g(d)).toFixed(1)}`; }).join(' ');
  $('#m-geo-chart').innerHTML = `<svg class="pair" style="max-width:420px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Credit for a matched distance falls smoothly as the mismatch grows: ${g(1).toFixed(2)} at 1 Å, ${g(2).toFixed(2)} at 2 Å, ${g(3).toFixed(2)} at 3 Å">
    <line x1="36" x2="${W - 16}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line2)"/><line x1="36" x2="36" y1="${Y(1)}" y2="${Y(0)}" stroke="var(--line2)"/>
    <polyline points="${pts}" fill="none" stroke="var(--ink)" stroke-width="3"/>
    ${[1, 2, 3].map((d) => `<line x1="${X(d)}" x2="${X(d)}" y1="${Y(g(d))}" y2="${Y(0)}" stroke="var(--line2)" stroke-dasharray="3 3"/><circle cx="${X(d)}" cy="${Y(g(d))}" r="4.5" fill="var(--ink)"/><text x="${X(d) + 7}" y="${Y(g(d)) - 6}">${g(d).toFixed(2)}</text><text x="${X(d)}" y="${H - 18}" text-anchor="middle">${d} Å</text>`).join('')}
    <text x="36" y="${H - 2}" style="font-weight:400">distance mismatch → credit</text><text x="30" y="${Y(1) + 4}" text-anchor="end">1</text><text x="30" y="${Y(0) + 4}" text-anchor="end">0</text></svg>`;
  renderPlayground();
}
const play = { sig_sim: 0.9, geometry_sim: 0.8, qed: 0.8, lipinski: 0.66, noGeo: false };
function renderPlayground() {
  const box = $('#playground'); if (!box) return;
  const focusId = document.activeElement && document.activeElement.id;
  const c = { sig_sim: play.sig_sim, geometry_sim: play.noGeo ? null : play.geometry_sim, qed: play.qed, lipinski: play.lipinski };
  let sc = 1; for (const tm of TERMS) if (c[tm.k] != null) sc *= Math.pow(Math.max(c[tm.k], 1e-6), WEIGHTS[tm.k]); c.score = sc;
  const avg = weightedAvg(c);
  box.innerHTML = `${TERMS.map((tm) => `<div class="play-row"><label for="pl-${tm.k}">${tm.name}</label><input id="pl-${tm.k}" type="range" min="0" max="100" value="${Math.round(play[tm.k] * 100)}" ${tm.k === 'geometry_sim' && play.noGeo ? 'disabled' : ''} aria-valuetext="${Math.round(play[tm.k] * 100)} percent"><b>${tm.k === 'geometry_sim' && play.noGeo ? '–' : play[tm.k].toFixed(2)}</b></div>`).join('')}
    <div class="chips"><button type="button" class="chip" id="pl-nogeo" aria-pressed="${play.noGeo}">Leave 3D out</button><button type="button" class="chip" id="pl-lip1">Lipinski: 1 rule broken</button><button type="button" class="chip" id="pl-lip3">Lipinski: 3 rules broken</button><button type="button" class="chip" id="pl-reset">Reset</button></div>
    ${anatomy(c)}
    <p class="small" aria-live="polite"><b>Geometric mean ${sc.toFixed(3)}</b>${avg != null ? ` vs plain average ${avg.toFixed(3)}. The weak term costs ${(avg - sc).toFixed(3)} extra.` : '. (A plain average is only shown when all four terms are present.)'}</p>`;
  if (focusId) { const f = document.getElementById(focusId); if (f) f.focus(); }
}

/* ── theme, ELI5, routing ── */
function applyTheme(th) { state.theme = th; document.documentElement.dataset.theme = th; store.set('ddp-theme', th); }
function applyEli() { $('#eli5-btn').setAttribute('aria-pressed', String(state.eli5)); store.set('ddp-eli5', state.eli5 ? '1' : '0'); $$('[data-t]').forEach((n) => { n.textContent = t(n.dataset.t); }); }
function route() {
  const m = location.hash.startsWith('#/methods'); state.view = m ? 'methods' : 'lab';
  $('#view-lab').hidden = m; $('#view-methods').hidden = !m;
  $('#nav-lab').toggleAttribute('aria-current', !m); $('#nav-methods').toggleAttribute('aria-current', m);
  if (!m) $('#nav-lab').setAttribute('aria-current', 'page'); else $('#nav-methods').setAttribute('aria-current', 'page');
  if (m) $('#nav-lab').removeAttribute('aria-current'); else $('#nav-methods').removeAttribute('aria-current');
  document.title = m ? 'Methods · Drug-design pipeline' : 'Lab · Drug-design pipeline';
  window.scrollTo(0, 0); if (m) renderMethods(); else renderPlate();
}
function setHot(smi) {
  state.hot = smi;
  $$('.row').forEach((r) => { r.dataset.hot = String(r.dataset.smi === smi); });
  $$('.spot').forEach((s) => { s.dataset.hot = String(s.dataset.smi === smi); });
  let tip = $('.plate-tip'); const c = smi && candBy(smi); const body = $('#plate-body');
  if (!c || !body) { if (tip) tip.remove(); return; }
  const g = $(`.spot[data-smi="${CSS.escape(smi)}"]`); if (!g) return;
  const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(g.style.transform || ''); if (!m) return;
  if (!tip) { tip = document.createElement('div'); tip.className = 'plate-tip'; tip.setAttribute('aria-hidden', 'true'); body.appendChild(tip); }
  tip.textContent = `#${rankOf(c)} · ${f3(c.score)}`; tip.style.left = m[1] + 'px'; tip.style.top = m[2] + 'px';
}

/* ── events ── */
function bind() {
  $('#theme-btn').addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
  $('#eli5-btn').addEventListener('click', () => { state.eli5 = !state.eli5; applyEli(); renderAll(); if (state.view === 'methods') renderMethods(); if (state.sheet) refreshSheet(); });
  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', () => $('#top').classList.toggle('stuck', scrollY > 4), { passive: true });
  new ResizeObserver(() => { if (state.view === 'lab' && $('#plate-body') && Math.round($('#plate-body').clientWidth) !== plateW) renderPlate(); }).observe($('#stage-col'));
  $('#src-seg').addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (b && b.getAttribute('aria-disabled') !== 'true') setMode(b.dataset.m); });
  $('#examples').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return; const ex = state.examples[+b.dataset.i];
    if (state.mode === 'demo') { selectRecorded(+b.dataset.i, 0); renderAll(); refStatus(`Showing the recorded run for ${ex.label}.`); return; }
    $('#ref-input').value = ex.label; $('#ref-clear').hidden = false; state.ref.text = ex.label; clearTimeout(refTimer);
    state.run = null; state.filter = null; renderAll();
    loadReference(ex.smiles).then(() => { state.ref.label = ex.label; renderRef(); });
  });
  $('#ref-input').addEventListener('input', onRefInput);
  $('#ref-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && state.mode === 'live') { clearTimeout(refTimer); const v = $('#ref-input').value.trim(); if (v) loadReference(v); } });
  $('#ref-clear').addEventListener('click', () => { $('#ref-input').value = ''; onRefInput(); $('#ref-input').focus(); });
  const rp = $('#ref-preview');
  rp.addEventListener('click', (e) => {
    const v = e.target.closest('#ref-view button'); if (v) { state.ref.view = v.dataset.v; renderRef(); return; }
    const f = e.target.closest('.fam'); if (f) { state.ref.focus = state.ref.focus === f.dataset.f ? null : f.dataset.f; renderRef(); }
  });
  const hoverFam = (id) => { const m = $('#ref-mol'); if (m) m.dataset.focus = id || state.ref.focus || ''; };
  rp.addEventListener('pointerover', (e) => { const f = e.target.closest('.fam'); if (f) hoverFam(f.dataset.f); });
  rp.addEventListener('pointerout', (e) => { if (e.target.closest('.fam')) hoverFam(null); });
  rp.addEventListener('focusin', (e) => { const f = e.target.closest('.fam'); if (f) hoverFam(f.dataset.f); });
  rp.addEventListener('focusout', (e) => { if (e.target.closest('.fam')) hoverFam(null); });
  $('#run-panel').addEventListener('click', (e) => {
    const k = e.target.closest('#kind-seg button'); if (k && !k.disabled) { state.runCfg.kind = k.dataset.k; renderRunPanel(); return; }
    const s = e.target.closest('[data-step]'); if (s) { stepCfg(s.dataset.step, +s.dataset.d); const o = $(`[data-step="${s.dataset.step}"][data-d="${s.dataset.d}"]`); if (o && !o.disabled) o.focus(); else { const alt = $(`[data-step="${s.dataset.step}"]:not([disabled])`); if (alt) alt.focus(); } return; }
    if (e.target.closest('#btn-run')) return runLive(true);
    if (e.target.closest('#btn-invent')) return runLive(false);
    if (e.target.closest('#btn-stop')) return stopRun(false);
    const rr = e.target.closest('[data-run]'); if (rr) { selectRecorded(state.recordedPick.refIdx, +rr.dataset.run); renderAll(); return; }
    if (e.target.closest('#btn-replay')) replayRecorded();
  });
  const sc = $('#stage-col');
  sc.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]'); if (o) { openSheet(o.dataset.open, o.dataset.anchor); return; }
    const ck = e.target.closest('[data-check]'); if (ck) { checkSingle(ck.dataset.check); return; }
    if (e.target.closest('#btn-csv')) return downloadCSV();
    if (e.target.closest('#btn-print')) { buildPrintReport(); return window.print(); }
    if (e.target.closest('#btn-retry')) return runLive(state.run && state.run.checks ? true : true);
    if (e.target.closest('#clear-filter')) { state.filter = null; renderStage(); renderList(); return; }
    const row = e.target.closest('.row'); if (row) { openSheet(row.dataset.smi); return; }
    const spot = e.target.closest('.spot'); if (spot) openSheet(spot.dataset.smi);
  });
  sc.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('row')) { e.preventDefault(); openSheet(e.target.dataset.smi); } });
  sc.addEventListener('pointerover', (e) => { const t0 = e.target.closest('.row,.spot'); if (t0) setHot(t0.dataset.smi); });
  sc.addEventListener('pointerout', (e) => { if (e.target.closest('.row,.spot')) setHot(null); });
  sc.addEventListener('focusin', (e) => { const r0 = e.target.closest('.row'); if (r0) setHot(r0.dataset.smi); });
  sc.addEventListener('focusout', (e) => { if (e.target.closest('.row')) setHot(null); });
  $('#sheet-root').addEventListener('click', (e) => {
    const cp = e.target.closest('[data-copytext]'); if (cp) return copyText(cp.dataset.copytext);
    const ck = e.target.closest('[data-check]'); if (ck) return checkSingle(ck.dataset.check);
    const rs = e.target.closest('[data-rs]'); if (rs) { state.routeStep = +rs.dataset.rs; return refreshRoute(); }
    if (e.target.closest('#rt-prev')) return stepRoute(-1); if (e.target.closest('#rt-next')) return stepRoute(1);
  });
  $('#view-methods').addEventListener('click', (e) => {
    const cp = e.target.closest('[data-copy]'); if (cp) return copyText($('#' + cp.dataset.copy).textContent);
    if (e.target.closest('#pl-nogeo')) { play.noGeo = !play.noGeo; return renderPlayground(); }
    if (e.target.closest('#pl-lip1')) { play.lipinski = lipTerm(1); return renderPlayground(); }
    if (e.target.closest('#pl-lip3')) { play.lipinski = lipTerm(3); return renderPlayground(); }
    if (e.target.closest('#pl-reset')) { Object.assign(play, { sig_sim: 0.9, geometry_sim: 0.8, qed: 0.8, lipinski: 0.66, noGeo: false }); renderPlayground(); }
  });
  $('#view-methods').addEventListener('input', (e) => { const r0 = e.target.closest('input[type=range]'); if (!r0) return; play[r0.id.slice(3)] = r0.value / 100; renderPlayground(); });
}

/* ── startup ── */
async function init() {
  applyTheme(store.get('ddp-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  state.eli5 = store.get('ddp-eli5') === '1'; applyEli();
  buildPlateShell(); bind(); renderModePill();
  const ex = await probeBackend();
  state.canLive = !!ex;
  if (ex) { state.mode = 'live'; state.examples = ex; }
  else { state.mode = 'demo'; await ensureSnapshot(); await loadExamples(); const s = state.snapshot; if (s && s.ok && s.data.references.length) selectRecorded(0, 0); }
  route(); renderAll();
  if (state.mode === 'live') { const q = new URLSearchParams(location.search).get('smiles'); if (q) { $('#ref-input').value = q; $('#ref-clear').hidden = false; state.ref.text = q; loadReference(q); } }
}
init();
