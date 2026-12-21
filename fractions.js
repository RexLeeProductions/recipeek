// Fraction checker: the text reader often garbles ½ ¼ ¾ ⅓ ⅔ ⅛ ("%2", "Ya", "172", "2"), or skips them.
// For the amount at the start of an ingredient line, this crops that spot from the picture, cuts it into
// its separate characters, and matches each one against digits, fractions and bullets drawn in common fonts.

const FONTS = ['system-ui', '-apple-system, BlinkMacSystemFont, sans-serif', 'Roboto, sans-serif', 'Helvetica, Arial, sans-serif',
  'Arial', 'Segoe UI', 'Verdana', 'Georgia', 'Times New Roman', 'Trebuchet MS', 'Tahoma', 'Courier New'];
const FR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' };
const GLYPHS = [...'0123456789', ...Object.keys(FR), '/', '•', '(', ')'];
const N = 32; // shapes are compared on a 32 x 32 grid

/** Shape of the ink inside columns [cx0, cx1] of a grey image (1 = ink): centred 32x32 grid, width/height, top/bottom. */
function shape(ink, w, h, cx0 = 0, cx1 = w - 1) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = cx0; x <= cx1; x++) if (ink[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const v = new Float32Array(N * N);
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    const sx = x0 + Math.floor(gx * bw / N), ex = Math.max(x0 + Math.floor((gx + 1) * bw / N), sx + 1);
    const sy = y0 + Math.floor(gy * bh / N), ey = Math.max(y0 + Math.floor((gy + 1) * bh / N), sy + 1);
    let s = 0, n = 0;
    for (let y = sy; y < ey; y++) for (let x = sx; x < ex; x++) { s += ink[y * w + x]; n++; }
    v[gy * N + gx] = s / n;
  }
  let mean = 0; for (const a of v) mean += a; mean /= v.length;
  let norm = 0; for (let i = 0; i < v.length; i++) { v[i] -= mean; norm += v[i] * v[i]; }
  norm = Math.sqrt(norm) || 1; for (let i = 0; i < v.length; i++) v[i] /= norm;
  return { v, aspect: bw / bh, top: y0, bottom: y1, height: bh };
}

function inkOf(imageData) {
  const px = imageData.data, n = imageData.width * imageData.height, lum = new Float32Array(n);
  let lo = 255, hi = 0;
  for (let i = 0; i < n; i++) { const l = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]; lum[i] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
  if (hi - lo < 40) return null;
  const t = (lo + hi) / 2, ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = lum[i] < t ? 1 : 0;
  return ink;
}

/** Column runs of ink: the separate characters, left to right. */
function segments(ink, w, h) {
  const out = []; let start = -1;
  for (let x = 0; x <= w; x++) {
    let on = false; if (x < w) for (let y = 0; y < h; y++) if (ink[y * w + x]) { on = true; break; }
    if (on && start < 0) start = x;
    if (!on && start >= 0) { out.push([start, x - 1]); start = -1; }
  }
  return out;
}

let TEMPLATES = null;
function templates() {
  if (TEMPLATES) return TEMPLATES;
  const c = document.createElement('canvas'); c.width = 160; c.height = 140;
  const x = c.getContext('2d', { willReadFrequently: true });
  TEMPLATES = [];
  for (const g of GLYPHS) for (const font of FONTS) {
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#000'; x.font = `80px ${font}`; x.textBaseline = 'alphabetic'; x.fillText(g, 20, 100);
    const ink = inkOf(x.getImageData(0, 0, c.width, c.height));
    const s = ink && shape(ink, c.width, c.height);
    // where the glyph sits against a digit's height (bullets float in the middle, digits fill it)
    const ref = shape(inkOf((x.fillStyle = '#fff', x.fillRect(0, 0, c.width, c.height), x.fillStyle = '#000', x.fillText('8', 20, 100), x.getImageData(0, 0, c.width, c.height))), c.width, c.height);
    if (s && ref) TEMPLATES.push({ g, s, relH: s.height / ref.height });
  }
  return TEMPLATES;
}

