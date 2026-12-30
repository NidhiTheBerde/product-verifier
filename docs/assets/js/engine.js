/* Ingredient-list parser and skin-profile matching engine.
 *
 * Runs entirely in the browser — there is no server, so everything here has to
 * work from the page text alone plus the bundled knowledge base.
 */

/* ------------------------------------------------------------------ parsing */

const INCI_HINT = /(yl\b|ate\b|acid\b|extract\b|oil\b|glycol\b|ceramide|alcohol\b|gum\b|water|aqua|oxide\b|ether\b|one\b|ol\b|ene\b|ium\b|seed\b|leaf\b|root\b|butter\b|ferment|peg-|ci \d{5}|sodium|potassium|glyceryl|parfum|fragrance)/i;

function normalize(s) {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')          // drop parentheticals: "(and)", "(shea)"
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\d+(\.\d+)?\s*%/g, ' ')     // drop percentages
    .replace(/\*+/g, ' ')                 // organic-certification asterisks
    .replace(/[^a-z0-9/,.\- ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,]+$/, '');
}

/* How INCI-like does this comma-separated run look? 0..1 */
function scoreChunk(segments) {
  if (segments.length < 4) return 0;
  let plausible = 0;
  for (const seg of segments) {
    const s = normalize(seg);
    if (!s || s.length < 2 || s.length > 70) continue;
    const words = s.split(' ').length;
    if (words > 7) continue;                       // prose, not an ingredient
    if (lookup(s) || INCI_HINT.test(s)) plausible++;
  }
  return plausible / segments.length;
}

/* Pull the ingredient list out of arbitrary page text.
 * Returns { segments, confidence, source } or null. */
