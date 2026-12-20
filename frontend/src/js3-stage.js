/* ═════════════ stage side: plate strip, status, hero, list, recorded result ═════════════ */
let uid = 0;
const runCands = () => (state.run ? state.run.candidates : []);
const rankOf = (c) => runCands().indexOf(c) + 1;
const isFailed = (c) => ['unmakeable', 'error'].includes(statusOf(c));
const counts = () => {
  const cs = runCands(); const r = state.run;
  const st = cs.map(statusOf);
  return {
    invented: r && r.response ? r.response.generated : null,
    ranked: cs.length,
    checked: st.filter((x) => ['makeable', 'unmakeable', 'error'].includes(x)).length,
    makeable: st.filter((x) => x === 'makeable').length,
    queued: st.filter((x) => x === 'queued' || x === 'checking').length,
  };
};
const passesFilter = (c) => {
  const s = statusOf(c);
  if (state.filter === 'checked') return ['makeable', 'unmakeable', 'error'].includes(s);
  if (state.filter === 'makeable') return s === 'makeable';
  return true;
};

/* ── anatomy chart: columns as wide as their weight, as tall as their value ── */
function anatomy(c, { animate = false } = {}) {
  const id = 'h' + (++uid);
  const W = 340, top = 34, H = 100, base = top + H;
  const ts = termList(c); let x = 0, cols = '';
  for (const tm of ts) {
    const w = tm.w * W, gap = 5, cx = x + gap / 2, cw = w - gap, mid = cx + cw / 2;
    if (tm.v == null) {
      cols += `<rect class="nc" x="${cx}" y="${top}" width="${cw}" height="${H}" rx="3"/>
        <text x="${mid}" y="${top + H / 2 - 4}" text-anchor="middle">not</text><text x="${mid}" y="${top + H / 2 + 12}" text-anchor="middle">computed</text>
        <text class="val" x="${mid}" y="${top - 8}" text-anchor="middle">–</text>`;
    } else {
      const h = clamp(tm.v, 0, 1) * H;
      cols += `<rect class="box" x="${cx}" y="${top}" width="${cw}" height="${H}" rx="3"/>
        <rect class="short" x="${cx}" y="${top}" width="${cw}" height="${H - h}" fill="url(#${id})"/>
        <rect class="fillr" x="${cx}" y="${base - h}" width="${cw}" height="${h}" ${animate ? 'style="transform:scaleY(0)" data-grow' : ''}/>
        <text class="val" x="${mid}" y="${top - 8}" text-anchor="middle">${f2(tm.v)}</text>`;
    }
    cols += `<text x="${mid}" y="${base + 17}" text-anchor="middle">${tm.name}</text><text class="wt" x="${mid}" y="${base + 32}" text-anchor="middle">${pct(tm.w)}%</text>`;
    x += w;
  }
  const yG = base - clamp(c.score, 0, 1) * H;
  const avg = weightedAvg(c);
  const yA = avg == null ? null : base - avg * H;
  const showAvg = yA != null && Math.abs(avg - c.score) >= 0.015;
  const label = `Score ${f3(c.score)}. ` + ts.map((t2) => `${t2.long} ${t2.v == null ? 'not computed' : f2(t2.v)}, weight ${pct(t2.w)} percent`).join('; ');
  return `<svg class="anat" viewBox="0 0 ${W} ${base + 40}" role="img" aria-label="${esc(label)}">
    <defs><pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" class="hatchline" style="opacity:.35"/></pattern></defs>
    ${cols}
    ${showAvg ? `<line class="am" x1="0" x2="${W}" y1="${yA}" y2="${yA}"/><g transform="translate(2,${yA - 22 >= top + 2 ? yA - 22 : yA + 5})"><rect class="tag" x="0" y="0" width="94" height="19" rx="3" style="stroke-dasharray:3 2"/><text class="tagt" x="7" y="13.5">average ${f2(avg)}</text></g>` : ''}
    <line class="gm" x1="0" x2="${W}" y1="${yG}" y2="${yG}"/>
    <g transform="translate(${W - 104},${yG - 22 >= top + 2 ? yG - 22 : yG + 5})"><rect class="tag" x="0" y="0" width="104" height="19" rx="3" style="fill:var(--ink)"/><text class="tagt" x="7" y="13.5" style="fill:var(--bg)">score ${f3(c.score)}</text></g>
  </svg>`;
}
function growBars(root) {
  const els = $$('[data-grow]', root); if (!els.length) return;
  requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((e, i) => { e.style.transition = `transform .9s var(--spring) ${i * 70}ms`; e.style.transform = 'scaleY(1)'; })));
}
function miniAnat(c) {
  const W = 54, H = 22; let x = 0, out = '';
  for (const tm of termList(c)) {
    const w = tm.w * W - 1.5;
    if (tm.v == null) out += `<rect class="n" x="${x + 0.5}" y="0.5" width="${w - 1}" height="${H - 1}"/>`;
    else { const h = Math.max(1, tm.v * H); out += `<rect class="o" x="${x + 0.5}" y="0.5" width="${w - 1}" height="${H - 1}"/><rect class="b" x="${x}" y="${H - h}" width="${w}" height="${h}"/>`; }
    x += tm.w * W;
  }
  return `<svg class="mini-anat" viewBox="0 0 ${W} ${H}" aria-hidden="true">${out}</svg>`;
}
function journeySVG(big = false) {
  const n = [6, 34, 62, 86];
  return `<svg class="journey${big ? ' journey-big' : ''}" viewBox="0 0 92 22" aria-hidden="true">
    <line class="jb" x1="${n[0]}" x2="${n[3]}" y1="11" y2="11"/>
    ${[0, 1, 2].map((i) => `<line class="jf jf${i + 1}" pathLength="1" x1="${n[i]}" x2="${n[i + 1]}" y1="11" y2="11"/>`).join('')}
    ${n.map((x, i) => `<circle class="jn n${i + 1}" cx="${x}" cy="11" r="4.5"/>`).join('')}
    <path class="jx jx3" d="M${n[2] - 2.4} 8.6l4.8 4.8M${n[2] + 2.4} 8.6l-4.8 4.8"/>
    <circle class="jh" cx="${n[3]}" cy="11" r="8"/>
  </svg>`;
}
const STAGE_NAMES = ['invented', 'ranked', 'checked', 'makeable'];
const journeyLabels = () => `<div class="journey-labels" aria-hidden="true">${STAGE_NAMES.map((x, i) => `<span style="${i === 0 ? 'left:0' : i === 3 ? 'right:0' : `left:${[6, 34, 62, 86][i] / 92 * 100}%;transform:translateX(-50%)`}">${x}</span>`).join('')}</div>`;

