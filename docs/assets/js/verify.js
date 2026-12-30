/* Verify page: wire the URL / paste inputs to the engine and render results. */

const PROFILE_KEY = 'skinmatch.profile.v1';

const SKIN_TYPE_LABELS = {
  dry: 'Dry', oily: 'Oily', combination: 'Combination',
  normal: 'Normal', sensitive: 'Sensitive',
};
const CONCERN_LABELS = {
  acne: 'acne', pigmentation: 'dark spots', aging: 'fine lines',
  dehydration: 'dehydration', redness: 'redness', texture: 'texture',
  dullness: 'dullness', barrier: 'barrier repair',
};
const SENSITIVITY_LABELS = {
  fragrance: 'fragrance', essentialOils: 'essential oils', alcohol: 'drying alcohol',
  sulfates: 'sulfates', silicones: 'silicones', parabens: 'parabens',
  nuts: 'nut derivatives', lanolin: 'lanolin',
};

/* A profile good enough to analyse against. Someone who skipped the
 * questionnaire still gets a general read rather than a dead end. */
const DEFAULT_PROFILE = {
  skinType: 'normal', concerns: [], sensitivities: [], currentActives: [],
  usesSunscreen: 'sometimes', acneProne: false, fungalAcne: false,
  eczema: false, pregnant: false, isDefault: true,
};

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw);
    return parsed && parsed.skinType ? parsed : { ...DEFAULT_PROFILE };
  } catch (_) {
    return { ...DEFAULT_PROFILE };
  }
}

const el = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ------------------------------------------------------------- banner */

function renderBanner(profile) {
  const banner = el('profile-banner');

  if (profile.isDefault) {
    banner.className = 'notice notice-warn';
    banner.innerHTML = `
      <strong>No skin profile yet.</strong>
      Without one you'll get a general ingredient read rather than an answer about your skin.
      <a href="profile.html">Answer six questions</a> to change that.`;
    return;
  }

  const bits = [`<strong>${escapeHtml(SKIN_TYPE_LABELS[profile.skinType] || profile.skinType)} skin</strong>`];
  if (profile.concerns?.length) {
    bits.push(`focused on ${profile.concerns.map((c) => escapeHtml(CONCERN_LABELS[c] || c)).join(', ')}`);
  }
  if (profile.sensitivities?.length) {
    bits.push(`avoiding ${profile.sensitivities.map((s) => escapeHtml(SENSITIVITY_LABELS[s] || s)).join(', ')}`);
  }
  if (profile.pregnant) bits.push('pregnancy-safe filtering on');
  if (profile.fungalAcne) bits.push('malassezia-safe filtering on');

  banner.className = 'notice';
  banner.innerHTML = `Checking against: ${bits.join(' · ')}. <a href="profile.html">Edit</a>`;
}

/* ------------------------------------------------------------- status */

function showStatus(html, spinning = false) {
  const box = el('status');
  box.hidden = false;
  box.innerHTML = spinning
    ? `<div class="row" style="gap:10px"><span class="spinner"></span><span>${html}</span></div>`
    : html;
}
function hideStatus() { el('status').hidden = true; }

/* ------------------------------------------------------------- render */

function renderFindings(items, iconClass, symbol) {
  return items.map((f) => `
    <div class="finding">
      <span class="icon ${iconClass}" aria-hidden="true">${symbol}</span>
      <p>${escapeHtml(f.text)}${f.severity === 'critical' ? '<span class="sev">important</span>' : ''}</p>
    </div>`).join('');
}