function parseIngredients(text) {
  if (!text) return null;

  // Reader services hand back markdown, and retailers link individual
  // ingredients to glossary pages. Flatten "[PETROLATUM](https://…)" to
  // "PETROLATUM" first — otherwise normalize() strips the bracketed label as a
  // parenthetical and the ingredient vanishes from the list entirely.
  const cleaned = text
    .replace(/\r/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')        // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')       // links -> their text
    .replace(/\*\*([^*]+)\*\*/g, '$1')             // bold
    .replace(/_([^_]+)_/g, '$1');                  // italics

  const candidates = [];

  /* 1. Explicitly labelled lists — by far the most reliable signal. */
  const labelRe = /(?:^|\n|\s)(?:full\s+)?ingredients?(?:\s+list)?\s*[:\-–—]\s*/gi;
  let m;
  while ((m = labelRe.exec(cleaned)) !== null) {
    const after = cleaned.slice(m.index + m[0].length, m.index + m[0].length + 4000);
    // stop at a blank line followed by a non-list line, or a markdown heading
    const stop = after.search(/\n\s*\n|\n#{1,6}\s|\n\s*(?:how to use|directions|benefits|reviews|shipping|key benefits)\b/i);
    const body = stop > 40 ? after.slice(0, stop) : after.slice(0, 1600);
    candidates.push({ body, boost: 0.25, source: 'labelled "Ingredients" section' });
  }

  /* 2. Unlabelled runs — some retailers dump the list into a bare paragraph. */
  for (const block of cleaned.split(/\n\s*\n/)) {
    if ((block.match(/,/g) || []).length >= 6 && block.length < 4000) {
      candidates.push({ body: block, boost: 0, source: 'comma-separated ingredient block' });
    }
  }

  let best = null;
  for (const c of candidates) {
    const segments = c.body
      .replace(/\n/g, ', ')
      .split(/[,;•·]|\s+•\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const score = scoreChunk(segments) + c.boost;
    if (score > 0.45 && (!best || score > best.score || segments.length > best.segments.length * 1.6)) {
      best = { segments, score: Math.min(score, 1), source: c.source };
    }
  }

  if (!best) return null;

  const seen = new Set();
  const segments = [];
  for (const raw of best.segments) {
    const norm = normalize(raw);
    if (!norm || norm.length < 2 || norm.split(' ').length > 7) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    segments.push({ raw: raw.trim(), norm });
  }

  return segments.length >= 3
    ? { segments, confidence: best.score, source: best.source }
    : null;
}

/* ----------------------------------------------------------------- matching */

let ALIAS_MAP = null;
function buildAliasMap() {
  ALIAS_MAP = new Map();
  for (const [canonical, data] of Object.entries(INGREDIENTS)) {
    ALIAS_MAP.set(canonical, canonical);
    for (const a of data.aliases || []) ALIAS_MAP.set(a.toLowerCase(), canonical);
  }
}

function lookup(norm) {
  if (!ALIAS_MAP) buildAliasMap();
  if (ALIAS_MAP.has(norm)) return ALIAS_MAP.get(norm);

  for (const ex of MATCH_EXCEPTIONS) {
    if (ex.pattern.test(norm)) return ex.canonical;
  }

  // Longest-key substring match, so "sodium hyaluronate crosspolymer" still
  // resolves and short keys never pre-empt longer, more specific ones.
  let bestKey = null;
  for (const key of ALIAS_MAP.keys()) {
    if (key.length < 5) continue;
    if (norm.includes(key) && (!bestKey || key.length > bestKey.length)) bestKey = key;
  }
  return bestKey ? ALIAS_MAP.get(bestKey) : null;
}

/* ----------------------------------------------------------------- analysis */

/* Position in an INCI list is a real signal: regulations require descending
 * order by weight down to 1%, after which order is arbitrary. */
function positionWeight(index, total) {
  const pct = index / Math.max(total, 1);
  if (pct < 0.2) return { label: 'high', factor: 1.0 };
  if (pct < 0.5) return { label: 'mid', factor: 0.7 };
  return { label: 'low', factor: 0.4 };
}

const SKIN_TYPE_RULES = {
  dry: {
    good: ['humectant', 'occlusive', 'ceramide', 'barrier-support', 'emollient', 'soothing'],
    bad: ['drying-alcohol', 'harsh-surfactant', 'high-ph', 'physical-scrub', 'astringent'],
    wants: 'lipids and humectants that hold water in',
  },
  oily: {
    good: ['sebum-regulating', 'niacinamide', 'exfoliant-bha', 'acne-active', 'humectant'],
    bad: ['high-comedogenic', 'occlusive'],
    wants: 'lightweight hydration and sebum control without heavy occlusives',
  },
  combination: {
    good: ['humectant', 'niacinamide', 'barrier-support', 'sebum-regulating'],
    bad: ['high-comedogenic', 'harsh-surfactant', 'drying-alcohol'],
    wants: 'balanced hydration that does not overload the T-zone',
  },
  normal: {
    good: ['humectant', 'antioxidant', 'barrier-support', 'uv-filter'],
    bad: ['harsh-surfactant', 'high-ph', 'physical-scrub'],
    wants: 'maintenance — antioxidants, sun protection, steady hydration',
  },
  sensitive: {
    good: ['soothing', 'barrier-support', 'ceramide', 'gentle-active', 'humectant', 'uv-filter-mineral'],
    bad: ['fragrance', 'essential-oil', 'drying-alcohol', 'harsh-surfactant', 'physical-scrub', 'irritant-potential', 'contact-allergen', 'high-ph'],
    wants: 'short, fragrance-free formulas built around barrier repair',
  },
};

const CONCERN_RULES = {
  acne: {
    good: ['acne-active', 'exfoliant-bha', 'sebum-regulating', 'niacinamide', 'antibacterial', 'retinoid'],
    bad: ['high-comedogenic'],
    label: 'acne / breakouts',
  },
  aging: { good: ['retinoid', 'anti-aging', 'antioxidant', 'peptide', 'exfoliant-aha', 'uv-filter'], bad: [], label: 'fine lines & firmness' },
  pigmentation: { good: ['brightening', 'pigmentation', 'vitamin-c', 'vitamin-c-derivative', 'niacinamide', 'uv-filter', 'visible-light-protection'], bad: [], label: 'dark spots & uneven tone' },
  redness: { good: ['soothing', 'rosacea-friendly', 'barrier-support', 'uv-filter-mineral', 'exfoliant-pha'], bad: ['fragrance', 'essential-oil', 'drying-alcohol', 'irritant-potential', 'physical-scrub', 'exfoliant-aha'], label: 'redness & rosacea' },
  dehydration: { good: ['humectant', 'barrier-support', 'ceramide', 'occlusive', 'nmf'], bad: ['drying-alcohol', 'harsh-surfactant'], label: 'dehydration' },
  texture: { good: ['exfoliant-aha', 'exfoliant-bha', 'exfoliant-pha', 'retinoid', 'keratolytic-mild'], bad: ['physical-scrub'], label: 'rough texture & pores' },
  barrier: { good: ['ceramide', 'barrier-support', 'soothing', 'occlusive', 'humectant', 'ceramide-precursor'], bad: ['exfoliant-aha', 'exfoliant-bha', 'retinoid', 'drying-alcohol', 'fragrance', 'harsh-surfactant', 'physical-scrub', 'irritant-potential'], label: 'damaged moisture barrier' },
  dullness: { good: ['brightening', 'vitamin-c', 'vitamin-c-derivative', 'exfoliant-aha', 'antioxidant'], bad: [], label: 'dullness' },
};

const SENSITIVITY_RULES = {
  fragrance: { tags: ['fragrance', 'essential-oil'], label: 'fragrance / essential oils' },
  alcohol: { tags: ['drying-alcohol'], label: 'drying alcohol' },
  essentialOils: { tags: ['essential-oil'], label: 'essential oils' },
  sulfates: { tags: ['harsh-surfactant'], label: 'harsh sulfates' },
  silicones: { tags: ['silicone'], label: 'silicones' },
  parabens: { tags: ['paraben'], label: 'parabens' },
  nuts: { tags: [], label: 'nut-derived ingredients', names: ['argan oil', 'shea butter', 'almond', 'walnut shell powder', 'avocado oil'] },
  lanolin: { tags: [], label: 'lanolin', names: ['lanolin'] },
};

/* Matching is pure ingredient-database lookup — no profile involved, no
 * judgment, nothing an LLM would do any better. Both the local rule engine and
 * the AI-assisted path (which sends these grounded facts to Gemini rather than
 * asking it to recall ingredient science from memory) share this step. */
function matchIngredients(parsed) {
  const total = parsed.segments.length;
  const matched = [];
  const unknown = [];

  parsed.segments.forEach((seg, i) => {
    const canonical = lookup(seg.norm);
    if (!canonical) {
      unknown.push(seg.raw);
      return;
    }
    const data = INGREDIENTS[canonical];
    matched.push({
      canonical, data, raw: seg.raw, index: i,
      position: positionWeight(i, total),
      tags: data.tags || [],
    });
  });

  return { matched, unknown, total };
}

function analyze(parsed, profile) {
  const { matched, unknown, total } = matchIngredients(parsed);
  const has = (tag) => matched.filter((m) => m.tags.includes(tag));
  const positives = [];
  const negatives = [];
  const flags = [];
  let score = 50;

  /* --- skin type ------------------------------------------------------- */
  const typeRule = SKIN_TYPE_RULES[profile.skinType] || SKIN_TYPE_RULES.normal;
  for (const tag of typeRule.good) {
    const hits = has(tag);
    if (!hits.length) continue;
    const weight = Math.max(...hits.map((h) => h.position.factor));
    score += 6 * weight;
    positives.push({
      kind: 'skin-type',
      text: `Contains ${listNames(hits)} — ${describeTag(tag)}, which is what ${profile.skinType} skin needs.`,
      ingredients: hits.map((h) => h.canonical),
    });
  }
  const seenBadSets = new Set();
  for (const tag of typeRule.bad) {
    // Position normally discounts an ingredient low in the list, but some
    // categories do harm at any concentration — an abrasive particle is abrasive
    // wherever it sits, baking soda shifts pH either way, and fragrance allergy
    // is triggered by traces. Those are not discounted by position.
    const POSITION_INDEPENDENT = ['fragrance', 'essential-oil', 'physical-scrub', 'high-ph', 'contact-allergen'];
    const hits = has(tag).filter((h) => h.position.factor > 0.5 || POSITION_INDEPENDENT.includes(tag));
    if (!hits.length) continue;

    // Fragrance matches 'fragrance', 'contact-allergen' and 'irritant-potential'
    // all at once; without this the user reads the same complaint three times.
    const signature = dedupe(hits).map((h) => h.canonical).sort().join('|');
    if (seenBadSets.has(signature)) continue;
    seenBadSets.add(signature);

    const weight = Math.max(...hits.map((h) => h.position.factor));
    score -= 9 * weight;
    negatives.push({
      kind: 'skin-type',
      text: `${listNames(hits)} ${agree(hits, 'is', 'are')} a poor match for ${profile.skinType} skin — ${describeTag(tag)}.`,
      ingredients: hits.map((h) => h.canonical),
      severity: weight > 0.8 ? 'high' : 'medium',
    });
  }

  /* --- harsh regardless of skin type -------------------------------------
   * These were previously caught only through the per-type `bad` lists, which
   * meant a cleanser full of SLS, baking soda and crushed walnut shell scored
   * as merely "caution" for oily skin, since oily's list only guards against
   * comedogenic and occlusive ingredients. Nothing here is good for anyone. */
  const UNIVERSALLY_HARSH = {
    'physical-scrub': 'abrasive particles tear the stratum corneum regardless of skin type',
    'high-ph': 'this pushes skin pH well outside the range its barrier enzymes need',
    'harsh-surfactant': 'this strips skin lipids aggressively whatever your skin type',
  };
  for (const [tag, why] of Object.entries(UNIVERSALLY_HARSH)) {
    if ((typeRule.bad || []).includes(tag)) continue; // already counted above
    const hits = has(tag);
    if (!hits.length) continue;
    score -= 10;
    negatives.push({
      kind: 'harsh',
      text: `${listNames(hits)} — ${why}.`,
      ingredients: hits.map((h) => h.canonical),
      severity: 'medium',
    });
  }

  /* --- concerns --------------------------------------------------------- */
  const concernHits = [];
  for (const concern of profile.concerns || []) {
    const rule = CONCERN_RULES[concern];
    if (!rule) continue;
    const addressing = matched.filter((m) => rule.good.some((t) => m.tags.includes(t)));
    const working = matched.filter((m) => rule.bad.some((t) => m.tags.includes(t)));
    if (addressing.length) {
      score += Math.min(addressing.length * 4, 12);
      concernHits.push({ concern: rule.label, status: 'addressed', ingredients: addressing.map((h) => h.canonical) });
      positives.push({
        kind: 'concern',
        text: `Targets your "${rule.label}" concern via ${listNames(addressing)}.`,
        ingredients: addressing.map((h) => h.canonical),
      });
    } else {
      concernHits.push({ concern: rule.label, status: 'not-addressed', ingredients: [] });
    }
    if (working.length) {
      score -= Math.min(working.length * 5, 15);
      negatives.push({
        kind: 'concern',
        text: `${listNames(working)} ${agree(working, 'works', 'work')} against "${rule.label}".`,
        ingredients: working.map((h) => h.canonical),
        severity: 'medium',
      });
    }
  }

  /* --- declared sensitivities are hard rules, not score nudges ---------- */
  for (const sens of profile.sensitivities || []) {
    const rule = SENSITIVITY_RULES[sens];
    if (!rule) continue;
    let hits = matched.filter((m) => rule.tags.some((t) => m.tags.includes(t)));
    if (rule.names) hits = hits.concat(matched.filter((m) => rule.names.some((n) => m.canonical.includes(n) || m.raw.toLowerCase().includes(n))));
    hits = dedupe(hits);
    if (hits.length) {
      score -= 22;
      negatives.push({
        kind: 'sensitivity',
        text: `You flagged ${rule.label} as a sensitivity, and this product contains ${listNames(hits)}.`,
        ingredients: hits.map((h) => h.canonical),
        severity: 'high',
      });
    }
  }

  /* --- acne-prone comedogenicity ---------------------------------------- */
  if (profile.acneProne) {
    const comedo = matched.filter((m) => (m.data.comedogenic || 0) >= 3 && m.position.factor > 0.4);
    if (comedo.length) {
      score -= comedo.length * 6;
      negatives.push({
        kind: 'comedogenic',
        text: `${listNames(comedo)} ${agree(comedo, 'carries', 'carry')} a comedogenicity rating of 3+ and ${agree(comedo, 'sits', 'sit')} high enough in the list to matter. Ratings are weak evidence, but worth knowing on acne-prone skin.`,
        ingredients: comedo.map((h) => h.canonical),
        severity: 'medium',
      });
    }
  }

  /* --- fungal acne / Malassezia ----------------------------------------- */
  if (profile.fungalAcne) {
    const feeders = matched.filter((m) => m.tags.includes('malassezia-feeding') || (m.tags.includes('plant-oil') && !m.tags.includes('malassezia-safe')) || m.tags.includes('fatty-acid'));
    if (feeders.length) {
      score -= 15;
      negatives.push({
        kind: 'fungal',
        text: `${listNames(feeders)} can feed Malassezia. If you get fungal acne (malassezia folliculitis), this is a likely trigger.`,
        ingredients: feeders.map((h) => h.canonical),
        severity: 'high',
      });
    } else {
      positives.push({ kind: 'fungal', text: 'No obvious Malassezia-feeding esters, polysorbates, or fatty acids detected.', ingredients: [] });
    }
  }

  /* --- pregnancy --------------------------------------------------------- */
  if (profile.pregnant) {
    const avoid = matched.filter((m) => m.data.pregnancy === 'avoid');
    const caution = matched.filter((m) => m.data.pregnancy === 'caution');
    if (avoid.length) {
      score -= 40;
      negatives.push({
        kind: 'pregnancy',
        text: `${listNames(avoid)} ${agree(avoid, 'is', 'are')} conventionally avoided during pregnancy and breastfeeding. Confirm with your doctor or midwife before using this.`,
        ingredients: avoid.map((h) => h.canonical),
        severity: 'critical',
      });
    }
    if (caution.length) {
      score -= 10;
      flags.push({ kind: 'pregnancy', text: `${listNames(caution)} ${agree(caution, 'is', 'are')} usually considered fine in small amounts during pregnancy, but guidance varies — worth raising with your doctor.` });
    }
    const safeStars = matched.filter((m) => m.data.pregnancySafe);
    if (safeStars.length) {
      positives.push({ kind: 'pregnancy', text: `${listNames(safeStars)} ${agree(safeStars, 'is', 'are')} among the few strong actives generally considered pregnancy-safe.`, ingredients: safeStars.map((h) => h.canonical) });
    }
  }

  /* --- routine conflicts -------------------------------------------------- */
  const conflicts = [];
  const retinoids = has('retinoid');
  const ahas = has('exfoliant-aha').filter((h) => !h.tags.includes('exfoliant-aha-trace'));
  const bhas = has('exfoliant-bha');
  const bp = matched.filter((m) => m.canonical === 'benzoyl peroxide');
  const lowPhC = has('low-ph');

  if (retinoids.length && (ahas.length || bhas.length)) {
    conflicts.push({
      severity: 'high',
      text: `This product combines a retinoid (${listNames(retinoids)}) with a chemical exfoliant (${listNames([...ahas, ...bhas])}). That stack is a common cause of over-exfoliation. Introduce it slowly — twice a week at most to start.`,
    });
    score -= 6;
  }
  if (retinoids.length && bp.length) {
    conflicts.push({ severity: 'high', text: 'Benzoyl peroxide oxidises most retinoids on contact. Unless this is a stabilised formulation (adapalene is stable with BP, retinol generally is not), the two cancel each other out.' });
    score -= 8;
  }
  if ((profile.currentActives || []).includes('retinoid') && (ahas.length || bhas.length || retinoids.length)) {
    conflicts.push({
      severity: retinoids.length ? 'high' : 'medium',
      text: retinoids.length
        ? 'You already use a retinoid, and this is another one. Doubling up raises irritation risk without extra benefit — pick one.'
        : 'You already use a retinoid. Alternate this exfoliant on separate nights rather than layering them.',
    });
  }
  if ((profile.currentActives || []).includes('exfoliant') && (ahas.length || bhas.length)) {
    conflicts.push({ severity: 'medium', text: 'You already use a chemical exfoliant. Adding a second one is the fastest route to a compromised barrier — alternate days, or replace rather than add.' });
  }
  if ((profile.currentActives || []).includes('vitaminC') && lowPhC.length) {
    conflicts.push({ severity: 'low', text: 'You already use vitamin C and this contains L-ascorbic acid too. Not harmful, just redundant — and two low-pH products in one routine adds up to more sting than either alone.' });
  }
  if (has('photosensitising').length) {
    flags.push({ kind: 'sun', text: `${listNames(has('photosensitising'))} ${agree(has('photosensitising'), 'increases', 'increase')} UV sensitivity. Daily SPF is not optional with this product — without it you can end up worse off than before.` });
    if (!(profile.usesSunscreen === 'daily')) score -= 8;
  }
  if (has('phototoxic').length) {
    flags.push({ kind: 'sun', text: 'Contains cold-pressed citrus oil, which is phototoxic. Use at night only.' });
  }

  const stats = computeStats(matched, total, has);

  /* --- verdict ------------------------------------------------------------ */
  score = Math.max(0, Math.min(100, Math.round(score)));
  const critical = negatives.some((n) => n.severity === 'critical');
  const highSeverity = negatives.filter((n) => n.severity === 'high').length;

  let verdict, verdictLabel, band;
  if (critical) {
    verdict = 'avoid'; verdictLabel = 'Not for you'; band = [0, 20];
  } else if (highSeverity >= 2 || score < 32) {
    verdict = 'avoid'; verdictLabel = 'Probably not for you'; band = [0, 31];
  } else if (highSeverity === 1 || score < 48) {
    verdict = 'caution'; verdictLabel = 'Use with caution'; band = [32, 47];
  } else if (score < 68) {
    verdict = 'okay'; verdictLabel = 'Reasonable match'; band = [48, 67];
  } else {
    verdict = 'good'; verdictLabel = 'Good match for your skin'; band = [68, 100];
  }

  // A hard rule (a declared sensitivity, a pregnancy flag) can set the verdict
  // without having moved the number far enough to match it, which showed up as
  // "70 / Use with caution". The verdict is the real output, so the displayed
  // score follows it into its band rather than contradicting it.
  score = Math.max(band[0], Math.min(band[1], score));

  const { coverage, dataConfidence } = computeConfidence(matched, total);

  return {
    verdict, verdictLabel, score, dataConfidence, coverage,
    matched, unknown, positives, negatives, flags, conflicts, concernHits,
    stats,
  };
}

/* Shared by the local engine and the AI-assisted path (verify.js matches
 * ingredients the same way before handing the facts to the serverless
 * function, then renders using these same stats either way). */
function computeStats(matched, total, has) {
  has = has || ((tag) => matched.filter((m) => (m.tags || []).includes(tag)));
  const functions = {};
  for (const m of matched) {
    if (!m.data.fn) continue;
    functions[m.data.fn] = (functions[m.data.fn] || 0) + 1;
  }
  const actives = matched.filter((m) => m.data.strength && m.position.factor >= 0.4);
  return {
    totalListed: total ?? matched.length,
    identified: matched.length,
    fragranceFree: !has('fragrance').length && !has('essential-oil').length,
    isSunscreen: has('uv-filter').length >= 1,
    activeCount: actives.length,
    actives: actives.map((a) => ({ name: titleCase(a.canonical), strength: a.data.strength })),
    topFunctions: Object.entries(functions).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k),
  };
}

/* Honesty about our own coverage: a list we mostly could not identify should
 * not be presented with the same confidence as one we fully recognised. */
function computeConfidence(matched, total) {
  const coverage = total ? matched.length / total : 0;
  let dataConfidence = 'high';
  if (coverage < 0.4 || matched.length < 5) dataConfidence = 'low';
  else if (coverage < 0.65) dataConfidence = 'medium';
  return { coverage, dataConfidence };
}

/* ------------------------------------------------------------------ helpers */

function dedupe(arr) {
  const seen = new Set();
  return arr.filter((x) => (seen.has(x.canonical) ? false : seen.add(x.canonical)));
}

/* INCI has a lot of all-caps suffixes that naive title-casing mangles
 * ("Ceramide Np", "Sodium Pca"). */
const ACRONYMS = /\b(np|ap|eop|ns|pca|pha|aha|bha|sls|sles|edta|peg|sd|hpr|sap|map|thd|ci|q10|cu|b3|b5|uv|spf)\b/gi;

function titleCase(s) {
  return s
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(ACRONYMS, (m) => m.toUpperCase());
}

/* Returns the names plus whether the caller should conjugate as a plural, so
 * sentences come out as "X and Y are" rather than "X and Y is". */
function nameList(hits) {
  const unique = dedupe(hits);
  const names = unique.slice(0, 3).map((h) => titleCase(h.canonical));
  const extra = unique.length - names.length;
  const joined = names.length > 1
    ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
    : names[0];
  return { text: extra > 0 ? `${joined} (+${extra} more)` : joined, plural: unique.length > 1 };
}

function listNames(hits) {
  return nameList(hits).text;
}

/* "is"/"are", "it"/"they" agreement for a hit list. */
function agree(hits, singular, plural) {
  return dedupe(hits).length > 1 ? plural : singular;
}

/* Each description is a standalone clause about the ingredient *category*, not
 * about the specific ingredients matched. Keeping them subject-complete this way
 * means they drop into a sentence without any pronoun or verb agreement to fix. */
const TAG_DESCRIPTIONS = {
  humectant: 'humectants pull water into the skin',
  occlusive: 'occlusives seal moisture in',
  ceramide: 'ceramides replace the barrier lipids skin loses',
  'barrier-support': 'that supports barrier repair',
  emollient: 'emollients soften and smooth',
  soothing: 'soothing agents calm inflammation',
  'sebum-regulating': 'that moderates oil production',
  niacinamide: 'niacinamide is broadly useful and well tolerated',
  'exfoliant-bha': 'BHAs clear inside the pore itself',
  'acne-active': 'anti-acne actives have direct evidence behind them',
  antioxidant: 'antioxidants defend against free-radical damage',
  'uv-filter': 'that provides UV protection',
  'uv-filter-mineral': 'mineral filters are the least irritating option',
  'gentle-active': 'gentle actives deliver benefit with low irritation risk',
  'drying-alcohol': 'volatile alcohol can strip an already-compromised barrier',
  'harsh-surfactant': 'harsh surfactants strip skin lipids aggressively',
  'high-ph': 'high pH pushes skin outside its healthy range',
  'physical-scrub': 'abrasive particles cause micro-tears',
  astringent: 'astringents tighten and dry',
  'high-comedogenic': 'ingredients like these have a track record of clogging pores',
  fragrance: 'fragrance is the top cause of cosmetic contact dermatitis',
  'essential-oil': 'essential oils are potent sensitisers',
  'irritant-potential': 'known irritants provoke reactive skin',
  'contact-allergen': 'recognised contact allergens carry a real allergy risk',
  'exfoliant-aha': 'acids are often too aggressive here',
  retinoid: 'retinoids are the best-evidenced anti-ageing actives',
  'anti-aging': 'anti-ageing actives target lines and firmness',
  peptide: 'peptides signal for collagen production',
  brightening: 'brightening agents inhibit excess pigment production',
  pigmentation: 'that targets pigment directly',
  'vitamin-c': 'vitamin C is the best-evidenced topical antioxidant',
  'vitamin-c-derivative': 'a gentler, stable form of vitamin C',
  'rosacea-friendly': 'well tolerated by rosacea-prone skin',
  'exfoliant-pha': 'PHAs exfoliate with minimal stinging',
  'keratolytic-mild': 'that softens thickened, rough skin',
  nmf: "that replenishes skin's natural moisturising factors",
  'visible-light-protection': 'visible light drives melasma, and this blocks it',
  antibacterial: 'that reduces acne-causing bacteria',
  'ceramide-precursor': 'skin converts these into barrier ceramides',
};

function describeTag(tag) {
  return TAG_DESCRIPTIONS[tag] || tag.replace(/-/g, ' ');
}

if (typeof module !== 'undefined') module.exports = { parseIngredients, analyze, matchIngredients, computeStats, computeConfidence, lookup, normalize, titleCase };
