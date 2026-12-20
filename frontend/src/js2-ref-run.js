/* ═════════════ reference panel, source switch, run panel, run orchestration ═════════════ */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const icon = {
  tick: '<svg class="tick" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg>',
  cross: '<svg class="cross" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  warn: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5l8 14H2z"/><path d="M10 8v4M10 14.2v.1"/></svg>',
  arrow: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13h17M15 7l6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M5 3l10 6-10 6z"/></svg>',
  stop: '<svg viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="10" height="10" rx="1"/></svg>',
};
const flagFixture = (d) => { if (d && d._test_fixture) { state.fixture = true; $('#fixture-bar').hidden = false; } };

/* ── data source: live backend or recorded snapshot ── */
async function probeBackend() {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 3500);
  try { const d = await api('examples', { signal: ctl.signal }); clearTimeout(to); flagFixture(d); return Array.isArray(d) ? d : (d && Array.isArray(d.examples) ? d.examples : null); }
  catch { clearTimeout(to); return null; }
}
async function ensureSnapshot() {
  if (state.snapshot) return state.snapshot;
  try {
    const res = await fetch(new URL('snapshot.json', document.baseURI), { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status === 404 ? 'missing' : `HTTP ${res.status}`);
    const data = await res.json();
    if (data.schema !== 1 || !Array.isArray(data.references)) throw new Error('unreadable');
    flagFixture(data);
    state.snapshot = { ok: true, data };
  } catch (e) { state.snapshot = { ok: false, error: e.message }; }
  return state.snapshot;
}
async function loadExamples() {
  if (state.mode === 'live') {
    const ex = await probeBackend();
    state.examples = ex || [];
  } else {
    const s = await ensureSnapshot();
    state.examples = s.ok ? s.data.references.map((r) => ({ label: r.label, smiles: r.molecule.smiles })) : [];
  }
}
async function setMode(m) {
  if (m === state.mode || (m === 'live' && !state.canLive)) return;
  stopRun(true);
  state.mode = m; state.run = null; state.filter = null; state.recordedPick = null;
  state.ref = { text: '', smiles: null, label: '', mol: null, ph: null, view: 'pattern', status: 'idle', error: '', focus: null };
  $('#ref-input').value = '';
  await loadExamples();
  if (m === 'demo') { const s = await ensureSnapshot(); if (s.ok && s.data.references.length) selectRecorded(0, 0); }
  renderAll();
}
function renderSrc() {
  const box = $('#src-seg');
  box.innerHTML = `
    <button type="button" role="radio" aria-checked="${state.mode === 'live'}" data-m="live" ${state.canLive ? '' : 'aria-disabled="true" title="The backend is not reachable from this page"'} style="${state.canLive ? '' : 'opacity:.45;cursor:not-allowed'}">Live backend</button>
    <button type="button" role="radio" aria-checked="${state.mode === 'demo'}" data-m="demo">Recorded runs</button>`;
}

/* ── reference: live preview while typing ── */
function looksLikeSmiles(s) {
  if (/\[[^\]]+\]/.test(s)) return true;
  if (/\d/.test(s)) return true;
  if (/[=#$@%/\\()]/.test(s)) return true;
  if (/\s/.test(s)) return false;
  if (/^[^a-z]+$/.test(s)) return true;
  return false; // lowercase letters → looks like a name
}
let refReq = 0, refCtl = null, refTimer = null;
function onRefInput() {
  const text = $('#ref-input').value;
  $('#ref-clear').hidden = !text;
  clearTimeout(refTimer);
  state.ref.text = text.trim();
  if (!state.ref.text) { state.ref = { ...state.ref, smiles: null, status: 'idle', error: '', mol: null, ph: null, label: '' }; refStatus(''); renderRef(); renderRunPanel(); return; }
  if (state.mode === 'demo') { refTimer = setTimeout(() => matchRecorded(state.ref.text), 250); return; }
  refTimer = setTimeout(() => loadReference(state.ref.text), looksLikeSmiles(state.ref.text) ? 350 : 800);
}
function refStatus(msg, cls = '') { const el = $('#ref-status'); el.textContent = msg; el.style.color = cls === 'bad' ? 'var(--ink)' : ''; el.style.fontWeight = cls === 'bad' ? '600' : ''; }
async function loadReference(text) {
  const id = ++refReq; if (refCtl) refCtl.abort(); refCtl = new AbortController(); const signal = refCtl.signal;
  state.ref.status = 'loading'; renderRef(); renderRunPanel();
  try {
    let smiles = text, label = '';
    if (!looksLikeSmiles(text)) {
      refStatus(`Looking up “${text}” on PubChem…`);
      const r = await api('resolve', { params: { name: text }, signal });
      smiles = r.smiles; label = r.label || text;
    }
    refStatus('Drawing…');
    const [mol, ph] = await Promise.all([api('molecule', { params: { smiles }, signal }), api('pharmacophore', { params: { smiles } , signal }).catch((e) => { if (e.name === 'AbortError') throw e; return null; })]);
    if (id !== refReq) return;
    flagFixture(mol);
    Object.assign(state.ref, { smiles: mol.props.name || smiles, label, mol, ph, view: 'pattern', status: 'ok', error: '' });
    refStatus(label ? `Resolved “${label}” from PubChem.` : 'Valid molecule.');
    history.replaceState(null, '', `?smiles=${encodeURIComponent(state.ref.smiles)}${location.hash}`);
  } catch (e) {
    if (e.name === 'AbortError' || id !== refReq) return;
    state.ref.status = 'error'; state.ref.error = e.message; state.ref.smiles = null;
    refStatus(e.net ? 'The backend is not reachable. Is the app running? See Methods → Run it yourself.' : (e.status === 404 ? `Couldn’t find “${text}” on PubChem. Try a SMILES instead.` : e.message), 'bad');
  }
  renderRef(); renderRunPanel(); renderStatus();
}
function matchRecorded(text) {
  const s = state.snapshot; if (!s || !s.ok) return;
  const q = text.toLowerCase();
  const idx = s.data.references.findIndex((r) => r.label.toLowerCase() === q || r.molecule.smiles === text || (r.input || '') === text);
  if (idx >= 0) { selectRecorded(idx, 0); renderAll(); refStatus(`Showing the recorded run for ${s.data.references[idx].label}.`); }
  else { state.ref.status = 'idle'; refStatus('Recorded mode can only show molecules saved in the snapshot. Pick one of the chips, or run the app locally to try any molecule (see Methods).'); renderRef(); }
}
function selectRecorded(refIdx, runIdx) {
  const s = state.snapshot; if (!s || !s.ok) return;
  const r = s.data.references[refIdx]; if (!r) return;
  stopRun(true);
  state.recordedPick = { refIdx, runIdx };
  state.ref = { text: r.label, smiles: r.molecule.smiles, label: r.label, mol: r.molecule, ph: r.pharmacophore || null, view: 'pattern', status: 'ok', error: '', focus: null };
  $('#ref-input').value = r.label; $('#ref-clear').hidden = false;
  const rec = (r.runs || [])[runIdx];
  state.run = rec ? recordedToRun(rec, s.data, true) : null;
}
function recordedToRun(rec, snap, complete) {
  const resp = rec.response || {};
  const run = newRun({
    kind: rec.mode === 'rl' ? 'rl' : 'plain', source: 'recorded', phase: complete ? 'done' : 'inventing', response: resp,
    candidates: complete ? (resp.candidates || []) : [], routeSvgs: rec.route_svgs || {}, label: rec.label || '',
    meta: { recordedAt: rec.recorded_at, elapsed: rec.elapsed_s, params: rec.params || {}, commit: snap.source && snap.source.commit, exportedAt: snap.exported_at, rec },
  });
  if (complete) for (const [smi, r] of Object.entries(rec.buildability || {})) run.checks[smi] = r.error ? { status: 'error', result: r, message: r.error } : { status: 'done', result: r };
  return run;
}

/* ── reference preview ── */
function propsRows(p) {
  const rows = LIP.map((r) => {
    const v = p[r.k]; const bad = r.test(v);
    return `<dt>${esc(r.rule.replace(/ ≤.*/, ''))}</dt><dd class="rule"><span>${(+v).toFixed(r.dec)}${r.unit ? ' ' + r.unit : ''}</span><span title="${esc(r.rule)}">${bad ? icon.cross : icon.tick}<span class="sr">${bad ? 'breaks' : 'passes'} ${esc(r.rule)}</span></span></dd>`;
  });
  rows.splice(2, 0, `<dt>TPSA (polar surface)</dt><dd>${(+p.tpsa).toFixed(1)} Å²</dd>`);
  return rows.join('');
}
function renderRef() {
  const box = $('#ref-preview'), r = state.ref;
  renderExamples();
  if (state.mode === 'demo' && state.snapshot && !state.snapshot.ok) {
    box.innerHTML = `<div class="hero-empty" style="margin:14px 0 0;padding:16px"><h3 style="margin-bottom:6px">No recorded runs yet</h3><p class="small">This site has no <code>snapshot.json</code> (${esc(state.snapshot.error)}). Recorded mode replays real saved runs, so there is nothing to show until you export one from your backend:</p><div class="cmd"><pre>python scripts/export_snapshot.py --base http://localhost:8080 --out site/snapshot.json</pre></div></div>`;
    return;
  }
  if (!r.mol) { box.innerHTML = r.status === 'loading' ? '<div class="mol-empty prev-mol" style="margin-top:14px;max-width:340px">Drawing…</div>' : ''; return; }
  const p = r.mol.props, ph = r.ph;
  const stale = r.status === 'error' || r.status === 'loading';
  const viewPattern = !!(r.view === 'pattern' && ph && ph.svg_highlighted);
  const sig = (ph && ph.signature) || {};
  const legend = FAMS.filter((f) => sig[f.id]).map((f) => `<button type="button" class="fam" data-f="${f.id}" aria-pressed="${r.focus === f.id}"><i class="fam-sw"></i>${esc(f.label)} × ${sig[f.id]}</button>`).join('');
  const violations = LIP.filter((x) => x.test(p[x.k])).length;
  box.innerHTML = `
    <div class="prev" style="${stale ? 'opacity:.45' : ''}">
      <div>
        <div class="prev-mol" id="ref-mol" data-focus="${r.focus || ''}"></div>
        ${ph ? `<div class="seg block" role="radiogroup" aria-label="Drawing style" id="ref-view" style="margin-top:8px"><button type="button" role="radio" aria-checked="${viewPattern}" data-v="pattern">Pattern</button><button type="button" role="radio" aria-checked="${!viewPattern}" data-v="plain">Plain</button></div>` : '<p class="hint" style="margin-top:8px">The pattern view could not be drawn for this molecule.</p>'}
        ${legend ? `<div class="fam-legend" role="group" aria-label="Pharmacophore features: hover or focus to highlight">${legend}</div>` : ''}
      </div>
      <div>
        <dl class="props">
          <dt>Molecular weight</dt><dd class="rule"><span>${(+p.molecular_weight).toFixed(1)} g/mol</span><span>${LIP[0].test(p.molecular_weight) ? icon.cross : icon.tick}</span></dd>
          <dt>LogP (oil-loving)</dt><dd class="rule"><span>${(+p.logp).toFixed(2)}</span><span>${LIP[1].test(p.logp) ? icon.cross : icon.tick}</span></dd>
          <dt>TPSA (polar surface)</dt><dd>${(+p.tpsa).toFixed(1)} Å²</dd>
          <dt>H-bond donors</dt><dd class="rule"><span>${p.h_bond_donors}</span><span>${LIP[2].test(p.h_bond_donors) ? icon.cross : icon.tick}</span></dd>
          <dt>H-bond acceptors</dt><dd class="rule"><span>${p.h_bond_acceptors}</span><span>${LIP[3].test(p.h_bond_acceptors) ? icon.cross : icon.tick}</span></dd>
        </dl>
        <p class="verdict">${violations === 0 ? (eli() ? 'Small and simple enough: <b>all four size rules pass</b>, so the Lipinski term is 1.00.' : '<b>Passes all four Lipinski rules</b>, so its Lipinski term would be 1.00.') : `<b>Breaks ${violations} Lipinski rule${violations > 1 ? 's' : ''}</b>, so its Lipinski term would be ${lipTerm(violations).toFixed(2)}.`}</p>
        ${ph ? distancesHTML(ph) : ''}
      </div>
    </div>`;
  mountMol($('#ref-mol'), viewPattern ? ph.svg_highlighted : r.mol.svg, { fam: viewPattern, label: `Reference molecule${r.label ? ' ' + r.label : ''}` });
  $('#ref-mol').classList.add('mol');
}
function distancesHTML(ph) {
  if (!ph.has_3d) return '<p class="hint" style="margin-top:12px">A 3D shape could not be built for this molecule, so feature distances are unavailable.</p>';
  const ds = ph.distances || [];
  if (!ds.length) return '';
  const dot = (id) => `<i class="dot fam-sw" style="background:var(--fam-${id === 'aromatic_ring' ? 'aromatic' : id})"></i>`;
  return `<details class="dist"><summary>Feature distances (Å), the closest ${ds.length}</summary><ul>${ds.map((d) => { const a = d.a.split('#')[0], b = d.b.split('#')[0]; return `<li>${dot(a)}${esc(FAM_BY_ID[a]?.label || a)} ↔ ${dot(b)}${esc(FAM_BY_ID[b]?.label || b)}<b style="margin-left:auto">${d.angstrom} Å</b></li>`; }).join('')}</ul></details>`;
}
function renderExamples() {
  const box = $('#examples');
  if (!state.examples.length) { box.innerHTML = ''; return; }
  box.innerHTML = state.examples.map((e, i) => `<button type="button" class="chip" data-i="${i}" ${state.ref.smiles === e.smiles ? 'aria-current="true"' : ''}>${esc(e.label)}</button>`).join('');
}

/* ── run panel ── */
function stepperHTML({ id, label, sub, min, max, value, unit = '' }) {
  return `<div class="stepper"><div><span class="lbl">${label}</span><span class="sub">${sub}</span></div>
    <div class="step-ctl" role="group" aria-label="${esc(label)}">
      <button type="button" data-step="${id}" data-d="-1" aria-label="Decrease ${esc(label)}" ${value <= min ? 'disabled' : ''}>−</button>
      <output id="out-${id}" aria-live="polite">${value}${unit}</output>
      <button type="button" data-step="${id}" data-d="1" aria-label="Increase ${esc(label)}" ${value >= max ? 'disabled' : ''}>+</button>
    </div></div>`;
}
const rlEstimateS = (steps) => RL.START_S + steps * RL.PER_STEP_S;
const fmtDur = (s) => (s < 90 ? `${Math.round(s)} s` : `${(s / 60).toFixed(1)} min`);
function running() { return state.run && ['inventing', 'rl', 'checking'].includes(state.run.phase) && state.run.source === 'live'; }
function renderRunPanel() {
  const box = $('#run-panel'), cfg = state.runCfg, r = state.ref;
  if (state.mode === 'demo') {
    const s = state.snapshot;
    if (!s || !s.ok) { box.innerHTML = '<p class="hint">Nothing to replay yet.</p>'; return; }
    const ref = state.recordedPick ? s.data.references[state.recordedPick.refIdx] : null;
    const runs = ref ? ref.runs || [] : [];
    if (!ref) { box.innerHTML = '<p class="hint">Pick a recorded molecule above.</p>'; return; }
    if (!runs.length) { box.innerHTML = `<p class="hint">No run was recorded for ${esc(ref.label)}. Pick another molecule.</p>`; return; }
    box.innerHTML = `
      <p class="small muted measure">Recorded mode shows real results saved from the backend. Nothing is computed in your browser.</p>
      <div class="chips" role="radiogroup" aria-label="Recorded runs" style="margin:10px 0 14px">${runs.map((x, i) => `<button type="button" class="chip" role="radio" aria-checked="${state.recordedPick.runIdx === i}" aria-pressed="${state.recordedPick.runIdx === i}" data-run="${i}">${x.mode === 'rl' ? 'RL-steered' : 'Plain'} · ${esc(runShort(x))}</button>`).join('')}</div>
      <div class="btns"><button type="button" class="btn" id="btn-replay">${icon.play}Replay this run</button></div>
      <p class="hint" style="margin-top:8px">Replay is sped up. The numbers are exactly as saved.</p>`;
    return;
  }
  const busy = running();
  const ok = r.status === 'ok';
  const est = cfg.kind === 'rl' ? rlEstimateS(cfg.steps) : 10;
  box.innerHTML = `
    <div class="seg block" role="radiogroup" aria-label="Generation mode" id="kind-seg">
      <button type="button" role="radio" aria-checked="${cfg.kind === 'plain'}" data-k="plain" ${busy ? 'disabled' : ''}>Plain</button>
      <button type="button" role="radio" aria-checked="${cfg.kind === 'rl'}" data-k="rl" ${busy ? 'disabled' : ''}>RL-steered</button>
    </div>
    <p class="hint" style="margin:8px 0 6px">${cfg.kind === 'rl' ? (eli() ? 'The robot learns while it invents: good molecules earn treats.' : 'REINVENT4 is fine-tuned <em>during</em> generation, rewarded for matching the reference pattern.') : (eli() ? 'The robot invents freely, then we mark every molecule afterwards.' : 'REINVENT4 samples freely, then every molecule is scored afterwards.')}</p>
    ${cfg.kind === 'plain'
      ? stepperHTML({ id: 'num', label: 'Molecules to invent', sub: 'about 10 s for 100', min: 10, max: 500, value: cfg.num })
      : stepperHTML({ id: 'steps', label: 'RL steps', sub: `default ${RL.DEFAULT_STEPS}, limit ${RL.MAX_STEPS}`, min: 1, max: RL.MAX_STEPS, value: cfg.steps }) + stepperHTML({ id: 'batch', label: 'Batch size', sub: 'molecules per step', min: RL.MIN_BATCH, max: RL.MAX_BATCH, value: cfg.batch })}
    <p class="hint" style="margin:6px 0 12px">${cfg.kind === 'rl' ? `Estimated run time <b>${fmtDur(est)}</b> (about ${RL.START_S} s start-up plus ${RL.PER_STEP_S} s per step on one CPU core). The backend refuses long runs: 200 steps would take about 14 min.` : `Estimated about <b>${fmtDur(est)}</b>.`} Then the top ${CHECK_TOP} are checked for makeability, about 9 s each.</p>
    <div class="btns">
      ${busy ? `<button type="button" class="btn" id="btn-stop">${icon.stop}Stop waiting</button>` : `<button type="button" class="btn" id="btn-run" ${ok ? '' : 'disabled'}>${icon.play}Run whole pipeline</button><button type="button" class="btn q" id="btn-invent" ${ok ? '' : 'disabled'}>Invent only</button>`}
    </div>
    ${!ok && !busy ? `<p class="hint" style="margin-top:8px">${r.status === 'error' ? 'Fix the reference molecule first.' : 'Choose a reference molecule first.'}</p>` : ''}`;
}
function runShort(x) {
  const p = x.params || {};
  return x.mode === 'rl' ? `${p.num_steps || '?'} steps × ${p.batch_size || '?'}` : `${p.num || (x.response && x.response.generated) || '?'} invented`;
}
function stepCfg(id, d) {
  const c = state.runCfg;
  if (id === 'num') c.num = clamp(c.num + d * 10, 10, 500);
  if (id === 'steps') c.steps = clamp(c.steps + d, 1, RL.MAX_STEPS);
  if (id === 'batch') c.batch = clamp(c.batch + d * 8, RL.MIN_BATCH, RL.MAX_BATCH);
  renderRunPanel();
}

/* ── running ── */
let ticker = null;
const startTicker = () => { clearInterval(ticker); ticker = setInterval(renderStatus, 250); };
const stopTicker = () => { clearInterval(ticker); ticker = null; };
function stopRun(silent) {
  const run = state.run;
  if (run && run.abort) run.abort.abort();
  if (run && running()) {
    run.phase = response_ok(run) ? 'done' : 'stopped';
    for (const [k, v] of Object.entries(run.checks)) if (v.status === 'queued' || v.status === 'checking') delete run.checks[k];
    run.t1 = Date.now();
  }
  stopTicker();
  if (!silent) renderAll();
}
const response_ok = (run) => !!run.response;
function friendly(e) {
  if (e.net) return { title: 'The backend is not reachable', body: 'Is the app running? Start it with the commands in Methods → Run it yourself, or switch to Recorded runs.' };
  if (e.status === 503) return { title: 'The server can’t do that right now', body: e.message };
  if (e.status === 422) return { title: 'The server rejected the request', body: e.message };
  return { title: 'Something went wrong', body: e.message };
}
async function runLive(check) {
  const ref = state.ref; if (ref.status !== 'ok' || running()) return;
  const cfg = state.runCfg;
  const run = (state.run = newRun({ kind: cfg.kind, source: 'live', phase: cfg.kind === 'rl' ? 'rl' : 'inventing', started: Date.now(), label: ref.label || ref.smiles, params: { ...cfg } }));
  run.abort = new AbortController(); state.filter = null;
  startTicker(); renderAll();
  try {
    const params = cfg.kind === 'rl' ? { reference: ref.smiles, num_steps: cfg.steps, batch_size: cfg.batch, top: cfg.top } : { reference: ref.smiles, num: cfg.num, top: cfg.top };
    const data = await api(cfg.kind === 'rl' ? 'generate_rl' : 'generate', { params, signal: run.abort.signal });
    if (state.run !== run) return;
    flagFixture(data);
    run.response = data; run.candidates = data.candidates || []; run.tGen = Date.now();
    run.phase = check ? 'checking' : 'done';
    renderAll();
    if (check && run.candidates.length) await checkTop(run, CHECK_TOP);
    if (state.run !== run) return;
    run.phase = 'done';
  } catch (e) {
    if (state.run !== run) return;
    if (e.name === 'AbortError') run.phase = run.response ? 'done' : 'stopped';
    else { run.phase = 'error'; run.error = friendly(e); }
  } finally {
    if (state.run === run) { run.t1 = Date.now(); stopTicker(); renderAll(); }
  }
}
async function checkTop(run, n) {
  const targets = run.candidates.slice(0, n);
  targets.forEach((c) => { run.checks[c.smiles] = { status: 'queued' }; });
  renderAll();
  let i = 0;
  const worker = async () => {
    while (i < targets.length) {
      const c = targets[i++];
      if (state.run !== run || run.abort.signal.aborted) return;
      await checkOne(run, c, run.abort.signal);
    }
  };
  await Promise.all([worker(), worker()]); // the backend keeps a pool of 2 workers
}
async function checkOne(run, c, signal) {
  run.checks[c.smiles] = { status: 'checking' }; renderLive();
  try {
    const d = await api('buildability', { method: 'POST', body: { smiles: [c.smiles] }, signal });
    if (state.run !== run) return;
    const r = d.results[0];
    run.checks[c.smiles] = r.error ? { status: 'error', result: r, message: r.error } : { status: 'done', result: r };
  } catch (e) {
    if (e.name === 'AbortError') { delete run.checks[c.smiles]; return; }
    run.checks[c.smiles] = { status: 'error', message: e.message };
  }
  if (state.run === run) renderLive();
  if (state.run === run && state.sheet) refreshSheet();
}
async function replayRecorded() {
  const s = state.snapshot, pick = state.recordedPick; if (!s || !s.ok || !pick) return;
  const rec = (s.data.references[pick.refIdx].runs || [])[pick.runIdx]; if (!rec) return;
  stopRun(true);
  const run = (state.run = recordedToRun(rec, s.data, false));
  state.filter = null; run.started = Date.now(); run.phase = 'inventing'; run.replaying = true;
  renderAll();
  await sleep(rec.mode === 'rl' ? 1800 : 900);
  if (state.run !== run) return;
  run.candidates = (rec.response || {}).candidates || []; run.phase = 'checking'; renderAll();
  const entries = Object.entries(rec.buildability || {});
  for (const [smi] of entries) run.checks[smi] = { status: 'queued' };
  renderAll();
  for (const [smi, r] of entries) {
    if (state.run !== run) return;
    run.checks[smi] = { status: 'checking' }; renderLive(); await sleep(650);
    if (state.run !== run) return;
    run.checks[smi] = r.error ? { status: 'error', result: r, message: r.error } : { status: 'done', result: r }; renderLive();
  }
  run.phase = 'done'; run.replaying = false; run.t1 = Date.now(); renderAll();
}
