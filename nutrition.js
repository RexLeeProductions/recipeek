// Recipeek nutrition table: values per 100 g (USDA-style averages).
// Row: names (| separated, first is the display name) ; group ; kcal ; protein ; carbs ; fat ; fibre ; grams per cup ; grams per piece ; grams per can/jar
// Groups: meat, fish, egg, plant (plant protein), dairy, grain, starch, veg, greens, fruit, fat, nut, sauce, sweet, spice, liquid
const RAW = `
chicken breast|chicken|chicken breasts|boneless chicken;meat;120;22.5;0;2.6;0;140;200
chicken thigh|chicken thighs;meat;121;19.7;0;4.1;0;140;110
ground chicken;meat;143;17.4;0;8.1;0;225;0
rotisserie chicken|cooked chicken|shredded chicken;meat;190;29;0;7.5;0;140;0
ground beef|minced beef|beef mince|hamburger;meat;215;18.6;0;15;0;225;0
steak|beef|sirloin|flank steak|stewing beef|beef strips;meat;180;21;0;10;0;150;225
ground turkey|turkey mince;meat;150;19;0;8;0;225;0
turkey breast|turkey|deli turkey;meat;114;23.7;0;1.5;0;140;28
pork chop|pork loin|pork tenderloin|pork;meat;143;21;0;6;0;140;150
ground pork;meat;263;16.9;0;21;0;225;0
bacon;meat;417;13;1.4;40;0;0;23
ham;meat;145;21;1.5;6;0;140;28
sausage|sausages|italian sausage|chorizo;meat;290;14;2;25;0;0;75
pepperoni|salami;meat;494;23;1.2;44;0;0;3
salmon|salmon fillet|salmon fillets;fish;208;20;0;13;0;0;150
smoked salmon;fish;117;18;0;4.3;0;0;28
tuna|canned tuna|tuna in water;fish;116;26;0;0.8;0;160;120;120
shrimp|prawns|prawn;fish;85;20;0;0.5;0;145;12
cod|white fish|tilapia|haddock|halibut|fish fillet;fish;82;18;0;0.7;0;0;150
egg|eggs|large egg|large eggs;egg;143;12.6;0.7;9.5;0;243;50
egg white|egg whites;egg;52;11;0.7;0.2;0;243;33
tofu|firm tofu|extra firm tofu;plant;144;17.3;2.8;8.7;2.3;252;400
tempeh;plant;192;20;7.6;11;0;166;225
edamame;plant;121;12;9;5;5;155;0
chickpeas|chickpea|garbanzo beans;plant;139;7;23;2.6;7;164;0;240
black beans|black bean;plant;132;8.9;23.7;0.5;8.7;172;0;250
kidney beans|beans|white beans|cannellini beans|pinto beans|navy beans;plant;127;8.7;22.8;0.5;6.4;177;0;250
lentils|red lentils|green lentils|dry lentils;plant;352;25;63;1;11;192;0
cooked lentils|canned lentils;plant;116;9;20;0.4;7.9;198;0;250
greek yogurt|greek yoghurt|plain greek yogurt;dairy;59;10;3.6;0.4;0;245;170
yogurt|yoghurt|plain yogurt;dairy;61;3.5;4.7;3.3;0;245;170
cottage cheese;dairy;81;10.5;4.8;2.3;0;226;0
protein powder|whey protein|whey;dairy;400;80;8;5;0;100;30
milk|whole milk|2% milk|skim milk;dairy;50;3.3;4.8;2;0;244;0
almond milk;liquid;15;0.6;0.3;1.2;0;240;0
oat milk;liquid;48;1;7;1.5;0.8;240;0
soy milk;liquid;43;3.3;1.8;1.8;0.4;243;0
heavy cream|whipping cream|cream|double cream|heavy whipping cream;dairy;340;2.8;2.7;36;0;238;0
half and half;dairy;131;3;4.3;11.5;0;242;0
sour cream;dairy;198;2.4;4.6;19;0;230;0
cream cheese;dairy;342;6;4;34;0;232;0
butter|unsalted butter|salted butter;fat;717;0.9;0.1;81;0;227;14
cheddar cheese|cheddar|cheese|shredded cheese|cheese slice;dairy;403;25;1.3;33;0;113;28
mozzarella|mozzarella cheese;dairy;280;28;3;17;0;112;28
parmesan|parmesan cheese|parmigiano;dairy;431;38;4;29;0;100;5
feta|feta cheese;dairy;264;14;4;21;0;150;28
goat cheese;dairy;364;22;0;30;0;150;28
ricotta;dairy;174;11;3;13;0;246;0
white rice|rice|jasmine rice|basmati rice|long grain rice;grain;360;6.6;79;0.6;1.3;185;0
cooked rice|steamed rice|leftover rice;grain;130;2.7;28;0.3;0.4;158;0
brown rice;grain;367;7.5;76;3.2;3.6;190;0
quinoa;grain;368;14;64;6;7;170;0
oats|rolled oats|oatmeal|old fashioned oats|quick oats|oat;grain;379;13;68;6.5;10;81;0
pasta|spaghetti|penne|macaroni|fettuccine|linguine|rigatoni|fusilli|orzo|noodles|egg noodles|lasagna noodles;grain;371;13;75;1.5;3.2;100;0
rice noodles;grain;364;6;80;0.6;1.6;100;0
ramen noodles|instant noodles;grain;440;10;60;17;2;100;85
couscous;grain;376;13;77;0.6;5;173;0
all purpose flour|flour|plain flour|white flour;grain;364;10;76;1;2.7;125;0
whole wheat flour;grain;340;13;72;2.5;10.7;120;0
almond flour;nut;571;21;21;50;11;96;0
bread|sourdough|whole wheat bread|bread slices|toast;grain;265;9;49;3.2;2.7;0;30
tortilla|tortillas|flour tortilla|flour tortillas|wrap|wraps;grain;306;8;50;8;3.5;0;45
corn tortilla|corn tortillas;grain;218;5.7;45;2.9;6.3;0;26
pita|pita bread|naan;grain;275;9;56;1.2;2.2;0;60
bagel|bagels;grain;257;10;50;1.6;2.3;0;105
burger buns|hamburger buns|bun|buns;grain;279;9;50;4.3;2;0;50
breadcrumbs|bread crumbs|panko;grain;395;13;72;5.3;4.5;108;0
granola;grain;471;10;64;20;5;122;0
crackers;grain;480;9;66;20;3;0;3
cornstarch|corn starch;grain;381;0.3;91;0.1;0.9;128;0
potato|potatoes|russet potato|yukon gold potatoes|baby potatoes;starch;77;2;17;0.1;2.2;150;213
sweet potato|sweet potatoes|yam;starch;86;1.6;20;0.1;3;133;130
broccoli|broccoli florets;veg;34;2.8;6.6;0.4;2.6;91;300
spinach|baby spinach;greens;23;2.9;3.6;0.4;2.2;30;0
kale;greens;49;4.3;8.8;0.9;3.6;30;0
lettuce|romaine|mixed greens|salad greens|arugula|spring mix|iceberg lettuce;greens;17;1.2;3.3;0.3;2.1;47;600
carrot|carrots|baby carrots;veg;41;0.9;9.6;0.2;2.8;128;61
onion|onions|yellow onion|red onion|white onion|shallot|shallots;veg;40;1.1;9.3;0.1;1.7;160;110
green onion|green onions|scallion|scallions|spring onions;veg;32;1.8;7.3;0.2;2.6;100;15
garlic|garlic cloves|minced garlic;spice;149;6.4;33;0.5;2.1;136;3
bell pepper|bell peppers|red pepper|red peppers|green pepper|yellow pepper|capsicum|sweet pepper;veg;31;1;6;0.3;2.1;149;120
tomato|tomatoes|roma tomatoes;veg;18;0.9;3.9;0.2;1.2;180;123
cherry tomatoes|grape tomatoes|cherry tomato;veg;18;0.9;3.9;0.2;1.2;149;17
canned tomatoes|diced tomatoes|crushed tomatoes|tinned tomatoes|whole tomatoes;sauce;32;1.6;7;0.3;1.9;240;0;400
tomato paste;sauce;82;4.3;19;0.5;4.1;262;0
tomato sauce|marinara|marinara sauce|pasta sauce|passata;sauce;50;1.4;8;1.5;2;250;0;680
cucumber|cucumbers;veg;15;0.7;3.6;0.1;0.5;120;300
pickle|pickles|gherkin|gherkins|dill pickle|dill pickles|cornichons;veg;12;0.5;2.3;0.2;1.2;150;35
zucchini|courgette;veg;17;1.2;3.1;0.3;1;124;200
mushrooms|mushroom|cremini mushrooms|button mushrooms;veg;22;3.1;3.3;0.3;1;70;18
cauliflower|cauliflower florets;veg;25;1.9;5;0.3;2;107;575
green beans;veg;31;1.8;7;0.2;2.7;100;0
peas|frozen peas|green peas;veg;81;5.4;14.5;0.4;5.1;145;0
corn|sweet corn|corn kernels;veg;86;3.3;19;1.4;2;154;100;340
celery;veg;16;0.7;3;0.2;1.6;101;40
cabbage|red cabbage|coleslaw mix;veg;25;1.3;5.8;0.1;2.5;89;900
asparagus;veg;20;2.2;3.9;0.1;2.1;134;16
brussels sprouts;veg;43;3.4;9;0.3;3.8;88;19
eggplant|aubergine;veg;25;1;6;0.2;3;82;450
butternut squash|squash|pumpkin puree;veg;45;1;11.7;0.1;2;140;0;425
jalapeno|jalapenos|chili pepper|chilli;veg;29;0.9;6.5;0.4;2.8;90;14
ginger|fresh ginger;spice;80;1.8;18;0.8;2;96;10
cilantro|parsley|basil|fresh herbs|dill|mint|chives;spice;30;2.5;5;0.6;3;16;1
avocado|avocados;fat;160;2;8.5;14.7;6.7;150;150
lemon|lemons;fruit;29;1.1;9.3;0.3;2.8;0;84
lemon juice;liquid;22;0.4;6.9;0.2;0.3;244;48
lime|limes;fruit;30;0.7;10.5;0.2;2.8;0;67
lime juice;liquid;25;0.4;8.4;0.1;0.4;244;30
banana|bananas;fruit;89;1.1;23;0.3;2.6;150;118
apple|apples;fruit;52;0.3;14;0.2;2.4;125;182
blueberries|berries|mixed berries|frozen berries;fruit;57;0.7;14.5;0.3;2.4;148;0
strawberries|strawberry;fruit;32;0.7;7.7;0.3;2;152;12
raspberries;fruit;52;1.2;12;0.7;6.5;123;0
orange|oranges|mandarin|clementine;fruit;47;0.9;12;0.1;2.4;180;131
mango;fruit;60;0.8;15;0.4;1.6;165;200
pineapple;fruit;50;0.5;13;0.1;1.4;165;0
grapes;fruit;69;0.7;18;0.2;0.9;151;5
peach|peaches|nectarine;fruit;39;0.9;9.5;0.3;1.5;154;150
pear|pears;fruit;57;0.4;15;0.1;3.1;140;178
raisins;sweet;299;3.1;79;0.5;3.7;145;0
dates|medjool dates;sweet;282;2.5;75;0.4;8;147;24
dried cranberries|craisins;sweet;308;0.1;82;1.1;5.7;120;0
olive oil|oil|vegetable oil|canola oil|avocado oil|extra virgin olive oil|sesame oil|cooking oil;fat;884;0;0;100;0;216;0
coconut oil;fat;892;0;0;99;0;218;0
cooking spray;fat;792;0;0;88;0;0;0.3
peanut butter|almond butter|nut butter|cashew butter;nut;588;25;20;50;6;258;0
almonds;nut;579;21;22;50;12.5;143;1.2
walnuts|pecans;nut;670;12;14;68;8;110;0
peanuts;nut;567;26;16;49;8.5;146;0
cashews;nut;553;18;30;44;3.3;137;0
chia seeds|chia;nut;486;17;42;31;34;160;0
flaxseed|ground flaxseed|flax seeds|flax;nut;534;18;29;42;27;168;0
sesame seeds;nut;573;18;23;50;12;144;0
pumpkin seeds|pepitas|sunflower seeds;nut;559;30;11;49;6;129;0
hemp seeds|hemp hearts;nut;553;32;9;49;4;160;0
shredded coconut|coconut flakes;sweet;660;6.9;24;65;16;93;0
mayonnaise|mayo;fat;680;1;0.6;75;0;220;0
coconut milk;liquid;197;2;2.8;21;0;240;0;400
tahini;nut;595;17;21;54;9;240;0
hummus;plant;166;8;14;9.6;6;246;0
sugar|white sugar|granulated sugar|cane sugar|caster sugar;sweet;387;0;100;0;0;200;4
brown sugar|coconut sugar;sweet;380;0.1;98;0;0;220;0
powdered sugar|icing sugar|confectioners sugar;sweet;389;0;100;0;0;120;0
honey;sweet;304;0.3;82;0;0.2;340;0
maple syrup;sweet;260;0;67;0.1;0;315;0
chocolate chips|chocolate chunks;sweet;480;4.2;63;30;6;170;0
cocoa powder|cacao powder|cocoa;sweet;228;20;58;14;37;86;0
dark chocolate|chocolate;sweet;546;4.9;61;31;7;170;10
vanilla extract|vanilla;spice;288;0;13;0;0;208;0
jam|jelly|preserves;sweet;278;0.4;69;0.1;1;320;0
ice cream;sweet;207;3.5;24;11;0.7;132;0
baking powder|baking soda|bicarbonate of soda;spice;0;0;0;0;0;220;0
yeast|instant yeast|active dry yeast;spice;325;40;41;7.6;27;192;7
salt|sea salt|kosher salt;spice;0;0;0;0;0;290;0
black pepper|pepper|ground pepper|cracked pepper;spice;251;10;64;3.3;25;110;0
cumin|paprika|smoked paprika|chili powder|chilli powder|cinnamon|oregano|garlic powder|onion powder|italian seasoning|turmeric|curry powder|cayenne|red pepper flakes|chili flakes|thyme|rosemary|nutmeg|garam masala|taco seasoning|seasoning|spices|everything bagel seasoning|cajun seasoning;spice;300;12;60;8;30;100;0
soy sauce|tamari|coconut aminos|low sodium soy sauce;sauce;53;8;5;0.6;0.8;255;0
sriracha|hot sauce|chili sauce|gochujang;sauce;93;2;19;1;2;272;0
ketchup;sauce;101;1;27;0.1;0.3;240;0
mustard|dijon|dijon mustard;sauce;66;4.4;5.8;4;3.3;250;0
salsa;sauce;36;1.5;7;0.2;1.9;260;0;450
bbq sauce|barbecue sauce;sauce;172;0.8;41;0.6;0.9;280;0
balsamic vinegar|balsamic|balsamic glaze;sauce;88;0.5;17;0;0;255;0
vinegar|rice vinegar|apple cider vinegar|white vinegar|red wine vinegar;liquid;18;0;0.9;0;0;240;0
chicken broth|chicken stock|broth|stock|vegetable broth|beef broth|bone broth;liquid;7;1;0.4;0.2;0;240;0;900
pesto;sauce;430;5;6;43;1.5;256;0
curry paste|red curry paste|green curry paste;sauce;150;2;12;10;3;250;0
fish sauce;sauce;35;5;3.6;0;0;290;0
salad dressing|dressing|vinaigrette|ranch|caesar dressing;sauce;300;0.5;10;28;0;250;0
teriyaki sauce|teriyaki|hoisin sauce|hoisin|oyster sauce;sauce;150;2.5;30;0.5;1;290;0
worcestershire sauce;sauce;78;0;19;0;0;275;0
water|ice|ice cubes|cold water|warm water|hot water;liquid;0;0;0;0;0;240;0
pickle brine|pickle juice|brine;liquid;0;0;0;0;0;240;0
coffee|espresso|brewed coffee;liquid;1;0.1;0;0;0;240;0
`;