function renderIngredientRows(matched, profile) {
  return matched.map((m) => {
    const flagged = m.tags.some((t) =>
      ['fragrance', 'essential-oil', 'drying-alcohol', 'harsh-surfactant',
       'high-comedogenic', 'physical-scrub', 'high-ph'].includes(t))
      || (profile.pregnant && m.data.pregnancy === 'avoid');
    const star = !!m.data.strength || m.tags.includes('ceramide') || m.tags.includes('uv-filter');

    const chips = [];
    if (m.data.strength) chips.push(`<span class="chip chip-accent">${m.data.strength} active</span>`);
    if (m.data.comedogenic >= 3) chips.push(`<span class="chip chip-warn">comedogenic ${m.data.comedogenic}/5</span>`);
    if (m.data.pregnancy === 'avoid') chips.push('<span class="chip chip-bad">avoid in pregnancy</span>');
    if (m.data.pregnancySafe) chips.push('<span class="chip chip-accent">pregnancy-safe</span>');

    return `
      <div class="ing-row${flagged ? ' is-flagged' : star ? ' is-star' : ''}">
        <span class="name">${escapeHtml(titleCase(m.canonical))}
          <span class="muted tiny" style="font-weight:400">#${m.index + 1}</span>
        </span>
        <span class="fn">${escapeHtml(m.data.fn || '')}</span>
        ${m.data.note ? `<span class="note">${escapeHtml(m.data.note)}</span>` : ''}
        ${chips.length ? `<span class="note"><span class="chips">${chips.join('')}</span></span>` : ''}
      </div>`;
  }).join('');
}

function verdictBlurb(result, profile) {
  if (result.aiSummary) return result.aiSummary; // Gemini wrote this one, grounded in the matched ingredients
  const t = SKIN_TYPE_LABELS[profile.skinType]?.toLowerCase() || 'your';
  switch (result.verdict) {
    case 'good':
      return `The formula lines up well with ${t} skin and the concerns you listed, with nothing in it that should cause you trouble.`;
    case 'okay':
      return `Nothing here is wrong for ${t} skin, but it isn't especially targeted at what you said you want to improve either.`;
    case 'caution':
      return `There is something worth benefit here, but also at least one ingredient that is a poor fit for you. Read the conflicts before you buy.`;
    default:
      return `This formula contains ingredients that work against ${t} skin or against something you flagged. Worth looking for an alternative.`;
  }
}

