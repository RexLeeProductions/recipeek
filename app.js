import * as db from './db.js';
import { recipeNutrition, scaleLine, FOOD_BY_KEY, matchFood, FOODS, isHeading } from './nutrition.js';
import { parseRecipeText, categorize, MEAL_TYPES, TAGS } from './parse.js';
import { pantryKeys, matchRecipes, buildMeals, haveFood } from './meals.js';
import * as vision from './vision.js';
import { SAMPLES } from './samples.js';
import { showInstall, offerInstall, isStandalone, isIOS } from './install.js';
import { maybeShowWhatsNew, showWhatsNew, CHANGES, CURRENT } from './whatsnew.js';
import { isUnlocked, loadUnlock, redeem, ownedPacks, packRecipes, PACKS, ETSY_SHOP } from './unlock.js';

// ---------- tiny DOM helper (all text goes in as text, never as HTML) ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
const $ = s => document.querySelector(s);
const main = $('#main');
const r0 = n => Math.round(n || 0);

let urls = [];
function imgUrl(blob) { const u = URL.createObjectURL(blob); urls.push(u); return u; }

function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

function progressBox(label) {
  const bar = h('div', { class: 'bar' }), text = h('p', { class: 'muted' }, label);
  const box = h('div', { class: 'progress card' }, text, h('div', { class: 'track' }, bar));
  return { box, set(p, l) { bar.style.width = Math.round(p * 100) + '%'; if (l) text.textContent = l; } };
}

async function thumbnail(blob, max = 700) {
  const img = await createImageBitmap(blob);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = h('canvas', { width: Math.round(img.width * s), height: Math.round(img.height * s) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
}

function pickFiles({ multiple = false } = {}) {
  return new Promise(res => {
    const i = h('input', { type: 'file', accept: 'image/*', multiple, style: 'display:none' });
    i.addEventListener('change', () => { res([...i.files]); i.remove(); });
    document.body.append(i); i.click();
  });
}

let state = { filter: 'All', search: '', draft: null, mealType: 'All', seed: 1, scale: {} };

// ---------- router ----------
const TABS = [['recipes', 'Recipes', '📖'], ['add', 'Add', '➕'], ['pantry', 'My Kitchen', '🥕'], ['meals', 'Meals', '🍽️'], ['list', 'List', '🛒']];
function nav() {
  return h('nav', { class: 'tabs' }, TABS.map(([id, label, icon]) =>
    h('a', { href: '#' + id, class: location.hash.slice(1).split('/')[0] === id || (!location.hash && id === 'recipes') ? 'on' : '' }, h('span', { class: 'ti' }, icon), label)));
}

async function render() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  if (!isUnlocked()) { main.replaceChildren(viewLock()); $('#nav').replaceChildren(); return; }
  const [route, arg] = (location.hash.slice(1) || 'recipes').split('/');
  const views = { recipes: viewRecipes, recipe: viewRecipe, add: viewAdd, edit: viewEdit, pantry: viewPantry, meals: viewMeals, list: viewList, settings: viewSettings };
  const view = views[route] || viewRecipes;
  const content = await view(arg);
  main.replaceChildren(content);
  $('#nav').replaceChildren(nav());
  if (route === 'settings' && arg === 'packs') $('#packs')?.scrollIntoView(); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

// ---------- unlock codes and recipe packs ----------
/** A box to type a code into. onDone(result) runs after a good code. */
function codeBox(onDone) {
  const input = h('input', { class: 'search code-input', placeholder: 'XXX-XXXX-XXXX-XXXX', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Code',
    onkeydown: e => { if (e.key === 'Enter') go(); } });
  const out = h('p', { class: 'small', role: 'status' });
  const btn = h('button', { class: 'btn primary', onclick: () => go() }, 'Unlock');
  async function go() {
    if (!input.value.trim()) return input.focus();
    btn.disabled = true; out.className = 'small muted'; out.textContent = 'Checking…';
    try {
      const r = await redeem(input.value);
      if (!r) { out.className = 'small warn'; out.textContent = 'That code didn’t work. Check it against the PDF from your Etsy download.'; }
      else {
        if (r.type === 'packs') toast(await addPacks(r.packs));
        out.textContent = '';
        input.value = '';
        await onDone(r);
      }
    } catch (e) { out.className = 'small warn'; out.textContent = e.message; }
    btn.disabled = false;
  }
  return h('div', {}, h('div', { class: 'code-row' }, input, btn), out);
}

/** Add every pack a code opened; returns the message to show. */
async function addPacks(list) {
  let n = 0;
  for (const { pack, recipes } of list) n += await addPackRecipes(pack, recipes);
  return list.length === 1 ? `${list[0].pack.name}: ${n} recipes added` : `${list.length} recipe packs: ${n} recipes added`;
}

async function addPackRecipes(pack, texts) {
  const have = new Set((await db.all('recipes')).filter(r => r.pack === pack.id).map(r => r.title));
  let n = 0;
  for (const t of texts) {
    const d = draftFromText(t, null);
    if (have.has(d.title)) continue;
    d.pack = pack.id; d.source = 'Recipeek ' + pack.name + ' pack';
    await saveRecipe(d); n++;
  }
  return n;
}

function viewLock() {
  const iphoneBrowser = isIOS && !isStandalone();
  return h('section', { class: 'lock' },
    h('img', { src: 'icon-192.png', alt: '', width: 84, height: 84 }),
    h('h1', {}, 'Welcome to Recipeek'),
    h('p', { class: 'muted' }, 'Enter the unlock code from the Start Here PDF in your Etsy download. You only do this once.'),
    iphoneBrowser ? h('div', { class: 'card tip small' }, h('strong', {}, 'On iPhone: '), 'put Recipeek on your home screen first, then open it from the icon and enter your code there. Safari and the home-screen app keep separate data.',
      h('div', {}, h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => showInstall({ force: true }) }, 'Show me how'))) : null,
    h('div', { class: 'card' }, codeBox(async r => {
      if (r.type === 'app') {
        toast('Welcome to Recipeek!'); await render();
        maybeShowWhatsNew((await db.all('recipes')).length > 0); // earlier users see what changed
      }
      else toast('Recipe pack saved. Now enter your Recipeek code (it starts with RPK).');
    })),
    h('p', { class: 'small muted' }, 'Lost your code? On Etsy, open Purchases and download the files again.'),
    h('p', { class: 'small' }, 'Don’t have Recipeek yet? ', h('a', { href: ETSY_SHOP, target: '_blank', rel: 'noopener' }, 'Get it on Etsy')));
}

