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

It is deliberately a separate thing from the Python pipeline above. The CLI calls an LLM and
PubChem and needs API keys; the website has no server at all, so it has to work from a
bundled knowledge base and run entirely on the visitor's device.

## Publishing it on GitHub Pages

The site is plain HTML, CSS and JavaScript with no build step. To put it online:

1. Push this branch to GitHub.
2. Go to **Settings → Pages** in the repository.
3. Under **Source**, choose **Deploy from a branch**.
4. Pick the branch, set the folder to **`/docs`**, and save.

It goes live at `https://<username>.github.io/product-verifier/` within a minute or so.
There is nothing to configure and no secrets to set — the whole point is that it is static.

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
     ▼  lookup()  — match each against the knowledge base, aliases included
matched ingredients + list positions
     │
     ▼  analyze(parsed, profile)
verdict + reasoning
```

| File | What's in it |
|------|--------------|
| `docs/assets/js/ingredients.js` | The knowledge base — a few hundred INCI entries with aliases, function, tags, comedogenicity, pregnancy status, and a plain-language note |
| `docs/assets/js/engine.js` | Ingredient-list parser, alias matching, and the scoring rules per skin type, concern, sensitivity and routine conflict |
| `docs/assets/js/fetcher.js` | Fetching a product page from a static origin, via public reader services |
| `docs/assets/js/verify.js` | Verify page UI |
| `docs/assets/js/profile.js` | Skin profile form, stored in `localStorage` |

Scoring is rule-based and transparent rather than a model call, for three reasons: it costs
nothing to run, it cannot hallucinate an ingredient that isn't on the label, and every
conclusion can name the ingredient that produced it.

A few things the rules take seriously:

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
