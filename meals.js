// Build healthy meal ideas from what is in the fridge and pantry.
import { FOOD_BY_KEY, matchFood, parseIngredient, perServing } from './nutrition.js';

export const STAPLES = ['salt', 'black pepper', 'olive oil', 'cumin', 'garlic', 'water'];

/** Canonical food keys the pantry holds. */
export function pantryKeys(pantry, assumeStaples) {
  const keys = new Set();
  for (const item of pantry) {
    const f = item.key ? FOOD_BY_KEY[item.key] : matchFood(item.name);
    if (f) keys.add(f.key);
  }
  if (assumeStaples) STAPLES.forEach(k => keys.add(k));
  return keys;
}

const IGNORE_GROUPS = new Set(['spice', 'liquid']);

/** How well each saved recipe can be made right now. */
export function matchRecipes(recipes, keys) {
  const out = [];
  for (const r of recipes) {
    const need = [];
    for (const line of r.ingredients) {
      const p = parseIngredient(line);
      if (!p.food) continue;
      const food = FOOD_BY_KEY[p.food];
      if (IGNORE_GROUPS.has(food.group) && food.key !== 'chicken broth') continue;
      need.push({ line, key: p.food, have: haveFood(p.food, keys) });
    }
    if (!need.length) continue;
    const have = need.filter(n => n.have).length;
    out.push({ recipe: r, have, of: need.length, missing: need.filter(n => !n.have), pct: have / need.length });
  }
  return out.sort((a, b) => b.pct - a.pct || a.missing.length - b.missing.length);
}

// close substitutes count as "have"
const SUBS = {
  'chicken breast': ['chicken thigh', 'rotisserie chicken', 'turkey breast'], 'chicken thigh': ['chicken breast'],
  'rotisserie chicken': ['chicken breast', 'chicken thigh'], 'ground beef': ['ground turkey', 'ground chicken', 'ground pork'],
  'ground turkey': ['ground beef', 'ground chicken'], 'white rice': ['brown rice', 'cooked rice'], 'cooked rice': ['white rice', 'brown rice'],
  'brown rice': ['white rice', 'cooked rice'], 'greek yogurt': ['yogurt'], 'yogurt': ['greek yogurt'], 'milk': ['almond milk', 'oat milk', 'soy milk'],
  'cheddar cheese': ['mozzarella'], 'mozzarella': ['cheddar cheese'], 'lettuce': ['spinach', 'kale'], 'spinach': ['kale', 'lettuce'],
  'kidney beans': ['black beans', 'chickpeas'], 'black beans': ['kidney beans'], 'lemon juice': ['lemon', 'lime', 'lime juice'],
  'lemon': ['lemon juice', 'lime'], 'lime': ['lime juice', 'lemon'], 'tortilla': ['corn tortilla', 'pita'], 'pasta': ['rice noodles'],
  'olive oil': ['butter', 'coconut oil'], 'sugar': ['brown sugar', 'honey', 'maple syrup'],
  'honey': ['maple syrup'], 'maple syrup': ['honey'], 'bell pepper': ['zucchini'], 'onion': ['green onion'],
};
export function haveFood(key, keys) {
  return keys.has(key) || (SUBS[key] || []).some(k => keys.has(k));
}