export const FOODS = [];
const NAME_INDEX = [];
for (const line of RAW.trim().split('\n')) {
  const [names, group, kcal, p, c, f, fib, cup, pc, can] = line.split(';');
  const syn = names.split('|');
  const food = { key: syn[0], name: syn[0], group, kcal: +kcal, p: +p, c: +c, f: +f, fib: +fib, cup: +cup || 0, pc: +pc || 0, can: +can || 0 };
  FOODS.push(food);
  for (const s of syn) NAME_INDEX.push([s, food]);
}
NAME_INDEX.sort((a, b) => b[0].length - a[0].length); // longest match wins
export const FOOD_BY_KEY = Object.fromEntries(FOODS.map(f => [f.key, f]));

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NAME_RES = NAME_INDEX.map(([s, food]) => [new RegExp('(^|[^a-z])' + esc(s) + '(e?s)?(?![a-z])'), food]);

/** Find the food a piece of text names, or null. */
export function matchFood(text) {
  const t = ' ' + text.toLowerCase().replace(/[’']/g, '').replace(/-/g, ' ') + ' ';
  for (const [re, food] of NAME_RES) if (re.test(t)) return food;
  return null;
}

// ---------- quantities ----------
const UNI = { '½': .5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': .25, '¾': .75, '⅕': .2, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };
const WORDNUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: .5, dozen: 12 };
const UNITS = [
  ['kg', /^(kg|kgs|kilo|kilos|kilograms?)\b/i], ['g', /^(g|gr|grams?|gms?)\b/i], ['mg', /^(mg)\b/i],
  ['oz', /^(oz|ounces?)\b/i], ['lb', /^(lbs?|pounds?)\b/i],
  ['ml', /^(ml|mls|millilit(er|re)s?)\b/i], ['l', /^(l|lit(er|re)s?)\b/i],
  ['cup', /^(cups?|c)\b/i], ['tbsp', /^(tbsps?|tbs|tbl|tablespoons?)\b/i], ['tbsp', /^T\b/], ['tsp', /^(tsps?|teaspoons?)\b/i], ['tsp', /^t\b/],
  ['pinch', /^(pinch(es)?|dash(es)?|sprinkle)\b/i],
  ['can', /^(cans?|tins?)\b/i], ['jar', /^(jars?|bottles?)\b/i],
  ['clove', /^(cloves?)\b/i], ['slice', /^(slices?|rashers?)\b/i], ['scoop', /^(scoops?)\b/i],
  ['piece', /^(pieces?|whole|fillets?|breasts?|thighs?|stalks?|sticks?|heads?|bunch(es)?|handfuls?|packets?|packages?|pkgs?|bags?|blocks?|sheets?|large|medium|small|big|lg|med|sm)\b/i],
];

/** Read the leading number of a line: "1 1/2", "1½", "2-3", "one". Returns [qty|null, rest]. */
export function readQty(s) {
  s = s.trim();
  for (const [ch, v] of Object.entries(UNI)) s = s.replace(new RegExp('(\\d)\\s*' + ch), (m, d) => d + ' ' + ch);
  let m = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?)(?![\d/])\s*/);
  if (m) return [(parseFloat(m[1].replace(',', '.')) + parseFloat(m[2].replace(',', '.'))) / 2, s.slice(m[0].length)];
  let total = null, rest = s;
  m = rest.match(/^(\d+)\s+(\d+)\/(\d+)\s*/);
  if (m) return [+m[1] + m[2] / m[3], rest.slice(m[0].length)];
  m = rest.match(/^(\d+)\/(\d+)\s*/);
  if (m) return [m[1] / m[2], rest.slice(m[0].length)];
  m = rest.match(/^(\d+(?:[.,]\d+)?)\s*/);
  if (m) { total = parseFloat(m[1].replace(',', '.')); rest = rest.slice(m[0].length); }
  m = rest.match(/^([½⅓⅔¼¾⅕⅛⅜⅝⅞])\s*/);
  if (m) { total = (total || 0) + UNI[m[1]]; rest = rest.slice(m[0].length); }
  if (total == null) {
    m = rest.match(/^([a-z]+)\s+/i);
    if (m && WORDNUM[m[1].toLowerCase()] != null) {
      total = WORDNUM[m[1].toLowerCase()];
      rest = rest.slice(m[0].length);
      if (/^half\s/i.test(rest) && total === 1) { total = .5; rest = rest.slice(5); } // "a half cup"
    }
  }
  return [total, rest];
}

