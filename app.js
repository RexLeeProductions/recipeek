import * as db from './db.js';
import { recipeNutrition, scaleLine, FOOD_BY_KEY, matchFood, FOODS, isHeading, shotNumbers, perServing } from './nutrition.js';
import { parseRecipeText, categorize, MEAL_TYPES, TAGS } from './parse.js';
import { pantryKeys, matchRecipes, buildMeals, haveFood, parseRequest, describeRequest, suggest } from './meals.js';
import * as vision from './vision.js';
import { SAMPLES } from './samples.js';
import { showInstall, offerInstall, isStandalone, isIOS } from './install.js';
import { maybeShowWhatsNew, showWhatsNew, CHANGES, CURRENT } from './whatsnew.js';
import { isUnlocked, loadUnlock, redeem, ownedPacks, packRecipes, PACKS, ETSY_APP, ETSY_BUNDLE } from './unlock.js';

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

/** A screenshot kept at a quality that is easy to read on a phone (up to 1400 px wide, 3600 px tall), as a JPEG. */
async function shotImage(blob) {
  const img = await createImageBitmap(blob);
  const s = Math.min(1, 1400 / img.width, 3600 / img.height);
  const c = h('canvas', { width: Math.max(1, Math.round(img.width * s)), height: Math.max(1, Math.round(img.height * s)) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b || blob), 'image/jpeg', 0.88));
}

/** The small picture on a recipe card: a 4:3 piece of the first screenshot, from just under its top bar. */
async function cardThumb(blob) {
  const img = await createImageBitmap(blob);
  const w = 480, h43 = 360, s = w / img.width, srcH = Math.min(img.height, h43 / s);
  const sy = Math.max(0, Math.min(img.height - srcH, img.height * 0.08));
  const c = h('canvas', { width: w, height: Math.round(srcH * s) });
  c.getContext('2d').drawImage(img, 0, sy, img.width, srcH, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.8));
}

/** Full-screen view of a screenshot. Tap the picture to zoom in and out; drag to look around; ✕ closes. */
function openZoom(blobs, start = 0) {
  document.querySelector('.zoom')?.remove();
  let i = start, big = false;
  const img = h('img', { alt: 'Recipe screenshot' });
  const scroller = h('div', { class: 'zoom-scroll' }, img);
  const count = h('span', { class: 'zoom-count' });
  const close = () => { box.remove(); document.body.classList.remove('noscroll'); };
  const show = n => {
    i = (n + blobs.length) % blobs.length; big = false; img.classList.remove('big');
    img.src = imgUrl(blobs[i]); scroller.scrollTo(0, 0);
    count.textContent = blobs.length > 1 ? `${i + 1} of ${blobs.length}` : '';
  };
  img.addEventListener('click', e => {
    big = !big; img.classList.toggle('big', big);
    if (big) { const r = img.getBoundingClientRect(); scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) * ((e.clientX - r.left) / r.width); }
  });
  const box = h('div', { class: 'zoom', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Screenshot' },
    h('div', { class: 'zoom-bar' },
      blobs.length > 1 ? h('button', { class: 'btn small', onclick: () => show(i - 1), 'aria-label': 'Previous screenshot' }, '‹') : null, count,
      blobs.length > 1 ? h('button', { class: 'btn small', onclick: () => show(i + 1), 'aria-label': 'Next screenshot' }, '›') : null,
      h('span', { class: 'zoom-hint' }, 'Tap the picture to zoom'),
      h('button', { class: 'btn small', onclick: close, 'aria-label': 'Close' }, '✕ Close')),
    scroller);
  document.body.append(box); document.body.classList.add('noscroll');
  show(start);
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
  document.querySelector('.zoom')?.remove(); document.body.classList.remove('noscroll');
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
    h('p', { class: 'small' }, 'Don’t have Recipeek yet? ', h('a', { href: ETSY_APP, target: '_blank', rel: 'noopener' }, 'Get it on Etsy')));
}

// The packs are not on sale on Etsy at the moment. Set this to true to show the links to buy them again.
const PACKS_ON_SALE = false;

