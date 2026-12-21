// Turn messy screenshot / caption text into a recipe draft.
import { readQty, matchFood } from './nutrition.js';

const NOISE = [
  /^@\w/, /\blikes?\b.*\d|\d.*\blikes?\b/i, /\bliked by\b/i, /\bview (all )?\d* ?(comments|replies)\b/i, /^reply\b/i,
  /\bfollow(ing)?\b$/i, /\boriginal audio\b/i, /\bsee translation\b/i, /^\d+[smhdw]\s*(ago)?$/i, /\b\d+[hdw] ago\b/i,
  /^(home|search|reels|shop|profile|share|save|send|comment|more|sponsored|suggested for you)$/i,
  /^[\d:]+\s*(am|pm)?$/i, /^\W*$/, /\bad\b.*\bsponsored\b/i, /^(\d+(\.\d+)?[km]?\s*){1,4}$/i, /link in (my )?bio/i,
  /^#\w+(\s+#\w+)*$/, /\bsave (this|for later)\b/i, /\bcomment\b.*\bbelow\b/i, /\btag a friend\b/i,
];
const ING_HEAD = /^(\W*)(ingredients?|what you('| wi)?ll need|you will need|you('| wi)?ll need|shopping list|for the [a-z ]+)\s*(\(([^)]*)\))?\s*:?\s*$/i;
// "Dressing:", "For the sauce:" inside the ingredient list
const SUB_HEAD = /^(\W*)(dressing|sauce|marinade|toppings?|glaze|filling|garnish|frosting|icing|crust|base|seasoning|spice mix|slaw)\s*:?\s*$/i;
const MACROS = /^(\W*)(macros?|nutrition( facts| info)?|per (serving|bowl|portion))\b/i;
const DATE = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(,?\s+\d{4})?$/i;
/** Text the reader made out of a photo or an icon: no real word in it. */
const isJunk = l => !/[a-z]{3,}/i.test(l);
const looksTitle = l => { const w = l.split(/\s+/); return w.filter(x => /^[a-z'’&-]{3,}[,!]?$/i.test(x)).length / w.length >= 0.6; };
const ING_INLINE = /^(\W*)ingredients?\s*:\s*(.+)$/i;
const STEP_HEAD = /^(\W*)(instructions?|method|directions?|steps?|how to( make( it)?)?|preparation|to make|recipe)\s*:?\s*$/i;
const STEP_INLINE = /^(\W*)(instructions?|method|directions?|steps?)\s*:\s*(.+)$/i;
const VERBS = /^(preheat|heat|add|mix|stir|cook|bake|combine|place|serve|whisk|pour|season|top|transfer|remove|blend|chop|slice|bring|simmer|let|cut|toss|drizzle|sprinkle|fold|roll|spread|line|grease|in a|in the|meanwhile|once|when|after|then|finally|boil|drain|fry|saute|sauté|roast|grill|air fry|microwave|marinate|garnish|enjoy|store|refrigerate|chill|freeze|divide|assemble|layer|scoop|shape|form|beat|cream|knead|dice|mince|peel|wash|rinse|pat|melt|reduce|return|set aside|flip|cover|uncover)\b/i;
const STEP_NUM = /^\s*(step\s*)?\d{1,2}\s*[.):-]\s+/i;
const BULLET = /^([\s•●○◦▪▫■□▢☐✓✔✅\-–—*·»«›>]|\+(?=\s))+/u;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

// Fractions as the text reader tends to misread them, written back as plain "1/2".
const UNI_FRAC = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5' };
const VOL = '(?=\\s*(cups?|c\\b|tsps?|tbsps?|teaspoons?|tablespoons?|oz|ounces?|lbs?|pounds?|sticks?|cans?))';
export function fixFractions(line) {
  let s = line.replace(/⁄|∕/g, '/'); // fraction slash -> plain slash
  s = s.replace(/(\d)\s*0z\b/g, '$1 oz').replace(/^[eo©®+]\s+(?=\d)/, ''); // "0z" read for oz; a bullet read as a letter
  s = s.replace(/(\d)\s*([½⅓⅔¼¾⅛⅜⅝⅞⅕])/g, '$1 $2').replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅕]/g, c => UNI_FRAC[c]);
  const start = '(^|[\\s•\\-*»>(·]|\\d\\s)';
  // "V2", "Y2", "y2", "¥2", "/2" where ½ was; "V4" for ¼; "V3" for ⅓
  s = s.replace(new RegExp(start + '[VvYy¥\\/]([234])(?=\\s|[a-z]|$)', 'g'), (m, pre, d) => pre + '1/' + d);
  // "%" where ½ was, before a unit
  s = s.replace(new RegExp(start + '%' + VOL, 'gi'), (m, pre) => pre + '1/2');
  // "21/3 cups" is "2 1/3 cups" with the space lost
  s = s.replace(new RegExp(start + '(\\d)([1-7])\\/([2-8])' + VOL, 'g'), (m, pre, w, a, b) => (+a < +b ? `${pre}${w} ${a}/${b}` : m));
  // slash read as 1, l, I or |: "112 cup" -> "1/2 cup", "314 tsp" -> "3/4 tsp"
  s = s.replace(new RegExp(start + '([123])[1lI|]([2348])' + VOL, 'gi'), (m, pre, a, b) => (+a < +b ? pre + a + '/' + b : m));
  return fixGrams(s);
}

