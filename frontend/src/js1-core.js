/* ═════════════ core ═════════════ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const f2 = (v) => (v == null ? '–' : (+v).toFixed(2));
const f3 = (v) => (v == null ? '–' : (+v).toFixed(3));
const pct = (v) => Math.round(v * 100);

/* ── rules, exactly as in the repo ── */
const WEIGHTS = { sig_sim: 0.35, geometry_sim: 0.25, qed: 0.25, lipinski: 0.15 };
const TERMS = [
  { k: 'sig_sim', name: 'Pattern', long: 'Pattern match' },
  { k: 'geometry_sim', name: '3D', long: '3D geometry match' },
  { k: 'qed', name: 'QED', long: 'QED drug-likeness' },
  { k: 'lipinski', name: 'Lipinski', long: 'Lipinski rule of five' },
];
const FAMS = [
  { id: 'donor', label: 'H-bond donor', rgb: [0.2, 0.8, 0.4], smarts: ['[#7,#8;!H0]'], says: 'an N or O carrying at least one H' },
  { id: 'acceptor', label: 'H-bond acceptor', rgb: [0.9, 0.3, 0.3], smarts: ['[#8;H0;!$([#8-])]', '[nX2;H0]', '[NX3;H0;!$(N[C,S,P]=O)]'], says: 'neutral O with no H, pyridine-like N, amine N that is not an amide or nitro' },
  { id: 'aromatic_ring', label: 'Aromatic ring', rgb: [0.3, 0.5, 0.95], smarts: ['c1ccccc1'], says: 'a benzene-type ring' },
  { id: 'hydrophobe', label: 'Hydrophobe', rgb: [0.85, 0.65, 0.2], smarts: ['[c]1[c][c][c][c]1~[#6;!R]', '[#6;!R;!H0]~[#6;!R;!H0]'], says: 'greasy carbon: a ring with a side chain, or an open carbon chain' },
  { id: 'positive', label: 'Positive charge', rgb: [0.55, 0.35, 0.9], smarts: ['[+;!$([+1]~[-1])]'], says: 'a positively charged atom (not part of a +/− pair)' },
  { id: 'negative', label: 'Negative charge', rgb: [0.9, 0.5, 0.15], smarts: ['[-;!$([-1]~[+1])]'], says: 'a negatively charged atom (not part of a +/− pair)' },
];
const FAM_BY_ID = Object.fromEntries(FAMS.map((f) => [f.id, f]));
const FAM_RGB255 = FAMS.map((f) => ({ id: f.id, c: f.rgb.map((x) => Math.round(x * 255)) }));
const RL = { START_S: 30, PER_STEP_S: 4, MAX_STEPS: 45, DEFAULT_STEPS: 30, DEFAULT_BATCH: 64, MIN_BATCH: 8, MAX_BATCH: 128, TIMEOUT_S: 240 };
const GEOMETRY_TOP_N = 24;
const CHECK_TOP = 5;
const LIP = [
  { k: 'molecular_weight', test: (v) => v > 500, rule: 'Molecular weight ≤ 500', unit: 'g/mol', dec: 1 },
  { k: 'logp', test: (v) => v > 5, rule: 'LogP ≤ 5', unit: '', dec: 2 },
  { k: 'h_bond_donors', test: (v) => v > 5, rule: 'H-bond donors ≤ 5', unit: '', dec: 0 },
  { k: 'h_bond_acceptors', test: (v) => v > 10, rule: 'H-bond acceptors ≤ 10', unit: '', dec: 0 },
];
const lipTerm = (violations) => Math.max(0, 1 - 0.34 * violations);

