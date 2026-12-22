// On-device text reader for screenshots. Nothing is uploaded: the reader downloads once and runs on the phone.
import { fixAmounts } from './fractions.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';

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

