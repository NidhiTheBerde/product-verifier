# Product Verifier

A two-agent AI pipeline that scientifically evaluates consumer products — skincare, supplements, food, haircare — by cross-referencing manufacturer claims against real molecular data from PubChem and peer-reviewed evidence.

## How It Works

```
Product Name
     │
     ▼
┌─────────────────────────┐
│   Agent 1: Researcher   │  ← web search + web fetch
│                         │    gathers ingredients, claims,
│                         │    molecular formulas, studies
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│   Agent 2: Biologist    │  ← PubChem API via code execution
│                         │    verifies formulas, MW, logP, TPSA
│                         │    scores bioavailability & plausibility
└────────────┬────────────┘
             │
             ▼
     Scientific Verdict
```

**Agent 1 — Product Researcher** autonomously searches the web to extract the full ingredient list, key active compounds with molecular formulas and concentrations, brand claims, regulatory status, and cited clinical studies.

**Agent 2 — Biologist** takes that research and runs live Python code to query the PubChem REST API for every key active. It applies three penetration rules to each ingredient:

| Rule | Threshold | Meaning |
|------|-----------|---------|
| Lipinski 500 Da | MW < 500 Da | Can penetrate skin/membrane |
| logP | 1 ≤ logP ≤ 4 | Optimal transdermal absorption |
| TPSA | TPSA < 60 Ų | Good skin permeability |

The final verdict is one of: `SCIENTIFICALLY SUPPORTED` · `PARTIALLY SUPPORTED` · `UNSUPPORTED` · `INSUFFICIENT DATA`

## Features

- **Real-time thinking** — extended thinking streamed live as each agent reasons
- **Agentic research loop** — researcher keeps searching until it has enough data
- **PubChem molecular verification** — formula, molecular weight, logP, and TPSA checked against authoritative chemical database
- **PDF support** — attach clinical studies or ingredient sheets for deeper analysis
- **Session memory** — results cached for 7 days so repeat lookups are instant
- **JSON export** — full structured result saved per product

## Installation

```bash
git clone https://github.com/YOUR_USERNAME/product-verifier.git
cd product-verifier
pip install -r requirements.txt
```

Set your Anthropic API key:

```bash
export ANTHROPIC_API_KEY=your_key_here
```

## Usage

**Verify a product:**
```bash
python main.py "CeraVe Moisturizing Cream"
```

**Attach a clinical study PDF:**
```bash
python main.py "The Ordinary Niacinamide 10%" --pdf study.pdf
```

**Force a fresh analysis (bypass cache):**
```bash
python main.py "CeraVe Moisturizing Cream" --refresh
```

**List all cached products:**
```bash
python main.py --list
```

## Example Output

```
────────────────────────────────────────────────────────────
  RESEARCH SUMMARY
────────────────────────────────────────────────────────────
  Product:   CeraVe Moisturizing Cream
  Brand:     CeraVe
  Category:  skincare
  Use:       Daily moisturizer for face and body

  Key Actives:
    • Ceramide NP  [C34H67NO3]  1%
      Role: Restores skin barrier lipid matrix
    • Niacinamide  [C6H6N2O]   unknown
      Role: Anti-inflammatory, pore-minimizing

────────────────────────────────────────────────────────────
  SCIENTIFIC VERDICT
────────────────────────────────────────────────────────────
  Verdict:    SCIENTIFICALLY SUPPORTED
  Confidence: HIGH

  Active Ingredient Analysis (PubChem-verified):
    [✓] Niacinamide
         Formula claimed: C6H6N2O  |  PubChem: C6H6N2O  [✓ match]
         MW: 122.1 Da [✓ 500Da rule]  logP: -0.4  [✓ logP rule]  TPSA: 55.1 Ų
         Bioavailability: Good skin penetration expected
         Claim verdict: Plausible — well-supported by literature
```

## Requirements

- Python 3.10+
- `anthropic >= 0.50.0`
- Anthropic API key with access to Claude models and tool use

---

# Skin Match — the web version

A static site in [`docs/`](docs/) that anyone can use from a browser: paste a skincare
product link, answer six questions about your skin, and get the product's ingredient list
read against *your* skin specifically.