// ---------- meal templates (grams per serving) ----------
// slot: [label, groups or food keys allowed, grams, required]
// In names and steps, [ ... ] is dropped when a slot inside it is empty; a step that ends up empty is left out.
const T = [
  { id: 'stirfry', type: 'Dinner', name: '{p} & {v} stir-fry', minutes: 25,
    slots: [['p', 'meat|fish|tofu|tempeh|edamame', 150, 1], ['v', 'veg', 90, 1], ['v2', 'veg', 70, 0], ['g', 'white rice|brown rice|cooked rice|rice noodles|ramen noodles|quinoa|pasta', 70, 0],
      ['s', 'soy sauce|teriyaki sauce|sriracha|curry paste', 15, 0], ['o', 'olive oil|coconut oil', 8, 0], ['a', 'garlic|ginger|green onion', 8, 0]],
    steps: ['[Cook the {g} following the packet.]', 'Cut the {p} and the vegetables into bite-size pieces.', 'Heat a little oil in a large pan over high heat. Cook the {p} 5–7 minutes until cooked through, then set aside.', 'Stir-fry the {v}[, {v2}][ and {a}] 3–4 minutes so they stay crisp.', 'Return the {p}[, add the {s}] and toss for 1 minute.[ Serve over the {g}.]'] },
  { id: 'sheetpan', type: 'Dinner', name: 'Sheet-pan {p} with {v}[ and {st}]', minutes: 35,
    slots: [['p', 'chicken breast|chicken thigh|sausage|salmon|cod|tofu|chickpeas|pork chop|shrimp', 150, 1], ['v', 'veg', 110, 1], ['v2', 'veg', 80, 0], ['st', 'starch', 150, 0], ['o', 'olive oil', 10, 0], ['sp', 'cumin', 2, 0]],
    steps: ['Heat the oven to 425°F / 220°C and line a tray.', '[Cut the {st} into 2 cm pieces, toss with a little oil and spices, and roast for 10 minutes.]', 'Add the {p} and the vegetables to the tray, drizzle with oil and season with salt, pepper and spices.', 'Roast 15–20 minutes more until the {p} is cooked through and the vegetables are browned.'] },
  { id: 'scramble', type: 'Breakfast', name: '{v}[ & {d}] egg scramble', minutes: 10,
    slots: [['e', 'egg', 150, 1], ['v', 'veg|greens', 70, 1], ['d', 'cheddar cheese|feta|goat cheese|mozzarella|parmesan|cottage cheese', 20, 0], ['g', 'bread|tortilla|bagel|pita', 40, 0], ['o', 'olive oil|butter', 5, 0], ['f', 'avocado|fruit', 70, 0]],
    steps: ['Beat the eggs with salt and pepper.', 'Warm a little [{o}|oil] in a non-stick pan and soften the {v} for 2–3 minutes.', 'Pour in the eggs and stir gently over low heat until just set.[ Fold in the {d}.]', '[Serve with toasted {g}.][ Add {f} on the side.]'] },
  { id: 'bowl', type: 'Lunch', name: '{p} power bowl with {v}', minutes: 20,
    slots: [['g', 'quinoa|brown rice|white rice|cooked rice|couscous', 55, 1], ['p', 'meat|fish|egg|plant', 130, 1], ['v', 'veg', 80, 1], ['v2', 'veg|greens', 60, 0], ['x', 'avocado|feta|hummus|nut', 30, 0], ['s', 'salad dressing|tahini|salsa|soy sauce|lemon juice|lemon|lime|pesto|greek yogurt', 20, 0]],
    steps: ['Cook the {g} following the packet.', 'Cook or warm the {p} and season it well.', 'Slice the {v}[ and {v2}].', 'Build the bowl: {g}, then {p} and the vegetables[, then {x}].[ Finish with the {s}.]'] },
  { id: 'salad', type: 'Lunch', name: 'Big {p} salad', minutes: 15,
    slots: [['l', 'greens', 80, 1], ['p', 'meat|fish|egg|plant', 120, 1], ['v', 'veg', 70, 1], ['v2', 'veg|apple|pear|strawberries|blueberries|orange|mango|grapes|peach', 60, 0], ['x', 'feta|goat cheese|parmesan|cheddar cheese|nut|avocado', 25, 0], ['s', 'salad dressing|olive oil|balsamic vinegar|vinegar|lemon|lemon juice|tahini', 15, 0]],
    steps: ['Cook the {p} if needed and let it cool a little.', 'Wash and dry the {l}. Chop the {v}[ and {v2}].', 'Toss everything in a big bowl with [the {s}|a little oil and vinegar], salt and pepper.', '[Top with the {x}.]'] },
  { id: 'pasta', type: 'Dinner', name: '[{p} ]pasta with {v}', minutes: 25,
    slots: [['g', 'pasta', 85, 1], ['p', 'meat|fish|plant', 110, 0], ['v', 'veg|greens', 90, 1], ['v2', 'veg|greens', 60, 0], ['s', 'tomato sauce|canned tomatoes|pesto|olive oil', 110, 1], ['c', 'parmesan|mozzarella|feta|ricotta', 12, 0], ['a', 'garlic', 6, 0]],
    steps: ['Boil the {g} in salted water until just tender. Save a cup of the cooking water.', '[Brown the {p} in a large pan. ]Add[ the {a},] the {v}[ and {v2}] and cook 4–5 minutes.', 'Stir in the {s} and simmer 5 minutes.', 'Toss in the {g} with a splash of pasta water.[ Top with the {c}.]'] },
  { id: 'tacos', type: 'Dinner', name: '{p} tacos with {v}', minutes: 20,
    slots: [['t', 'tortilla|corn tortilla', 90, 1], ['p', 'meat|fish|black beans|kidney beans|tofu|egg', 120, 1], ['v', 'veg|greens', 70, 1], ['x', 'salsa|avocado|greek yogurt|sour cream|cheddar cheese', 40, 0], ['l', 'lime|lemon', 15, 0], ['sp', 'cumin', 2, 0]],
    steps: ['Season the {p} with spices, salt and pepper and cook it through in a hot pan.', 'Slice the {v} thinly.', 'Warm the {t} in a dry pan.', 'Fill with the {p} and {v}.[ Top with the {x}.][ Finish with a squeeze of {l}.]'] },
  { id: 'oats', type: 'Breakfast', name: '{f} overnight oats', minutes: 5,
    slots: [['g', 'oats', 45, 1], ['m', 'milk|almond milk|oat milk|soy milk|greek yogurt|yogurt', 160, 1], ['f', 'fruit', 80, 1], ['n', 'nut|protein powder', 15, 0], ['sw', 'honey|maple syrup', 8, 0]],
    steps: ['Stir the {g} and {m}[ and {n}] together in a jar.', 'Cover and chill overnight, or at least 2 hours.', 'Top with the {f}[ and a drizzle of {sw}].'] },
  { id: 'parfait', type: 'Breakfast', name: '{f} protein yogurt bowl', minutes: 5,
    slots: [['y', 'greek yogurt|cottage cheese|yogurt', 200, 1], ['f', 'fruit', 100, 1], ['n', 'granola|nut|oats', 25, 0], ['sw', 'honey|maple syrup', 7, 0]],
    steps: ['Spoon the {y} into a bowl.', 'Top with the {f}[ and {n}].', '[Finish with a drizzle of {sw}.]'] },
  { id: 'soup', type: 'Dinner', name: '{p} & {v} soup', minutes: 35,
    slots: [['b', 'chicken broth', 350, 1], ['p', 'meat|plant|fish', 120, 1], ['v', 'veg', 80, 1], ['v2', 'veg|greens', 70, 0], ['v3', 'onion|celery|carrot', 50, 0], ['g', 'pasta|white rice|brown rice|potato|quinoa', 35, 0], ['a', 'garlic', 5, 0]],
    steps: ['[Soften the {v3}[ and {a}] in a pot with a little oil for 5 minutes.]', 'Add the {b} and {p}[ and {g}] and bring to a simmer.', 'Add the {v}[ and {v2}] and simmer 15–20 minutes until everything is tender.', 'Season with salt and pepper.'] },
  { id: 'wrap', type: 'Lunch', name: '{p} wrap with {v}', minutes: 10,
    slots: [['t', 'tortilla|pita', 45, 1], ['p', 'meat|fish|egg|hummus|plant', 110, 1], ['v', 'greens|veg', 50, 1], ['v2', 'veg', 40, 0], ['x', 'hummus|greek yogurt|avocado|cheddar cheese|feta|mustard|salsa', 30, 0]],
    steps: ['Warm the {t}.', 'Fill it with the {p} and the vegetables[, then add the {x}].', 'Roll up tightly and cut in half.'] },
  { id: 'snack', type: 'Snack', name: '{p} & {f} snack plate', minutes: 5,
    slots: [['p', 'greek yogurt|cottage cheese|hummus|egg|cheddar cheese|edamame|peanut butter|almonds|turkey breast', 150, 1, { 'cheddar cheese': 30, 'peanut butter': 30, almonds: 30, hummus: 60, egg: 100, 'turkey breast': 60 }],
      ['f', 'fruit|veg', 120, 1], ['x', 'nut|crackers', 20, 0]],
    steps: ['Arrange the {p} and {f}[ with the {x}] on a plate.'] },
];