async function packsCard() {
  const owned = await ownedPacks();
  return h('div', { class: 'card', id: 'packs' }, h('h2', {}, '🎁 Recipe packs'),
    h('p', { class: 'small muted' }, 'Ready-made recipes with calories and protein already counted. Buy a pack on Etsy (or all 3 together for less), then enter its code below.'),
    PACKS.map(p => h('div', { class: 'pack' },
      h('div', {}, h('strong', {}, p.emoji + ' ' + p.name), h('p', { class: 'small muted' }, p.blurb)),
      owned[p.id]
        ? h('button', { class: 'btn small', onclick: async e => {
            e.target.disabled = true;
            try { const n = await addPackRecipes(p, await packRecipes(p.id)); toast(n ? `${n} recipes added` : 'All of this pack’s recipes are already here'); }
            catch (err) { alert(err.message); }
            e.target.disabled = false;
          } }, '✓ Add again')
        : h('a', { class: 'btn small', href: ETSY_SHOP, target: '_blank', rel: 'noopener' }, 'Get it on Etsy'))),
    h('h3', {}, 'Have a code?'),
    codeBox(() => render()));
}

function header(title, ...right) {
  return h('header', { class: 'top' }, h('div', { class: 'brand' }, h('img', { src: 'icon.svg', alt: '' }), h('h1', {}, title)), h('div', { class: 'top-right' }, ...right,
    h('a', { href: '#settings', class: 'icon-btn', 'aria-label': 'Settings' }, '⚙️')));
}

// ---------- recipes ----------
const PLURAL = { Breakfast: 'Breakfast', Lunch: 'Lunch', Dinner: 'Dinner', Snack: 'Snacks', Dessert: 'Desserts', Drink: 'Drinks', Side: 'Sides' };