/* ── copy: plain + "explain like I'm 5" (tone from docs/ELI5_PIPELINE.md) ── */
const COPY = {
  h1: ['From one molecule to candidates that can actually be made', 'Show the robots a cookie you love. Get back recipes you can really bake.'],
  lede: [
    'Pick a reference molecule. REINVENT4 invents look-alikes, each one is scored against the reference’s pharmacophore, and AiZynthFinder checks whether the best can be built from purchasable parts.',
    'One robot studies what makes your favourite cookie tasty. Another invents new cookies with the same tasty parts. A third checks you can buy the ingredients at the shop.',
  ],
  m_h1: ['How a candidate gets its number', 'How the robots mark each cookie'],
  m_lede: ['Everything on this site comes from the repository’s own code. This page states the exact rules, including the awkward ones.', 'These are the real marking rules. No secrets, and the awkward bits are included.'],
  m_geo_rule: ['A geometric mean means one weak term drags the whole score down. A molecule that matches the pattern perfectly but breaks several Lipinski rules still scores low.', 'A cookie that tastes perfect but is the size of a pizza still gets a low mark. One bad thing drags everything down.'],
  m_play: ['Move the four values. The solid line is the real score (weighted geometric mean). The dashed line is what a plain weighted average would say. The gap between them is the penalty for being weak somewhere.', 'Pull one slider down. Watch the solid line fall much further than the dashed one. That gap is the “one bad thing” penalty.'],
  m_geo: ['For each kind of feature pair (say donor to acceptor), every distance in the candidate is matched to the nearest distance in the reference, and the other way round. Each match earns Gaussian credit exp(−d²⁄2σ²) with σ = 1.5 Å, and the credits are averaged. A pair kind that exists on one side only earns 0 for that kind.', 'We measure how far apart the bumps are on your cookie and on the new cookie. Close distances earn full marks and far ones earn less, smoothly.'],
  m_build: ['AiZynthFinder works backwards from the molecule: which simpler pieces would make it, and which would make those, until everything left can be bought. It reports whether a route was found, the route score, the steps and the purchasable building blocks.', 'Like building a LEGO castle from a photo: work backwards until you only need bricks sold in a shop. If you get stuck on a brick nobody sells, that castle stays a dream.'],
  m_rl: ['Steering means the generator learns while it generates: molecules that match the reference pattern earn a reward, so later steps produce more of them.', 'Like training a dog with treats. Every good molecule earns a treat, so the dog does more of that.'],
  t_sig: ['How closely the mix of features (donors, acceptors, rings…) matches the reference. Counts only.', 'Does it have the same bumps and notches as the key you love?'],
  t_geo: ['How well the 3D distances between those features agree with the reference. Computed for the top 24 only.', 'Are the bumps the same distance apart?'],
  t_qed: ['RDKit’s 0–1 estimate of how drug-like the molecule looks.', 'Does it look like a real medicine?'],
  t_lip: ['1.0 minus 0.34 for each broken rule of five.', 'Is it small and simple enough to be swallowed and absorbed?'],
};
const eli = () => state.eli5;
const t = (k) => COPY[k][eli() ? 1 : 0];

/* ── global state ── */
const state = {
  mode: 'probing', // 'live' | 'demo' | 'probing'
  canLive: false,
  theme: 'light',
  eli5: false,
  fixture: false,
  snapshot: null, // { ok, data, error }
  examples: [],
  ref: { text: '', smiles: null, label: '', mol: null, ph: null, view: 'pattern', status: 'idle', error: '', focus: null },
  runCfg: { kind: 'plain', num: 100, steps: RL.DEFAULT_STEPS, batch: RL.DEFAULT_BATCH, top: 12 },
  run: null, // see newRun()
  recordedPick: null, // { refIdx, runIdx }
  filter: null, // null | 'ranked' | 'checked' | 'makeable'
  hot: null, // hovered candidate smiles
  heroShown: null,
  view: 'lab',
};
const newRun = (extra = {}) => ({
  kind: 'plain', source: 'live', phase: 'idle', started: 0, error: null, response: null, candidates: [], checks: {}, routeSvgs: {}, meta: null, abort: null, label: '', ...extra,
});