function matchGlyph(s, digitH) {
  const best = new Map();
  for (const t of templates()) {
    let dot = 0; for (let i = 0; i < s.v.length; i++) dot += s.v[i] * t.s.v[i];
    let score = dot - 0.3 * Math.abs(Math.log(s.aspect / t.s.aspect));
    if (digitH) score -= 0.6 * Math.abs(Math.log((s.height / digitH) / t.relH));
    if (!best.has(t.g) || best.get(t.g) < score) best.set(t.g, score);
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Read an amount from a spot in the picture. Returns { text, score, hasGlyph } or null.
 * digitH: height of a digit on this line (taken from the line's words), used to tell bullets from numbers.
 */
export function readAmount(canvas, box, digitH) {
  const pad = Math.max(2, Math.round((box.y1 - box.y0) * 0.15));
  const x = Math.max(0, box.x0 - 1), y = Math.max(0, box.y0 - pad);
  const w = Math.min(canvas.width - x, box.x1 - box.x0 + 3), h = Math.min(canvas.height - y, box.y1 - box.y0 + 2 * pad);
  if (w < 3 || h < 4) return null;
  const ink = inkOf(canvas.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h));
  if (!ink) return null;
  let text = '', worst = 1, hasGlyph = false;
  for (const [a, b] of segments(ink, w, h)) {
    const s = shape(ink, w, h, a, b);
    if (!s || s.height < h * 0.12) continue; // speck
    const [[g, score]] = matchGlyph(s, digitH);
    if (g === '•' || g === '(' || g === ')') continue;
    worst = Math.min(worst, score);
    if (FR[g]) { text += (text && !text.endsWith(' ') ? ' ' : '') + FR[g]; hasGlyph = true; }
    else text += g;
  }
  text = text.trim();
  if (!text) return { text: '', score: 1, hasGlyph: false };
  // "21/3" written with a plain slash: the whole number and the fraction
  const m = text.match(/^(\d)(\d\/\d)$/); if (m) text = m[1] + ' ' + m[2];
  if (!/^(\d+( \d\/\d)?|\d\/\d)$/.test(text)) return null;
  return { text, score: worst, hasGlyph };
}

const UNIT = /^(cups?|c|tsps?|tbsps?|teaspoons?|tablespoons?|oz|0z|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|cans?|cloves?|pinch(es)?|slices?|sticks?|large|medium|small)$/i;
const CLEAN = /^(\d+|\d+\/\d+|\d+\.\d+)$/;

/**
 * Fix the amounts at the start of ingredient-looking lines.
 * lines: [{ words: [{ text, bbox }] }] from the text reader; canvas: the picture it read.
 * Returns the text, one line per line.
 */
const isUnit = t => UNIT.test(t.replace(/[^a-z0]/gi, ''));
const GLUED = /^\(?\d+([.,]\d+)?(g|kg|ml|oz|lbs?|tbsps?|tsps?)\)?,?$/i; // "50g", "1tbsp"
// a word the reader may have made from a fraction: "%", "¥z", "Ya", "V2", "(¥"
const SUSPECT = /^\(?([%¥½¼¾⅓⅔⅛]|[%¥][a-z0-9]?|[VvYy][a-z0-9]|\d?[%¥\/][a-z0-9]?)\)?$/;

export function fixAmounts(lines, canvas) {
  const out = [];
  for (const line of lines) {
    const words = line.words.map(w => ({ text: w.text, bbox: w.bbox }));
    const ui = words.findIndex((w, i) => i <= 4 && isUnit(w.text) && !GLUED.test(w.text));
    // amounts with no cup or spoon after them ("¼ apple") and fractions in brackets ("50g (⅓ cup)")
    const odd = words.findIndex((w, i) => i <= 4 && SUSPECT.test(w.text));
    if (odd >= 0 && !(ui > 0 && odd < ui)) {
      const digitH = (words[odd + 1] || words[odd]).bbox.y1 - (words[odd + 1] || words[odd]).bbox.y0;
      const w = words[odd], open = w.text.startsWith('(') ? '(' : '';
      const r = readAmount(canvas, w.bbox, digitH);
      if (r && r.text && r.score > 0.4) words[odd] = { ...w, text: open + r.text + (w.text.endsWith(')') ? ')' : '') };
      else if (!/\d/.test(w.text)) words[odd] = { ...w, text: open }; // could not read it: leave the amount for the cook to fill in
      if (!(ui > 0)) { out.push(words.map(x => x.text).filter(Boolean).join(' ')); continue; }
    }
    if (ui > 0) {
      // digit height on this line: the tallest word before the unit is a fair guide
      const digitH = Math.max(...words.slice(0, ui).map(w => w.bbox.y1 - w.bbox.y0), (words[ui].bbox.y1 - words[ui].bbox.y0) * 0.9);
      const amount = [];
      for (let i = 0; i < ui; i++) {
        const w = words[i];
        const r = readAmount(canvas, w.bbox, digitH);
        if (r && r.text === '') { if (!/\d/.test(w.text)) continue; } // a bullet
        if (GLUED.test(w.text)) amount.push(w.text); // "50g": already right
        else if (r && r.text && (r.hasGlyph || !CLEAN.test(w.text) || r.text === w.text) && r.score > 0.4) amount.push((w.text.startsWith('(') ? '(' : '') + r.text);
        else if (/\d/.test(w.text) || w.text.length >= 2) amount.push(w.text); // keep what the reader said; the text clean-up may still fix it
      }
      // the reader sometimes skips a fraction: look in the gap before the unit
      const prev = ui > 0 ? words[ui - 1].bbox : null, unit = words[ui].bbox;
      if (prev && unit.x0 - prev.x1 > digitH * 0.7) {
        const r = readAmount(canvas, { x0: prev.x1 + 2, x1: unit.x0 - 2, y0: Math.min(prev.y0, unit.y0), y1: Math.max(prev.y1, unit.y1) }, digitH);
        if (r && r.hasGlyph && r.score > 0.45) amount.push(r.text);
      }
      const unitWord = words[ui].text.replace(/^0z$/i, 'oz');
      out.push([amount.join(' '), /^[A-Z][a-z]+$/.test(unitWord) ? unitWord.toLowerCase() : unitWord, ...words.slice(ui + 1).map(w => w.text)].filter(Boolean).join(' '));
    } else {
      out.push(words.map(w => w.text).join(' '));
    }
  }
  return out.join('\n');
}
