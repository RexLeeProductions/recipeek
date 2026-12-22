// Everything is saved on the phone (IndexedDB). Nothing is sent anywhere.
const DB_NAME = 'plateful' /* kept from the app's first name so saved recipes carry over */, VERSION = 1, STORES = ['recipes', 'pantry', 'shopping', 'settings'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}

export const all = store => tx(store, 'readonly', s => s.getAll());
export const get = (store, id) => tx(store, 'readonly', s => s.get(id));
export const put = (store, obj) => tx(store, 'readwrite', s => s.put(obj));
export const del = (store, id) => tx(store, 'readwrite', s => s.delete(id));
export const clear = store => tx(store, 'readwrite', s => s.clear());
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function getSetting(key, dflt) { const r = await get('settings', key); return r ? r.value : dflt; }
export const setSetting = (key, value) => put('settings', { id: key, value });

const toDataUrl = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
const fromDataUrl = async url => (await fetch(url)).blob();

/** Whole backup as a JSON string (pictures included). */
export async function exportAll() {
  const out = { app: 'Recipeek', version: 1, saved: new Date().toISOString() };
  for (const s of STORES) {
    const rows = await all(s);
    if (s === 'recipes') for (const r of rows) {
      if (r.image instanceof Blob) r.image = await toDataUrl(r.image);
      if (Array.isArray(r.images)) r.images = await Promise.all(r.images.map(b => b instanceof Blob ? toDataUrl(b) : b)); // screenshots (version 1.4)
    }
    out[s] = rows;
  }
  return JSON.stringify(out);
}

/** Restore a backup; adds to (does not wipe) what is already saved. Returns recipe count. */
export async function importAll(json) {
  const data = JSON.parse(json);
  if (data.app !== 'Recipeek' && data.app !== 'Plateful') throw new Error('This file is not a Recipeek backup.');
  for (const s of STORES) for (const row of data[s] || []) {
    if (s === 'recipes' && typeof row.image === 'string' && row.image.startsWith('data:image/')) row.image = await fromDataUrl(row.image);
    else if (s === 'recipes') delete row.image;
    if (s === 'recipes' && Array.isArray(row.images)) row.images = await Promise.all(row.images.filter(u => typeof u === 'string' && u.startsWith('data:image/')).map(fromDataUrl));
    await put(s, row);
  }
  return (data.recipes || []).length;
}

