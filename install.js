// "Put Recipeek on your home screen" helper.
// iPhone and iPad: no website may add its own icon or open Apple's install prompt, so this shows clear,
// picture-led steps for Safari (or for Chrome/Edge/Firefox on iPhone), and spots in-app browsers
// (Instagram, Facebook, TikTok...) that can't add icons at all.
// Android: Chrome offers a real install prompt; this catches it and puts it behind one "Install" button.

// The guide's own styles live here, so it looks right even if a phone still has an older styles.css cached.
const CSS = `
.install-sheet { position: fixed; inset: 0; z-index: 30; display: flex; align-items: flex-end; justify-content: center; }
.install-backdrop { position: absolute; inset: 0; background: rgba(0,0,0,.45); opacity: 0; transition: opacity .25s; }
.install-panel { position: relative; width: 100%; max-width: 520px; max-height: 92vh; overflow-y: auto; background: var(--card); color: var(--ink); border-radius: 20px 20px 0 0; padding: 20px 18px calc(18px + env(safe-area-inset-bottom)); transform: translateY(100%); transition: transform .25s ease-out; box-shadow: 0 -6px 30px rgba(0,0,0,.2); }
.install-sheet.show .install-backdrop { opacity: 1; }
.install-sheet.show .install-panel { transform: none; }
.install-x { position: absolute; top: 10px; right: 10px; border: 0; background: none; color: var(--muted); font-size: 1.1rem; padding: 8px; cursor: pointer; }
.install-head { display: flex; gap: 14px; align-items: center; margin: 0 28px 14px 0; }
.install-head img { border-radius: 14px; flex: none; }
.install-head h2 { margin: 0 0 2px; }
.install-head p { margin: 0; }
.install-steps { list-style: none; margin: 0 0 12px; padding: 0; }
.install-steps li { display: flex; gap: 12px; align-items: flex-start; padding: 10px 0; border-top: 1px solid var(--line); }
.install-steps .num { flex: none; width: 26px; height: 26px; border-radius: 50%; background: var(--green); color: #fff; display: grid; place-items: center; font-weight: 700; font-size: .9rem; }
.install-steps .key { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--line); background: var(--bg); border-radius: 8px; padding: 1px 7px; font-weight: 600; white-space: nowrap; vertical-align: middle; }
.install-steps .ico { width: 18px; height: 18px; color: #007aff; }
.install-panel .btn.wide { margin: 6px 0 0; }
.install-panel [hidden] { display: none; }`;
function addStyles() {
  if (document.getElementById('install-css')) return;
  const s = document.createElement('style'); s.id = 'install-css'; s.textContent = CSS; document.head.append(s);
}

const SNOOZE_KEY = 'recipeek-install-snooze';
const SNOOZE_DAYS = 3;
let deferredPrompt = null;

const ua = navigator.userAgent;
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS =/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(ua);
const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|musical_ly|BytedanceWebview|TikTok|Pinterest|LinkedInApp|Twitter|GSA\//i.test(ua);
const iosBrowser = /CriOS/.test(ua) ? 'Chrome' : /EdgiOS/.test(ua) ? 'Edge' : /FxiOS/.test(ua) ? 'Firefox' : 'Safari';
const isSamsung = /SamsungBrowser/i.test(ua);

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  document.querySelector('.install-sheet [data-native]')?.removeAttribute('hidden');
});
window.addEventListener('appinstalled', () => { deferredPrompt = null; close(); });

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : String(kid));
  return n;
}