/* ── tiny helpers: toast, copy-to-clipboard, number count-up, spring ── */
let toastTimer;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2200); }
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copied'); } catch { toast('Copy failed: select the text instead'); } ta.remove();
  }
}
function countTo(el, to, { dec = 3, dur = 900, from } = {}) {
  if (!el) return;
  const start = from ?? el._v ?? 0; el._v = to;
  cancelAnimationFrame(el._raf);
  if (reduced() || start === to) { el.textContent = to.toFixed(dec); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = (start + (to - start) * e).toFixed(dec);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}
function spring({ from, to, v = 0, k = 260, c = 26, onUpdate, onDone }) {
  if (reduced()) { onUpdate(to); onDone && onDone(); return () => {}; }
  let x = from, vel = v, last = performance.now(), raf;
  const tick = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    vel += (-k * (x - to) - c * vel) * dt; x += vel * dt; onUpdate(x);
    if (Math.abs(x - to) < 0.4 && Math.abs(vel) < 8) { onUpdate(to); onDone && onDone(); return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/* ── backend: relative URLs so the same file works at "/" (FastAPI) and under a GitHub Pages sub-path ── */
const API_BASE = new URL('api/', document.baseURI);
async function api(path, { params, method = 'GET', body, signal } = {}) {
  const u = new URL(path, API_BASE);
  if (params) for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(u, { method, signal, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    const err = new Error('The backend is not reachable.'); err.net = true; throw err;
  }
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    const d = data && data.detail;
    const err = new Error(typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => x.msg).join('; ') : `Request failed (${res.status})`);
    err.status = res.status; throw err;
  }
  return data;
}

/* ── RDKit SVG: sanitise, make responsive, tag pharmacophore highlights by family colour ── */
const svgCache = new Map();
function cleanSvg(txt) {
  if (!txt) return '';
  if (svgCache.has(txt)) return svgCache.get(txt);
  let out = '';
  try {
    const doc = new DOMParser().parseFromString(txt.replace(/<\?xml[^>]*\?>/, ''), 'image/svg+xml');
    const svg = doc.documentElement;
    if (svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('bad svg');
    const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
    if (!svg.getAttribute('viewBox') && w && h) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('focusable', 'false');
    svg.querySelectorAll('script,foreignObject').forEach((n) => n.remove());
    for (const n of svg.querySelectorAll('*')) for (const a of [...n.attributes]) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name);
    out = new XMLSerializer().serializeToString(svg);
  } catch { out = ''; }
  svgCache.set(txt, out); return out;
}
function tagFamilies(root) {
  for (const n of root.querySelectorAll('ellipse,circle,path,rect')) {
    const m = getComputedStyle(n).fill.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!m) continue;
    const c = [+m[1], +m[2], +m[3]];
    const hit = FAM_RGB255.find((f) => f.c.every((v, i) => Math.abs(v - c[i]) <= 4));
    if (hit) n.setAttribute('data-fam', hit.id);
  }
}
/** Put a molecule drawing into `el` (a .mol element). Returns false if there is nothing to draw. */
function mountMol(el, svgText, { fam = false, label = 'Molecule drawing' } = {}) {
  if (!el) return false;
  const s = cleanSvg(svgText);
  el.classList.add('mol');
  if (!s) { el.innerHTML = ''; return false; }
  el.innerHTML = s; el.setAttribute('role', 'img'); el.setAttribute('aria-label', label);
  if (fam) tagFamilies(el);
  return true;
}
const molHTML = (svgText, cls = '') => `<div class="mol ${cls}" aria-hidden="true">${cleanSvg(svgText)}</div>`;

/* ── scoring helpers (all derived from the numbers the backend returned) ── */
function termList(c) {
  return TERMS.map((tm) => ({ ...tm, w: WEIGHTS[tm.k], v: c[tm.k] == null ? null : +c[tm.k] }));
}
function weakest(c) {
  // the term that costs the most in the weighted product: w * -ln(v)
  let best = null;
  for (const tm of termList(c)) {
    if (tm.v == null) continue;
    const cost = tm.w * -Math.log(Math.max(tm.v, 1e-6));
    if (!best || cost > best.cost) best = { ...tm, cost };
  }
  return best && best.cost > 0.02 ? best : null;
}
function weightedAvg(c) {
  const ts = termList(c);
  if (ts.some((x) => x.v == null)) return null;
  return ts.reduce((s, x) => s + x.w * x.v, 0);
}
function lipBreaks(c) {
  const p = c.props || {};
  return LIP.filter((r) => p[r.k] != null && r.test(p[r.k])).map((r) => ({ ...r, value: p[r.k] }));
}
function explain(c) {
  const e = eli();
  const ts = termList(c);
  const sig = ts[0].v, geo = ts[1].v, qed = ts[2].v, lip = ts[3].v;
  const breaks = lipBreaks(c);
  const parts = [];
  parts.push(e ? `It has <strong>${pct(sig)}%</strong> of the reference’s bumps and notches` : `It matches the reference pattern <strong>${pct(sig)}%</strong>`);
  parts.push(geo == null ? (e ? 'we did not measure the distances between them' : '3D geometry was not computed') : (e ? `the distances between them match <strong>${pct(geo)}%</strong>` : `its 3D layout matches <strong>${pct(geo)}%</strong>`));
  parts.push(e ? `it looks <strong>${f2(qed)}</strong> like a real medicine` : `QED drug-likeness is <strong>${f2(qed)}</strong>`);
  let s = parts.slice(0, -1).join(', ') + (e ? ' and ' : ', and ') + parts.at(-1) + '. ';
  if (c.violations === 0) s += e ? 'It is small and simple enough, so Lipinski gives it full marks. ' : 'It passes all four Lipinski rules. ';
  else {
    const what = breaks.map((b) => (b.k === 'molecular_weight' ? `weight ${f2(b.value).replace(/\.00$/, '')}` : b.k === 'logp' ? `LogP ${f2(b.value)}` : b.k === 'h_bond_donors' ? `${b.value} donors` : `${b.value} acceptors`)).join(', ');
    s += e ? `But it breaks <strong>${c.violations}</strong> size rule${c.violations > 1 ? 's' : ''} (${what}), so Lipinski drops to <strong>${f2(lip)}</strong>. ` : `It breaks <strong>${c.violations}</strong> Lipinski rule${c.violations > 1 ? 's' : ''} (${what}), so the Lipinski term is <strong>${f2(lip)}</strong>. `;
  }
  const w = weakest(c);
  const avg = weightedAvg(c);
  const gap = avg == null ? null : avg - c.score;
  if (w && (gap == null || gap >= 0.01)) {
    s += e ? `The weakest part is <strong>${w.name}</strong> (${f2(w.v)}). Because the marks are multiplied, it drags the final score to <strong>${f3(c.score)}</strong>` : `Weakest link: <strong>${w.long}</strong> (${f2(w.v)}). Because the terms multiply, it holds the score at <strong>${f3(c.score)}</strong>`;
    s += gap != null ? (e ? ` instead of ${f2(avg)}.` : ` instead of the ${f2(avg)} a plain weighted average would give.`) : '.';
  } else s += (e ? 'Nothing drags it down much, so the final mark is ' : 'No single term drags it down noticeably. Final score ') + `<strong>${f3(c.score)}</strong>.`;
  if (ts[1].v == null) s += e ? ' (This score skips the distance mark, so compare it carefully with scores that include it.)' : ' This score uses three of the four terms, so it is not directly comparable with scores that include 3D.';
  return s;
}

/* ── candidate status model ── */
function checkOf(c) { return state.run && state.run.checks[c.smiles]; }
function statusOf(c) {
  const k = checkOf(c);
  if (!k) return 'notchecked';
  if (k.status === 'done') return k.result && k.result.buildable ? 'makeable' : 'unmakeable';
  return k.status; // queued | checking | error
}
const REACH = { notchecked: 2, queued: 2, checking: 2, makeable: 4, unmakeable: 3, error: 3 };
const STATUS_TEXT = {
  makeable: ['makeable', 'Makeable'], unmakeable: ['not makeable', 'Not makeable: no complete route to purchasable parts was found'], error: ['check error', 'Check error: the check could not finish'],
  notchecked: ['not checked', 'Not checked'], queued: ['queued', 'Waiting to be checked'], checking: ['checking…', 'Being checked now'],
};