function renderResults(result, meta, profile) {
  const box = el('results');
  const s = result.stats;

  const summaryChips = [
    s.isSunscreen ? '<span class="chip chip-accent">sunscreen</span>' : '',
    s.fragranceFree ? '<span class="chip chip-accent">fragrance-free</span>' : '<span class="chip chip-warn">contains fragrance</span>',
    `<span class="chip">${s.identified} of ${s.totalListed} ingredients recognised</span>`,
    s.activeCount ? `<span class="chip">${s.activeCount} active${s.activeCount > 1 ? 's' : ''}</span>` : '',
  ].filter(Boolean).join('');

  const confidenceNote = result.dataConfidence === 'high' ? '' : `
    <div class="notice ${result.dataConfidence === 'low' ? 'notice-bad' : 'notice-warn'}" style="margin-top:18px">
      <strong>Read this verdict loosely.</strong>
      We only recognised ${s.identified} of the ${s.totalListed} ingredients listed
      (${Math.round(result.coverage * 100)}%), so the picture is incomplete — the database
      doesn't yet cover everything, and the unrecognised ones could change the answer.
    </div>`;

  box.innerHTML = `
    <div class="verdict verdict-${result.verdict}">
      <div class="score">${result.score}<small>match</small></div>
      <div class="body">
        <h2>${escapeHtml(result.verdictLabel)}</h2>
        <p>${escapeHtml(verdictBlurb(result, profile))}</p>
      </div>
    </div>

    <div class="card" style="margin-top:18px">
      <h3 style="margin-bottom:6px">${escapeHtml(meta.productName)}</h3>
      <p class="small muted" style="margin-bottom:12px">
        ${meta.sourceLabel}${s.topFunctions.length ? ` · reads as a ${escapeHtml(s.topFunctions.slice(0, 3).join(' / '))} formula` : ''}
      </p>
      <div class="chips">
        ${meta.aiPowered
          ? `<span class="chip chip-accent">reasoned by ${escapeHtml(result.aiModel || 'Gemini')}</span>`
          : '<span class="chip">rule-based engine (no AI available right now)</span>'}
        ${summaryChips}
      </div>
      ${confidenceNote}
    </div>

    ${result.negatives.length ? `
      <div class="card">
        <h3>What works against you</h3>
        ${renderFindings(result.negatives, 'icon-neg', '!')}
      </div>` : ''}

    ${result.positives.length ? `
      <div class="card">
        <h3>What works for you</h3>
        ${renderFindings(result.positives, 'icon-pos', '✓')}
      </div>` : ''}

    ${result.conflicts.length ? `
      <div class="card">
        <h3>Routine conflicts</h3>
        ${renderFindings(result.conflicts, 'icon-flag', '⚡')}
      </div>` : ''}

    ${result.flags.length ? `
      <div class="card">
        <h3>Worth knowing</h3>
        ${renderFindings(result.flags, 'icon-flag', 'i')}
      </div>` : ''}

    ${result.concernHits.some((c) => c.status === 'not-addressed') ? `
      <div class="card">
        <h3>Concerns this product doesn't address</h3>
        <p class="small muted" style="margin-bottom:10px">
          Not a mark against it — no single product covers everything. Just worth knowing
          what you'd still need to cover elsewhere.
        </p>
        <div class="chips">
          ${result.concernHits.filter((c) => c.status === 'not-addressed')
            .map((c) => `<span class="chip">${escapeHtml(c.concern)}</span>`).join('')}
        </div>
      </div>` : ''}

    <div class="card">
      <h3>Ingredient by ingredient</h3>
      <p class="small muted" style="margin-bottom:14px">
        In the order declared on the label. That order is meaningful: regulations require
        descending order by weight down to 1%, so anything near the end is present in
        trace amounts no matter how prominently it is advertised.
      </p>
      <div class="ing-list">${renderIngredientRows(result.matched, profile)}</div>
      ${result.unknown.length ? `
        <details class="disclosure" style="margin-top:14px">
          <summary>${result.unknown.length} ingredient${result.unknown.length > 1 ? 's' : ''} we couldn't identify</summary>
          <div class="disclosure-body">
            <p class="small muted">
              Usually emulsifiers, texture agents or regional trade names. They are excluded
              from the score rather than counted against the product.
            </p>
            <div class="chips">
              ${result.unknown.map((u) => `<span class="chip">${escapeHtml(u)}</span>`).join('')}
            </div>
          </div>
        </details>` : ''}
    </div>

    <div class="notice" style="margin-top:20px">
      This reads the label, which is only part of the story. It cannot see concentrations,
      formulation quality, pH, or how a product actually feels on your face — and skin is
      individual enough that the only real test is patch-testing on your own jaw for a few
      days. Treat a reaction, or any persistent skin problem, as a reason to see a dermatologist.
    </div>`;

  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------- AI path */

const AI_TIMEOUT_MS = 12000;

/* Calls /api/verify with the already-matched, already-deterministic ingredient
 * facts (never raw page text — that stays local, see engine.js) and merges its
 * judgment-layer response onto the same shape renderResults() already expects.
 * Returns null on any failure so the caller falls back to the local engine
 * instead of leaving the visitor with a broken page. */
async function tryAiVerify(parsed, profile, productName) {
  const { matched, unknown, total } = matchIngredients(parsed);
  if (!matched.length) return null; // nothing to ground the model in; let local engine's empty-state handling take it

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        matched: matched.map((m) => ({ canonical: m.canonical, index: m.index, position: m.position, tags: m.tags, data: m.data })),
        unknown,
        profile,
        productName,
      }),
    });

    if (!res.ok) return null; // 503 (no key configured), 502 (Gemini failed), 400/405 — all just mean "use local"
    const ai = await res.json();

    const { coverage, dataConfidence } = computeConfidence(matched, total);
    return {
      verdict: ai.verdict, verdictLabel: ai.verdictLabel, score: ai.score,
      dataConfidence, coverage, matched, unknown,
      positives: ai.positives || [], negatives: ai.negatives || [],
      flags: ai.flags || [], conflicts: ai.conflicts || [],
      concernHits: (ai.concernsNotAddressed || []).map((c) => ({ concern: c, status: 'not-addressed' })),
      stats: computeStats(matched, total),
      aiSummary: ai.summary, aiModel: ai.model,
    };
  } catch (_) {
    return null; // network error, timeout, abort — fall back silently
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------- actions */

async function runAnalysis(parsed, meta, profile) {
  showStatus('Asking Gemini for a reasoned verdict…', true);

  const aiResult = await tryAiVerify(parsed, profile, meta.productName);
  if (aiResult) {
    hideStatus();
    renderResults(aiResult, { ...meta, aiPowered: true }, profile);
    return;
  }

  // Local engine always succeeds — it's pure JS with no network dependency —
  // so this is the guaranteed path when AI verification isn't available.
  const result = analyze(parsed, profile);
  hideStatus();
  renderResults(result, { ...meta, aiPowered: false }, profile);
}

async function checkUrl() {
  const profile = loadProfile();
  const url = el('product-url').value.trim();
  el('results').hidden = true;

  if (!url) {
    showStatus('<p style="margin:0">Paste a product link first.</p>');
    return;
  }
  if (!isValidUrl(url)) {
    showStatus('<p style="margin:0">That doesn\'t look like a web address. It should start with <code>https://</code>.</p>');
    return;
  }

  const btn = el('check-btn');
  btn.disabled = true;
  showStatus('Fetching the page…', true);

  try {
    const res = await fetchProductPage(url, (msg) => showStatus(escapeHtml(msg), true));

    if (!res.ok) {
      showStatus(`
        <h3 style="margin-top:0">Couldn't read the ingredient list from that page</h3>
        <p class="small">
          This is common and usually isn't your fault. Most retailers load ingredients with
          JavaScript after the page opens, block third-party readers outright, or hide the
          list behind a tab — and a static site like this one has no server to work around that.
        </p>
        <p class="small muted">What we tried:</p>
        <ul class="small muted" style="margin-top:0">
          ${res.attempts.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}
        </ul>
        <p class="small" style="margin-bottom:0">
          <strong>Paste the ingredient list instead</strong> — it is on the back of the box,
          or under "Ingredients" on the product page. That path is more reliable anyway,
          because the label you're holding is current and a scraped page may not be.
        </p>`);
      el('paste-panel').hidden = false;
      el('paste-area').focus();
      return;
    }

    runAnalysis(res.parsed, {
      productName: res.productName,
      sourceLabel: `Ingredients read from the page via ${escapeHtml(res.via)} · ${res.parsed.segments.length} listed`,
    }, profile);
  } catch (err) {
    showStatus(`<p style="margin:0">Something went wrong reading that page: ${escapeHtml(err.message)}. Try pasting the ingredient list instead.</p>`);
    el('paste-panel').hidden = false;
  } finally {
    btn.disabled = false;
  }
}

function checkPasted() {
  const profile = loadProfile();
  const raw = el('paste-area').value;
  el('results').hidden = true;

  const parsed = parsePastedList(raw);
  if (!parsed) {
    showStatus(`
      <p style="margin:0">
        Couldn't read that as an ingredient list. It needs to be comma-separated, with at
        least a few recognisable ingredient names — like
        <code>Aqua, Glycerin, Niacinamide, Phenoxyethanol</code>.
      </p>`);
    return;
  }

  const name = el('paste-name').value.trim();
  runAnalysis(parsed, {
    productName: name || 'Pasted ingredient list',
    sourceLabel: `Pasted by you · ${parsed.segments.length} ingredients listed`,
  }, profile);
}

/* ---------------------------------------------------------------- init */

document.addEventListener('DOMContentLoaded', () => {
  const profile = loadProfile();
  renderBanner(profile);

  el('check-btn').addEventListener('click', checkUrl);
  el('paste-check-btn').addEventListener('click', checkPasted);

  el('paste-toggle').addEventListener('click', () => {
    const panel = el('paste-panel');
    panel.hidden = !panel.hidden;
    if (!panel.hidden) el('paste-area').focus();
  });

  el('product-url').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); checkUrl(); }
  });

  // ?url= lets a result be linked or bookmarked
  const shared = new URLSearchParams(location.search).get('url');
  if (shared && isValidUrl(shared)) {
    el('product-url').value = shared;
    checkUrl();
  }
});