function allowed(spec, food) {
  return spec.split('|').some(s => s === food.group || s === food.key);
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Make healthy meal ideas from pantry keys. */
export function buildMeals(keys, { type = 'All', seed = 1, count = 12, perTpl = 2, prefer = null } = {}) {
  const foods = [...keys].map(k => FOOD_BY_KEY[k]).filter(Boolean);
  const rand = rng(seed);
  const ideas = [];
  for (const tpl of T) {
    if (type !== 'All' && tpl.type !== type && !(type === 'Lunch' && tpl.type === 'Dinner') && !(type === 'Dinner' && tpl.type === 'Lunch')) continue;
    for (let attempt = 0; attempt < 6; attempt++) {
      const pick = {}, used = new Set();
      let ok = true;
      for (const [label, spec, grams, req, sizes] of tpl.slots) {
        let opts = foods.filter(f => allowed(spec, f) && !used.has(f.key));
        if (prefer && prefer.size) { const pf = opts.filter(f => prefer.has(f.key)); if (pf.length) opts = pf; } // foods the cook asked for come first
        if (!opts.length) { if (req) { ok = false; break; } continue; }
        const f = opts[Math.floor(rand() * opts.length)];
        used.add(f.key);
        pick[label] = { food: f, grams: (sizes && sizes[f.key]) || grams };
      }
      if (!ok) break;
      const idea = makeIdea(tpl, pick);
      if (!ideas.some(i => i.title === idea.title)) ideas.push(idea);
    }
  }
  ideas.forEach(i => { i.rank = i.score + rand() * 1.2; });
  ideas.sort((a, b) => b.rank - a.rank);
  const per = {}, out = [];
  for (const i of ideas) { per[i.tpl] = (per[i.tpl] || 0) + 1; if (per[i.tpl] <= perTpl) out.push(i); if (out.length >= count) break; }
  return out;
}

/** Fill a template string: {x} names, [optional parts], [a|b] = a if its slots exist, else b. */
export function fillText(s, pick) {
  const name = l => (pick[l] ? pick[l].food.name : null);
  const sub = t => t.replace(/\{(\w+)\}/g, (m, l) => name(l));
  const has = t => [...t.matchAll(/\{(\w+)\}/g)].every(m => name(m[1]));
  // innermost brackets first
  let prev;
  do {
    prev = s;
    s = s.replace(/\[([^\[\]]*)\]/g, (m, inner) => {
      const alts = inner.split('|');
      if (alts.length === 2) return has(alts[0]) ? alts[0] : alts[1];
      return has(inner) ? inner : '';
    });
  } while (s !== prev);
  if (!has(s)) return '';
  return sub(s).replace(/\s{2,}/g, ' ').trim();
}

function makeIdea(tpl, pick) {
  const steps = tpl.steps.map(s => fillText(s, pick)).filter(Boolean);
  const ingredients = [], t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  let vegG = 0;
  for (const [label] of tpl.slots) {
    const it = pick[label]; if (!it) continue;
    const { food, grams } = it;
    ingredients.push(formatAmount(food, grams));
    const k = grams / 100;
    t.kcal += food.kcal * k; t.p += food.p * k; t.c += food.c * k; t.f += food.f * k; t.fib += food.fib * k;
    if (['veg', 'greens', 'fruit'].includes(food.group)) vegG += grams;
  }
  let score = 0;
  score += Math.min(t.p, 40) / 40 * 3;
  score += t.kcal >= 300 && t.kcal <= 650 ? 2 : (tpl.type === 'Snack' && t.kcal < 350 ? 2 : 0);
  score += Math.min(t.fib, 10) / 10 * 1.5;
  score += Math.min(vegG, 200) / 200 * 2;
  score -= Math.max(0, t.f - 30) / 10;
  const title = fillText(tpl.name, pick).replace(/^./, c => c.toUpperCase());
  return { tpl: tpl.id, type: tpl.type, title, minutes: tpl.minutes, servings: 1, ingredients, steps, per: t, score, health: healthLabel(t, vegG), foodKeys: Object.values(pick).map(x => x.food.key), meatFree: Object.values(pick).every(x => !['meat', 'fish'].includes(x.food.group)) };
}

function healthLabel(t, vegG) {
  const out = [];
  if (t.p >= 25) out.push('High protein');
  if (t.fib >= 8) out.push('High fibre');
  if (vegG >= 150) out.push('Veg-packed');
  if (t.kcal < 500) out.push('Under 500 cal');
  return out;
}

/** Write grams as a kitchen amount that the nutrition reader will read back the same. */
export function formatAmount(food, grams) {
  if (food.key === 'egg') return `${Math.max(1, Math.round(grams / 50))} eggs`;
  if (food.pc && food.pc >= 40 && ['grain', 'fruit', 'veg', 'starch'].includes(food.group) && grams >= food.pc * 0.4) {
    const n = Math.round(grams / food.pc * 2) / 2;
    const plural = n > 1 && !/s$/.test(food.name) ? food.name + (/o$/.test(food.name) ? 'es' : 's') : food.name;
    return `${n === 0.5 ? '1/2' : n} ${plural}`;
  }
  if (['fat', 'sauce', 'sweet', 'nut', 'spice'].includes(food.group) && grams <= 30 && food.cup) {
    const tbsp = grams / (food.cup / 16);
    if (tbsp < 0.9) return `${Math.max(1, Math.round(tbsp * 3))} tsp ${food.name}`;
    return `${Math.round(tbsp * 2) / 2} tbsp ${food.name}`;
  }
  if (food.group === 'liquid' || food.key === 'milk') return `${Math.round(grams / 10) * 10} ml ${food.name}`;
  return `${Math.round(grams / 5) * 5} g ${food.name}`;
}


// ---------- "suggest me something": plain-words requests, no AI service ----------
const TYPE_WORDS = [
  ['Breakfast', /\b(breakfasts?|brunch)\b/], ['Lunch', /\blunch(es)?\b/], ['Dinner', /\b(dinners?|suppers?|evening meal)\b/],
  ['Snack', /\b(snacks?|nibbles?)\b/], ['Dessert', /\b(desserts?|something sweet|sweet treat)\b/], ['Drink', /\b(drinks?|smoothies?)\b/],
];
const STOP = new Set(('a an the some something anything any with using use and or for me my i we want need please suggest suggestion suggestions give show find make cook can could would like ' +
  'idea ideas meal meals food foods recipe recipes that is are to of in on from have got has what whats should eat eating try something-with im dish dishes option options').split(' '));

/** Turn a request like "a healthy 5-minute breakfast with eggs" into things the app can check. */
export function parseRequest(text, forceType = null) {
  let t = ' ' + String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[.,;!?]/g, ' , ') + ' ';
  const req = { text: String(text || '').trim(), type: forceType, healthy: false, maxMinutes: null, protein: false, maxKcal: null, veg: false, want: [], notes: [], unknown: [] };
  const take = re => { const m = t.match(re); if (m) t = t.replace(re, ' '); return m; };
  if (!req.type) for (const [ty, re] of TYPE_WORDS) { if (re.test(t)) { req.type = ty; break; } }
  for (const [, re] of TYPE_WORDS) t = t.replace(re, ' ');
  let m = take(/\b(?:under|within|less than|in|max(?:imum)?|up to|about|around|takes?|ready in)?\s*(\d{1,3})\s*-?\s*(?:minutes?|mins?)\b/);
  if (m) req.maxMinutes = +m[1];
  if (take(/\b(?:half an hour|30 ?min)\b/)) req.maxMinutes = req.maxMinutes || 30;
  if (take(/\b(quick(?:ly)?|fast|speedy|rapid|in a hurry|short on time|no time)\b/)) req.maxMinutes = req.maxMinutes || 20;
  if (take(/\b(easy|simple|effortless|lazy)\b/)) req.maxMinutes = req.maxMinutes || 30;
  if (take(/\b(high|extra|lots of|loaded with|more|good source of)[- ]?protein\b|\bprotein[- ](rich|packed|heavy)\b|\bprotein\b|\bmuscle\b|\bgym\b|\bpost[- ]?workout\b/)) req.protein = true;
  m = take(/\b(?:under|below|less than|max(?:imum)?|up to)\s*(\d{2,4})\s*(?:cal(?:orie)?s?|kcal)\b/);
  if (m) req.maxKcal = +m[1];
  if (take(/\b(low|few|fewer|light|lighter)[- ]?(cal(?:orie)?s?|kcal)?\b|\bdiet\b|\bslimming\b|\bweight loss\b/)) req.maxKcal = req.maxKcal || 450;
  if (take(/\b(healthy|healthier|health|nutritious|wholesome|clean|balanced|good for me|nourishing)\b/)) req.healthy = true;
  if (take(/\b(vegetarian|veggie|meatless|meat[- ]?free|no meat|plant[- ]?based|vegan)\b/)) { req.veg = true; if (/vegan/.test(req.text.toLowerCase())) req.notes.push('For vegan I can only check there is no meat or fish, so look at eggs and dairy yourself.'); }
  // what is left may name foods: "with chicken and rice"
  for (const phrase of t.split(/,|\band\b|\bwith\b|\bplus\b|\bno\b/)) {
    const words = phrase.split(/\s+/).filter(w => w && !STOP.has(w) && !/^\d+$/.test(w));
    if (!words.length) continue;
    const f = matchFood(words.join(' '));
    if (f) { if (!req.want.includes(f.key)) req.want.push(f.key); continue; }
    for (const w of words) { const g = matchFood(w); if (g) { if (!req.want.includes(g.key)) req.want.push(g.key); } else if (w.length > 2) req.unknown.push(w); }
  }
  return req;
}