/** "g" read as "9": "509 (1/3 cup) edamame" -> "50g ...", "1509 Greek yogurt" -> "150g ...". Also "tin/can" and "(Soz)". */
function fixGrams(s) {
  s = s.replace(/^(\W*)(\d{1,3})9(?=\s*\()/, '$1$2g'); // grams with a cup measure after them
  s = s.replace(/^(\W*)(\d{2,3})9(?=\s+[a-z])/i, '$1$2g'); // three or four digits ending in 9, then a food: grams
  s = s.replace(/tin\s*[f\/|l1I]\s*can\b/gi, 'can').replace(/(\d)\s*(tin|can)\b/gi, '$1 $2');
  s = s.replace(/\(\s*[S$]\s*(oz|g)\s*\)/g, '(5 $1)');
  // a cup measure in brackets after grams, garbled ("(%s cup)", "(¥z cup)"): the grams are what count, so drop it
  s = s.replace(/^(\W*\d+(?:[.,]\d+)?\s*(?:g|ml)\b)\s*\(([^)]*)\)/i, (m, g, inner) => (/^\s*(\d+\s+)?\d+(\/\d+)?\s*(cups?|tbsps?|tsps?)\s*$/i.test(inner) ? m : g));
  return s;
}

function clean(line) {
  return fixFractions(line).replace(EMOJI, '').replace(/^\s*\|\s*/, '').replace(/(\d)\s*[|I]\s*(bs?)\b/g, '$1 l$2').replace(/(\w)\|(\w)/g, '$1l$2').replace(/\s*\|\s*/g, ' · ').replace(/\s+/g, ' ').trim();
}

function looksIngredient(line) {
  const s = line.replace(BULLET, '');
  if (s.length > 90) return false;
  const [qty, rest] = readQty(s);
  if (qty != null && rest.length > 1 && !STEP_NUM.test(line)) return true;
  if (BULLET.test(line) && s.length < 50 && matchFood(s)) return true;
  return false;
}

function looksStep(line) {
  return STEP_NUM.test(line) || VERBS.test(line.replace(BULLET, '')) || line.length > 80;
}

/** Split "2 cups rice, 1 lb chicken, 1 onion, diced" into lines starting with amounts. */
function splitList(text) {
  const parts = text.split(/[,;]|\s\+\s/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (out.length && readQty(p)[0] == null && !matchFood(p)) out[out.length - 1] += ', ' + p;
    else out.push(p);
  }
  return out;
}

