// On-device photo AI. Nothing is uploaded: the models download once and run on the phone.
import { matchFood, FOODS } from './nutrition.js';
import { fixAmounts } from './fractions.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
// 3.8.1, not 4.x: the 4.x runtime cannot open this model (missing Cast operator), tested 2026-12-20.
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
// OWLv2 found far more of a real fridge than OWL-ViT in testing (meat, eggs, lettuce, lemons, milk), at about 45 s per photo on a PC.
const DETECT_MODEL = 'Xenova/owlv2-base-patch16-ensemble';
export const SURE = 0.45, MAYBE = 0.3; // scores: ticked at SURE and above, shown unticked from MAYBE

let ocrWorker = null;
function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}

/** Make a canvas copy of a photo, scaled and contrast-boosted for text reading. */
async function prepForOcr(blob) {
  const img = await createImageBitmap(blob);
  const scale = img.width < 900 ? 2 : img.width > 2000 ? 2000 / img.width : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  // dark-mode screenshots: invert so text is dark on light
  const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
  let sum = 0; for (let i = 0; i < px.length; i += 400) sum += px[i] + px[i + 1] + px[i + 2];
  const avg = sum / (px.length / 400) / 3;
  if (avg < 110) { for (let i = 0; i < px.length; i += 4) { px[i] = 255 - px[i]; px[i + 1] = 255 - px[i + 1]; px[i + 2] = 255 - px[i + 2]; } ctx.putImageData(d, 0, 0); }
  return c;
}

/** Read the text in one or more images. onProgress(0..1, label). */
export async function readText(blobs, onProgress = () => {}) {
  onProgress(0, 'Loading text reader…');
  await loadScript(TESSERACT_URL);
  if (!ocrWorker) {
    ocrWorker = await window.Tesseract.createWorker('eng', 1, {
      logger: m => { if (m.status === 'recognizing text') onProgress(m.progress, 'Reading text…'); else if (m.progress != null) onProgress(m.progress * 0.3, 'Loading text reader…'); },
    });
  }
  const texts = [];
  for (let i = 0; i < blobs.length; i++) {
    onProgress(i / blobs.length, `Reading picture ${i + 1} of ${blobs.length}…`);
    const canvas = await prepForOcr(blobs[i]);
    const { data } = await ocrWorker.recognize(canvas, {}, { text: true, blocks: true });
    const lines = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines));
    try { texts.push(lines.length ? fixAmounts(lines, canvas) : data.text); }
    catch (e) { console.warn('fraction check skipped', e); texts.push(data.text); }
  }
  onProgress(1, 'Done');
  return texts.join('\n');
}

// ---------- food detection ----------
// What the detector looks for, and which food in the nutrition table each maps to.
// Labels with null are looked for so they are not mistaken for food we can cook with.
const DETECT = {
  'eggs': 'egg', 'milk': 'milk', 'cheese': 'cheddar cheese', 'yogurt': 'yogurt', 'butter': 'butter',
  'raw chicken': 'chicken breast', 'ground beef': 'ground beef', 'steak': 'steak', 'pork chops': 'pork chop', 'bacon': 'bacon', 'sausages': 'sausage',
  'sliced deli meat': 'turkey breast', 'salmon': 'salmon', 'shrimp': 'shrimp', 'tofu': 'tofu', 'hummus': 'hummus',
  'broccoli': 'broccoli', 'carrots': 'carrot', 'lettuce': 'lettuce', 'spinach': 'spinach', 'cucumber': 'cucumber', 'tomato': 'tomato', 'bell pepper': 'bell pepper',
  'onion': 'onion', 'garlic': 'garlic', 'potato': 'potato', 'zucchini': 'zucchini', 'mushrooms': 'mushrooms', 'celery': 'celery',
  'cabbage': 'cabbage', 'cauliflower': 'cauliflower', 'corn on the cob': 'corn', 'avocado': 'avocado', 'green onions': 'green onion', 'asparagus': 'asparagus',
  'apple': 'apple', 'banana': 'banana', 'orange': 'orange', 'lemon': 'lemon', 'lime': 'lime', 'strawberries': 'strawberries', 'blueberries': 'blueberries',
  'grapes': 'grapes', 'pineapple': 'pineapple', 'pear': 'pear',
  'loaf of bread': 'bread', 'tortillas': 'tortilla', 'pasta': 'pasta', 'rice': 'white rice', 'oats': 'oats',
  'peanut butter jar': 'peanut butter', 'ketchup': 'ketchup', 'salsa': 'salsa',
  'juice bottle': null, 'sauce bottle': null, 'jar': null, 'can': null, 'soda': null, 'container': null,
};
let detector = null, detectorLoading = null;

export function detectorReady() { return !!detector; }

/** Download (first time) and start the food detector. */
export async function loadDetector(onProgress = () => {}) {
  if (detector) return detector;
  if (detectorLoading) return detectorLoading;
  detectorLoading = (async () => {
    const { pipeline, env } = await import(TRANSFORMERS_URL);
    env.allowLocalModels = false;
    const files = {};
    detector = await pipeline('zero-shot-object-detection', DETECT_MODEL, {
      dtype: 'q8',
      progress_callback: p => {
        if (p.status === 'progress' && p.total) {
          files[p.file] = [p.loaded, p.total];
          const all = Object.values(files); const got = all.reduce((a, b) => a + b[0], 0), tot = all.reduce((a, b) => a + b[1], 0);
          onProgress(got / tot, `Downloading photo AI (${Math.round(got / 1e6)} of ${Math.round(tot / 1e6)} MB, one time only)…`);
        }
      },
    });
    return detector;
  })();
  try { return await detectorLoading; } finally { detectorLoading = null; }
}

/** Find foods in a fridge or pantry photo. Returns [{key, name, score, source}] best first. */
export async function findFoods(blob, onProgress = () => {}) {
  const found = new Map();
  const add = (key, score, source) => {
    if (!key) return;
    const prev = found.get(key);
    if (!prev || prev.score < score) found.set(key, { key, name: key, score, source });
  };

  const det = await loadDetector(onProgress);
  onProgress(0.5, 'Looking for food… this can take a minute or two on a phone.');
  const url = URL.createObjectURL(blob);
  try {
    const labels = Object.keys(DETECT);
    const boxes = await det(url, labels, { threshold: MAYBE });
    // Tried keeping only the best label per spot (2026-12-20): it dropped real finds (lemon, milk, lettuce) and kept the wrong ones, so every label counts.
    for (const b of boxes) add(DETECT[b.label], b.score, 'seen');
  } finally { URL.revokeObjectURL(url); }

  // package labels: read words on jars and boxes
  onProgress(0.75, 'Reading labels…');
  try {
    const text = await readText([blob]);
    for (const raw of text.split(/\n/)) {
      const line = raw.replace(/[^a-z ]/gi, ' ').trim();
      if (line.length < 3) continue;
      const f = matchFood(line);
      if (f && !['spice', 'liquid'].includes(f.group)) add(f.key, 0.3, 'label');
    }
  } catch (e) { /* label reading is a bonus */ }

  onProgress(1, 'Done');
  return [...found.values()].sort((a, b) => b.score - a.score);
}

export const ALL_FOOD_NAMES = FOODS.map(f => f.name);