/** Short chips that say what was understood. */
export function describeRequest(req) {
  const out = [];
  if (req.type) out.push(req.type.toLowerCase());
  if (req.healthy) out.push('healthy');
  if (req.maxMinutes) out.push(`${req.maxMinutes} min or less`);
  if (req.protein) out.push('high protein');
  if (req.maxKcal) out.push(`under ${req.maxKcal} cal`);
  if (req.veg) out.push('no meat or fish');
  for (const k of req.want) out.push(FOOD_BY_KEY[k].name);
  return out;
}

const recipeKeyCache = new Map();
/** Foods a saved recipe uses: from its ingredient lines, its title, and any text read from its screenshot. */
function recipeKeys(r) {
  const sig = r.id + '|' + (r.ingredients || []).length + '|' + (r.rawText || r.text || '').length + '|' + r.title;
  const hit = recipeKeyCache.get(r.id);
  if (hit && hit.sig === sig) return hit.keys;
  const keys = new Set();
  for (const l of r.ingredients || []) { const p = parseIngredient(l); if (p.food) keys.add(p.food); }
  const lines = [r.title, ...String(r.rawText || r.text || '').split('\n').slice(0, 120)];
  for (const l of lines) { const f = matchFood(l); if (f) keys.add(f.key); }
  recipeKeyCache.set(r.id, { sig, keys });
  return keys;
}