function readUnit(rest) {
  const r = rest.replace(/^of\s+/i, '');
  for (const [u, re] of UNITS) {
    const m = r.match(re);
    if (m) {
      // "large"/"small" are sizes: keep size factor, unit stays piece
      const word = m[0].toLowerCase();
      const size = /^(large|big|lg)$/.test(word) ? 1.25 : /^(small|sm)$/.test(word) ? 0.75 : 1;
      return [u, r.slice(m[0].length).replace(/^\.?\s*(of\s+)?/i, ''), size, word];
    }
  }
  return [null, r, 1, ''];
}

/**
 * Parse one ingredient line into { text, qty, unit, food, grams, counted, note }.
 */
export function parseIngredient(line) {
  const text = line.trim();
  let s = text.replace(/^([\s•●○◦▪▫■□▢☐✓✔✅➡️→\-–—*·»«›>]|\+(?=\s))+/u, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  let [qty, rest] = readQty(s);
  let pack = null; // "1 (14 oz) can" -> 14 oz each
  const pm = rest.match(/^\(\s*(\d+(?:[.,]\d+)?)\s*(oz|g|ml|lb|grams?|ounces?)\s*\)\s*/i);
  if (pm) { pack = [parseFloat(pm[1].replace(',', '.')), pm[2].toLowerCase()]; rest = rest.slice(pm[0].length); }
  let [unit, after, size, unitWord] = readUnit(rest);
  // "2 large eggs" -> size then real unit-less item
  if (unit === 'piece' && /^(large|medium|small|big|lg|med|sm)$/.test(unitWord)) {
    const [u2, a2] = readUnit(after);
    if (u2) { unit = u2; after = a2; }
  }
  // "tuna in spring water", "beans in brine": the food is the first part, not what it is packed in
  const packedIn = x => x.replace(/\b(packed )?in (spring |olive |sunflower )?(water|oil|brine|juice|syrup)\b/gi, '');
  const food = matchFood(packedIn(after)) || matchFood(packedIn(s));
  // a plain count far too big for pieces ("150 Greek yogurt"): the "g" was lost, so it is grams
  if (food && !unit && !pack && qty > 25) unit = 'g';
  const r = { text, qty, unit, food: food ? food.key : null, grams: 0, counted: false };
  if (!food) return r;
  if (qty == null && (food.group === 'spice' || /to taste|for serving|for garnish|optional|as needed|for frying|to serve|squeeze of|splash of|juice of|drizzle of/i.test(text))) { r.note = 'to taste'; return r; }
  if (food.can && /drained|rinsed/i.test(text) && (pack || unit === 'can')) { pack = null; unit = 'can'; } // count the drained weight, not the liquid
  const g = gramsFor(qty, unit, food, size, pack);
  if (g == null) return r;
  r.grams = Math.round(g * 10) / 10;
  r.counted = true;
  return r;
}

const MASS = { g: 1, kg: 1000, mg: .001, oz: 28.35, lb: 453.6, gram: 1, grams: 1, ounce: 28.35, ounces: 28.35 };

export function gramsFor(qty, unit, food, size = 1, pack = null) {
  if (food.kcal === 0 && food.group === 'spice') return 0;
  const q = qty == null ? null : qty;
  if (pack) {
    const each = pack[1] === 'ml' ? pack[0] * (food.cup ? food.cup / 240 : 1) : pack[0] * (MASS[pack[1]] || 1);
    return (q || 1) * each;
  }
  if (q == null) {
    if (unit === 'pinch') return 0.3;
    return null; // amount unknown: not counted
  }
  const cupG = food.cup || 240;
  switch (unit) {
    case 'g': case 'kg': case 'mg': case 'oz': case 'lb': return q * MASS[unit];
    case 'ml': return q * cupG / 240;
    case 'l': return q * 1000 * cupG / 240;
    case 'cup': return q * cupG;
    case 'tbsp': return q * cupG / 16;
    case 'tsp': return q * cupG / 48;
    case 'pinch': return q * 0.3;
    case 'can': return q * (food.can || 400);
    case 'jar': return q * (food.can || 500);
    case 'clove': return q * (food.key === 'garlic' ? 3 : (food.pc || 5));
    case 'slice': return q * (food.pc && food.pc < 60 ? food.pc : 28);
    case 'scoop': return q * (food.key === 'protein powder' ? 30 : 60);
    default: return q * (food.pc || 100) * (food.key === 'egg' ? 1 : size); // a "large egg" is the standard 50 g egg
  }
}

/** Total nutrition for parsed ingredient list. */
export function totals(parsed) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  for (const it of parsed) {
    if (!it.counted || !it.grams) continue;
    const food = FOOD_BY_KEY[it.food];
    const k = it.grams / 100;
    t.kcal += food.kcal * k; t.p += food.p * k; t.c += food.c * k; t.f += food.f * k; t.fib += food.fib * k;
  }
  return t;
}