async function viewRecipes() {
  const recipes = (await db.all('recipes')).sort((a, b) => (b.created || 0) - (a.created || 0));
  const filters = ['All', 'Favourites', ...MEAL_TYPES, ...TAGS];
  const list = h('div', { class: 'grid' });
  const q = state.search.toLowerCase();
  const shown = recipes.filter(r => {
    if (q && !(r.title + ' ' + r.ingredients.join(' ')).toLowerCase().includes(q)) return false;
    if (state.filter === 'All') return true;
    if (state.filter === 'Favourites') return r.favourite;
    return (r.mealTypes || []).includes(state.filter) || (r.tags || []).includes(state.filter);
  });
  for (const r of shown) {
    const n = recipeNutrition(r.ingredients, r.servings, r.stated);
    list.append(h('a', { class: 'rcard', href: '#recipe/' + r.id },
      r.image ? h('img', { src: imgUrl(r.image), alt: '' }) : h('div', { class: 'noimg' }, '🍽️'),
      h('div', { class: 'rbody' },
        h('strong', {}, (r.favourite ? '★ ' : '') + r.title),
        h('span', { class: 'muted small' }, n.of ? `${r0(n.per.kcal)} cal · ${r0(n.per.p)} g protein` : 'No nutrition yet'),
        h('div', { class: 'chips small' }, (r.mealTypes || []).slice(0, 2).map(t => h('span', { class: 'chip' }, t))))));
  }
  const empty = !recipes.length ? h('div', { class: 'card empty' },
    h('h2', {}, 'Save your first recipe'),
    h('p', {}, 'Take a screenshot of any recipe on Instagram, TikTok, Facebook or Pinterest, then add it here. Recipeek reads it, counts the calories and protein per serving, and files it for you.'),
    h('a', { class: 'btn primary', href: '#add' }, '➕ Add a recipe'),
    h('button', { class: 'btn', onclick: loadSamples }, 'Try 3 sample recipes')) : null;
  return h('section', {},
    header('Recipeek'),
    recipes.length ? h('input', { class: 'search', type: 'search', placeholder: `Search ${recipes.length} recipes or ingredients`, value: state.search,
      oninput: e => { state.search = e.target.value; clearTimeout(state.t); state.t = setTimeout(async () => { const el = await viewRecipes(); main.replaceChildren(el); const s = $('.search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 250); } }) : null,
    recipes.length ? h('div', { class: 'chips scroll' }, filters.map(f => h('button', { class: 'chip' + (state.filter === f ? ' on' : ''), onclick: () => { state.filter = f; render(); } }, PLURAL[f] || f))) : null,
    empty || (shown.length ? list : h('p', { class: 'muted center' }, 'No recipes match.')),
    recipes.length && Object.keys(await ownedPacks()).length < PACKS.length
      ? h('p', { class: 'center small' }, h('a', { href: '#settings/packs' }, '🎁 Want more recipes? See the recipe packs')) : null);
}

async function loadSamples() {
  for (const s of SAMPLES) await saveRecipe(draftFromText(s, null));
  toast('3 sample recipes added');
  render();
}

function draftFromText(text, image) {
  const p = parseRecipeText(text);
  return { id: null, title: p.title, servings: p.servings || 4, servingsGuessed: !p.servings, minutes: p.minutes, ingredients: p.ingredients, steps: p.steps, notes: p.notes, stated: p.stated, source: '', image, rawText: text, auto: true };
}

async function saveRecipe(d) {
  const n = recipeNutrition(d.ingredients, d.servings, d.stated);
  if (d.auto) Object.assign(d, categorize(d, n.per));
  const rec = { id: d.id || db.newId(), title: d.title.trim() || 'Untitled recipe', servings: +d.servings || 1, minutes: +d.minutes || null, ingredients: d.ingredients.filter(s => s.trim()),
    steps: d.steps.filter(s => s.trim()), notes: d.notes || '', source: d.source || '', image: d.image || null, mealTypes: d.mealTypes || [], tags: d.tags || [],
    favourite: !!d.favourite, created: d.created || Date.now(), rawText: d.rawText || '', pack: d.pack || null, stated: d.stated || null };
  await db.put('recipes', rec);
  return rec;
}

function nutritionCard(n, servingsLabel) {
  const cell = (v, unit, label) => h('div', { class: 'ncell' }, h('b', {}, r0(v) + unit), h('span', {}, label));
  return h('div', { class: 'card nutri' },
    h('div', { class: 'nhead' }, h('div', {}, h('div', { class: 'kcal' }, r0(n.per.kcal)), h('span', { class: 'muted' }, 'calories ' + servingsLabel + (n.stated ? ', as the recipe says' : '')))),
    h('div', { class: 'ngrid' }, cell(n.per.p, ' g', 'protein'), cell(n.per.c, ' g', 'carbs'), cell(n.per.f, ' g', 'fat'), cell(n.per.fib, ' g', 'fibre')),
    n.stated ? h('p', { class: 'small muted' }, `Recipeek's own count from the ingredients: ${r0(n.own.kcal)} cal, ${r0(n.own.p)} g protein` + (n.counted < n.of ? ` (${n.counted} of ${n.of} ingredients counted).` : '.'))
    : h('p', { class: 'small muted' }, n.of ?`Counted ${n.counted} of ${n.of} ingredients.` + (n.counted < n.of ? ' Add amounts to the others for a fuller count.' : '') : 'Add ingredient amounts to see nutrition.'),
    h('details', {}, h('summary', {}, 'How this was counted'),
      h('ul', { class: 'breakdown' }, n.parsed.map(p => {
        const f = p.food && FOOD_BY_KEY[p.food];
        if (p.counted && f) return h('li', {}, h('span', {}, p.text), h('span', { class: 'muted' }, `${r0(p.grams)} g ${f.name} · ${r0(f.kcal * p.grams / 100)} cal`));
        if (p.note) return h('li', {}, h('span', {}, p.text), h('span', { class: 'muted' }, 'to taste, not counted'));
        return h('li', { class: 'warn' }, h('span', {}, p.text), h('span', {}, f ? 'no amount, not counted' : 'food not recognised, not counted'));
      }))));
}

async function viewRecipe(id) {
  const r = await db.get('recipes', id);
  if (!r) return h('p', {}, 'Recipe not found. ', h('a', { href: '#recipes' }, 'Back'));
  const serv = state.scale[id] || r.servings;
  const factor = serv / r.servings;
  const lines = r.ingredients.map(l => scaleLine(l, factor));
  const n = recipeNutrition(r.ingredients, r.servings, r.stated);
  const pantry = await db.all('pantry');
  const assume = await db.getSetting('assumeStaples', true);
  const keys = pantryKeys(pantry, assume);
  const setServ = v => { state.scale[id] = Math.max(1, v); render(); };
  const missing = r.ingredients.filter(l => { const f = matchFood(l); return f && !['spice', 'liquid'].includes(f.group) && !haveFood(f.key, keys); });

  return h('section', { class: 'recipe' },
    h('header', { class: 'top' }, h('a', { href: '#recipes', class: 'icon-btn' }, '‹ Back'), h('div', { class: 'top-right' },
      h('button', { class: 'icon-btn', 'aria-label': 'Favourite', onclick: async () => { r.favourite = !r.favourite; await db.put('recipes', r); render(); } }, r.favourite ? '★' : '☆'),
      h('a', { class: 'icon-btn', href: '#edit/' + r.id }, 'Edit'))),
    r.image ? h('img', { class: 'hero', src: imgUrl(r.image), alt: '' }) : null,
    h('h1', { class: 'rtitle' }, r.title),
    h('div', { class: 'chips' }, [...(r.mealTypes || []), ...(r.tags || [])].map(t => h('span', { class: 'chip' }, t)), r.minutes ? h('span', { class: 'chip ghost' }, `⏱ ${r.minutes} min`) : null),
    r.source ? h('p', { class: 'small muted' }, 'From: ', /^https:\/\//.test(r.source) ? h('a', { href: r.source, target: '_blank', rel: 'noopener' }, r.source) : r.source) : null,
    nutritionCard(n, 'per serving'),
    h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('h2', {}, 'Ingredients'),
        h('div', { class: 'stepper' }, h('button', { onclick: () => setServ(serv - 1), 'aria-label': 'Fewer servings' }, '−'), h('span', {}, `${serv} serving${serv > 1 ? 's' : ''}`), h('button', { onclick: () => setServ(serv + 1), 'aria-label': 'More servings' }, '+'))),
      h('ul', { class: 'ings' }, lines.map((l, i) => {
        if (isHeading(r.ingredients[i])) return h('li', { class: 'ing-head' }, r.ingredients[i]); // "Dressing:"
        const f = matchFood(r.ingredients[i]);
        const have = f && haveFood(f.key, keys);
        return h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('span', {}, l)), have ? h('span', { class: 'have', title: 'In your kitchen' }, '✓ have') : null);
      })),
      missing.length ? h('button', { class: 'btn', onclick: async () => { await addToList(missing); toast(`Added ${missing.length} to your shopping list`); } }, `🛒 Add ${missing.length} missing to list`) : null),
    r.steps.length ? h('div', { class: 'card' }, h('h2', {}, 'Steps'),
      h('ol', { class: 'steps' }, r.steps.map(s => h('li', { onclick: e => e.currentTarget.classList.toggle('done') }, s)))) : null,
    r.notes ? h('div', { class: 'card' }, h('h2', {}, 'Notes'), h('p', { class: 'pre' }, r.notes)) : null,
    h('div', { class: 'row gap' },
      navigator.share ? h('button', { class: 'btn', onclick: () => navigator.share({ title: r.title, text: `${r.title}\n\nIngredients:\n${lines.join('\n')}\n\nSteps:\n${r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` }).catch(() => {}) }, 'Share') : null,
      h('button', { class: 'btn danger', onclick: async () => { if (confirm(`Delete "${r.title}"? This can't be undone.`)) { await db.del('recipes', r.id); location.hash = '#recipes'; } } }, 'Delete')));
}

// ---------- add ----------
async function viewAdd() {
  const status = h('div');
  const fromShots = async () => {
    const files = await pickFiles({ multiple: true });
    if (!files.length) return;
    const pb = progressBox('Starting…'); status.replaceChildren(pb.box);
    try {
      const text = await vision.readText(files, pb.set);
      if (!text.trim()) throw new Error('No words found in that picture.');
      state.draft = draftFromText(text, await thumbnail(files[0]));
      location.hash = '#edit/new';
    } catch (e) { status.replaceChildren(h('p', { class: 'card warn' }, 'Could not read that: ' + e.message + ' Check you are online the first time, or paste the text instead.')); }
  };
  const ta = h('textarea', { rows: 7, placeholder: 'Paste a caption, a recipe website, or any recipe text…' });
  return h('section', {}, header('Add a recipe'),
    h('div', { class: 'card big-choice' },
      h('h2', {}, '📸 From screenshots'),
      h('p', { class: 'muted' }, 'Pick one or more screenshots of the same recipe (a recipe split over 3 pictures is fine). The reading happens on your phone. Nothing is uploaded.'),
      h('button', { class: 'btn primary', onclick: fromShots }, 'Choose screenshots'), status),
    h('div', { class: 'card' }, h('h2', {}, '📋 Paste text'), ta,
      h('button', { class: 'btn', onclick: () => { if (!ta.value.trim()) return toast('Paste some recipe text first'); state.draft = draftFromText(ta.value, null); location.hash = '#edit/new'; } }, 'Read this recipe')),
    h('div', { class: 'card' }, h('h2', {}, '✏️ Type it in'),
      h('button', { class: 'btn', onclick: () => { state.draft = { title: '', servings: 4, minutes: null, ingredients: [], steps: [], notes: '', source: '', image: null, auto: true }; location.hash = '#edit/new'; } }, 'Start a blank recipe')));
}

// ---------- edit ----------
async function viewEdit(id) {
  let d;
  if (id === 'new') { d = state.draft; if (!d) { location.hash = '#add'; return h('div'); } }
  else { const r = await db.get('recipes', id); if (!r) return h('p', {}, 'Not found'); d = { ...r, auto: false }; }

  const f = {
    title: h('input', { value: d.title, placeholder: 'Recipe name' }),
    servings: h('input', { type: 'number', min: 1, value: d.servings || 4, inputmode: 'numeric' }),
    minutes: h('input', { type: 'number', min: 0, value: d.minutes || '', placeholder: 'min', inputmode: 'numeric' }),
    source: h('input', { value: d.source || '', placeholder: 'Link or @account (optional)' }),
    ings: h('textarea', { rows: Math.max(6, d.ingredients.length + 1), value: d.ingredients.join('\n'), placeholder: 'One ingredient per line, e.g.\n2 cups rice\n1 lb chicken breast' }),
    steps: h('textarea', { rows: Math.max(5, d.steps.length + 1), value: d.steps.join('\n'), placeholder: 'One step per line' }),
    notes: h('textarea', { rows: 2, value: d.notes || '' }),
  };
  const lines = () => f.ings.value.split('\n');
  const preview = h('div');
  // the recipe gave its own calories: use them unless the cook switches to Recipeek's count
  const useStated = h('input', { type: 'checkbox', checked: !!d.stated });
  const statedBox = d.stated ? h('label', { class: 'field check' }, useStated, ` Use the calories the recipe gives (${d.stated.kcal} cal${d.stated.p != null ? `, ${d.stated.p} g protein` : ''} per serving)`) : null;
  useStated.addEventListener('change', () => update());
  const cats = new Set([...(d.mealTypes || []), ...(d.tags || [])]);
  let touched = !d.auto;
  const catBox = h('div', { class: 'chips' });
  const drawCats = () => catBox.replaceChildren(...[...MEAL_TYPES, ...TAGS].map(c => h('button', { type: 'button', class: 'chip' + (cats.has(c) ? ' on' : ''), onclick: () => { touched = true; cats.has(c) ? cats.delete(c) : cats.add(c); drawCats(); } }, c)));
  const update = () => {
    const n = recipeNutrition(lines(), +f.servings.value || 1, useStated.checked ? d.stated : null);
    preview.replaceChildren(nutritionCard(n, 'per serving'));
    if (!touched) { const c = categorize({ title: f.title.value, ingredients: lines(), minutes: +f.minutes.value, notes: f.notes.value }, n.per); cats.clear(); [...c.mealTypes, ...c.tags].forEach(x => cats.add(x)); drawCats(); }
  };
  [f.title, f.servings, f.minutes, f.ings, f.notes].forEach(el => el.addEventListener('input', update));
  update(); drawCats();
  const photo = h('div', { class: 'photo-pick' });
  const drawPhoto = () => photo.replaceChildren(d.image ? h('img', { src: imgUrl(d.image), alt: '' }) : h('div', { class: 'noimg' }, '🍽️'),
    h('button', { type: 'button', class: 'btn small', onclick: async () => { const [file] = await pickFiles(); if (file) { d.image = await thumbnail(file); drawPhoto(); } } }, d.image ? 'Change photo' : 'Add photo'));
  drawPhoto();

  const save = async () => {
    const out = { ...d, title: f.title.value, servings: +f.servings.value || 1, minutes: +f.minutes.value || null, source: f.source.value.trim(), ingredients: lines(),
      steps: f.steps.value.split('\n'), notes: f.notes.value, stated: useStated.checked ? d.stated : null, mealTypes: MEAL_TYPES.filter(c => cats.has(c)), tags: TAGS.filter(c => cats.has(c)), auto: false };
    const rec = await saveRecipe(out);
    state.draft = null;
    toast('Saved');
    location.hash = '#recipe/' + rec.id;
  };
  return h('section', { class: 'edit' },
    h('header', { class: 'top' }, h('a', { class: 'icon-btn', href: id === 'new' ? '#add' : '#recipe/' + id }, 'Cancel'), h('h1', {}, id === 'new' ? 'Check & save' : 'Edit recipe'), h('button', { class: 'btn primary small', onclick: save }, 'Save')),
    id === 'new' && d.rawText ? h('p', { class: 'card tip' }, 'Check what was read. Fix any mistakes, and make sure each ingredient has an amount so the calories count.') : null,
    photo,
    h('label', { class: 'field' }, 'Name', f.title),
    h('div', { class: 'row gap' }, h('label', { class: 'field' }, 'Servings' + (d.servingsGuessed ? ' (guessed, please check)' : ''), f.servings), h('label', { class: 'field' }, 'Total time (min)', f.minutes)),
    h('label', { class: 'field' }, 'Ingredients', f.ings),
    statedBox,
    preview,
    h('label', { class: 'field' }, 'Steps', f.steps),
    h('div', { class: 'field' }, 'Categories (picked for you; tap to change)', catBox),
    h('label', { class: 'field' }, 'Where it came from', f.source),
    h('label', { class: 'field' }, 'Notes', f.notes),
    d.rawText ? h('details', { class: 'card' }, h('summary', {}, 'All the text read from your screenshot'), h('p', { class: 'pre small' }, d.rawText)) : null,
    h('button', { class: 'btn primary wide', onclick: save }, 'Save recipe'));
}

// ---------- pantry ----------
const LOCS = ['Fridge', 'Pantry', 'Freezer'];
const QUICK = ['eggs', 'milk', 'chicken breast', 'ground beef', 'rice', 'pasta', 'oats', 'bread', 'cheddar cheese', 'greek yogurt', 'spinach', 'broccoli', 'carrots', 'onion', 'bell pepper', 'tomatoes', 'potatoes', 'banana', 'apple', 'black beans', 'canned tuna', 'tortillas', 'peanut butter', 'frozen berries', 'salmon', 'tofu'];

async function addPantry(name, loc) {
  const f = matchFood(name);
  const pantry = await db.all('pantry');
  const key = f ? f.key : null;
  if (pantry.some(p => (key && p.key === key) || p.name.toLowerCase() === name.toLowerCase())) return false;
  await db.put('pantry', { id: db.newId(), name: name.trim(), key, loc: loc || guessLoc(f), added: Date.now() });
  return true;
}
function guessLoc(f) {
  if (!f) return 'Pantry';
  if (['meat', 'fish', 'egg', 'dairy', 'veg', 'greens'].includes(f.group) || ['tofu', 'hummus', 'avocado', 'salsa'].includes(f.key)) return /frozen/.test(f.name) ? 'Freezer' : 'Fridge';
  if (/frozen/.test(f.name)) return 'Freezer';
  return 'Pantry';
}

async function viewPantry() {
  const pantry = (await db.all('pantry')).sort((a, b) => a.name.localeCompare(b.name));
  const input = h('input', { list: 'foodnames', placeholder: 'Add an item, e.g. chicken breast', autocomplete: 'off' });
  const loc = h('select', {}, h('option', { value: '' }, 'Auto'), LOCS.map(l => h('option', { value: l }, l)));
  const add = async () => { const v = input.value.trim(); if (!v) return; await addPantry(v, loc.value); input.value = ''; render(); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const scanBox = h('div');
  const scan = async () => {
    const [file] = await pickFiles();
    if (!file) return;
    const pb = progressBox('Starting photo AI…'); scanBox.replaceChildren(pb.box);
    try {
      const found = await vision.findFoods(file, pb.set);
      const have = new Set(pantry.map(p => p.key));
      const items = found.filter(f => !have.has(f.key));
      if (!items.length) { scanBox.replaceChildren(h('p', { class: 'card' }, found.length ? 'Everything spotted is already in your list.' : 'No food spotted. Try a closer, brighter photo of one shelf, or type the items.')); return; }
      const checks = items.map(it => ({ it, box: h('input', { type: 'checkbox', checked: it.score >= vision.SURE || it.source === 'label' }) }));
      scanBox.replaceChildren(h('div', { class: 'card' },
        h('h2', {}, `Spotted ${items.length} item${items.length > 1 ? 's' : ''}`),
        h('p', { class: 'small muted' }, 'Untick anything wrong. Photo AI can miss items in jars or at the back, so add those by typing.'),
        h('ul', { class: 'checklist' }, checks.map(({ it, box }) => h('li', {}, h('label', {}, box, h('span', {}, it.name), h('span', { class: 'muted small' }, it.source === 'label' ? 'read on label' : it.score >= 0.55 ? 'sure' : it.score >= vision.SURE ? 'likely' : 'maybe'))))),
        h('button', { class: 'btn primary', onclick: async () => { let n = 0; for (const { it, box } of checks) if (box.checked && await addPantry(it.name)) n++; toast(`Added ${n} item${n === 1 ? '' : 's'}`); render(); } }, 'Add ticked items')));
    } catch (e) {
      console.error(e);
      scanBox.replaceChildren(h('p', { class: 'card warn' }, 'The photo AI could not run: ' + e.message + '. The first use needs an internet connection to download it.'));
    }
  };
  const groups = LOCS.map(l => [l, pantry.filter(p => (p.loc || 'Pantry') === l)]).filter(g => g[1].length);
  const have = new Set(pantry.map(p => p.key).filter(Boolean));
  return h('section', {}, header('My Kitchen'),
    h('div', { class: 'card big-choice' },
      h('h2', {}, '📷 Scan your fridge or pantry'),
      h('p', { class: 'muted' }, 'Take a photo of a shelf. Recipeek spots the food and reads package labels, right on your phone.'),
      h('button', { class: 'btn primary', onclick: scan }, 'Take or choose a photo'), scanBox),
    h('div', { class: 'card' },
      h('div', { class: 'row gap' }, input, loc, h('button', { class: 'btn primary', onclick: add }, 'Add')),
      h('datalist', { id: 'foodnames' }, FOODS.map(f => h('option', { value: f.name }))),
      h('p', { class: 'small muted' }, 'Quick add:'),
      h('div', { class: 'chips' }, QUICK.filter(q => { const f = matchFood(q); return !(f && have.has(f.key)); }).slice(0, 14).map(q => h('button', { class: 'chip', onclick: async () => { await addPantry(q); render(); } }, '+ ' + q)))),
    pantry.length ? h('div', {}, groups.map(([l, items]) => h('div', { class: 'card' },
      h('h2', {}, `${l} (${items.length})`),
      h('ul', { class: 'plist' }, items.map(p => h('li', {}, h('span', {}, p.name, p.key ? null : h('span', { class: 'muted small' }, ' (not in nutrition list)')),
        h('button', { class: 'x', 'aria-label': 'Remove ' + p.name, onclick: async () => { await db.del('pantry', p.id); render(); } }, '×')))))),
      h('div', { class: 'row gap' }, h('a', { class: 'btn primary', href: '#meals' }, '🍽️ What can I make?'),
        h('button', { class: 'btn danger', onclick: async () => { if (confirm('Remove everything from My Kitchen?')) { await db.clear('pantry'); render(); } } }, 'Clear all')))
      : h('p', { class: 'muted center' }, 'Nothing here yet. Scan a photo or add items above.'));
}

// ---------- meals ----------
async function viewMeals() {
  const pantry = await db.all('pantry');
  const assume = await db.getSetting('assumeStaples', true);
  const keys = pantryKeys(pantry, assume);
  const recipes = await db.all('recipes');
  if (!pantry.length) return h('section', {}, header('Meals'), h('div', { class: 'card empty' }, h('h2', {}, 'Tell Recipeek what you have'),
    h('p', {}, 'Scan or list what is in your fridge and pantry, and Recipeek will build healthy meals from it and show which saved recipes you can make now.'),
    h('a', { class: 'btn primary', href: '#pantry' }, '🥕 Go to My Kitchen')));
  const types = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const matches = matchRecipes(recipes, keys).filter(m => m.pct >= 0.5 && (state.mealType === 'All' || (m.recipe.mealTypes || []).includes(state.mealType))).slice(0, 8);
  const ideas = buildMeals(keys, { type: state.mealType, seed: state.seed });
  return h('section', {}, header('Meals'),
    h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: assume, onchange: async e => { await db.setSetting('assumeStaples', e.target.checked); render(); } }), 'I have salt, pepper, oil, garlic and spices'),
    h('div', { class: 'chips scroll' }, types.map(t => h('button', { class: 'chip' + (state.mealType === t ? ' on' : ''), onclick: () => { state.mealType = t; render(); } }, PLURAL[t] || t))),
    matches.length ? h('div', {}, h('h2', { class: 'sec' }, 'From your saved recipes'),
      matches.map(m => h('div', { class: 'card match' },
        h('a', { href: '#recipe/' + m.recipe.id }, h('strong', {}, m.recipe.title)),
        h('p', { class: 'small' }, m.missing.length ? `You have ${m.have} of ${m.of} ingredients. Missing: ${m.missing.map(x => (matchFood(x.line) || {}).name || x.line).join(', ')}` : '✓ You have everything'),
        m.missing.length ? h('button', { class: 'btn small', onclick: async () => { await addToList(m.missing.map(x => x.line)); toast('Added to your shopping list'); } }, '🛒 Add missing to list') : null))) : null,
    h('div', { class: 'row between' }, h('h2', { class: 'sec' }, 'Healthy ideas from your kitchen'), h('button', { class: 'btn small', onclick: () => { state.seed++; render(); } }, '🔀 New ideas')),
    ideas.length ? ideas.map(i => ideaCard(i)) : h('p', { class: 'card muted' }, 'Add a few more foods (a protein, a vegetable and a grain or bread) to get meal ideas.'));
}

function ideaCard(i) {
  const body = h('div', { class: 'idea-body', hidden: true },
    h('h3', {}, 'You need (1 serving)'), h('ul', {}, i.ingredients.map(x => h('li', {}, x))),
    h('h3', {}, 'How to make it'), h('ol', {}, i.steps.map(s => h('li', {}, s))),
    h('p', { class: 'small muted' }, `Carbs ${r0(i.per.c)} g · Fat ${r0(i.per.f)} g · Fibre ${r0(i.per.fib)} g`),
    h('button', { class: 'btn', onclick: async () => { const rec = await saveRecipe({ title: i.title, servings: 1, minutes: i.minutes, ingredients: i.ingredients, steps: i.steps, notes: 'Made by Recipeek from my kitchen.', source: 'Recipeek idea', auto: true }); toast('Saved to your recipes'); location.hash = '#recipe/' + rec.id; } }, '⭐ Save to my recipes'));
  return h('div', { class: 'card idea' },
    h('button', { class: 'idea-head', onclick: () => { body.hidden = !body.hidden; } },
      h('div', {}, h('span', { class: 'muted small' }, i.type + ' · ' + i.minutes + ' min'), h('strong', {}, i.title),
        h('div', { class: 'chips small' }, i.health.map(t => h('span', { class: 'chip good' }, t)))),
      h('div', { class: 'imacro' }, h('b', {}, r0(i.per.kcal)), h('span', {}, 'cal'), h('b', {}, r0(i.per.p) + ' g'), h('span', {}, 'protein'))),
    body);
}

// ---------- shopping list ----------
async function addToList(lines) {
  const list = await db.all('shopping');
  for (const line of lines) {
    const f = matchFood(line);
    const text = f ? f.name : line;
    if (!list.some(x => x.text.toLowerCase() === text.toLowerCase() && !x.done)) { const it = { id: db.newId(), text, done: false, added: Date.now() }; await db.put('shopping', it); list.push(it); }
  }
}

async function viewList() {
  const items = (await db.all('shopping')).sort((a, b) => a.done - b.done || a.added - b.added);
  const input = h('input', { placeholder: 'Add to list', autocomplete: 'off' });
  const add = async () => { if (input.value.trim()) { await addToList([input.value.trim()]); render(); } };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const text = items.filter(i => !i.done).map(i => '• ' + i.text).join('\n');
  return h('section', {}, header('Shopping list'),
    h('div', { class: 'card' }, h('div', { class: 'row gap' }, input, h('button', { class: 'btn primary', onclick: add }, 'Add'))),
    items.length ? h('div', { class: 'card' }, h('ul', { class: 'checklist' }, items.map(i => h('li', { class: i.done ? 'done' : '' },
      h('label', {}, h('input', { type: 'checkbox', checked: i.done, onchange: async () => { i.done = !i.done; await db.put('shopping', i); render(); } }), h('span', {}, i.text)),
      h('button', { class: 'x', 'aria-label': 'Remove', onclick: async () => { await db.del('shopping', i.id); render(); } }, '×'))))) : h('p', { class: 'muted center' }, 'Your list is empty. Add missing ingredients from any recipe.'),
    items.length ? h('div', { class: 'row gap' },
      h('button', { class: 'btn', onclick: async () => { if (navigator.share) navigator.share({ title: 'Shopping list', text }).catch(() => {}); else { await navigator.clipboard.writeText(text); toast('List copied'); } } }, 'Share list'),
      h('button', { class: 'btn', onclick: async () => { for (const i of items) if (i.done) await db.del('shopping', i.id); render(); } }, 'Clear ticked')) : null);
}

// ---------- settings ----------
async function viewSettings() {
  const aiStatus = h('div');
  return h('section', {}, h('header', { class: 'top' }, h('a', { href: '#recipes', class: 'icon-btn' }, '‹ Back'), h('h1', {}, 'Settings')),
    !isStandalone() ? h('div', { class: 'card tip' }, h('h2', {}, '📲 Put Recipeek on your home screen'),
      h('p', {}, 'It then opens full-screen like any other app, and works without internet.'),
      h('button', { class: 'btn primary', onclick: () => showInstall({ force: true }) }, 'Show me how')) : null,
    await packsCard(),
    h('div', { class: 'card' }, h('h2', {}, '📷 Photo AI'),
      h('p', {}, 'Fridge scanning uses a free AI that runs on your phone. It downloads once (about 150 MB, Wi-Fi recommended), then works offline.'),
      h('button', { class: 'btn', onclick: async () => {
        const pb = progressBox('Starting…'); aiStatus.replaceChildren(pb.box);
        try { await vision.loadDetector(pb.set); aiStatus.replaceChildren(h('p', { class: 'good' }, '✓ Photo AI is ready.')); }
        catch (e) { aiStatus.replaceChildren(h('p', { class: 'warn' }, 'Download failed: ' + e.message)); }
      } }, vision.detectorReady() ? '✓ Ready' : 'Download photo AI now'), aiStatus),
    h('div', { class: 'card' }, h('h2', {}, '💾 Backup'),
      h('p', {}, 'Your recipes live only on this phone. Save a backup file now and then, and use it to move to a new phone.'),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: async () => {
          const blob = new Blob([await db.exportAll()], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `recipeek-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove();
        } }, 'Save backup'),
        h('button', { class: 'btn', onclick: () => {
          const i = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
          i.addEventListener('change', async () => { try { const n = await db.importAll(await i.files[0].text()); toast(`Restored ${n} recipes`); render(); } catch (e) { alert('Could not restore: ' + e.message); } });
          document.body.append(i); i.click();
        } }, 'Restore backup'))),
    h('div', { class: 'card' }, h('h2', {}, '🧪 Samples'), h('button', { class: 'btn', onclick: loadSamples }, 'Add 3 sample recipes')),
    h('div', { class: 'card' }, h('h2', {}, '🔒 Privacy'),
      h('p', {}, 'Recipeek has no account and no servers. Your recipes, photos and kitchen list stay on this device. The free AI models are downloaded from public libraries and run on your phone.'),
      h('p', { class: 'small muted' }, 'Nutrition is estimated from average values for each ingredient and is a guide, not medical advice.')),
    h('div', { class: 'card' }, h('h2', {}, 'Start over'),
      h('button', { class: 'btn danger', onclick: async () => { if (confirm('Erase all recipes, kitchen items and lists from this phone? Save a backup first if you want to keep them.')) { for (const s of ['recipes', 'pantry', 'shopping']) await db.clear(s); toast('Erased'); location.hash = '#recipes'; } } }, 'Erase everything')),
    h('p', { class: 'center small muted' }, `Recipeek ${CURRENT} · `, h('a', { href: '#settings', onclick: e => { e.preventDefault(); showWhatsNew(CHANGES); } }, 'What’s new')));
}

// ---------- start ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
(async () => {
  // A link like .../recipeek/#unlock=RPK-XXXX-XXXX-XXXX unlocks straight away (used by the QR code in the PDF).
  const link = location.hash.match(/^#unlock=([A-Za-z0-9-]+)/);
  if (link) history.replaceState(null, '', location.pathname + location.search);
  await loadUnlock().catch(() => {});
  if (link) {
    try {
      const r = await redeem(link[1]);
      if (r && r.type === 'packs') toast(await addPacks(r.packs));
      else if (r) toast('Welcome to Recipeek!');
    } catch (e) { toast(e.message); }
  }
  await render();
  // the logo screen fades out by itself (CSS in index.html); wait for it, then take it away
  await new Promise(r => setTimeout(r, Math.max(0, 2100 - performance.now())));
  $('#splash')?.remove();
  // people who used Recipeek before this update get the "What's new" card; new users don't
  const existing = (await db.all('recipes').catch(() => [])).length > 0;
  if (isUnlocked()) { if (maybeShowWhatsNew(existing)) return; } // skip the home-screen guide this time
  else if (!existing) maybeShowWhatsNew(false); // a brand-new buyer: remember the version quietly
  offerInstall();
})();
