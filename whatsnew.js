// "What's new" pop-up. To announce an update, add an entry at the TOP of CHANGES with a higher version.
// The first time someone opens Recipeek after that update, they see every entry newer than the last one they saw.
// Brand-new users don't see it (nothing is "new" to them); the latest version is just remembered.
export const CHANGES = [
  {
    version: '1.4', date: 'December 2026',
    items: [
      'Your screenshot is now the recipe. It is saved at a readable size, shown full width, and you can tap it to zoom. A recipe can have several screenshots.',
      'One page per recipe: screenshots, calories and protein, then My notes, which starts empty for your own notes. You can fix the name, categories, servings, calories and protein.',
      'Pasted or typed recipes are shown exactly as you wrote them.',
      'Meals: tap Suggest breakfast, lunch, dinner or a snack, or type what you feel like (like "healthy 5-minute breakfast"). Recipeek checks your saved recipes and its own ideas against what is in My Kitchen.',
      'My Kitchen is now just your food list, and the photo scan is gone (it could freeze the app). Your saved recipes and backups all still work.',
    ],
  },
  {
    version: '1.3', date: 'December 2026',
    items: [
      'Recipes are copied as the post writes them: headings like "Dressing:" stay in the ingredient list, and each numbered step stays whole.',
      'When a recipe gives its own calories and macros, Recipeek shows those, with its own count underneath. You can switch back on the Check & save screen.',
    ],
  },
  {
    version: '1.2', date: 'December 2026',
    items: [
      'Dark-mode screenshots read much better: no more stray symbols or picture noise in the ingredients.',
      'Amounts like "50g" are no longer misread as "509", and ¼ or ½ before a food ("¼ apple") is read too.',
      'Servings are picked up from lines like "Ingredients (1 bowl)", and the post\'s own macros go into Notes.',
      'Tuna "in spring water" counts as tuna, and pickles, gherkins and pickle brine are now counted.',
    ],
  },
  {
    version: '1.1', date: 'December 2026',
    items: [
      'Recipe packs: add 15 ready-made recipes at a time, with calories and protein already counted (Settings → Recipe packs).',
      'Fractions like ½ and ¼ are read correctly from screenshots.',
      'A step-by-step guide to put Recipeek on your home screen.',
      'The Recipeek logo now greets you when the app opens.',
    ],
  },
];

export const CURRENT = CHANGES[0].version;
const KEY = 'recipeek-seen-version';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

/**
 * Show what changed since the last version this person saw.
 * isExistingUser: true when they used Recipeek before this pop-up existed (e.g. they have saved recipes).
 */
export function maybeShowWhatsNew(isExistingUser) {
  const seen = localStorage.getItem(KEY);
  localStorage.setItem(KEY, CURRENT);
  if (!seen && !isExistingUser) return false;
  const list = seen ? CHANGES.filter(c => newer(c.version, seen)) : CHANGES.slice(0, 1);
  if (list.length) showWhatsNew(list);
  return list.length > 0;
}

/** Show the pop-up (also used by the "What's new" button in Settings). */
export function showWhatsNew(list = CHANGES.slice(0, 1)) {
  if (document.querySelector('.wn-sheet')) return;
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const close = () => { sheet.classList.remove('show'); setTimeout(() => sheet.remove(), 250); };
  const ok = el('button', 'btn primary wide', 'Got it');
  ok.onclick = close;
  const logo = document.createElement('img'); logo.src = 'icon.svg'; logo.alt = ''; logo.width = 48; logo.height = 48;
  const panel = el('div', 'wn-panel',
    el('div', 'wn-head', logo, el('div', '', el('h2', '', 'What’s new in Recipeek'), el('p', 'small muted', 'Updates arrive by themselves. Here’s what changed.'))),
    ...list.map(c => el('div', 'wn-ver', el('h3', '', `Version ${c.version}`, el('span', 'small muted', ' · ' + c.date)), el('ul', '', ...c.items.map(t => el('li', '', t))))),
    ok);
  const back = el('div', 'wn-back'); back.onclick = close;
  const sheet = el('div', 'wn-sheet', back, panel);
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
  document.body.append(sheet);
  requestAnimationFrame(() => sheet.classList.add('show'));
}