/** The calories and macros the recipe gives itself ("330 kcal | 50g protein | 22g carbs"), per serving, or null. */
export function readStated(raw) {
  const t = raw.replace(/\s+/g, ' ');
  const num = re => { const m = t.match(re); return m ? +(m[1] || m[2]) : null; };
  const kcal = num(/\b(\d{2,4})\s*(?:kcals?|calories|cals?)\b|\bcalories\s*:?\s*(\d{2,4})\b/i);
  if (!kcal || kcal > 3000) return null;
  const s = { kcal,
    p: num(/\b(\d{1,3})\s*g\s*(?:of\s+)?protein\b|\bprotein\s*:?\s*(\d{1,3})\s*g/i),
    c: num(/\b(\d{1,3})\s*g\s*(?:net\s+)?carb(?:s|ohydrates?)?\b|\bcarb(?:s|ohydrates?)?\s*:?\s*(\d{1,3})\s*g/i),
    f: num(/\b(\d{1,3})\s*g\s*fats?\b|\bfats?\s*:?\s*(\d{1,3})\s*g/i),
    fib: num(/\b(\d{1,3})\s*g\s*fib(?:re|er)\b|\bfib(?:re|er)\s*:?\s*(\d{1,3})\s*g/i) };
  return s;
}

export function parseRecipeText(raw) {
  const lines = raw.split(/\r?\n/).map(clean).filter(l => l.length > 1 && !isJunk(l) && !DATE.test(l) && !NOISE.some(r => r.test(l))
    && !((l.match(/#\w+/g) || []).length >= 2 && (l.match(/#\w+/g) || []).length * 2 >= l.split(/\s+/).length)); // hashtag lines
  let mode = null, title = '', servings = null, minutes = null, numbered = false;
  const ings = [], steps = [], notes = [];

  for (const line of lines) {
    const sv = line.match(/\b(\d+)\s*(servings|portions)\b/i) || line.match(/\b(serves|servings?|makes|yields?|portions?)\s*:?\s*(\d+)/i);
    if (sv && servings == null) servings = +(sv[2] && /\d/.test(sv[2]) ? sv[2] : sv[1]);
    const tm = line.match(/\b(total|ready in|cook(ing)?|prep)\s*(time)?\s*:?\s*(\d+)\s*(min|minutes|mins|hrs?|hours?)/i);
    if (tm) minutes = (minutes || 0) + (+tm[4]) * (/h/i.test(tm[5]) ? 60 : 1);
    const tm2 = !tm && minutes == null && line.length < 45 && !mode && line.match(/\b(\d+)\s*(minutes|mins?)\b/i);
    if (tm2) minutes = +tm2[1];

    const ih = line.match(ING_HEAD);
    if (ih) {
      // "Ingredients (1 bowl):" or "(serves 4)": the number is the servings
      const n = ih[6] && ih[6].match(/(\d+)\s*(bowls?|servings?|portions?|people|plates?|wraps?|jars?)|serves\s*(\d+)/i);
      if (n && servings == null) servings = +(n[1] || n[3]);
      // lines guessed as ingredients before the real heading were picture noise or the caption
      if (mode == null && ings.length) { notes.push(...ings.filter(matchFood)); ings.length = 0; }
      if (mode === 'ing' && ings.length && /^\W*for the/i.test(line)) ings.push(line.replace(/^\W+/, '').replace(/\s*:?\s*$/, ':')); // "For the sauce:"
      mode = 'ing'; continue;
    }
    // keep sub-headings in the list, as the recipe has them
    if (mode === 'ing' && SUB_HEAD.test(line)) { ings.push(line.replace(/^\W+/, '').replace(/\s*:?\s*$/, ':')); continue; }
    // the recipe's own macros are shown as its calories (see readStated), not repeated in the notes
    if (MACROS.test(line)) { mode = 'notes'; continue; }
    if (mode === 'notes' && !STEP_HEAD.test(line) && !ING_INLINE.test(line)) { if (!/\b(kcal|calories)\b.*\bprotein\b/i.test(line)) notes.push(line); continue; }
    if (STEP_HEAD.test(line)) { mode = 'step'; continue; }
    let m = line.match(ING_INLINE);
    if (m) { mode = 'ing'; ings.push(...splitList(m[2])); continue; }
    m = line.match(STEP_INLINE);
    if (m) { mode = 'step'; steps.push(m[3]); continue; }
    if (sv && line.length < 40) continue;
    if (tm && line.length < 50) continue; // "Prep time: 10 min" is a field, not a note; "Done in 5 minutes." stays in the text

    if (mode === 'ing') {
      if (looksStep(line) && !looksIngredient(line)) { mode = 'step'; }
      else {
        const s = line.replace(BULLET, '');
        if (s.split(',').length >= 3 && (s.match(/\d/g) || []).length >= 2) { ings.push(...splitList(s)); continue; }
        if (ings.length && !BULLET.test(line) && readQty(s)[0] == null && /^[a-z(]/.test(s) && !matchFood(s)) ings[ings.length - 1] += ' ' + s;
        else ings.push(s);
        continue;
      }
    }
    if (mode === 'step') {
      const s = line.replace(STEP_NUM, '').replace(BULLET, '');
      // numbered steps: only a new number starts a new step, so a step wrapped over several lines stays whole
      if (STEP_NUM.test(line)) numbered = true;
      const newStep = STEP_NUM.test(line) || !steps.length || (!numbered && (BULLET.test(line) || /[.!)]$/.test(steps[steps.length - 1])));
      if (newStep) steps.push(s); else steps[steps.length - 1] += ' ' + s;
      continue;
    }
    // no heading seen yet: guess
    if (looksIngredient(line)) { ings.push(line.replace(BULLET, '')); continue; }
    if (STEP_NUM.test(line) || (VERBS.test(line) && line.length > 25)) { steps.push(line.replace(STEP_NUM, '')); mode = steps.length ? 'step' : mode; continue; }
    if (!title && line.length <= 70 && /\s/.test(line) && !/[.?!]$/.test(line) && !/\d{3,}/.test(line) && looksTitle(line)) { title = line.replace(/^[^a-z0-9]+/i, ''); continue; }
    notes.push(line);
  }
  if (!title) title = guessTitle(ings) || 'New recipe';
  // notes as the recipe wrote them: lines that were only wrapped by the screen are joined back into sentences.
  // Lines that are mostly not words are what the reader made of the photo or the buttons, so they are left out.
  const wordy = l => { const w = l.split(/\s+/); return w.filter(x => /^[^a-z]*[a-z'’]*[aeiouy][a-z'’]*[^a-z]*$/i.test(x) && x.replace(/[^a-z]/gi, '').length >= 3).length / w.length > 0.55; };
  const noteText = notes.filter(wordy).reduce((acc, l) => (acc && !/[.!?:)]$/.test(acc) ? acc + ' ' + l : acc + (acc ? '\n' : '') + l), '');
  return { title: titleCase(title), ingredients: ings.map(s => s.trim()).filter(Boolean), steps: steps.map(s => s.trim()).filter(Boolean), servings, minutes, notes: noteText, stated: readStated(raw) };
}

function guessTitle(ings) {
  const f = ings.map(i => matchFood(i)).filter(Boolean).filter(f => !['spice', 'fat', 'liquid', 'sauce'].includes(f.group));
  return f.length ? f.slice(0, 2).map(x => x.name).join(' & ') : '';
}

function titleCase(s) {
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(And|With|Of|The|A|In|On|For|To)\b/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());
}

// ---------- categories ----------
export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dessert', 'Drink', 'Side'];
export const TAGS = ['High protein', 'Under 500 cal', 'Vegetarian', 'Quick', 'Meal prep'];

const KW = {
  Breakfast: /\b(pancakes?|waffles?|oatmeal|overnight oats|porridge|granola|french toast|breakfast|brunch|omelet(te)?|frittata|scrambled?|egg muffins?|parfait|bagel|crepes?|hash ?browns?|shakshuka|chia pudding|morning|eggs benedict|breakfast burrito)\b/i,
  Dessert: /\b(cakes?|cookies?|brownies?|blondies?|pies?|tarts?|cheesecake|pudding|ice cream|fudge|cupcakes?|frosting|dessert|cobbler|crumble|mousse|truffles?|tiramisu|donuts?|doughnuts?|macarons?|sweet treat|banana bread|cinnamon rolls?)\b/i,
  Snack: /\b(bites|energy balls?|protein balls?|bars?|dip|chips|popcorn|snack|trail mix|crackers|hummus|guacamole|salsa|deviled eggs|jerky|roasted chickpeas)\b/i,
  Drink: /\b(smoothie|latte|lemonade|cocktail|mocktail|drink|shake|iced coffee|tea|juice|frappe|spritz|margarita)\b/i,
  Side: /\b(side|coleslaw|slaw|roasted (vegetables|veggies|potatoes|carrots|broccoli)|mashed potatoes|garlic bread|fries|rice pilaf|dinner rolls?)\b/i,
  Lunch: /\b(salad|sandwich|wraps?|soup|bowls?|quesadillas?|panini|toastie|pita|lunch|grain bowl|poke|sushi|banh mi|melt)\b/i,
  Dinner: /\b(pasta|spaghetti|lasagna|curry|stir[ -]?fry|roast|casserole|chili|chilli|tacos?|steak|salmon|meatballs?|sheet pan|one pan|one pot|skillet|burgers?|pizza|enchiladas?|risotto|fajitas?|stew|pot pie|gnocchi|dinner|noodles|fried rice|teriyaki|parmesan|parm|alfredo|bolognese|tikka|butter chicken|ramen|pad thai|kebabs?|schnitzel)\b/i,
};
const MEAT = /\b(chicken|beef|steak|pork|bacon|ham|sausage|turkey|lamb|salmon|tuna|shrimp|prawns?|fish|cod|tilapia|chorizo|pepperoni|salami|anchov|crab|lobster|scallops?|mince|halibut|haddock|meatballs?|prosciutto|gelatin)\b/i;

export function categorize(recipe, per) {
  const text = recipe.title + ' \n ' + recipe.ingredients.join(' \n ');
  const titleText = recipe.title;
  const types = new Set();
  for (const t of MEAL_TYPES) if (KW[t].test(titleText)) types.add(t);
  if (!types.size) for (const t of ['Dessert', 'Breakfast', 'Drink', 'Snack']) if (KW[t].test(text)) { types.add(t); break; }
  if (types.has('Dessert')) types.delete('Snack');
  if (!types.size) {
    if (per && per.kcal && per.kcal < 250) types.add('Snack');
    else { types.add('Dinner'); if (/salad|bowl|wrap|sandwich/i.test(text)) types.add('Lunch'); }
  }
  if (types.has('Dinner') && !types.has('Lunch') && /bowl|salad|wrap|soup|tacos?|quesadilla|stir[ -]?fry|fried rice/i.test(titleText)) types.add('Lunch');
  const tags = new Set();
  if (per && per.p >= 25) tags.add('High protein');
  if (per && per.kcal > 0 && per.kcal < 500) tags.add('Under 500 cal');
  if (!MEAT.test(text)) tags.add('Vegetarian');
  if (recipe.minutes && recipe.minutes <= 30) tags.add('Quick');
  if (/meal prep|make ahead|freezer|batch/i.test(text + ' ' + (recipe.notes || ''))) tags.add('Meal prep');
  return { mealTypes: [...types], tags: [...tags] };
}