/* ── plate strip ── */
function buildPlateShell() {
  $('#plate-sec').innerHTML = `
    <div class="plate" id="plate">
      <ol class="stages" id="stages">
        <li><div class="stage" id="st-0"><span class="n" data-n>–</span><span class="l">Invented</span><span class="s" data-s>molecules from REINVENT4</span></div></li>
        <li><button type="button" class="stage" id="st-1" data-f="ranked" aria-pressed="false"><span class="n" data-n>–</span><span class="l">Ranked</span><span class="s" data-s>best by score</span></button></li>
        <li><button type="button" class="stage" id="st-2" data-f="checked" aria-pressed="false"><span class="n" data-n>–</span><span class="l">Checked</span><span class="s" data-s>for makeability</span></button></li>
        <li><button type="button" class="stage" id="st-3" data-f="makeable" aria-pressed="false"><span class="n" data-n>–</span><span class="l">Makeable</span><span class="s" data-s>winners</span></button></li>
      </ol>
      <div class="plate-body" id="plate-body"><div id="plate-svg-wrap"></div><div class="plate-empty" id="plate-empty"></div></div>
      <div class="plate-foot" aria-hidden="true">
        <span>Height = score</span>
        <span><svg width="16" height="16" viewBox="-8 -8 16 16"><circle r="5" fill="currentColor"/></svg>ranked</span>
        <span><svg width="20" height="20" viewBox="-11 -11 22 22"><circle r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><circle r="5" fill="currentColor"/></svg>makeable</span>
        <span><svg width="16" height="16" viewBox="-8 -8 16 16"><circle r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2" opacity=".6"/><path d="M-2.4 -2.4l4.8 4.8M2.4 -2.4l-4.8 4.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></svg>stopped</span>
      </div>
    </div>`;
  $('#stages').addEventListener('click', (e) => {
    const b = e.target.closest('button.stage'); if (!b) return;
    state.filter = state.filter === b.dataset.f ? null : b.dataset.f; if (state.filter === 'ranked') state.filter = null;
    renderStage(); renderList();
  });
}
let plateW = 0;
function renderPlate() {
  const wrap = $('#plate-svg-wrap'); if (!wrap) return;
  const W = Math.max(280, Math.round($('#plate-body').clientWidth || 320)), H = 150;
  const cs = runCands(), n = counts();
  // counts + stage buttons
  const vals = [n.invented, cs.length ? n.ranked : null, cs.length ? n.checked : null, cs.length ? n.makeable : null];
  vals.forEach((v, i) => { const el = $(`#st-${i} [data-n]`); if (v == null) { el.textContent = '–'; el._v = 0; } else countTo(el, v, { dec: 0, dur: 600 }); });
  const r = state.run;
  const sub = $('#st-2 [data-s]'); if (sub) sub.textContent = r && r.source === 'live' && r.phase !== 'done' ? `of the top ${CHECK_TOP}` : cs.length && n.checked ? `of ${cs.length} ranked` : 'for makeability';
  $('#st-1 [data-s]').textContent = cs.length ? `top ${cs.length} of ${n.invented ?? '?'} shown` : 'best by score';
  [1, 2, 3].forEach((i) => { const b = $(`#st-${i}`); const f = b.dataset.f; b.setAttribute('aria-pressed', String(f !== 'ranked' && state.filter === f)); });
  // drawing
  const maxS = cs.length ? Math.max(...cs.map((c) => c.score)) : 1;
  const ymax = Math.max(0.5, Math.ceil(maxS * 10) / 10);
  const padT = 14, padB = 12, ph = H - padT - padB, lane = W / 4;
  const yOf = (s) => padT + (1 - clamp(s / ymax, 0, 1)) * ph;
  let svg = $('svg.spots', wrap);
  if (!svg || plateW !== W) {
    plateW = W;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * ymax);
    svg = null;
    wrap.innerHTML = `<svg class="spots" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Plate: each dot is a candidate. Height is its score. It moves right as it passes each pipeline stage."><g id="plate-static">
      ${[1, 2, 3].map((i) => `<line class="lane" x1="${i * lane}" x2="${i * lane}" y1="0" y2="${H}"/>`).join('')}
      ${ticks.map((t0) => `<line class="grid" x1="0" x2="${W}" y1="${yOf(t0)}" y2="${yOf(t0)}"/><text x="4" y="${yOf(t0) - 3}">${t0.toFixed(2).replace(/0$/, '')}</text>`).join('')}
      </g><g id="plate-spots"></g></svg>`;
    svg = $('svg.spots', wrap);
  } else {
    // rescale the y grid when ymax changes
    const g = $('#plate-static', svg); const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * ymax);
    g.querySelectorAll('.grid,text').forEach((e) => e.remove());
    g.insertAdjacentHTML('beforeend', ticks.map((t0) => `<line class="grid" x1="0" x2="${W}" y1="${yOf(t0)}" y2="${yOf(t0)}"/><text x="4" y="${yOf(t0) - 3}">${t0.toFixed(2).replace(/0$/, '')}</text>`).join(''));
  }
  const layer = $('#plate-spots', svg); const R = 7;
  const laneOf = (c) => { const s = statusOf(c); return s === 'makeable' ? 3 : (s === 'unmakeable' || s === 'error') ? 2 : 1; };
  // dodge within lanes so spots never sit on top of each other
  const placed = [[], [], [], []], pos = new Map();
  [...cs].sort((a, b) => b.score - a.score).forEach((c) => {
    const L = laneOf(c), y = yOf(c.score), cx = L * lane + lane / 2, lim = lane / 2 - R - 2;
    let dx = 0; const tryOffs = [0, 15, -15, 30, -30, 45, -45]; let ok = false;
    for (const o of tryOffs) { if (Math.abs(o) > lim) continue; if (placed[L].every((p) => Math.hypot(p.x - (cx + o), p.y - y) >= 2 * R + 1)) { dx = o; ok = true; break; } }
    if (!ok) dx = tryOffs.filter((o) => Math.abs(o) <= lim)[placed[L].length % 3] || 0;
    placed[L].push({ x: cx + dx, y }); pos.set(c.smiles, { x: cx + dx, y, L });
  });
  const live = new Set(cs.map((c) => c.smiles));
  $$('.spot', layer).forEach((g) => { if (!live.has(g.dataset.smi)) g.remove(); });
  cs.forEach((c) => {
    let g = layer.querySelector(`.spot[data-smi="${CSS.escape(c.smiles)}"]`); const p = pos.get(c.smiles);
    if (!g) {
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'spot'); g.dataset.smi = c.smiles;
      g.innerHTML = `<circle class="ring" r="11"/><circle class="d" r="${R}"/><path class="xmark" d="M-3.5 -3.5l7 7M3.5 -3.5l-7 7"/>`;
      g.style.transform = `translate(${1 * lane + lane / 2}px,${yOf(0)}px)`; // start at the baseline, then rise
      layer.appendChild(g); g.getBoundingClientRect();
    }
    g.dataset.status = statusOf(c); g.dataset.hot = String(state.hot === c.smiles);
    g.dataset.dim = String(!!state.filter && !passesFilter(c));
    g.style.transform = `translate(${p.x}px,${p.y}px)`;
  });
  $('#plate-empty').textContent = cs.length ? '' : (r && ['inventing', 'rl'].includes(r.phase) ? 'Candidates will rise onto the plate when the server answers.' : 'Run the pipeline and candidates will rise onto this plate: height is score, and each stage they pass moves them one column right.');
  const lab = $('#plate-empty'); lab.style.alignItems = cs.length ? '' : 'center';
}
function renderStage() { renderPlate(); }