async function packsCard() {
  const owned = await ownedPacks(), shown = PACKS_ON_SALE ? PACKS : PACKS.filter(p => owned[p.id]);
  return h('div', { class: 'card', id: 'packs' }, h('h2', {}, '🎁 Recipe packs'),
    h('p', { class: 'small muted' }, PACKS_ON_SALE ? 'Ready-made recipes with calories and protein already counted. Buy a pack on Etsy (or all 3 together for less), then enter its code below.' : 'If you have a recipe pack code, enter it here.'),
    shown.map(p => h('div', { class: 'pack' },
      h('div', {}, h('strong', {}, p.emoji + ' ' + p.name), h('p', { class: 'small muted' }, p.blurb)),
      owned[p.id]
        ? h('button', { class: 'btn small', onclick: async e => {
            e.target.disabled = true;
            try { const n = await addPackRecipes(p, await packRecipes(p.id)); toast(n ? `${n} recipes added` : 'All of this pack’s recipes are already here'); }
            catch (err) { alert(err.message); }
            e.target.disabled = false;
          } }, '✓ Add again')
        : h('a', { class: 'btn small', href: p.url, target: '_blank', rel: 'noopener' }, 'Get it on Etsy'))),
    PACKS_ON_SALE ? h('p', { class: 'small' }, h('a', { href: ETSY_BUNDLE, target: '_blank', rel: 'noopener' }, '🎁 Get all 3 packs together for less')) : null,
    PACKS_ON_SALE ? h('h3', {}, 'Have a code?') : null,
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
    // the text read from a screenshot in the background is only for searching; it is never shown as the recipe
    if (q && !(r.title + ' ' + r.ingredients.join(' ') + ' ' + (r.text || '') + ' ' + (r.rawText || '')).toLowerCase().includes(q)) return false;
    if (state.filter === 'All') return true;
    if (state.filter === 'Favourites') return r.favourite;
    return (r.mealTypes || []).includes(state.filter) || (r.tags || []).includes(state.filter);
  });
  for (const r of shown) {
    const n = perServing(r);
    list.append(h('a', { class: 'rcard', href: '#recipe/' + r.id },
      r.image ? h('img', { src: imgUrl(r.image), alt: '' }) : h('div', { class: 'noimg' }, '🍽️'),
      h('div', { class: 'rbody' },
        h('strong', {}, (r.favourite ? '★ ' : '') + r.title),
        h('span', { class: 'muted small' }, n ? `${r0(n.kcal)} cal` + (n.p != null ? ` · ${r0(n.p)} g protein` : '') : 'No calories yet'),
        h('div', { class: 'chips small' }, (r.mealTypes || []).slice(0, 2).map(t => h('span', { class: 'chip' }, t))))));
  }
  const empty = !recipes.length ? h('div', { class: 'card empty' },
    h('h2', {}, 'Save your first recipe'),
    h('p', {}, 'Take a screenshot of any recipe on Instagram, TikTok, Facebook or Pinterest, then add it here. The screenshot is your recipe: Recipeek keeps it, shows the calories and protein per serving, and files it for you.'),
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
  const rec = { id: d.id || db.newId(), title: (d.title || '').trim() || 'Untitled recipe', servings: +d.servings || 1, minutes: +d.minutes || null, ingredients: d.ingredients.filter(s => s.trim()),
    steps: (d.steps || []).filter(s => s.trim()), notes: d.notes || '', source: d.source || '', image: d.image || null, mealTypes: d.mealTypes || [], tags: d.tags || [],
    favourite: !!d.favourite, created: d.created || Date.now(), rawText: d.rawText || '', pack: d.pack || null, stated: d.stated || null };
  // version 1.4: the screenshots themselves (images) or the text exactly as typed or pasted (text) are the recipe
  if (d.images && d.images.length) rec.images = d.images;
  if (d.text != null) rec.text = d.text;
  if (d.servingsGuessed) rec.servingsGuessed = true;
  await db.put('recipes', rec);
  return rec;
}

/** Which kind of page a saved recipe gets: its screenshots, its text as typed, or (older recipes, packs) its parts. */
const kindOf = r => (r.images && r.images.length ? 'shots' : r.text != null ? 'text' : 'legacy');

/** What the app works out from a recipe's words (for counting, searching and filing); never shown as the recipe itself. */
function analyse(text) {
  const p = parseRecipeText(text);
  const servings = p.servings || 4;
  const n = recipeNutrition(p.ingredients, servings, p.stated);
  const c = categorize({ title: p.title, ingredients: p.ingredients, minutes: p.minutes, notes: p.notes }, n.per);
  return { title: p.title === 'New recipe' ? '' : p.title, servings, servingsGuessed: !p.servings, minutes: p.minutes, ingredients: p.ingredients, stated: p.stated, mealTypes: c.mealTypes, tags: c.tags };
}

/** Fill in only what is still empty (the cook's own edits always win). Works on a draft and on a saved recipe alike. */
function fillBlanks(t, a, touched) {
  const blank = v => v == null || v === '' || (Array.isArray(v) && !v.length);
  if (!touched.title && (blank(t.title) || t.title === 'Untitled recipe')) t.title = a.title;
  if (!touched.servings) { t.servings = a.servings; t.servingsGuessed = a.servingsGuessed; }
  if (!touched.minutes && blank(t.minutes)) t.minutes = a.minutes;
  if (!touched.nums && !t.stated && a.stated) t.stated = a.stated;
  if (!touched.cats && blank(t.mealTypes) && blank(t.tags)) { t.mealTypes = a.mealTypes; t.tags = a.tags; }
  t.ingredients = a.ingredients;
}

/** A new recipe made from pasted or typed text, kept exactly as entered. */
function draftFromPaste(text) {
  const d = { kind: 'text', id: null, text, images: null, image: null, notes: '', source: '', touched: {}, listeners: new Set(), favourite: false, ingredients: [], title: '', servings: 4, minutes: null, mealTypes: [], tags: [], stated: null };
  if (text.trim()) fillBlanks(d, analyse(text), {});
  return d;
}

/**
 * A new recipe made from screenshots. The pictures are the recipe. Reading the words in them happens in the background,
 * for searching, filing and calories only; if it fails the recipe still saves.
 */
function draftFromShots(files, images, thumb) {
  const d = { kind: 'shots', id: null, images, image: thumb, notes: '', source: '', touched: {}, favourite: false, ingredients: [], title: '', servings: 4, servingsGuessed: true, minutes: null, mealTypes: [], tags: [], stated: null,
    rawText: '', ocr: 'reading', progress: 0, listeners: new Set(), savedId: null };
  const tell = () => d.listeners.forEach(fn => { try { fn(); } catch (e) { /* the page was closed */ } });
  d.run = async fs => {
    d.ocr = 'reading'; tell();
    try {
      const text = await vision.readText(fs, p => { d.progress = p; tell(); });
      if (!text.trim()) throw new Error('no words found');
      d.rawText = (d.rawText ? d.rawText + '\n' : '') + text;
      const a = analyse(d.rawText);
      fillBlanks(d, a, d.touched);
      d.ocr = 'done';
      if (d.savedId) { // already saved: add what was read to the saved recipe, only where it was left empty
        const rec = await db.get('recipes', d.savedId);
        if (rec) { fillBlanks(rec, a, d.touched); rec.rawText = d.rawText; await db.put('recipes', rec); }
      }
    } catch (e) { console.warn('Reading the screenshot text did not work (the recipe still saves):', e); d.ocr = 'failed'; }
    tell();
  };
  d.done = d.run(files);
  return d;
}

