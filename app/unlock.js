// Unlock codes for the app and for recipe packs.
// codes.js holds only SHA-256 fingerprints of the real codes, so reading the app's files doesn't reveal them.
// Each recipe pack file is encrypted (AES-GCM) with a key made from its own code, so a pack can't be read
// without buying it. Codes are made by tools/make_codes.py and kept in tools/PRIVATE_codes.json (never upload).
import * as db from './db.js';
// Read as a namespace so an older cached codes.js (missing a newer list) can't stop the app from loading.
import * as CODES from './codes.js';
const APP_HASHES = CODES.APP_HASHES || [], PACK_HASHES = CODES.PACK_HASHES || {}, BUNDLE_HASHES = CODES.BUNDLE_HASHES || [];

export const ETSY_SHOP = 'https://www.etsy.com/shop/RexCetera';
export const ETSY_APP = 'https://www.etsy.com/listing/4646681718';
export const ETSY_BUNDLE = 'https://www.etsy.com/listing/4647028358';

export const PACKS = [
  { id: 'protein', url: 'https://www.etsy.com/listing/4647034699', emoji: '💪', name: 'High-Protein Meal Prep', blurb: '15 make-ahead breakfasts, lunches and dinners, most with 30 g+ protein per serving.' },
  { id: 'budget', url: 'https://www.etsy.com/listing/4647035401', emoji: '💰', name: 'Budget Family Dinners', blurb: '15 cheap, filling dinners made from pantry basics, each serving 4 to 6.' },
  { id: 'airfryer', url: 'https://www.etsy.com/listing/4647027914', emoji: '🔥', name: 'Air Fryer Favourites', blurb: '15 crispy air fryer mains, sides, snacks and a dessert, with less oil.' },
];

const LOCAL_KEY = 'recipeek-unlocked';
const te = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** "rpk 7k4m-q2xd" -> "RPK7K4MQ2XD" */
// Codes never use 0 or 1, so a typed zero or one must mean the letter O or I (in "PRO", "AIR").
export const normalize = code => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/1/g, 'I');
export const fingerprint = async code => hex(await crypto.subtle.digest('SHA-256', te.encode('recipeek-v1:' + normalize(code))));

let unlocked = localStorage.getItem(LOCAL_KEY) === '1';
/** Quick check, safe to call on every screen. */
export const isUnlocked = () => unlocked;

/** Call once at start: the settings store survives backups and is the source of truth. */
export async function loadUnlock() {
  const code = await db.getSetting('unlockCode', null);
  if (code && APP_HASHES.includes(await fingerprint(code))) { unlocked = true; localStorage.setItem(LOCAL_KEY, '1'); }
  return unlocked;
}

export const ownedPacks = () => db.getSetting('packs', {});

async function openPack(id, code) {
  const res = await fetch(`packs/${id}.json`);
  if (!res.ok) throw new Error('Could not download the recipe pack. Check your internet and try again.');
  const { keys, iv, data } = await res.json();
  const base = await crypto.subtle.importKey('raw', te.encode(normalize(code)), 'PBKDF2', false, ['deriveKey']);
  // the pack's key is locked once per valid code: find the copy this code opens
  for (const k of keys) {
    try {
      const wrap = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(k.salt), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(k.iv) }, wrap, unb64(k.key));
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(data));
      return JSON.parse(new TextDecoder().decode(plain)); // array of recipe texts
    } catch { /* not this copy */ }
  }
  throw new Error('This code no longer opens the pack. Please message us on Etsy.');
}

/**
 * Try a code typed by the user.
 * Returns { type: 'app' }, { type: 'packs', packs: [{ pack, recipes }] } (one pack, or all of them for the bundle code),
 * or null when the code is wrong.
 */
export async function redeem(code) {
  const n = normalize(code);
  if (n.length < 8) return null;
  const fp = await fingerprint(n);
  if (APP_HASHES.includes(fp)) {
    await db.setSetting('unlockCode', n);
    localStorage.setItem(LOCAL_KEY, '1');
    unlocked = true;
    return { type: 'app' };
  }
  const packs = (BUNDLE_HASHES || []).includes(fp) ? PACKS : PACKS.filter(p => (PACK_HASHES[p.id] || []).includes(fp));
  if (!packs.length) return null;
  const out = [];
  for (const pack of packs) out.push({ pack, recipes: await openPack(pack.id, n) });
  const owned = await ownedPacks();
  for (const { pack } of out) owned[pack.id] = n;
  await db.setSetting('packs', owned);
  return { type: 'packs', packs: out };
}

/** Recipes of a pack the user already owns (to add them again after erasing). */
export async function packRecipes(id) {
  const owned = await ownedPacks();
  if (!owned[id]) throw new Error('This pack has not been unlocked on this phone.');
  return openPack(id, owned[id]);
}
