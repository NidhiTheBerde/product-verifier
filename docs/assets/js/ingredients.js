/* Ingredient knowledge base.
 *
 * Every entry is keyed by its canonical INCI name. `aliases` carries the other
 * spellings real labels use, including the trade names that appear instead of
 * the INCI name (e.g. "Matrixyl" for palmitoyl pentapeptide-4).
 *
 * `comedogenic` is a 0-5 rating. Treat it as weak evidence: the published
 * ratings come from mid-century rabbit-ear assays that correlate poorly with
 * human faces, and the rating is for the raw material at 100%, not for the
 * fraction of it that is actually in a formula. The engine therefore only ever
 * uses it to raise a flag for acne-prone skin, never to condemn a product.
 *
 * `pregnancy` is 'avoid' | 'caution' and reflects the conservative consensus
 * obstetric advice, not proof of harm.
 *
 * `fn` (function) drives the "what this product is built to do" summary.
 * `tags` drive the per-skin-type rules in engine.js.
 */

const UNKNOWN_SKIN_SAFE_FILLERS = [
  'water', 'aqua', 'eau', 'glycerin', 'glycerine'
];

const INGREDIENTS = {
  /* ---------------------------------------------------------------- bases */
  'water': {
    aliases: ['aqua', 'eau', 'purified water', 'distilled water', 'aqua/water/eau', 'water/aqua/eau'],
    fn: 'solvent', tags: ['solvent'], comedogenic: 0
  },
  'glycerin': {
    aliases: ['glycerine', 'glycerol'],
    fn: 'humectant', tags: ['humectant', 'barrier-support'], comedogenic: 0,
    note: 'A workhorse humectant — draws water into the stratum corneum. Well tolerated by essentially every skin type.'
  },
  'butylene glycol': { fn: 'humectant', tags: ['humectant', 'solvent'], comedogenic: 1 },
  'propanediol': { aliases: ['1,3-propanediol'], fn: 'humectant', tags: ['humectant', 'solvent'], comedogenic: 0 },
  'pentylene glycol': { fn: 'humectant', tags: ['humectant', 'solvent', 'preservative-booster'], comedogenic: 0 },
  'propylene glycol': {
    fn: 'humectant', tags: ['humectant', 'solvent', 'contact-allergen-minor'], comedogenic: 2,
    note: 'A recognised (if uncommon) contact allergen. Relevant mainly if you have eczema or a known glycol sensitivity.'
  },
  'dipropylene glycol': { fn: 'humectant', tags: ['humectant', 'solvent'], comedogenic: 0 },

  /* ----------------------------------------------------------- humectants */
  'sodium hyaluronate': {
    aliases: ['hyaluronic acid', 'hydrolyzed hyaluronic acid', 'sodium acetylated hyaluronate', 'hydrolyzed sodium hyaluronate'],
    fn: 'humectant', tags: ['humectant', 'soothing'], comedogenic: 0,
    note: 'Binds many times its weight in water. Needs something occlusive layered over it in dry air, or it can pull moisture out of the skin rather than into it.'
  },
  'betaine': { fn: 'humectant', tags: ['humectant', 'soothing'], comedogenic: 0 },
  'panthenol': {
    aliases: ['d-panthenol', 'dl-panthenol', 'provitamin b5', 'panthenyl ethyl ether'],
    fn: 'humectant', tags: ['humectant', 'soothing', 'barrier-support'], comedogenic: 0,
    note: 'Pro-vitamin B5. Good evidence for reducing transepidermal water loss and calming irritation.'
  },
  'urea': {
    fn: 'humectant', tags: ['humectant', 'keratolytic-mild', 'barrier-support'], comedogenic: 0,
    note: 'Humectant below ~10%; keratolytic (softens and sheds thickened skin) above it. Excellent for very dry and keratosis-pilaris-prone skin.'
  },
  'sodium pca': { fn: 'humectant', tags: ['humectant', 'nmf'], comedogenic: 0 },
  'trehalose': { fn: 'humectant', tags: ['humectant'], comedogenic: 0 },
  'glycereth-26': { fn: 'humectant', tags: ['humectant'], comedogenic: 0 },
  'honey': { aliases: ['mel', 'hydrogenated honey'], fn: 'humectant', tags: ['humectant', 'soothing'], comedogenic: 0 },

  /* ---------------------------------------------------- barrier / lipids */
  'ceramide np': {
    aliases: ['ceramide 3', 'ceramide iii', 'ceramide-np'],
    fn: 'barrier lipid', tags: ['ceramide', 'barrier-support', 'emollient'], comedogenic: 0,
    note: 'Ceramides are the mortar between corneocytes. Replacing them is the single best-evidenced way to repair a compromised barrier.'
  },
  'ceramide ap': { aliases: ['ceramide 6 ii', 'ceramide-ap'], fn: 'barrier lipid', tags: ['ceramide', 'barrier-support', 'emollient'], comedogenic: 0 },
  'ceramide eop': { aliases: ['ceramide 1', 'ceramide-eop'], fn: 'barrier lipid', tags: ['ceramide', 'barrier-support', 'emollient'], comedogenic: 0 },
  'ceramide ns': { aliases: ['ceramide 2', 'ceramide-ns'], fn: 'barrier lipid', tags: ['ceramide', 'barrier-support', 'emollient'], comedogenic: 0 },
  'phytosphingosine': { fn: 'barrier lipid', tags: ['ceramide-precursor', 'barrier-support', 'soothing'], comedogenic: 0 },
  'cholesterol': { fn: 'barrier lipid', tags: ['barrier-support', 'emollient'], comedogenic: 0 },
  'squalane': {
    aliases: ['olive squalane', 'sugarcane squalane', 'hydrogenated polyisobutene squalane'],
    fn: 'emollient', tags: ['emollient', 'barrier-support'], comedogenic: 1,
    note: 'A saturated, shelf-stable analogue of skin\'s own squalene. Light, non-greasy, and one of the better emollients for acne-prone skin.'
  },
  'squalene': { fn: 'emollient', tags: ['emollient'], comedogenic: 1 },
  'cetyl alcohol': {
    fn: 'emollient / thickener', tags: ['fatty-alcohol', 'emollient', 'malassezia-safe'], comedogenic: 2,
    note: 'A fatty alcohol — thick and waxy, nothing like drying solvent alcohol. It softens skin and stabilises emulsions.'
  },
  'cetearyl alcohol': { fn: 'emollient / thickener', tags: ['fatty-alcohol', 'emollient', 'malassezia-safe'], comedogenic: 2 },
  'stearyl alcohol': { fn: 'emollient / thickener', tags: ['fatty-alcohol', 'emollient'], comedogenic: 2 },
  'behenyl alcohol': { fn: 'emollient / thickener', tags: ['fatty-alcohol', 'emollient'], comedogenic: 1 },
  'stearic acid': { fn: 'emollient / thickener', tags: ['fatty-acid', 'emollient'], comedogenic: 2 },
  'glyceryl stearate': { aliases: ['glyceryl stearate se'], fn: 'emulsifier / emollient', tags: ['emulsifier', 'emollient', 'malassezia-feeding'], comedogenic: 3 },
  'caprylic/capric triglyceride': {
    aliases: ['caprylic capric triglyceride', 'cocoglycerides', 'fractionated coconut oil'],
    fn: 'emollient', tags: ['emollient', 'malassezia-feeding'], comedogenic: 1
  },
  'isopropyl myristate': {
    fn: 'emollient', tags: ['emollient', 'high-comedogenic'], comedogenic: 5,
    note: 'One of the few ingredients with consistent human comedogenicity data against it. Worth avoiding on acne-prone facial skin.'
  },
  'isopropyl palmitate': { fn: 'emollient', tags: ['emollient', 'high-comedogenic'], comedogenic: 4 },
  'myristyl myristate': { fn: 'emollient', tags: ['emollient', 'high-comedogenic'], comedogenic: 5 },
  'lanolin': { aliases: ['lanolin alcohol', 'hydrogenated lanolin'], fn: 'occlusive', tags: ['occlusive', 'contact-allergen-minor'], comedogenic: 2 },

  /* ----------------------------------------------------------- occlusives */
  'petrolatum': {
    aliases: ['petroleum jelly', 'white petrolatum', 'paraffinum liquidum'],
    fn: 'occlusive', tags: ['occlusive', 'barrier-support', 'malassezia-safe'], comedogenic: 0,
    note: 'Reduces water loss by up to ~99% and is inert enough to be the standard patch-test control. Cosmetic-grade petrolatum is highly refined; the PAH contamination concern applies to industrial grades.'
  },
  'mineral oil': { aliases: ['paraffin oil', 'liquid paraffin'], fn: 'occlusive', tags: ['occlusive', 'malassezia-safe'], comedogenic: 1 },
  'dimethicone': {
    aliases: ['dimethicone crosspolymer', 'cyclopentasiloxane', 'cyclohexasiloxane', 'dimethiconol'],
    fn: 'occlusive / silicone', tags: ['silicone', 'occlusive', 'malassezia-safe'], comedogenic: 1,
    note: 'Forms a breathable, non-comedogenic film. The "silicones clog pores" claim has no good evidence behind it.'
  },
  'shea butter': {
    aliases: ['butyrospermum parkii butter', 'butyrospermum parkii (shea) butter', 'shea butter'],
    fn: 'occlusive / emollient', tags: ['occlusive', 'emollient', 'soothing'], comedogenic: 2
  },
  'cocoa butter': { aliases: ['theobroma cacao seed butter'], fn: 'occlusive', tags: ['occlusive', 'high-comedogenic'], comedogenic: 4 },
  'coconut oil': {
    aliases: ['cocos nucifera oil', 'cocos nucifera (coconut) oil'],
    fn: 'occlusive / emollient', tags: ['occlusive', 'high-comedogenic', 'malassezia-feeding'], comedogenic: 4,
    note: 'Fine on the body, frequently pore-clogging on the face. Its lauric acid also feeds Malassezia.'
  },
  'beeswax': { aliases: ['cera alba', 'cera flava'], fn: 'occlusive', tags: ['occlusive'], comedogenic: 2 },

  /* ------------------------------------------------------- plant oils */
  'jojoba oil': { aliases: ['simmondsia chinensis seed oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 2 },
  'rosehip oil': { aliases: ['rosa canina fruit oil', 'rosa moschata seed oil', 'rosa rubiginosa seed oil'], fn: 'emollient / antioxidant', tags: ['plant-oil', 'emollient', 'antioxidant'], comedogenic: 1 },
  'argan oil': { aliases: ['argania spinosa kernel oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 0 },
  'sunflower seed oil': { aliases: ['helianthus annuus seed oil'], fn: 'emollient', tags: ['plant-oil', 'emollient', 'barrier-support'], comedogenic: 0,
    note: 'High in linoleic acid, which supports barrier repair. A good oil choice for acne-prone skin, which tends to be linoleic-acid-poor.' },
  'safflower seed oil': { aliases: ['carthamus tinctorius seed oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 0 },
  'grape seed oil': { aliases: ['vitis vinifera seed oil'], fn: 'emollient', tags: ['plant-oil', 'emollient', 'antioxidant'], comedogenic: 1 },
  'marula oil': { aliases: ['sclerocarya birrea seed oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 1 },
  'avocado oil': { aliases: ['persea gratissima oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 3 },
  'wheat germ oil': { aliases: ['triticum vulgare germ oil'], fn: 'emollient', tags: ['plant-oil', 'high-comedogenic'], comedogenic: 5 },
  'flax seed oil': { aliases: ['linum usitatissimum seed oil'], fn: 'emollient', tags: ['plant-oil', 'high-comedogenic'], comedogenic: 4 },
  'olive oil': { aliases: ['olea europaea fruit oil'], fn: 'emollient', tags: ['plant-oil', 'emollient'], comedogenic: 3,
    note: 'Its oleic acid content can disrupt the barrier on already-compromised or eczema-prone skin.' },

  /* ------------------------------------------------------------ retinoids */
  'retinol': {
    fn: 'retinoid', tags: ['retinoid', 'anti-aging', 'acne-active', 'photosensitising', 'irritant-potential'],
    comedogenic: 0, pregnancy: 'avoid', strength: 'strong',
    note: 'The best-evidenced over-the-counter anti-ageing active: increases collagen synthesis and normalises keratinocyte turnover. Expect 8-12 weeks of purging and flaking before benefit.'
  },
  'retinal': {
    aliases: ['retinaldehyde'],
    fn: 'retinoid', tags: ['retinoid', 'anti-aging', 'acne-active', 'photosensitising', 'irritant-potential'],
    comedogenic: 0, pregnancy: 'avoid', strength: 'strong',
    note: 'One conversion step closer to retinoic acid than retinol, so roughly 10x more potent at equal percentage.'
  },
  'tretinoin': {
    aliases: ['retinoic acid', 'all-trans retinoic acid'],
    fn: 'prescription retinoid', tags: ['retinoid', 'prescription', 'anti-aging', 'acne-active', 'photosensitising', 'irritant-potential'],
    comedogenic: 0, pregnancy: 'avoid', strength: 'very-strong'
  },
  'adapalene': {
    fn: 'retinoid', tags: ['retinoid', 'acne-active', 'photosensitising', 'irritant-potential'],
    comedogenic: 0, pregnancy: 'avoid', strength: 'strong',
    note: 'A third-generation retinoid, now available over the counter. Better tolerated than tretinoin and specifically good at comedonal acne.'
  },
  'retinyl palmitate': {
    fn: 'retinoid (weak)', tags: ['retinoid', 'anti-aging', 'photosensitising'], comedogenic: 1, pregnancy: 'caution', strength: 'weak',
    note: 'Two conversion steps from active retinoic acid, so markedly weaker than retinol. Often present at token levels for marketing.'
  },
  'hydroxypinacolone retinoate': {
    aliases: ['granactive retinoid', 'hpr'],
    fn: 'retinoid ester', tags: ['retinoid', 'anti-aging', 'acne-active'], comedogenic: 0, pregnancy: 'avoid', strength: 'moderate',
    note: 'Binds retinoic acid receptors directly without conversion, and is notably less irritating than retinol. Human data is thinner than retinol\'s.'
  },
  'bakuchiol': {
    aliases: ['psoralea corylifolia seed extract'],
    fn: 'retinol alternative', tags: ['anti-aging', 'antioxidant', 'gentle-active'], comedogenic: 0, strength: 'mild',
    note: 'Shows retinol-like gene expression effects with less irritation in a handful of small trials. The pregnancy-safety data is thin — "plant-based" is not evidence of safety.'
  },

  /* ----------------------------------------------------------- vitamin C */
  'ascorbic acid': {
    aliases: ['l-ascorbic acid', 'vitamin c', 'l ascorbic acid'],
    fn: 'antioxidant', tags: ['vitamin-c', 'antioxidant', 'brightening', 'low-ph', 'irritant-potential'],
    comedogenic: 0, strength: 'strong',
    note: 'The gold-standard antioxidant, but it needs a pH below ~3.5 to penetrate, which is what makes it sting. It oxidises to a useless orange-brown — if the bottle has turned, so has the product.'
  },
  'sodium ascorbyl phosphate': {
    aliases: ['sap'], fn: 'antioxidant (vitamin C derivative)', tags: ['vitamin-c-derivative', 'antioxidant', 'brightening', 'gentle-active', 'acne-active'], comedogenic: 0, strength: 'mild',
    note: 'A stable, pH-neutral vitamin C derivative. Far gentler than ascorbic acid, with some anti-acne data of its own, but weaker overall.'
  },
  'magnesium ascorbyl phosphate': { aliases: ['map'], fn: 'antioxidant (vitamin C derivative)', tags: ['vitamin-c-derivative', 'antioxidant', 'brightening', 'gentle-active'], comedogenic: 0, strength: 'mild' },
  'ascorbyl glucoside': { fn: 'antioxidant (vitamin C derivative)', tags: ['vitamin-c-derivative', 'antioxidant', 'brightening', 'gentle-active'], comedogenic: 0, strength: 'mild' },
  'ethyl ascorbic acid': { aliases: ['3-o-ethyl ascorbic acid', '3-o ethyl ascorbic acid'], fn: 'antioxidant (vitamin C derivative)', tags: ['vitamin-c-derivative', 'antioxidant', 'brightening'], comedogenic: 0, strength: 'moderate' },
  'ascorbyl tetraisopalmitate': { aliases: ['tetrahexyldecyl ascorbate', 'thd ascorbate'], fn: 'antioxidant (vitamin C derivative)', tags: ['vitamin-c-derivative', 'antioxidant', 'brightening'], comedogenic: 1, strength: 'moderate' },

  /* -------------------------------------------------------- other actives */
  'niacinamide': {
    aliases: ['vitamin b3', 'nicotinamide'],
    fn: 'multi-benefit active', tags: ['niacinamide', 'brightening', 'barrier-support', 'sebum-regulating', 'soothing', 'gentle-active', 'acne-active'],
    comedogenic: 0, strength: 'moderate',
    note: 'Unusually well-rounded: reduces transepidermal water loss, regulates sebum, fades post-inflammatory hyperpigmentation, and calms redness. Above ~10% it starts to cause flushing in some people.'
  },
  'azelaic acid': {
    fn: 'acne / rosacea active', tags: ['acne-active', 'brightening', 'soothing', 'rosacea-friendly', 'gentle-active'],
    comedogenic: 0, strength: 'moderate', pregnancySafe: true,
    note: 'Antibacterial, anti-inflammatory, and a tyrosinase inhibitor all at once. One of the very few strong actives considered safe in pregnancy, and a first-line option for rosacea.'
  },
  'salicylic acid': {
    aliases: ['bha', 'beta hydroxy acid', 'salix alba bark extract', 'willow bark extract'],
    fn: 'BHA exfoliant', tags: ['exfoliant-bha', 'acne-active', 'sebum-regulating', 'irritant-potential', 'malassezia-safe'],
    comedogenic: 0, pregnancy: 'caution', strength: 'moderate',
    note: 'Oil-soluble, so it gets inside the pore itself rather than just working on the surface — which is why it beats AHAs for blackheads and closed comedones.'
  },
  'glycolic acid': {
    aliases: ['aha', 'alpha hydroxy acid'],
    fn: 'AHA exfoliant', tags: ['exfoliant-aha', 'brightening', 'photosensitising', 'irritant-potential', 'anti-aging'],
    comedogenic: 0, strength: 'strong',
    note: 'The smallest AHA, so the deepest-penetrating and the most irritating. Good evidence for texture, tone, and fine lines.'
  },
  'lactic acid': {
    fn: 'AHA exfoliant', tags: ['exfoliant-aha', 'brightening', 'humectant', 'photosensitising', 'irritant-potential'],
    comedogenic: 0, strength: 'moderate',
    note: 'A larger molecule than glycolic acid, so gentler, and it is a humectant in its own right — the usual recommendation for dry or sensitive skin that wants an AHA.'
  },
  'mandelic acid': {
    fn: 'AHA exfoliant', tags: ['exfoliant-aha', 'brightening', 'acne-active', 'gentle-active', 'photosensitising'],
    comedogenic: 0, strength: 'mild',
    note: 'The largest common AHA, so it penetrates slowly and evenly. The gentlest acid option for sensitive or deeply pigmented skin, where aggressive exfoliation risks rebound hyperpigmentation.'
  },
  'tartaric acid': { fn: 'AHA exfoliant', tags: ['exfoliant-aha', 'photosensitising'], comedogenic: 0, strength: 'mild' },
  'malic acid': { fn: 'AHA exfoliant', tags: ['exfoliant-aha', 'photosensitising'], comedogenic: 0, strength: 'mild' },
  'citric acid': { fn: 'pH adjuster / mild AHA', tags: ['ph-adjuster', 'exfoliant-aha-trace'], comedogenic: 0,
    note: 'Almost always present as a pH adjuster at a fraction of a percent, not as an active exfoliant.' },
  'gluconolactone': { aliases: ['pha', 'polyhydroxy acid'], fn: 'PHA exfoliant', tags: ['exfoliant-pha', 'humectant', 'gentle-active'], comedogenic: 0, strength: 'mild',
    note: 'A polyhydroxy acid — too large to penetrate deeply, so it exfoliates the surface with minimal stinging. The usual choice for rosacea and reactive skin.' },
  'lactobionic acid': { fn: 'PHA exfoliant', tags: ['exfoliant-pha', 'humectant', 'gentle-active'], comedogenic: 0, strength: 'mild' },
  'benzoyl peroxide': {
    fn: 'acne active', tags: ['acne-active', 'antibacterial', 'irritant-potential', 'drying', 'bleaching'],
    comedogenic: 0, strength: 'strong',
    note: 'Kills C. acnes without any resistance risk, which no antibiotic can claim. It bleaches fabric — expect ruined towels and pillowcases.'
  },
  'tranexamic acid': { fn: 'brightening active', tags: ['brightening', 'gentle-active', 'pigmentation'], comedogenic: 0, strength: 'moderate',
    note: 'Interrupts the plasmin pathway that drives melasma. One of the better-evidenced options for stubborn, hormone-driven pigmentation.' },
  'alpha arbutin': { aliases: ['arbutin', 'beta arbutin'], fn: 'brightening active', tags: ['brightening', 'gentle-active', 'pigmentation'], comedogenic: 0, strength: 'mild' },
  'kojic acid': { fn: 'brightening active', tags: ['brightening', 'pigmentation', 'contact-allergen-minor'], comedogenic: 0, strength: 'moderate' },
  'hydroquinone': { fn: 'prescription brightening', tags: ['brightening', 'pigmentation', 'prescription', 'irritant-potential'], comedogenic: 0, pregnancy: 'avoid', strength: 'very-strong',
    note: 'The most effective depigmenting agent available, but restricted or banned in cosmetics in the EU, UK, and Japan. Long unbroken use risks ochronosis.' },
  'thiamidol': { aliases: ['isobutylamido thiazolyl resorcinol'], fn: 'brightening active', tags: ['brightening', 'pigmentation', 'gentle-active'], comedogenic: 0, strength: 'moderate' },
  'resveratrol': { fn: 'antioxidant', tags: ['antioxidant', 'anti-aging'], comedogenic: 0, strength: 'mild' },
  'ferulic acid': { fn: 'antioxidant', tags: ['antioxidant'], comedogenic: 0,
    note: 'Mostly present to stabilise vitamin C and vitamin E and extend their photoprotection.' },
  'tocopherol': { aliases: ['vitamin e', 'tocopheryl acetate', 'tocopheryl acetate (vitamin e)'], fn: 'antioxidant', tags: ['antioxidant', 'emollient'], comedogenic: 2 },
  'coenzyme q10': { aliases: ['ubiquinone'], fn: 'antioxidant', tags: ['antioxidant', 'anti-aging'], comedogenic: 0, strength: 'mild' },
  'adenosine': { fn: 'anti-aging active', tags: ['anti-aging', 'gentle-active'], comedogenic: 0, strength: 'mild' },
  'peptides': {
    aliases: ['palmitoyl tripeptide-1', 'palmitoyl tetrapeptide-7', 'palmitoyl pentapeptide-4', 'matrixyl', 'acetyl hexapeptide-8', 'argireline', 'copper tripeptide-1', 'ghk-cu', 'palmitoyl hexapeptide-12', 'tripeptide-1', 'hexapeptide-11'],
    fn: 'peptide', tags: ['peptide', 'anti-aging', 'gentle-active'], comedogenic: 0, strength: 'mild',
    note: 'Signal the skin to produce more collagen. Non-irritating and safe to pair with anything, but the human evidence is far weaker than for retinoids.'
  },
  'centella asiatica': {
    aliases: ['cica', 'centella asiatica extract', 'madecassoside', 'asiaticoside', 'asiatic acid', 'centella asiatica leaf extract', 'madecassic acid'],
    fn: 'soothing active', tags: ['soothing', 'barrier-support', 'antioxidant', 'gentle-active'], comedogenic: 0,
    note: 'Genuine wound-healing and anti-inflammatory evidence behind it, not just marketing. A reliable pick for reactive and post-procedure skin.'
  },
  'allantoin': { fn: 'soothing agent', tags: ['soothing', 'barrier-support'], comedogenic: 0 },
  'bisabolol': { aliases: ['alpha-bisabolol'], fn: 'soothing agent', tags: ['soothing'], comedogenic: 0 },
  'green tea extract': { aliases: ['camellia sinensis leaf extract', 'egcg', 'epigallocatechin gallate'], fn: 'antioxidant / soothing', tags: ['antioxidant', 'soothing'], comedogenic: 0 },
  'licorice root extract': { aliases: ['glycyrrhiza glabra root extract', 'licorice extract', 'glabridin'], fn: 'soothing / brightening', tags: ['soothing', 'brightening', 'gentle-active'], comedogenic: 0 },
  'oat extract': { aliases: ['avena sativa kernel extract', 'colloidal oatmeal', 'avena sativa kernel flour'], fn: 'soothing agent', tags: ['soothing', 'barrier-support'], comedogenic: 0,
    note: 'Colloidal oatmeal is an FDA-recognised skin protectant with solid eczema data.' },
  'zinc pca': { fn: 'sebum regulator', tags: ['sebum-regulating', 'acne-active', 'gentle-active'], comedogenic: 0 },
  'sulfur': { aliases: ['colloidal sulfur'], fn: 'acne active', tags: ['acne-active', 'antibacterial', 'drying', 'rosacea-friendly'], comedogenic: 0, strength: 'moderate' },
  'ectoin': { fn: 'soothing / protective', tags: ['soothing', 'humectant', 'barrier-support'], comedogenic: 0 },
  'beta-glucan': { aliases: ['beta glucan', 'sodium carboxymethyl beta-glucan'], fn: 'soothing / humectant', tags: ['soothing', 'humectant', 'barrier-support'], comedogenic: 0 },
  'snail secretion filtrate': { aliases: ['snail mucin', 'snail filtrate'], fn: 'humectant / soothing', tags: ['humectant', 'soothing'], comedogenic: 0 },
  'fermented galactomyces': { aliases: ['galactomyces ferment filtrate', 'saccharomyces ferment filtrate', 'pitera'], fn: 'ferment', tags: ['antioxidant', 'humectant', 'malassezia-feeding'], comedogenic: 0 },

  /* -------------------------------------------------------- UV filters */
  'zinc oxide': {
    fn: 'mineral UV filter', tags: ['uv-filter', 'uv-filter-mineral', 'broad-spectrum', 'soothing', 'rosacea-friendly'], comedogenic: 1,
    note: 'The broadest single-filter UV protection available, covering UVB through UVA1, and non-irritating enough for reactive skin. It does leave a white cast.'
  },
  'titanium dioxide': { fn: 'mineral UV filter', tags: ['uv-filter', 'uv-filter-mineral', 'rosacea-friendly'], comedogenic: 1,
    note: 'Strong UVB and short-UVA protection, weaker in long UVA than zinc oxide.' },
  'avobenzone': { aliases: ['butyl methoxydibenzoylmethane'], fn: 'chemical UV filter (UVA)', tags: ['uv-filter', 'uv-filter-chemical', 'broad-spectrum'], comedogenic: 0,
    note: 'The main UVA filter approved in the US. It photodegrades unless stabilised by octocrylene or a similar partner filter.' },
  'octinoxate': { aliases: ['ethylhexyl methoxycinnamate'], fn: 'chemical UV filter (UVB)', tags: ['uv-filter', 'uv-filter-chemical'], comedogenic: 0 },
  'octocrylene': { fn: 'chemical UV filter', tags: ['uv-filter', 'uv-filter-chemical', 'contact-allergen-minor'], comedogenic: 0 },
  'oxybenzone': { aliases: ['benzophenone-3'], fn: 'chemical UV filter', tags: ['uv-filter', 'uv-filter-chemical', 'contact-allergen-minor'], comedogenic: 0, pregnancy: 'caution',
    note: 'The filter with the highest systemic absorption in FDA studies, and the most common photoallergen among sunscreen filters. Restricted in several jurisdictions.' },
  'homosalate': { fn: 'chemical UV filter (UVB)', tags: ['uv-filter', 'uv-filter-chemical'], comedogenic: 0 },
  'octisalate': { aliases: ['ethylhexyl salicylate'], fn: 'chemical UV filter (UVB)', tags: ['uv-filter', 'uv-filter-chemical'], comedogenic: 0 },
  'tinosorb s': { aliases: ['bis-ethylhexyloxyphenol methoxyphenyl triazine', 'bemotrizinol'], fn: 'chemical UV filter', tags: ['uv-filter', 'uv-filter-chemical', 'broad-spectrum'], comedogenic: 0,
    note: 'A modern, photostable broad-spectrum filter. Approved in the EU, Asia, and Australia but not in the US.' },
  'tinosorb m': { aliases: ['methylene bis-benzotriazolyl tetramethylbutylphenol', 'bisoctrizole'], fn: 'chemical UV filter', tags: ['uv-filter', 'uv-filter-chemical', 'broad-spectrum'], comedogenic: 0 },
  'uvinul a plus': { aliases: ['diethylamino hydroxybenzoyl hexyl benzoate'], fn: 'chemical UV filter (UVA)', tags: ['uv-filter', 'uv-filter-chemical', 'broad-spectrum'], comedogenic: 0 },
  'uvinul t 150': { aliases: ['ethylhexyl triazone'], fn: 'chemical UV filter (UVB)', tags: ['uv-filter', 'uv-filter-chemical'], comedogenic: 0 },

  /* ---------------------------------------------------- irritants / flags */
  'fragrance': {
    aliases: ['parfum', 'perfume', 'aroma', 'fragrance (parfum)', 'parfum (fragrance)', 'flavor'],
    fn: 'fragrance', tags: ['fragrance', 'contact-allergen'], comedogenic: 0,
    note: 'A single legal term that can hide dozens of undisclosed compounds. Fragrance is the leading cause of cosmetic contact dermatitis, which is why sensitive and eczema-prone skin should avoid it.'
  },
  'limonene': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0,
    note: 'Oxidises on contact with air into a considerably stronger sensitiser than the fresh material.' },
  'linalool': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'citronellol': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'geraniol': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'eugenol': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'coumarin': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'benzyl salicylate': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'hexyl cinnamal': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'citral': { fn: 'fragrance component', tags: ['fragrance', 'contact-allergen'], comedogenic: 0 },
  'lavender oil': { aliases: ['lavandula angustifolia oil', 'lavandula angustifolia flower oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen'], comedogenic: 0 },
  'peppermint oil': { aliases: ['mentha piperita oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen'], comedogenic: 0 },
  'eucalyptus oil': { aliases: ['eucalyptus globulus leaf oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen'], comedogenic: 0 },
  'citrus oil': { aliases: ['citrus limon peel oil', 'citrus aurantium dulcis peel oil', 'bergamot oil', 'citrus bergamia peel oil', 'citrus grandis peel oil', 'lemon peel oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen', 'phototoxic'], comedogenic: 0,
    note: 'Cold-pressed citrus peel oils contain furocoumarins that are phototoxic — they can cause a burn-like reaction in sunlight.' },
  'tea tree oil': { aliases: ['melaleuca alternifolia leaf oil'], fn: 'essential oil', tags: ['essential-oil', 'acne-active', 'contact-allergen'], comedogenic: 0,
    note: 'Has real anti-acne evidence at around 5%, but it is also a frequent sensitiser and oxidises readily.' },
  'ylang ylang oil': { aliases: ['cananga odorata flower oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen'], comedogenic: 0 },
  'rosemary oil': { aliases: ['rosmarinus officinalis leaf oil'], fn: 'essential oil', tags: ['essential-oil', 'fragrance', 'contact-allergen'], comedogenic: 0 },
  'alcohol denat': {
    aliases: ['alcohol denat.', 'denatured alcohol', 'sd alcohol 40', 'sd alcohol 40-b', 'ethanol', 'isopropyl alcohol', 'alcohol'],
    fn: 'solvent', tags: ['drying-alcohol', 'irritant-potential', 'malassezia-safe'], comedogenic: 0,
    note: 'Gives a fast, weightless finish, which is why it is common in sunscreens and essences. High in the list it can strip the barrier on dry or sensitive skin; low in the list it rarely matters.'
  },
  'menthol': { fn: 'cooling agent', tags: ['irritant-potential', 'fragrance'], comedogenic: 0,
    note: 'The cooling sensation is nerve irritation, not an active benefit. Poor choice for rosacea or compromised barriers.' },
  'camphor': { fn: 'cooling agent', tags: ['irritant-potential', 'fragrance'], comedogenic: 0 },
  'witch hazel': { aliases: ['hamamelis virginiana extract', 'hamamelis virginiana water'], fn: 'astringent', tags: ['astringent', 'irritant-potential'], comedogenic: 0,
    note: 'Most commercial witch hazel is distilled with alcohol, which is where the tightening sensation comes from.' },
  'sodium lauryl sulfate': {
    aliases: ['sls'], fn: 'surfactant', tags: ['harsh-surfactant', 'irritant-potential'], comedogenic: 0,
    note: 'The standard irritant control in dermatological patch testing — it is literally what researchers use to provoke irritation. Fine in a rinse-off shampoo, harsh in a facial cleanser.'
  },
  'sodium laureth sulfate': { aliases: ['sles'], fn: 'surfactant', tags: ['surfactant'], comedogenic: 0,
    note: 'Substantially milder than SLS despite the near-identical name.' },
  'cocamidopropyl betaine': { fn: 'mild surfactant', tags: ['surfactant', 'contact-allergen-minor'], comedogenic: 0 },
  'coco-glucoside': { aliases: ['decyl glucoside', 'lauryl glucoside', 'coco glucoside'], fn: 'mild surfactant', tags: ['surfactant', 'gentle-cleanser'], comedogenic: 0 },
  'walnut shell powder': { aliases: ['juglans regia shell powder', 'apricot kernel powder', 'prunus armeniaca seed powder'], fn: 'physical scrub', tags: ['physical-scrub', 'irritant-potential'], comedogenic: 0,
    note: 'Irregular, sharp-edged particles that cause micro-tears. Dermatologists broadly advise against them on the face.' },
  'baking soda': { aliases: ['sodium bicarbonate'], fn: 'pH adjuster', tags: ['high-ph', 'irritant-potential'], comedogenic: 0,
    note: 'At pH ~9 it overwhelms the skin\'s acid mantle. Has no business in a leave-on facial product.' },

  /* ------------------------------------------------------- preservatives */
  'phenoxyethanol': { fn: 'preservative', tags: ['preservative'], comedogenic: 0,
    note: 'The most common modern preservative. Capped at 1% in the EU and well tolerated at that level.' },
  'ethylhexylglycerin': { fn: 'preservative booster', tags: ['preservative'], comedogenic: 0 },
  'sodium benzoate': { fn: 'preservative', tags: ['preservative'], comedogenic: 0 },
  'potassium sorbate': { fn: 'preservative', tags: ['preservative'], comedogenic: 0 },
  'methylparaben': { aliases: ['propylparaben', 'ethylparaben', 'butylparaben', 'parabens'], fn: 'preservative', tags: ['preservative', 'paraben'], comedogenic: 0,
    note: 'Among the best-studied and least sensitising preservatives available. The endocrine concern comes from doses far above cosmetic exposure.' },
  'methylisothiazolinone': { aliases: ['mi', 'methylchloroisothiazolinone', 'cmit/mit'], fn: 'preservative', tags: ['preservative', 'contact-allergen'], comedogenic: 0,
    note: 'Caused a European epidemic of contact allergy and is now banned in EU leave-on products. Avoid it in anything that stays on the skin.' },
  'dmdm hydantoin': { aliases: ['imidazolidinyl urea', 'diazolidinyl urea', 'quaternium-15'], fn: 'preservative', tags: ['preservative', 'formaldehyde-releaser', 'contact-allergen'], comedogenic: 0,
    note: 'A formaldehyde releaser — a meaningful allergen risk if you are formaldehyde-sensitive.' },
  'chlorphenesin': { fn: 'preservative', tags: ['preservative'], comedogenic: 0 },
  'benzyl alcohol': { fn: 'preservative', tags: ['preservative', 'contact-allergen-minor'], comedogenic: 0 },

  /* ------------------------------------------------- texture / film-forming */
  'xanthan gum': { fn: 'thickener', tags: ['thickener'], comedogenic: 0 },
  'carbomer': { fn: 'thickener', tags: ['thickener'], comedogenic: 0 },
  'sodium hydroxide': { fn: 'pH adjuster', tags: ['ph-adjuster'], comedogenic: 0 },
  'tromethamine': { aliases: ['triethanolamine'], fn: 'pH adjuster', tags: ['ph-adjuster'], comedogenic: 0 },
  'disodium edta': { aliases: ['tetrasodium edta', 'edta'], fn: 'chelator', tags: ['chelator'], comedogenic: 0 },
  'polysorbate 20': { aliases: ['polysorbate 60', 'polysorbate 80'], fn: 'emulsifier', tags: ['emulsifier', 'malassezia-feeding'], comedogenic: 0 },
  'peg-100 stearate': { aliases: ['peg-40 stearate', 'peg-40 hydrogenated castor oil'], fn: 'emulsifier', tags: ['emulsifier'], comedogenic: 0 },
  'mica': { aliases: ['ci 77019'], fn: 'colorant / optical', tags: ['colorant'], comedogenic: 0 },
  'iron oxides': { aliases: ['ci 77491', 'ci 77492', 'ci 77499'], fn: 'colorant', tags: ['colorant', 'visible-light-protection'], comedogenic: 0,
    note: 'In a tinted sunscreen, iron oxides are what provide visible-light protection — which matters for melasma, where UV filters alone are not enough.' }
};

/* Ingredients whose names contain another entry's name and would otherwise be
 * swallowed by a naive substring match. Checked before the general pass. */
const MATCH_EXCEPTIONS = [
  { pattern: /\bcetearyl alcohol\b/, canonical: 'cetearyl alcohol' },
  { pattern: /\bcetyl alcohol\b/, canonical: 'cetyl alcohol' },
  { pattern: /\bstearyl alcohol\b/, canonical: 'stearyl alcohol' },
  { pattern: /\bbehenyl alcohol\b/, canonical: 'behenyl alcohol' },
  { pattern: /\bbenzyl alcohol\b/, canonical: 'benzyl alcohol' },
  { pattern: /\blanolin alcohol\b/, canonical: 'lanolin' },
  { pattern: /\bc12-15 alkyl benzoate\b/, canonical: null },
  { pattern: /\bcetearyl glucoside\b/, canonical: null }
];

if (typeof module !== 'undefined') module.exports = { INGREDIENTS, MATCH_EXCEPTIONS, UNKNOWN_SKIN_SAFE_FILLERS };