/* ── status bar: real counts where we have them, an honest estimate where we don't ── */
const fmtClock = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function renderStatus() {
  const box = $('#statusbar'), r = state.run;
  if (!r || r.phase === 'idle') { box.innerHTML = ''; box.style.display = 'none'; return; }
  box.style.display = '';
  const el = Date.now() - (r.started || Date.now());
  const n = counts();
  let html = '';
  if (r.phase === 'inventing' || r.phase === 'rl') {
    if (r.source === 'recorded') html = `<div class="top-row"><b>Replaying a recorded run…</b><span class="muted">sped up</span></div><div class="bar"><i style="width:30%"></i></div>`;
    else {
      const est = r.kind === 'rl' ? rlEstimateS(r.params.steps) : 10, p = clamp(el / 1000 / est, 0, 0.97);
      const stepEst = r.kind === 'rl' ? clamp(Math.floor((el / 1000 - RL.START_S) / RL.PER_STEP_S), 0, r.params.steps) : null;
      html = `<div class="top-row"><b>${r.kind === 'rl' ? `RL steering, about step ${stepEst} of ${r.params.steps}` : `Inventing ${r.params.num} molecules and scoring them`}</b><span class="muted">${fmtClock(el)} of about ${fmtClock(est * 1000)}</span></div>
        <div class="bar est" role="progressbar" aria-label="Estimated progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}"><i style="width:${p * 100}%"></i></div>
        <div class="hint">${r.kind === 'rl' ? 'The server only answers when the whole run is done, so the step count and bar are estimated from elapsed time (30 s start-up, about 4 s per step).' : 'Estimated from elapsed time: the server answers once, when it is finished.'} You can leave this page open.</div>`;
    }
  } else if (r.phase === 'checking') {
    const total = Object.keys(r.checks).length || CHECK_TOP, done = n.checked;
    html = `<div class="top-row"><b>Checking makeability: ${done} of ${total} done</b><span class="muted">about 9 s each</span></div>
      <div class="bar" role="progressbar" aria-label="Makeability checks" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
      <div class="hint">${eli() ? 'Looking for each recipe whose ingredients you can actually buy.' : 'AiZynthFinder searches backwards from each molecule for purchasable starting materials.'}</div>`;
  } else if (r.phase === 'done') {
    const took = r.source === 'recorded' ? (r.meta && r.meta.elapsed ? `recorded: took ${fmtClock(r.meta.elapsed * 1000)}` : 'recorded') : fmtClock((r.t1 || Date.now()) - r.started);
    html = `<div class="top-row"><b>${n.checked ? `${n.makeable} of ${n.checked} checked are makeable` : `${n.ranked} candidates ranked, none checked yet`}</b><span class="muted">${took}</span></div>
      <div class="hint">${n.checked && n.checked < n.ranked ? `${n.ranked - n.checked} are <b>not checked</b> (that is not the same as failed).` : n.checked ? '' : 'Open a candidate to check it, or run the whole pipeline.'}</div>`;
  } else if (r.phase === 'stopped') {
    html = `<div class="top-row"><b>You stopped waiting.</b></div><div class="hint">The server may still be working on that request, so wait a moment before starting another.</div>`;
  } else if (r.phase === 'error') {
    const e = r.error || {};
    html = `<div class="err" role="alert" style="margin:0;border:0;padding:0;background:none">${icon.warn}<div><b>${esc(e.title)}</b>${esc(e.body)}<div class="btns" style="margin-top:8px"><button class="btn sm" type="button" id="btn-retry">Try again</button></div></div></div>`;
  }
  box.innerHTML = html;
}