function nutritionCard(n, servingsLabel) {
  const cell = (v, unit, label) => h('div', { class: 'ncell' }, h('b', {}, r0(v) + unit), h('span', {}, label));
  return h('div', { class: 'card nutri' },
    h('div', { class: 'nhead' }, h('div', {}, h('div', { class: 'kcal' }, r0(n.per.kcal)), h('span', { class: 'muted' }, 'calories ' + servingsLabel + (n.stated ? (n.stated.src === 'you' ? ', your numbers' : ', as the recipe says') : '')))),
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

/** Notes the cook types on the recipe's own page. Saved as they leave the box. */
function notesCard(r, title, hint) {
  const ta = h('textarea', { rows: 3, value: r.notes || '', placeholder: hint, 'aria-label': title });
  const saved = h('span', { class: 'small muted', role: 'status' });
  ta.addEventListener('change', async () => { r.notes = ta.value; await db.put('recipes', r); saved.textContent = '✓ Saved'; setTimeout(() => { saved.textContent = ''; }, 1800); });
  return h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, title), saved), ta);
}

/** Calories and protein for a screenshot recipe: just the numbers, and where they came from. */
function shotCard(r) {
  const n = shotNumbers(r);
  if (!n) return h('div', { class: 'card tip' }, h('h2', {}, 'Calories and protein'),
    h('p', { class: 'small' }, 'Recipeek could not find calories in this screenshot. Tap Edit at the top to type them in from the post, or leave them blank.'));
  const cell = (v, label) => v == null ? null : h('div', { class: 'ncell' }, h('b', {}, r0(v) + ' g'), h('span', {}, label));
  const cells = [cell(n.p, 'protein'), cell(n.c, 'carbs'), cell(n.f, 'fat'), cell(n.fib, 'fibre')].filter(Boolean);
  const why = { post: 'As the post says.', you: 'Your numbers.', estimate: `Recipeek’s estimate from the words it read in the screenshot, for ${r.servings} serving${r.servings > 1 ? 's' : ''}. Check it against the picture, and tap Edit to correct it.` }[n.src];
  return h('div', { class: 'card nutri' },
    h('div', { class: 'nhead' }, h('div', {}, h('div', { class: 'kcal' }, r0(n.kcal)), h('span', { class: 'muted' }, 'calories per serving'))),
    cells.length ? h('div', { class: 'ngrid', style: `grid-template-columns: repeat(${cells.length}, 1fr)` }, cells) : null,
    h('p', { class: 'small muted' }, why));
}

/** Add-to-shopping-list for recipes with no typed ingredient list: show what was read, let the cook untick mistakes. */
function shoppingPicker(r, keys) {
  const found = [];
  for (const l of r.ingredients) {
    const f = matchFood(l);
    if (!f || isHeading(l) || ['spice', 'liquid'].includes(f.group) || found.some(x => x.f.key === f.key)) continue;
    found.push({ f, line: l, have: haveFood(f.key, keys) });
  }
  const box = h('div');
  const btn = h('button', { class: 'btn', onclick: () => {
    if (!found.length) { box.replaceChildren(h('p', { class: 'small muted' }, 'Recipeek could not pick out ingredients from this screenshot. Add what you need on the List tab, looking at the picture.'), h('a', { class: 'btn small', href: '#list' }, '🛒 Open the shopping list')); return; }
    const checks = found.map(x => ({ x, box: h('input', { type: 'checkbox', checked: !x.have }) }));
    box.replaceChildren(h('p', { class: 'small muted' }, 'Recipeek guessed these from the screenshot. Untick anything wrong (foods you already have are unticked).'),
      h('ul', { class: 'checklist' }, checks.map(({ x, box: b }) => h('li', {}, h('label', {}, b, h('span', {}, x.f.name), x.have ? h('span', { class: 'have' }, '✓ have') : null)))),
      h('button', { class: 'btn primary', onclick: async () => { const pick = checks.filter(c => c.box.checked).map(c => c.x.line); await addToList(pick); toast(pick.length ? `Added ${pick.length} to your shopping list` : 'Nothing ticked'); } }, '🛒 Add ticked to list'));
  } }, '🛒 Shopping list from this recipe');
  return h('div', { class: 'card' }, btn, box);
}

