// Build healthy meal ideas from what is in the fridge and pantry.
import { FOOD_BY_KEY, matchFood, parseIngredient } from './nutrition.js';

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
export function buildMeals(keys, { type = 'All', seed = 1, count = 12 } = {}) {
  const foods = [...keys].map(k => FOOD_BY_KEY[k]).filter(Boolean);
  const rand = rng(seed);
  const ideas = [];
  for (const tpl of T) {
    if (type !== 'All' && tpl.type !== type && !(type === 'Lunch' && tpl.type === 'Dinner') && !(type === 'Dinner' && tpl.type === 'Lunch')) continue;
    for (let attempt = 0; attempt < 6; attempt++) {
      const pick = {}, used = new Set();
      let ok = true;
      for (const [label, spec, grams, req, sizes] of tpl.slots) {
        const opts = foods.filter(f => allowed(spec, f) && !used.has(f.key));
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
  for (const i of ideas) { per[i.tpl] = (per[i.tpl] || 0) + 1; if (per[i.tpl] <= 2) out.push(i); if (out.length >= count) break; }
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
  return { tpl: tpl.id, type: tpl.type, title, minutes: tpl.minutes, servings: 1, ingredients, steps, per: t, score, health: healthLabel(t, vegG) };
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