// Small drawings of the buttons people need to find.
const svg = path => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = path; return s; };
const ICON = {
  share: () => svg('<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11H4v10h16V11h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  dots: () => svg('<circle cx="5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="19" cy="12" r="1.9" fill="currentColor"/>'),
  vdots: () => svg('<circle cx="12" cy="5" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="19" r="1.9" fill="currentColor"/>'),
  plus: () => svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  burger: () => svg('<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
};
const key = (...kids) => el('span', { class: 'key' }, ...kids);
const step = (n, ...kids) => el('li', {}, el('span', { class: 'num' }, n), el('span', {}, ...kids));

function iosSteps() {
  if (iosBrowser === 'Safari') return [
    step(1, 'Tap the Share button ', key(ICON.share()), ' at the bottom of Safari. ', el('span', { class: 'muted small' }, 'Don’t see it? Tap ', key(ICON.dots()), ' first, then Share.')),
    step(2, 'Scroll down and tap ', key(ICON.plus(), ' Add to Home Screen'), '.'),
    step(3, 'Tap ', key('Add'), ' at the top right. That’s it!'),
  ];
  return [
    step(1, `In ${iosBrowser}, tap the Share button `, key(ICON.share()), ' (next to the address bar, or in the ', key(ICON.dots()), ' menu).'),
    step(2, 'Tap ', key(ICON.plus(), ' Add to Home Screen'), '. You may need to scroll or tap “More”.'),
    step(3, 'Tap ', key('Add'), '. That’s it!'),
  ];
}

function androidSteps() {
  if (isSamsung) return [
    step(1, 'Tap the menu ', key(ICON.burger()), ' at the bottom right.'),
    step(2, 'Tap ', key('Add page to'), ', then ', key('Home screen'), '.'),
    step(3, 'Tap ', key('Add'), '.'),
  ];
  return [
    step(1, 'Tap the menu ', key(ICON.vdots()), ' at the top right of Chrome.'),
    step(2, 'Tap ', key('Add to Home screen'), ' or ', key('Install app'), '.'),
    step(3, 'Tap ', key('Install'), '.'),
  ];
}

function inAppSteps() {
  return [
    step(1, 'Tap ', key(ICON.dots()), ' or ', key(ICON.share()), ' in a top or bottom corner of this screen.'),
    step(2, 'Choose ', key(isIOS ? 'Open in Safari' : 'Open in browser'), ' (or “Open in external browser”).'),
    step(3, 'Recipeek opens in your browser. This guide then shows you the last step.'),
  ];
}

function close() {
  const s = document.querySelector('.install-sheet');
  if (!s) return;
  s.classList.remove('show');
  setTimeout(() => s.remove(), 250);
}

/** Show the install guide. force: also show when snoozed (used by the Settings button). */
export function showInstall({ force = false } = {}) {
  if (isStandalone() || document.querySelector('.install-sheet')) return;
  if (!force && Date.now() < +(localStorage.getItem(SNOOZE_KEY) || 0)) return;
  addStyles();
  const snooze = () => { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 864e5)); close(); };

  const steps = inApp ? inAppSteps() : isIOS ? iosSteps() : androidSteps();
  const native = el('div', { 'data-native': true, hidden: !deferredPrompt },
    el('button', { class: 'btn primary wide', onclick: async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (outcome === 'accepted') close();
    } }, '📲 Install Recipeek'),
    el('p', { class: 'small muted center' }, 'Or do it from the menu:'));

  const copy = inApp ? el('button', { class: 'btn wide', onclick: async () => {
    try { await navigator.clipboard.writeText(location.href.split('#')[0]); copy.textContent = '✓ Link copied: paste it into ' + (isIOS ? 'Safari' : 'Chrome'); }
    catch { copy.textContent = location.href.split('#')[0]; }
  } }, '🔗 Copy the link instead') : null;

  const sheet = el('div', { class: 'install-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'install-title' },
    el('div', { class: 'install-backdrop', onclick: snooze }),
    el('div', { class: 'install-panel' },
      el('button', { class: 'install-x', 'aria-label': 'Close', onclick: snooze }, '✕'),
      el('div', { class: 'install-head' },
        el('img', { src: 'icon-192.png', alt: '', width: 56, height: 56 }),
        el('div', {},
          el('h2', { id: 'install-title' }, inApp ? 'Open Recipeek in your browser' : 'Put Recipeek on your home screen'),
          el('p', { class: 'muted small' }, inApp
            ? 'You opened this inside another app, which can’t add home-screen icons.'
            : 'Takes 10 seconds. Then it opens full screen like any app, and works offline.'))),
      isIOS || inApp ? null : native,
      el('ol', { class: 'install-steps' }, steps),
      copy,
      el('button', { class: 'btn wide', onclick: snooze }, 'Maybe later')));
  document.body.append(sheet);
  requestAnimationFrame(() => sheet.classList.add('show'));
}

/** First visit: offer the guide after a short pause, so the app is visible behind it. */
export function offerInstall() {
  if (isStandalone() || !(isIOS || isAndroid)) return;
  setTimeout(() => showInstall(), 1800);
}