async function viewRecipe(id) {
  const r = await db.get('recipes', id);
  if (!r) return h('p', {}, 'Recipe not found. ', h('a', { href: '#recipes' }, 'Back'));
  const kind = kindOf(r);
  const pantry = await db.all('pantry');
  const assume = await db.getSetting('assumeStaples', true);
  const keys = pantryKeys(pantry, assume);
  const missing = r.ingredients.filter(l => { const f = matchFood(l); return f && !['spice', 'liquid'].includes(f.group) && !haveFood(f.key, keys); });
  const addMissing = missing.length ? h('button', { class: 'btn', style: 'margin-bottom:12px', onclick: async () => { await addToList(missing); toast(`Added ${missing.length} to your shopping list`); } }, `🛒 Add ${missing.length} missing to list`) : null;
  const n = recipeNutrition(r.ingredients, r.servings, r.stated);

  const top = [
    h('header', { class: 'top' }, h('a', { href: '#recipes', class: 'icon-btn' }, '‹ Back'), h('div', { class: 'top-right' },
      h('button', { class: 'icon-btn', 'aria-label': 'Favourite', onclick: async () => { r.favourite = !r.favourite; await db.put('recipes', r); render(); } }, r.favourite ? '★' : '☆'),
      h('a', { class: 'icon-btn', href: '#edit/' + r.id }, 'Edit'))),
    kind === 'shots' ? h('div', { class: 'shots' }, r.images.map((b, i) => h('button', { class: 'shot', onclick: () => openZoom(r.images, i), 'aria-label': `Zoom screenshot ${i + 1} of ${r.images.length}` },
      h('img', { src: imgUrl(b), alt: `Recipe screenshot ${i + 1}` }), h('span', { class: 'zoom-tag' }, '🔍 Tap to zoom')))) : (r.image ? h('img', { class: 'hero', src: imgUrl(r.image), alt: '' }) : null),
    h('h1', { class: 'rtitle' }, r.title),
    h('div', { class: 'chips' }, [...(r.mealTypes || []), ...(r.tags || [])].map(t => h('span', { class: 'chip' }, t)), r.minutes ? h('span', { class: 'chip ghost' }, `⏱ ${r.minutes} min`) : null),
    r.source ? h('p', { class: 'small muted' }, 'From: ', /^https:\/\//.test(r.source) ? h('a', { href: r.source, target: '_blank', rel: 'noopener' }, r.source) : r.source) : null,
  ];
  const bottom = h('div', { class: 'row gap' },
    navigator.share ? h('button', { class: 'btn', onclick: async () => {
      const files = kind === 'shots' ? r.images.map((b, i) => new File([b], `${r.title.replace(/[^\w ]+/g, '').trim() || 'recipe'}-${i + 1}.jpg`, { type: b.type || 'image/jpeg' })) : [];
      const data = kind === 'shots' ? { title: r.title, files } : { title: r.title, text: kind === 'text' ? `${r.title}\n\n${r.text}` : `${r.title}\n\nIngredients:\n${r.ingredients.join('\n')}\n\nSteps:\n${r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` };
      if (kind === 'shots' && !(navigator.canShare && navigator.canShare(data))) data.files = undefined;
      navigator.share(data).catch(() => {});
    } }, 'Share') : null,
    h('button', { class: 'btn danger', onclick: async () => { if (confirm(`Delete "${r.title}"? This can't be undone.`)) { await db.del('recipes', r.id); location.hash = '#recipes'; } } }, 'Delete'));

  if (kind === 'shots') return h('section', { class: 'recipe' }, ...top, shotCard(r), notesCard(r, 'My notes', 'Your own notes about this recipe…'), shoppingPicker(r, keys), bottom);

  if (kind === 'text') return h('section', { class: 'recipe' }, ...top,
    h('div', { class: 'card' }, h('h2', {}, 'Recipe'), h('p', { class: 'pre recipe-text' }, r.text || 'No text yet. Tap Edit to add it.')),
    n.of || n.stated ? nutritionCard(n, 'per serving') : null,
    notesCard(r, 'My notes', 'Your own notes about this recipe…'), addMissing, bottom);

  // older recipes and recipe packs: the parts as they were saved, with all the text on this one page
  const serv = state.scale[id] || r.servings;
  const factor = serv / r.servings;
  const lines = r.ingredients.map(l => scaleLine(l, factor));
  const setServ = v => { state.scale[id] = Math.max(1, v); render(); };
  return h('section', { class: 'recipe' }, ...top,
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
      addMissing),
    r.steps.length ? h('div', { class: 'card' }, h('h2', {}, 'Steps'),
      h('ol', { class: 'steps' }, r.steps.map(s => h('li', { onclick: e => e.currentTarget.classList.toggle('done') }, s)))) : null,
    r.notes ? h('div', { class: 'card' }, h('h2', {}, 'Notes'), h('p', { class: 'pre' }, r.notes)) : null,
    r.rawText && !r.pack ? h('details', { class: 'card' }, h('summary', {}, 'All the text that was read from the screenshot'), h('p', { class: 'pre small' }, r.rawText)) : null,
    bottom);
}
// ---------- add ----------
async function viewAdd() {
  const status = h('div');
  const fromShots = async () => {
    const files = await pickFiles({ multiple: true });
    if (!files.length) return;
    status.replaceChildren(h('p', { class: 'card muted', role: 'status' }, 'Saving your screenshot' + (files.length > 1 ? 's' : '') + '…'));
    try {
      const images = [];
      for (const f of files) images.push(await shotImage(f));
      state.draft = draftFromShots(files, images, await cardThumb(images[0]));
      location.hash = '#edit/new';
    } catch (e) { status.replaceChildren(h('p', { class: 'card warn' }, 'Could not open that picture: ' + e.message + ' Try another screenshot.')); }
  };
  const ta = h('textarea', { rows: 7, placeholder: 'Paste a caption, a recipe website, or any recipe text…' });
  return h('section', {}, header('Add a recipe'),
    h('div', { class: 'card big-choice' },
      h('h2', {}, '📸 From screenshots'),
      h('p', { class: 'muted' }, 'Pick one or more screenshots of the same recipe (a recipe split over 3 pictures is fine). The screenshots are your recipe: you read them right in the app, and tap to zoom. Nothing is uploaded.'),
      h('button', { class: 'btn primary', onclick: fromShots }, 'Choose screenshots'), status),
    h('div', { class: 'card' }, h('h2', {}, '📋 Paste text'), ta,
      h('button', { class: 'btn', onclick: () => { if (!ta.value.trim()) return toast('Paste some recipe text first'); state.draft = draftFromPaste(ta.value); location.hash = '#edit/new'; } }, 'Use this recipe')),
    h('div', { class: 'card' }, h('h2', {}, '✏️ Type it in'),
      h('button', { class: 'btn', onclick: () => { state.draft = draftFromPaste(''); location.hash = '#edit/new'; } }, 'Start a blank recipe')));
}

// ---------- edit ----------
async function viewEdit(id) {
  if (id === 'new') { const d = state.draft; if (!d) { location.hash = '#add'; return h('div'); } return viewEditNew(d, true); }
  const r = await db.get('recipes', id);
  if (!r) return h('p', {}, 'Not found');
  if (kindOf(r) === 'legacy') return viewEditLegacy(r);
  return viewEditNew({ ...r, kind: kindOf(r), touched: { title: true, servings: true, minutes: true, cats: true }, ocr: null, listeners: new Set() }, false);
}