/** Nutrition per serving with how many lines were counted. */
/** A sub-heading inside an ingredient list, like "Dressing:". */
export const isHeading = l => /^[^\d]{2,40}:\s*$/.test(l.trim());

/**
 * Nutrition per serving with how many lines were counted.
 * stated: the numbers the recipe itself gives per serving ({kcal, p, c, f, fib}); when given, they are shown
 * instead of Recipeek's own count (kept in .own), and any number the recipe leaves out comes from the count.
 */
export function recipeNutrition(lines, servings, stated = null) {
  const parsed = lines.filter(l => l.trim() && !isHeading(l)).map(parseIngredient);
  const t = totals(parsed);
  const n = Math.max(1, +servings || 1);
  const per = {};
  for (const k in t) per[k] = t[k] / n;
  const countable = parsed.filter(p => p.note !== 'to taste' && !(p.food && FOOD_BY_KEY[p.food].kcal === 0));
  const out = { parsed, total: t, per, counted: countable.filter(p => p.counted).length, of: countable.length };
  if (stated && stated.kcal) {
    out.own = { ...per };
    out.per = { ...per };
    for (const k of ['kcal', 'p', 'c', 'f', 'fib']) if (stated[k] != null) out.per[k] = stated[k];
    out.stated = stated;
  }
  return out;
}