The ingredient parsing and matching is fully static and needs nothing beyond a browser. The
*verdict* can optionally be written by Gemini instead of the local rule engine — see
[AI-assisted verdicts](#ai-assisted-verdicts-apiverifyjs) below — which is why this part of the
project needs a host that can run a small serverless function, not just serve files.

## Deploying

### Option A — Vercel (supports the AI-assisted path)

No build step; `vercel.json` points static serving at `docs/` while `api/verify.js` becomes a
serverless function automatically.

```
npm install -g vercel      # or use `npx vercel` each time, no install needed
vercel login               # one-time, opens a browser/email confirmation
vercel link                # from the repo root, first time only
vercel env add GEMINI_API_KEY production   # paste a free key from https://aistudio.google.com/apikey
vercel --prod
```

Without `GEMINI_API_KEY` set, `api/verify.js` returns 503 and the site falls back to the local
rule engine automatically — it's safe to deploy before you have a key.

### Option B — GitHub Pages (static only, no AI path)

1. Push this branch to GitHub.
2. Go to **Settings → Pages** in the repository.
3. Under **Source**, choose **Deploy from a branch**.
4. Pick the branch, set the folder to **`/docs`**, and save.

GitHub Pages can't run `api/verify.js` — there's no serverless function support — so every
check uses the local rule engine. The site still works end to end; it just never gets the
Gemini-reasoned verdict.

## How the analysis works

```
product URL
     │
     ▼  r.jina.ai (CORS-enabled reader) — or the user pastes the list
page text
     │
     ▼  parseIngredients()  — locate the INCI declaration in arbitrary page text
ingredient segments
     │
     ▼  matchIngredients()  — match each against the knowledge base, aliases included
matched ingredients + list positions  (deterministic either way — ingredient
     │                                  identity isn't a judgment call)
     │
     ├──▶ POST /api/verify  ──▶  Gemini, grounded only in these matched facts  ──▶ verdict
     │        (if available)
     │
     └──▶ analyze(parsed, profile)  — local rule engine, used as fallback
                                      or when the AI path isn't configured
verdict + reasoning, either way, rendered the same
```

| File | What's in it |
|------|--------------|
| `docs/assets/js/ingredients.js` | The knowledge base — a few hundred INCI entries with aliases, function, tags, comedogenicity, pregnancy status, and a plain-language note |
| `docs/assets/js/engine.js` | Parser, alias matching (`matchIngredients`, shared by both paths), and the local rule engine (`analyze`) |
| `docs/assets/js/fetcher.js` | Fetching a product page from a static origin, via public reader services |
| `docs/assets/js/verify.js` | Verify page UI — tries `/api/verify` first, falls back to `analyze()` on any failure |
| `docs/assets/js/profile.js` | Skin profile form, stored in `localStorage` |
| `api/verify.js` | Vercel serverless function — the only place `GEMINI_API_KEY` is allowed to exist |

### AI-assisted verdicts (`api/verify.js`)

Ingredient *identification* never touches a model — matching a label string to an entry in
`ingredients.js` is deterministic lookup, and an LLM would only add latency and hallucination
risk to something that isn't a judgment call. What an LLM is actually useful for is the
*judgment* layer: weighing those grounded facts against your profile the way a knowledgeable
esthetician would, in plain language.

So `verify.js` matches ingredients locally, then POSTs only that structured, already-grounded
data (never raw scraped page text) to `/api/verify`, which forwards it to Gemini with a strict
JSON response schema. The model is instructed to base every claim solely on the ingredient
facts it's given, never invent a property, and treat a declared sensitivity as a hard fail. If
the call fails for any reason — no key configured, rate-limited, timed out, malformed
response — `/api/verify` returns an error and `verify.js` falls back to the local rule engine
silently, with no broken state. Every rendered result says plainly which of the two produced
it, so that's never hidden from the visitor.

A few things both paths take seriously:

- **List position is weighted.** Regulations require descending order by weight down to 1%,
  so an ingredient in the last third of a long list is present in trace amounts. Categories
  that do harm at any concentration (fragrance, abrasives, pH disruptors) are exempt from
  that discount.
- **Declared sensitivities are hard rules,** not score deductions. Tick fragrance and no
  amount of ceramides earns a product a pass.
- **Low coverage lowers confidence.** When the database recognises less than about two
  thirds of a list, the result says so instead of presenting a confident verdict built on
  a third of the evidence.

## Known limits

Labels don't carry concentrations, so "contains niacinamide" could mean 5% or 0.01%. The
engine can't judge pH, delivery system or formulation quality. Comedogenicity ratings come
from mid-century rabbit-ear assays and are used only to raise a flag for acne-prone skin,
never to condemn a product. And page fetching fails often, because most retailers render
ingredients with JavaScript or block third-party readers — which is why pasting the list
yourself is a first-class path rather than a fallback.

It is an ingredient-literacy tool, not medical advice.

## Contributing to the ingredient database

`docs/assets/js/ingredients.js` is a plain object, one entry per ingredient:

```js
'azelaic acid': {
  fn: 'acne / rosacea active',
  tags: ['acne-active', 'brightening', 'soothing', 'rosacea-friendly', 'gentle-active'],
  comedogenic: 0, strength: 'moderate', pregnancySafe: true,
  note: 'Antibacterial, anti-inflammatory, and a tyrosinase inhibitor all at once…'
},
```

Add aliases for the other names a label might use. The `tags` are what the skin-type and
concern rules in `engine.js` match against, so an entry with accurate tags is immediately
reflected in every verdict.