/** Check & save / Edit for a screenshot recipe or a text recipe. */
function viewEditNew(d, isNew) {
  const T = d.touched, shots = d.kind === 'shots', born = performance.now();
  const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) && x >= 0 ? x : null; };
  const f = {
    title: h('input', { value: d.title || '', placeholder: 'Recipe name' }),
    servings: h('input', { type: 'number', min: 1, value: d.servings || 4, inputmode: 'numeric' }),
    minutes: h('input', { type: 'number', min: 0, value: d.minutes || '', placeholder: 'min', inputmode: 'numeric' }),
    kcal: h('input', { type: 'number', min: 0, inputmode: 'numeric', placeholder: 'e.g. 350' }),
    protein: h('input', { type: 'number', min: 0, inputmode: 'numeric', placeholder: 'e.g. 30' }),
    source: h('input', { value: d.source || '', placeholder: 'Link or @account (optional)' }),
    text: h('textarea', { rows: 12, value: d.text || '', placeholder: 'Paste or type the whole recipe here. It is kept exactly as you write it.' }),
  };
  const numbers = () => {
    if (shots) return shotNumbers(d);
    const n = recipeNutrition(d.ingredients || [], d.servings, d.stated);
    return n.of || n.stated ? { kcal: n.per.kcal, p: n.per.p } : null;
  };
  const cats = new Set([...(d.mealTypes || []), ...(d.tags || [])]);
  const catBox = h('div', { class: 'chips' });
  const drawCats = () => catBox.replaceChildren(...[...MEAL_TYPES, ...TAGS].map(c => h('button', { type: 'button', class: 'chip' + (cats.has(c) ? ' on' : ''), onclick: () => { T.cats = true; cats.has(c) ? cats.delete(c) : cats.add(c); drawCats(); } }, c)));
  const statusBox = h('div', { role: 'status' });
  const hint = h('p', { class: 'small muted' });
  const servLabel = h('span', {}, 'Servings');
  const set = (el, v) => { if (document.activeElement !== el) el.value = v == null ? '' : v; };
  const syncForm = () => {
    if (!f.title.isConnected && performance.now() - born > 1500) { d.listeners.delete(syncForm); return; } // the page was left
    set(f.title, d.title); if (!T.servings) set(f.servings, d.servings); set(f.minutes, d.minutes);
    servLabel.textContent = 'Servings' + (d.servingsGuessed && !T.servings ? ' (guessed, please check)' : '');
    if (!T.nums) { const n = numbers(); set(f.kcal, n ? r0(n.kcal) : ''); set(f.protein, n && n.p != null ? r0(n.p) : ''); }
    if (!T.cats) { cats.clear(); [...(d.mealTypes || []), ...(d.tags || [])].forEach(x => cats.add(x)); drawCats(); }
    if (shots && isNew) {
      if (d.ocr === 'reading') statusBox.replaceChildren(h('div', { class: 'card tip small' }, `Reading the words in your screenshot in the background${d.progress ? ' (' + Math.round(d.progress * 100) + '%)' : ''}. It helps with search, categories and calories. You can save now.`));
      else if (d.ocr === 'done') statusBox.replaceChildren(h('div', { class: 'card tip small' }, '✓ Words read. The name, categories and calories below were filled in only where you had typed nothing. Please check them against the picture.'));
      else if (d.ocr === 'failed') statusBox.replaceChildren(h('div', { class: 'card tip small' }, 'Recipeek could not read words from this screenshot. That is fine: the screenshot is your recipe. Type a name (and the calories, if the post gives them) and save.'));
    }
    const n = numbers();
    hint.textContent = shots ? (T.nums ? 'These are your numbers.' : n ? (n.src === 'post' ? 'Read from the post. Change them if they are wrong.' : n.src === 'estimate' ? 'Recipeek’s estimate from the words it read. Change them if you know better.' : '') : 'Type them in if the post gives them. You can leave them blank.') : (T.nums ? 'These are your numbers.' : 'Counted from the amounts in the recipe. Change them if you know better.');
  };
  f.title.addEventListener('input', () => { T.title = true; d.title = f.title.value; });
  f.servings.addEventListener('input', () => { T.servings = true; d.servings = Math.max(1, +f.servings.value || 1); d.servingsGuessed = false; syncForm(); });
  f.minutes.addEventListener('input', () => { T.minutes = true; d.minutes = +f.minutes.value || null; });
  [f.kcal, f.protein].forEach(el => el.addEventListener('input', () => { T.nums = true; syncForm(); }));
  let timer;
  f.text.addEventListener('input', () => { d.text = f.text.value; clearTimeout(timer); timer = setTimeout(() => { fillBlanks(d, analyse(d.text), T); syncForm(); }, 400); });
  d.listeners.add(syncForm);

  // the screenshots, with a way to add or remove one
  const strip = h('div', { class: 'shot-strip' });
  const drawStrip = () => strip.replaceChildren(...d.images.map((b, i) => h('div', { class: 'thumb' }, h('img', { src: imgUrl(b), alt: `Screenshot ${i + 1}` }),
    d.images.length > 1 ? h('button', { type: 'button', class: 'x', 'aria-label': `Remove screenshot ${i + 1}`, onclick: () => { d.images.splice(i, 1); drawStrip(); } }, '×') : null)),
    h('button', { type: 'button', class: 'btn small', onclick: async () => {
      const files = await pickFiles({ multiple: true });
      if (!files.length) return;
      for (const x of files) d.images.push(await shotImage(x));
      drawStrip();
      if (d.run) d.run(files);
      else vision.readText(files).then(t => { d.rawText = (d.rawText || '') + '\n' + t; d.ingredients = analyse(d.rawText).ingredients; }).catch(() => {}); // search text only
    } }, '+ Add another screenshot'));
  if (shots) drawStrip();

  const save = async () => {
    const k = num(f.kcal.value), p = num(f.protein.value), o = d.stated;
    let stated = d.stated;
    if (T.nums) {
      if (!k) stated = null;
      else if (o && o.kcal === k && (o.p ?? null) === p) stated = o;
      else stated = { kcal: k, p, c: o && o.kcal === k ? o.c : null, f: o && o.kcal === k ? o.f : null, fib: o && o.kcal === k ? o.fib : null, src: 'you' };
    }
    const out = { ...d, title: f.title.value, servings: +f.servings.value || 1, minutes: +f.minutes.value || null, source: f.source.value.trim(), stated,
      text: shots ? undefined : f.text.value, mealTypes: MEAL_TYPES.filter(c => cats.has(c)), tags: TAGS.filter(c => cats.has(c)), auto: false, steps: [], notes: d.notes || '' };
    if (shots) out.image = await cardThumb(d.images[0]);
    const rec = await saveRecipe(out);
    if (isNew) { d.savedId = rec.id; state.draft = null; }
    toast(shots && isNew && d.ocr === 'reading' ? 'Saved. Still reading the words in the background' : 'Saved');
    location.hash = '#recipe/' + rec.id;
  };
  syncForm(); drawCats();
  return h('section', { class: 'edit' },
    h('header', { class: 'top' }, h('a', { class: 'icon-btn', href: isNew ? '#add' : '#recipe/' + d.id }, 'Cancel'), h('h1', {}, isNew ? 'Check & save' : 'Edit recipe'), h('button', { class: 'btn primary small', onclick: save }, 'Save')),
    shots ? [statusBox, h('div', { class: 'field' }, 'Your screenshots', strip)] : null,
    h('label', { class: 'field' }, 'Name', f.title),
    shots ? null : h('label', { class: 'field' }, 'The recipe', f.text),
    h('div', { class: 'row gap' }, h('label', { class: 'field' }, servLabel, f.servings), h('label', { class: 'field' }, 'Total time (min)', f.minutes)),
    h('div', { class: 'row gap' }, h('label', { class: 'field' }, 'Calories per serving', f.kcal), h('label', { class: 'field' }, 'Protein (g) per serving', f.protein)), hint,
    h('div', { class: 'field' }, 'Categories (picked for you; tap to change)', catBox),
    h('label', { class: 'field' }, 'Where it came from', f.source),
    h('button', { class: 'btn primary wide', onclick: save }, 'Save recipe'));
}