/**
 * Calories and protein for a screenshot recipe (version 1.4). The picture is the recipe, so the numbers come from, in order:
 * what the cook typed (stated.src 'you'), what the post says (stated), or Recipeek's own count of the text it read in the
 * background, which is only used when enough of it was understood to be believable. Returns null when there is nothing to show.
 */
export function shotNumbers(r) {
  const s = r.stated;
  if (s && s.kcal) return { kcal: s.kcal, p: s.p, c: s.c, f: s.f, fib: s.fib, src: s.src === 'you' ? 'you' : 'post' };
  const n = recipeNutrition(r.ingredients || [], r.servings, null);
  if (n.counted >= 3 && n.counted >= n.of * 0.6 && n.per.kcal > 20 && n.per.kcal < 2500) return { kcal: n.per.kcal, p: n.per.p, c: n.per.c, f: n.per.f, fib: n.per.fib, src: 'estimate' };
  return null;
}

/** {kcal, p} per serving for any saved recipe, or null: used by the recipe list and the meal suggestions. */
export function perServing(r) {
  if (r.images && r.images.length) { const s = shotNumbers(r); return s ? { kcal: s.kcal, p: s.p == null ? null : s.p } : null; }
  const n = recipeNutrition(r.ingredients || [], r.servings, r.stated);
  return n.of || n.stated ? { kcal: n.per.kcal, p: n.per.p } : null;
}

// ---------- scaling ----------
const FRACS = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [1 / 2, '1/2'], [2 / 3, '2/3'], [3 / 4, '3/4'], [1, '']];
export function niceNumber(x) {
  if (x >= 10) return String(Math.round(x));
  const whole = Math.floor(x), frac = x - whole;
  let best = FRACS[0], d = 9;
  for (const fr of FRACS) if (Math.abs(fr[0] - frac) < d) { d = Math.abs(fr[0] - frac); best = fr; }
  const w = whole + (best[0] === 1 ? 1 : 0);
  const fs = best[0] === 1 ? '' : best[1];
  if (!w && !fs) return String(Math.round(x * 100) / 100);
  return [w || '', fs].filter(Boolean).join(' ');
}

/** Rewrite an ingredient line with its amount multiplied by factor. */
export function scaleLine(line, factor) {
  if (factor === 1) return line;
  const lead = line.match(/^[\s•●○◦▪▫■□▢☐✓✔✅\-–—*·]*/u)[0];
  const body = line.slice(lead.length);
  const [qty, rest] = readQty(body);
  if (qty == null) return line;
  return lead + niceNumber(qty * factor) + ' ' + rest;
}