/** What a candidate meets and misses. c: {types[], minutes, kcal, p, fib, vegetarian, keys:Set}. */
function check(c, req) {
  const missed = [];
  const known = v => v != null && !Number.isNaN(v);
  if (req.type && !c.types.includes(req.type)) missed.push(`not a ${req.type.toLowerCase()} recipe`);
  if (req.maxMinutes) { if (!known(c.minutes)) missed.push('time not known'); else if (c.minutes > req.maxMinutes) missed.push(`takes ${c.minutes} min`); }
  if (req.protein) { const need = req.type === 'Snack' ? 12 : req.type === 'Breakfast' ? 18 : 25; if (!known(c.p)) missed.push('protein not known'); else if (c.p < need) missed.push(`only ${Math.round(c.p)} g protein`); }
  if (req.maxKcal) { if (!known(c.kcal)) missed.push('calories not known'); else if (c.kcal > req.maxKcal) missed.push(`${Math.round(c.kcal)} cal`); }
  if (req.healthy) {
    if (!known(c.kcal)) missed.push('calories not known');
    else if (c.kcal > 600 || !((known(c.p) && c.p >= 15) || (known(c.fib) && c.fib >= 5) || c.kcal <= 400)) missed.push('not very healthy by the numbers');
  }
  if (req.veg && c.vegetarian !== true) missed.push('may contain meat or fish');
  for (const k of req.want) if (!haveFood(k, c.keys)) missed.push(`no ${FOOD_BY_KEY[k].name}`);
  return missed;
}