/* ── source banner ── */
function renderBanner() {
  const r = state.run, box = $('#source-banner');
  if (!r || r.source !== 'recorded') { box.innerHTML = ''; return; }
  const m = r.meta || {}, p = m.params || {};
  const when = m.recordedAt ? new Date(m.recordedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'unknown date';
  box.innerHTML = `<div class="banner"><b>Recorded run.</b> Saved from the real backend on ${esc(when)}${m.commit ? ` (commit <code>${esc(String(m.commit).slice(0, 7))}</code>)` : ''}${m.elapsed ? `, took ${fmtClock(m.elapsed * 1000)}` : ''}${p.num_steps ? `, ${p.num_steps} steps × batch ${p.batch_size}` : p.num ? `, ${p.num} requested` : ''}. Nothing here is computed in your browser.</div>`;
}

/* ── hero: the best current candidate ── */
function heroCandidate() {
  const cs = runCands(); if (!cs.length) return { c: null };
  const r = state.run, anyChecked = cs.some((c) => ['makeable', 'unmakeable', 'error'].includes(statusOf(c)));
  const mk = cs.filter((c) => statusOf(c) === 'makeable');
  if (mk.length) return { c: mk.sort((a, b) => b.score - a.score)[0], kind: 'makeable' };
  const pending = cs.filter((c) => !isFailed(c));
  if (anyChecked && r.phase === 'done' && !pending.some((c) => ['queued', 'checking'].includes(statusOf(c)))) {
    // checks finished; the checked ones all failed. Best unchecked one may still be shown, clearly labelled.
    const unchecked = cs.filter((c) => statusOf(c) === 'notchecked');
    if (unchecked.length) return { c: unchecked.sort((a, b) => b.score - a.score)[0], kind: 'unchecked-after-fail' };
    return { c: null, allFailed: true };
  }
  const best = pending.sort((a, b) => b.score - a.score)[0];
  return best ? { c: best, kind: ['queued', 'checking'].includes(statusOf(best)) ? 'checking' : 'unchecked' } : { c: null, allFailed: true };
}
function badgeFor(c) {
  const s = statusOf(c);
  if (s === 'makeable') return `<span class="badge fill">${icon.tick}Makeable</span>`;
  if (s === 'unmakeable') return `<span class="badge dash">${icon.cross}Not makeable</span>`;
  if (s === 'error') return `<span class="badge dash">${icon.warn}Check error</span>`;
  if (s === 'queued' || s === 'checking') return `<span class="badge dash">Being checked…</span>`;
  return `<span class="badge dash">Not checked yet</span>`;
}
function renderHero() {
  const box = $('#hero'), r = state.run;
  if (!r || (!r.candidates.length && !['error', 'stopped'].includes(r.phase))) {
    if (r && ['inventing', 'rl'].includes(r.phase)) { box.innerHTML = `<div class="hero-empty"><h2>Waiting for candidates</h2><p class="measure">The best one appears here as soon as the server returns its ranking.</p></div>`; state.heroShown = null; return; }
    box.innerHTML = `<div class="hero-empty"><h2>${state.mode === 'demo' ? 'Pick a recorded molecule' : 'No candidates yet'}</h2><p class="measure">${state.mode === 'demo' ? 'Choose a reference on the left to see what the pipeline made from it.' : 'Choose a reference molecule, then run the pipeline. The best candidate will appear here with a score you can take apart.'}</p></div>`;
    state.heroShown = null; return;
  }
  if (!r.candidates.length) { box.innerHTML = ''; return; }
  const { c, kind, allFailed } = heroCandidate();
  if (!c) {
    box.innerHTML = `<div class="hero-empty"><h2>No makeable candidate in this run</h2><p class="measure">${allFailed ? 'Every candidate that was checked stopped at the makeability step, so none is shown as a winner. They are listed below, greyed out, with the step where they stopped.' : ''} Try a different reference, or generate more.</p></div>`;
    state.heroShown = null; return;
  }
  const same = state.heroShown && state.heroShown.smiles === c.smiles;
  const kicker = kind === 'makeable' ? (eli() ? 'Best cookie we can actually bake' : 'Best makeable candidate') : kind === 'checking' ? 'Leading candidate, being checked' : kind === 'unchecked-after-fail' ? 'Best candidate not yet checked' : 'Best candidate by score';
  const next = nextSteps(c);
  box.innerHTML = `
    <div class="hero">
      <div class="hero-kicker"><span>${kicker} · #${rankOf(c)}</span>${badgeFor(c)}</div>
      <div class="hero-mol"><div class="mol" id="hero-mol"></div></div>
      <div class="hero-score"><span class="score-num" id="hero-num" aria-label="Score ${f3(c.score)}">${same ? f3(c.score) : '0.000'}</span><span class="score-cap">${eli() ? 'final mark, 0 to 1' : 'final score, 0 to 1 (weighted geometric mean)'}</span>
        </div>
      <div class="hero-journey" data-reach="${REACH[statusOf(c)]}" data-status="${statusOf(c)}" role="img" aria-label="Journey: ${esc(STATUS_TEXT[statusOf(c)][1])}">${journeySVG(true)}${journeyLabels()}</div>
      <div class="hero-chart" id="hero-chart">${anatomy(c, { animate: !same })}<p class="anat-note">Column width = weight. Height = value. Hatched = what that term gave up.${termList(c)[1].v == null ? ' 3D was not computed for this candidate.' : ''}</p></div>
      <p class="hero-words">${explain(c)}</p>
      <div class="hero-next"><span class="lbl">${eli() ? 'What to peek at next' : 'Look at next'}</span>${next}</div>
    </div>`;
  mountMol($('#hero-mol'), c.svg, { fam: true, label: `Best candidate drawing, pharmacophore features highlighted` });
  if (!same) { countTo($('#hero-num'), c.score, { dec: 3, dur: 1100 }); growBars(box); }
  state.heroShown = { smiles: c.smiles };
}
function nextSteps(c) {
  const out = [], cs = runCands(), s = statusOf(c);
  out.push(`<button type="button" class="btn sm" data-open="${esc(c.smiles)}">Take the score apart</button>`);
  const w = weakest(c);
  if (w && w.k === 'lipinski' && c.violations) out.push(`<button type="button" class="btn sm q" data-open="${esc(c.smiles)}" data-anchor="props">See which rule it breaks</button>`);
  if (s === 'notchecked' && state.mode === 'live' && !running()) out.push(`<button type="button" class="btn sm q" data-check="${esc(c.smiles)}">Check if it can be made</button>`);
  if (s === 'makeable') out.push(`<button type="button" class="btn sm q" data-open="${esc(c.smiles)}" data-anchor="route">Read the route</button>`);
  if (s === 'notchecked' && state.mode === 'demo') out.push('<span class="hint">Not checked in this recording.</span>');
  const nxt = cs.filter((x) => x !== c && !isFailed(x)).sort((a, b) => b.score - a.score)[0];
  if (nxt) out.push(`<button type="button" class="btn sm q" data-open="${esc(nxt.smiles)}">Next best: ${f3(nxt.score)}</button>`);
  return out.join('');
}

/* ── candidate list: tight rows, sticky group headers with subtotals ── */
const GROUPS = [
  { id: 'makeable', title: 'Makeable winners', test: (s) => s === 'makeable', desc: '' },
  { id: 'checking', title: 'Being checked', test: (s) => s === 'queued' || s === 'checking', desc: 'Waiting for the retrosynthesis search.' },
  { id: 'unchecked', title: 'Ranked, not checked', test: (s) => s === 'notchecked', desc: 'Only the top 5 are checked in the full pipeline. “Not checked” is not “failed”.' },
  { id: 'stopped', title: 'Stopped on the way', test: (s) => s === 'unmakeable' || s === 'error', desc: 'These did not clear the makeability step, so they never count as winners.' },
];
const rowEls = new Map(); let listSig = '';
function rowInner(c) {
  const s = statusOf(c), w = weakest(c), k = checkOf(c), res = k && k.result;
  let line = STATUS_TEXT[s][0];
  if (s === 'makeable') line = `makeable · ${res.n_steps} step${res.n_steps === 1 ? '' : 's'}${res.score != null ? ` · route ${f2(res.score)}` : ''}`;
  else if (s === 'notchecked' || s === 'queued' || s === 'checking') line = (s === 'notchecked' ? 'not checked' : STATUS_TEXT[s][0]) + (w ? ` · weakest: ${w.name} ${f2(w.v)}` : '');
  else if (s === 'unmakeable') line = `stopped: not makeable${w ? ` · weakest: ${w.name} ${f2(w.v)}` : ''}`;
  else if (s === 'error') line = 'stopped: check error';
  return `<span class="sc"><b>${f3(c.score)}</b>${miniAnat(c)}</span><span class="st" title="${esc(STATUS_TEXT[s][1])}">${esc(line)}</span>`;
}
function ensureRow(c) {
  let el = rowEls.get(c.smiles);
  if (!el) {
    el = document.createElement('div'); el.className = 'row'; el.tabIndex = 0; el.setAttribute('role', 'button'); el.dataset.smi = c.smiles;
    el.innerHTML = `<span class="rk"></span><span class="thumb"><div class="mol"></div></span><span class="mid"></span><span class="jwrap">${journeySVG()}</span>`;
    mountMol($('.thumb .mol', el), c.svg, { fam: true, label: '' });
    $('.thumb .mol', el).removeAttribute('role'); $('.thumb .mol', el).setAttribute('aria-hidden', 'true');
    rowEls.set(c.smiles, el);
  }
  return el;
}
const prevReach = new Map();
function renderList() {
  const box = $('#list'), r = state.run, cs = runCands();
  if (!r || !cs.length) {
    rowEls.clear(); listSig = ''; prevReach.clear();
    box.innerHTML = r && ['inventing', 'rl', 'checking'].includes(r.phase) ? '' : (r && r.phase === 'done' ? '<p class="empty-list">The server returned no valid candidates for this reference. Try a larger batch or a different molecule.</p>' : '');
    return;
  }
  const sorted = [...cs].sort((a, b) => b.score - a.score);
  const groups = GROUPS.map((g) => ({ ...g, items: sorted.filter((c) => g.test(statusOf(c)) && passesFilter(c)) })).filter((g) => g.items.length);
  const sig = groups.map((g) => g.id + ':' + g.items.map((c) => c.smiles).join(',')).join('|') + '|' + (state.filter || '');
  // patch rows
  sorted.forEach((c) => {
    const el = ensureRow(c), s = statusOf(c), reach = REACH[s];
    const was = prevReach.get(c.smiles);
    el.dataset.status = s; el.dataset.reach = reach; el.dataset.hot = String(state.hot === c.smiles);
    if (was != null && reach > was) { el.dataset.adv = 'true'; setTimeout(() => { el.dataset.adv = 'false'; }, 1000); }
    prevReach.set(c.smiles, reach);
    $('.rk', el).textContent = rankOf(c);
    $('.mid', el).innerHTML = rowInner(c);
    el.setAttribute('aria-label', `Rank ${rankOf(c)}, score ${f3(c.score)}, ${STATUS_TEXT[s][1]}. Open details.`);
  });
  if (sig !== listSig) {
    listSig = sig;
    const frag = document.createDocumentFragment();
    if (state.filter) { const p = document.createElement('p'); p.className = 'gdesc'; p.innerHTML = `Showing only <b>${state.filter === 'checked' ? 'checked' : 'makeable'}</b> candidates. <button type="button" class="chip" id="clear-filter" style="margin-left:6px;min-height:28px">Show all</button>`; frag.appendChild(p); }
    if (!groups.length) { const p = document.createElement('p'); p.className = 'empty-list'; p.textContent = state.filter === 'makeable' ? 'No makeable candidate yet.' : 'Nothing has been checked yet.'; frag.appendChild(p); }
    groups.forEach((g) => {
      const best = Math.max(...g.items.map((c) => c.score)), mean = g.items.reduce((a, c) => a + c.score, 0) / g.items.length;
      const h = document.createElement('div'); h.className = 'ghead'; h.dataset.g = g.id;
      h.innerHTML = `<h3>${g.title}</h3><span class="sub"><b>${g.items.length}</b> candidate${g.items.length > 1 ? 's' : ''} · best <b>${f3(best)}</b> · average ${f3(mean)}</span>`;
      frag.appendChild(h);
      if (g.desc) { const d = document.createElement('p'); d.className = 'gdesc'; d.textContent = g.desc; frag.appendChild(d); }
      g.items.forEach((c) => frag.appendChild(rowEls.get(c.smiles)));
    });
    box.replaceChildren(frag);
  }
  // dim rows hidden by filter is handled by omission; keep hot state in sync
}

/* ── the measured RL result, with its source ── */
const MEASURED = { reward: [0.19, 0.28], pattern: [0.83, 1.0], source: 'Repository README, Status → Step 3 “RL-steered generation”: “Measured effect: mean reward 0.19 → 0.28 over the run and top candidates reach 100% pattern match vs 83% unsteered.” Run settings are not stated there.' };
function renderRecorded() {
  const box = $('#recorded');
  const live = state.run && state.run.kind === 'rl' && state.run.response && state.run.response.rl_run;
  const lr = live && live.mean_reward_first_step != null ? live : null;
  const bestSig = lr ? Math.max(...state.run.candidates.map((c) => c.sig_sim)) : null;
  const slope = (a, b, label, fmt) => {
    const y = (v) => 112 - v * 90 / 0.4 * 0.4 * 2.2; // v in 0..~0.5 → pixels
    const ya = 118 - (a / 0.5) * 90, yb = 118 - (b / 0.5) * 90;
    return `<svg class="slope" viewBox="0 0 300 150" role="img" aria-label="${esc(label)}: ${fmt(a)} to ${fmt(b)}">
      <line x1="40" x2="40" y1="18" y2="118" stroke="var(--line2)"/><line x1="240" x2="240" y1="18" y2="118" stroke="var(--line2)"/>
      <line x1="40" y1="${ya}" x2="240" y2="${yb}" stroke="var(--ink)" stroke-width="3"/><circle cx="40" cy="${ya}" r="5" fill="var(--ink)"/><circle cx="240" cy="${yb}" r="5" fill="var(--ink)"/>
      <text class="big" x="46" y="${ya - 10}">${fmt(a)}</text><text class="big" x="236" y="${yb - 10}" text-anchor="end">${fmt(b)}</text>
      <text x="40" y="138" text-anchor="middle">first step</text><text x="240" y="138" text-anchor="middle">last step</text></svg>`;
  };
  const pair = (a, b) => `<svg class="pair" viewBox="0 0 300 150" role="img" aria-label="Pattern match of top candidates: ${pct(a)} percent unsteered, ${pct(b)} percent steered">
    ${[[a, 'unsteered', 40], [b, 'RL-steered', 170]].map(([v, l, x], i) => `<rect x="${x}" y="${118 - v * 92}" width="90" height="${v * 92}" fill="${i ? 'var(--ink)' : 'var(--bar)'}"/><rect x="${x}" y="26" width="90" height="92" fill="none" stroke="var(--line2)" stroke-dasharray="3 3"/><text class="big" x="${x + 45}" y="${118 - v * 92 - 8}" text-anchor="middle" style="fill:var(--ink)">${pct(v)}%</text><text x="${x + 45}" y="138" text-anchor="middle">${l}</text>`).join('')}</svg>`;
  box.innerHTML = `<div class="recorded">
    <h3>What steering did in a recorded run</h3>
    <p class="measure small muted" style="margin-top:2px">${eli() ? 'Training the dog with treats worked: the molecules matched the key better.' : 'Steering rewards the generator for matching the reference pattern while it generates.'}</p>
    <div class="rec-grid"><div><span class="field-label">Mean reward, over the run</span>${slope(...MEASURED.reward, 'Mean reward', (v) => v.toFixed(2))}</div>
    <div><span class="field-label">Pattern match of the top candidates</span>${pair(...MEASURED.pattern)}</div></div>
    <p class="rec-src"><b>Recorded result.</b> Source: ${esc(MEASURED.source)}</p>
    ${lr ? `<p class="rec-src" style="margin-top:6px"><b>This run</b> (${esc(state.run.source)}): mean reward ${f2(lr.mean_reward_first_step)} → ${f2(lr.mean_reward_last_step)} over ${lr.steps_run} steps in ${fmtClock(lr.elapsed_s * 1000)}; best pattern match among the ${state.run.candidates.length} shown ${pct(bestSig)}%.</p>` : ''}
  </div>`;
}

/* ── report bar ── */
function renderReportBar() {
  const box = $('#report-bar'), cs = runCands();
  box.hidden = !cs.length;
  if (!cs.length) { $('#print-report').innerHTML = ''; return; }
  const done = state.run && state.run.phase === 'done';
  box.innerHTML = `<b style="margin-right:6px">Ranked report</b><button type="button" class="btn sm" id="btn-csv">Download CSV</button><button type="button" class="btn sm q" id="btn-print">Print or save as PDF</button>${done ? '' : '<span class="hint">The report reflects what is finished so far.</span>'}`;
  buildPrintReport();
}

/* ── render orchestration ── */
function renderStageCol() { renderBanner(); renderPlate(); renderStatus(); renderHero(); renderList(); renderRecorded(); renderReportBar(); }
function renderLive() { renderPlate(); renderStatus(); renderHero(); renderList(); renderReportBar(); }
function renderModePill() {
  const p = $('#mode-pill');
  p.style.display = ''; p.className = 'pill';
  p.textContent = state.mode === 'live' ? 'Live backend' : state.mode === 'demo' ? 'Recorded runs' : 'Connecting…';
}
function renderAll() { renderModePill(); renderSrc(); renderRef(); renderRunPanel(); renderStageCol(); }