/** Edit for older recipes and recipe packs, which are kept as separate ingredients, steps and notes. */
function viewEditLegacy(r) {
  const d = { ...r, auto: false };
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
  const catBox = h('div', { class: 'chips' });
  const drawCats = () => catBox.replaceChildren(...[...MEAL_TYPES, ...TAGS].map(c => h('button', { type: 'button', class: 'chip' + (cats.has(c) ? ' on' : ''), onclick: () => { cats.has(c) ? cats.delete(c) : cats.add(c); drawCats(); } }, c)));
  const update = () => {
    const n = recipeNutrition(lines(), +f.servings.value || 1, useStated.checked ? d.stated : null);
    preview.replaceChildren(nutritionCard(n, 'per serving'));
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
    toast('Saved');
    location.hash = '#recipe/' + rec.id;
  };
  return h('section', { class: 'edit' },
    h('header', { class: 'top' }, h('a', { class: 'icon-btn', href: '#recipe/' + r.id }, 'Cancel'), h('h1', {}, 'Edit recipe'), h('button', { class: 'btn primary small', onclick: save }, 'Save')),
    photo,
    h('label', { class: 'field' }, 'Name', f.title),
    h('div', { class: 'row gap' }, h('label', { class: 'field' }, 'Servings', f.servings), h('label', { class: 'field' }, 'Total time (min)', f.minutes)),
    h('label', { class: 'field' }, 'Ingredients', f.ings),
    statedBox,
    preview,
    h('label', { class: 'field' }, 'Steps', f.steps),
    h('div', { class: 'field' }, 'Categories (tap to change)', catBox),
    h('label', { class: 'field' }, 'Where it came from', f.source),
    h('label', { class: 'field' }, 'Notes', f.notes),
    d.rawText ? h('details', { class: 'card' }, h('summary', {}, 'All the text read from the screenshot'), h('p', { class: 'pre small' }, d.rawText)) : null,
    h('button', { class: 'btn primary wide', onclick: save }, 'Save recipe'));
}
// ---------- pantry ----------
const LOCS = ['Fridge', 'Freezer', 'Pantry', 'Spices'];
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
  if (f.group === 'spice') return 'Spices';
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
  const groups = LOCS.map(l => [l, pantry.filter(p => (p.loc || 'Pantry') === l)]).filter(g => g[1].length);
  const have = new Set(pantry.map(p => p.key).filter(Boolean));
  return h('section', {}, header('My Kitchen'),
    h('p', { class: 'muted small' }, 'Keep a list of what you have: fridge, freezer, pantry and spices. The Meals tab uses it to suggest what to cook.'),
    h('div', { class: 'card' },
      h('div', { class: 'row gap' }, input, loc, h('button', { class: 'btn primary', onclick: add }, 'Add')),
      h('datalist', { id: 'foodnames' }, FOODS.map(f => h('option', { value: f.name }))),
      h('p', { class: 'small muted' }, 'Quick add:'),
      h('div', { class: 'chips' }, QUICK.filter(q => { const f = matchFood(q); return !(f && have.has(f.key)); }).slice(0, 14).map(q => h('button', { class: 'chip', onclick: async () => { await addPantry(q); render(); } }, '+ ' + q)))),
    pantry.length ? h('div', {}, groups.map(([l, items]) => h('div', { class: 'card' },
      h('h2', {}, `${l} (${items.length})`),
      h('ul', { class: 'plist' }, items.map(p => h('li', {}, h('span', {}, p.name, p.key ? null : h('span', { class: 'muted small' }, ' (not in nutrition list)')),
        h('button', { class: 'x', 'aria-label': 'Remove ' + p.name, onclick: async () => { await db.del('pantry', p.id); render(); } }, '×')))))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn danger', onclick: async () => { if (confirm('Remove everything from My Kitchen?')) { await db.clear('pantry'); render(); } } }, 'Clear all')))
      : h('p', { class: 'muted center' }, 'Nothing here yet. Add what you have above.'));
}

// ---------- meals ----------
async function viewMeals() {
  const pantry = await db.all('pantry');
  const assume = await db.getSetting('assumeStaples', true);
  const keys = pantryKeys(pantry, assume);
  const recipes = await db.all('recipes');
  const ask = state.ask || null;

  // the request box and the four quick buttons
  const box = h('input', { class: 'search', type: 'search', value: state.askText || '', placeholder: 'e.g. suggest a healthy 5-minute breakfast', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'What would you like to eat?',
    oninput: e => { state.askText = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') go(null); } });
  const go = type => { state.askText = box.value; state.ask = { text: box.value, type, seed: (state.ask ? state.ask.seed : 0) + 1 }; render(); };
  const quick = [['Breakfast', 'Suggest breakfast'], ['Lunch', 'Suggest lunch'], ['Dinner', 'Suggest dinner'], ['Snack', 'Suggest a snack']];
  const tools = h('div', { class: 'card' },
    h('h2', {}, 'What would you like to eat?'),
    h('div', { class: 'row gap nowrap' }, box, h('button', { class: 'btn primary', onclick: () => go(null) }, 'Suggest')),
    h('p', { class: 'small muted' }, 'Try “healthy 5-minute breakfast”, “high protein dinner with chicken” or “quick vegetarian lunch”.'),
    h('div', { class: 'quick' }, quick.map(([t, label]) => h('button', { class: 'btn' + (ask && ask.type === t ? ' primary' : ''), onclick: () => go(t) }, label))));

  let results = null;
  if (ask) {
    const req = parseRequest(ask.text, ask.type);
    if (!req.type && !req.healthy && !req.maxMinutes && !req.protein && !req.maxKcal && !req.veg && !req.want.length && !ask.text.trim()) results = h('p', { class: 'muted' }, 'Tap a button above, or type what you feel like.');
    else results = suggestionCards(suggest(req, { recipes, keys, seed: ask.seed }), ask);
  }
  const hasStock = pantry.length > 0;
  const types = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const matches = hasStock ? matchRecipes(recipes, keys).filter(m => m.pct >= 0.5 && (state.mealType === 'All' || (m.recipe.mealTypes || []).includes(state.mealType))).slice(0, 8) : [];
  const ideas = hasStock ? buildMeals(keys, { type: state.mealType, seed: state.seed }) : [];
  return h('section', {}, header('Meals'),
    tools, results,
    !hasStock ? h('div', { class: 'card tip' }, h('h2', {}, 'Tell Recipeek what you have'),
      h('p', { class: 'small' }, 'Your kitchen list is empty, so suggestions can’t be matched to your food yet. Add what is in your fridge, freezer and pantry, and Recipeek will check it for you.'),
      h('a', { class: 'btn primary', href: '#pantry' }, '🥕 Go to My Kitchen')) : null,
    hasStock ? h('div', {},
      h('h2', { class: 'sec' }, 'Browse everything'),
      h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: assume, onchange: async e => { await db.setSetting('assumeStaples', e.target.checked); render(); } }), 'I have salt, pepper, oil, garlic and spices'),
      h('div', { class: 'chips scroll' }, types.map(t => h('button', { class: 'chip' + (state.mealType === t ? ' on' : ''), onclick: () => { state.mealType = t; render(); } }, PLURAL[t] || t))),
      matches.length ? h('div', {}, h('h3', { class: 'sec' }, 'From your saved recipes'),
        matches.map(m => recipeMatchCard(m))) : null,
      h('div', { class: 'row between' }, h('h3', { class: 'sec' }, 'Healthy ideas from your kitchen'), h('button', { class: 'btn small', onclick: () => { state.seed++; render(); } }, '🔀 New ideas')),
      ideas.length ? ideas.map(i => ideaCard(i)) : h('p', { class: 'card muted' }, 'Add a few more foods (a protein, a vegetable and a grain or bread) to get meal ideas.')) : null);
}

function recipeMatchCard(m, extra) {
  return h('div', { class: 'card match' },
    h('a', { href: '#recipe/' + m.recipe.id }, h('strong', {}, m.recipe.title)),
    extra || null,
    h('p', { class: 'small' }, m.missing.length ? `You have ${m.have} of ${m.of} ingredients. Missing: ${m.missing.map(x => { const f = matchFood(x.line); return f && f.group !== 'spice' ? f.name : x.line; }).join(', ')}` : '✓ You have everything'),
    m.missing.length ? h('button', { class: 'btn small', onclick: async () => { await addToList(m.missing.map(x => x.line)); toast('Added to your shopping list'); } }, '🛒 Add missing to list') : null);
}

/** Show what a request found: things that fit, or a plain "nothing fits" with the closest ideas. */
function suggestionCards(res, ask) {
  const { req } = res;
  const said = describeRequest(req);
  const out = [h('div', { class: 'chips small', 'aria-label': 'What I looked for' }, h('span', { class: 'muted small' }, 'Looking for: '), said.length ? said.map(t => h('span', { class: 'chip good' }, t)) : h('span', { class: 'muted small' }, 'anything'))];
  req.notes.forEach(n => out.push(h('p', { class: 'small muted' }, n)));
  if (res.noStock) out.push(h('p', { class: 'small muted' }, 'Your kitchen list is empty, so I could only look at your saved recipes and could not check what you have.'));
  const one = c => {
    if (c.kind === 'idea') return ideaCard(c.idea, c.missed.length ? 'Not quite: ' + c.missed.join(', ') : null);
    const r = c.recipe, per = perServing(r);
    const line = h('p', { class: 'small muted' }, [per ? `${r0(per.kcal)} cal` + (per.p != null ? ` · ${r0(per.p)} g protein` : '') : 'No calories yet', r.minutes ? ` · ${r.minutes} min` : ''].join(''));
    const note = c.missed.length ? h('p', { class: 'small warn' }, 'Not quite: ' + c.missed.join(', ')) : null;
    if (c.match) return recipeMatchCard(c.match, h('div', {}, line, note));
    return h('div', { class: 'card match' }, h('a', { href: '#recipe/' + r.id }, h('strong', {}, r.title)), line, note,
      h('p', { class: 'small muted' }, 'Recipeek can’t see the ingredients of this screenshot, so it can’t check your kitchen. Open it to see.'));
  };
  const fit = [...res.recipes, ...res.ideas];
  if (fit.length) {
    if (res.recipes.length) out.push(h('h3', { class: 'sec' }, 'From your saved recipes'), ...res.recipes.map(one));
    if (res.ideas.length) out.push(h('h3', { class: 'sec' }, 'Ideas from your kitchen'), ...res.ideas.map(one));
    out.push(h('button', { class: 'btn small', onclick: () => { state.ask = { ...ask, seed: ask.seed + 1 }; render(); } }, '🔀 Show different ideas'));
  } else {
    out.push(h('div', { class: 'card warn-card' }, h('strong', {}, 'Nothing fits that exactly.'),
      h('p', { class: 'small' }, `No saved recipe or built-in idea matches ${said.length ? '“' + said.join(', ') + '”' : 'that'} with what is in your kitchen.` + (res.closest.length ? ' These are the closest:' : ' Try fewer conditions, or add more food to My Kitchen.')),
      req.unknown.length ? h('p', { class: 'small muted' }, `I did not recognise: ${[...new Set(req.unknown)].slice(0, 4).join(', ')}.`) : null));
    out.push(...res.closest.map(one));
  }
  return h('div', {}, ...out);
}

function ideaCard(i, note) {
  const body = h('div', { class: 'idea-body', hidden: true },
    h('h3', {}, 'You need (1 serving)'), h('ul', {}, i.ingredients.map(x => h('li', {}, x))),
    h('h3', {}, 'How to make it'), h('ol', {}, i.steps.map(s => h('li', {}, s))),
    h('p', { class: 'small muted' }, `Carbs ${r0(i.per.c)} g · Fat ${r0(i.per.f)} g · Fibre ${r0(i.per.fib)} g`),
    h('button', { class: 'btn', onclick: async () => { const rec = await saveRecipe({ title: i.title, servings: 1, minutes: i.minutes, ingredients: i.ingredients, steps: i.steps, notes: 'Made by Recipeek from my kitchen.', source: 'Recipeek idea', auto: true }); toast('Saved to your recipes'); location.hash = '#recipe/' + rec.id; } }, '⭐ Save to my recipes'));
  return h('div', { class: 'card idea' },
    h('button', { class: 'idea-head', onclick: () => { body.hidden = !body.hidden; } },
      h('div', {}, h('span', { class: 'muted small' }, i.type + ' · ' + i.minutes + ' min'), h('strong', {}, i.title),
        h('div', { class: 'chips small' }, i.health.map(t => h('span', { class: 'chip good' }, t))), note ? h('span', { class: 'small warn' }, note) : null),
      h('div', { class: 'imacro' }, h('b', {}, r0(i.per.kcal)), h('span', {}, 'cal'), h('b', {}, r0(i.per.p) + ' g'), h('span', {}, 'protein'))),
    body);
}
// ---------- shopping list ----------
// keepText: true for things the person typed themselves, which are saved exactly as written (any item, any spelling).
// Recipe lines are tidied to the food's name, except spices: all spices share one entry, so "garlic powder" would become "cumin".
async function addToList(lines, keepText = false) {
  const list = await db.all('shopping');
  for (const line of lines) {
    const f = matchFood(line);
    const text = (!keepText && f && f.group !== 'spice') ? f.name : line;
    if (!list.some(x => x.text.toLowerCase() === text.toLowerCase() && !x.done)) { const it = { id: db.newId(), text, done: false, added: Date.now() }; await db.put('shopping', it); list.push(it); }
  }
}

async function viewList() {
  const items = (await db.all('shopping')).sort((a, b) => a.done - b.done || a.added - b.added);
  const input = h('input', { placeholder: 'Add to list', autocomplete: 'off' });
  const add = async () => { if (input.value.trim()) { await addToList([input.value.trim()], true); render(); } };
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
  return h('section', {}, h('header', { class: 'top' }, h('a', { href: '#recipes', class: 'icon-btn' }, '‹ Back'), h('h1', {}, 'Settings')),
    !isStandalone() ? h('div', { class: 'card tip' }, h('h2', {}, '📲 Put Recipeek on your home screen'),
      h('p', {}, 'It then opens full-screen like any other app, and works without internet.'),
      h('button', { class: 'btn primary', onclick: () => showInstall({ force: true }) }, 'Show me how')) : null,
    await packsCard(),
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
      h('p', {}, 'Recipeek has no account and no servers. Your recipes, screenshots and kitchen list stay on this device. The free text reader is downloaded once from a public library and runs on your phone.'),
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