/**
 * Suggest meals for a request. Looks at the saved recipes and at built-in ideas made from the kitchen stock.
 * Returns { req, recipes, ideas, closest, noStock }: recipes/ideas fit everything; closest is filled only when nothing does.
 */
export function suggest(req, { recipes = [], keys = new Set(), seed = 1 } = {}) {
  const noStock = keys.size === 0 || [...keys].every(k => STAPLES.includes(k));
  const matches = new Map(matchRecipes(recipes, keys).map(m => [m.recipe.id, m]));
  const cands = [];
  for (const r of recipes) {
    const per = perServing(r), m = matches.get(r.id);
    const c = { kind: 'recipe', recipe: r, title: r.title, types: r.mealTypes || [], minutes: r.minutes || null, kcal: per ? per.kcal : null, p: per ? per.p : null, fib: null,
      vegetarian: (r.tags || []).includes('Vegetarian'), keys: recipeKeys(r), match: m || null, score: 0 };
    c.missed = check(c, req);
    if (m && !noStock) { if (m.missing.length > 1) c.missed.push(`${m.missing.length} ingredients to buy`); c.score = m.pct * 3 - m.missing.length * 0.3; }
    else if (!noStock) c.score = 0.5; // a screenshot with no readable ingredients: kitchen can't be checked
    cands.push(c);
  }
  if (!noStock && !['Dessert', 'Drink'].includes(req.type)) {
    const seen = new Set();
    for (let s = 0; s < 4; s++) for (const i of buildMeals(keys, { type: req.type || 'All', seed: seed * 7 + s, count: 60, perTpl: 5, prefer: new Set(req.want) })) {
      if (seen.has(i.title)) continue; seen.add(i.title);
      const c = { kind: 'idea', idea: i, title: i.title, types: [i.type, ...(i.type === 'Lunch' ? ['Dinner'] : i.type === 'Dinner' ? ['Lunch'] : [])], minutes: i.minutes, kcal: i.per.kcal, p: i.per.p, fib: i.per.fib,
        vegetarian: i.meatFree, keys: new Set(i.foodKeys), score: i.score };
      c.missed = check(c, req);
      cands.push(c);
    }
  }
  const byScore = (a, b) => b.score - a.score;
  const fits = cands.filter(c => !c.missed.length).sort(byScore);
  const out = { req, noStock, recipes: fits.filter(c => c.kind === 'recipe').slice(0, 5), ideas: fits.filter(c => c.kind === 'idea').slice(0, 4), closest: [] };
  if (!fits.length) out.closest = cands.sort((a, b) => a.missed.length - b.missed.length || byScore(a, b)).slice(0, 3);
  return out;
}
