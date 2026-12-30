/* Fetching an arbitrary product page from a static site.
 *
 * A page served from github.io cannot read another origin's response — the
 * browser blocks it, and retailers do not send CORS headers to third parties.
 * The only option without a backend is to route through a public reader service
 * that does send them. None of these are guaranteed to be up or unthrottled,
 * which is exactly why the manual ingredient-paste path is a first-class
 * feature here and not a buried fallback.
 */

const READERS = [
  {
    name: 'Jina Reader',
    build: (url) => `https://r.jina.ai/${url}`,
    kind: 'text',
  },
  {
    name: 'AllOrigins',
    build: (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    kind: 'html',
  },
  {
    name: 'Codetabs',
    build: (url) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(url)}`,
    kind: 'html',
  },
];

const FETCH_TIMEOUT_MS = 20000;

function stripHtml(html) {
  // Drop the parts that carry no label copy before flattening, otherwise script
  // bodies and CSS end up in the text and poison the ingredient parser.
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const doc = new DOMParser().parseFromString(withoutNoise, 'text/html');

  // Block-level elements become line breaks so the parser can still tell where
  // an "Ingredients:" section starts and stops.
  doc.querySelectorAll('p, div, li, br, tr, h1, h2, h3, h4, h5, h6, section').forEach((el) => {
    el.insertAdjacentText('beforeend', '\n');
  });

  return (doc.body ? doc.body.textContent : '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function guessProductName(text, url) {
  // Jina Reader puts "Title: ..." at the top; otherwise fall back to the slug.
  const titleLine = text.match(/^Title:\s*(.+)$/m);
  if (titleLine) return titleLine[1].trim().slice(0, 120);

  try {
    const slug = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
    const cleaned = slug
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\d{5,}\b/g, '')
      .trim();
    if (cleaned.length > 3) {
      return cleaned.replace(/\b[a-z]/g, (c) => c.toUpperCase()).slice(0, 120);
    }
  } catch (_) { /* not a parseable URL — fall through */ }

  return 'Product';
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    if (!res.ok) {
      // These are free, shared services. Throttling and upstream outages are the
      // normal failure modes, not the exception — say so plainly rather than
      // showing a bare status code.
      if (res.status === 429) throw new Error('rate-limited (the free reader service is busy)');
      if (res.status === 403) throw new Error('the site refused the request');
      if (res.status >= 500) throw new Error(`the reader service is down (HTTP ${res.status})`);
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/* Try each reader until one returns text with a parseable ingredient list.
 * onProgress(message) lets the UI narrate what is happening, because this can
 * take 20+ seconds when the first reader is throttled. */
async function fetchProductPage(url, onProgress = () => {}) {
  const attempts = [];

  for (const reader of READERS) {
    onProgress(`Reading the page via ${reader.name}…`);
    try {
      const body = await fetchWithTimeout(reader.build(url));
      const text = reader.kind === 'html' ? stripHtml(body) : body;

      if (!text || text.length < 200) {
        attempts.push(`${reader.name}: page came back essentially empty`);
        continue;
      }

      const parsed = parseIngredients(text);
      if (!parsed) {
        attempts.push(`${reader.name}: fetched ${text.length.toLocaleString()} characters, but no ingredient list in them`);
        continue;
      }

      return {
        ok: true,
        parsed,
        productName: guessProductName(text, url),
        via: reader.name,
        attempts,
      };
    } catch (err) {
      const why = err.name === 'AbortError' ? 'timed out' : err.message;
      attempts.push(`${reader.name}: ${why}`);
    }
  }

  return { ok: false, attempts };
}

/* The manual path: the user pastes the ingredient list straight from the label
 * or the retailer page. Accepts a bare comma-separated list with no "Ingredients:"
 * prefix, which is what people actually paste. */
function parsePastedList(raw) {
  const text = raw.trim();
  if (!text) return null;
  return parseIngredients(/ingredients?\s*[:\-–—]/i.test(text) ? text : `Ingredients: ${text}`);
}

function isValidUrl(value) {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (_) {
    return false;
  }
}
