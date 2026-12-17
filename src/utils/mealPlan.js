// Haftalık yemek planı için saf yardımcılar (ekranlardan ve testlerden kullanılır).
import { getLocale } from '../shared/i18n/runtime.js';

export const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const DAY_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export const MEALS = ['kahvalti', 'ogle', 'aksam'];
export const MEAL_LABELS = { kahvalti: 'Kahvaltı', ogle: 'Öğle', aksam: 'Akşam', tatli: 'Tatlı' };
const MEAL_ORDER = ['kahvalti', 'ogle', 'aksam', 'tatli'];
export const LEFTOVER = '@leftover';

export const STYLE_OPTIONS = [
  { id: 'ev', label: 'Ev yemeği', icon: 'home-outline' },
  { id: 'pratik', label: 'Pratik', icon: 'flash-outline' },
  { id: 'fit', label: 'Fit', icon: 'barbell-outline' },
  { id: 'dunya', label: 'Dünya mutfağı', icon: 'earth-outline' },
  { id: 'ekonomik', label: 'Ekonomik', icon: 'wallet-outline' },
];
export const FOCUS_OPTIONS = [
  { id: 'dengeli', label: 'Dengeli' },
  { id: 'protein', label: 'Protein ağırlıklı' },
  { id: 'sebze', label: 'Sebze ağırlıklı' },
];
export const DIET_OPTIONS = [
  { id: 'hepsi', label: 'Her şeyi yerim' },
  { id: 'pesketaryen', label: 'Et/tavuk yok, balık var' },
  { id: 'vejetaryen', label: 'Vejetaryen' },
];
export const ALLERGEN_LABELS = {
  gluten: 'Gluten',
  milk: 'Süt',
  egg: 'Yumurta',
  fish: 'Balık',
  nuts: 'Kuruyemiş',
  sesame: 'Susam',
};
export const FAVORITE_PROTEIN_OPTIONS = [
  { id: 'tavuk', label: 'Tavuk', emoji: '🍗' },
  { id: 'kiyma', label: 'Kıyma / köfte', emoji: '🧆' },
  { id: 'et', label: 'Et (kuşbaşı)', emoji: '🥩' },
  { id: 'balik', label: 'Balık', emoji: '🐟' },
  { id: 'bakliyat', label: 'Bakliyat', emoji: '🫘' },
  { id: 'yumurta', label: 'Yumurta', emoji: '🍳' },
  { id: 'sebze', label: 'Sebze yemekleri', emoji: '🥦' },
];
export const FAVORITE_BASE_OPTIONS = [
  { id: 'pilav', label: 'Pilav', emoji: '🍚' },
  { id: 'makarna', label: 'Makarna', emoji: '🍝' },
  { id: 'bulgur', label: 'Bulgur', emoji: '🌾' },
  { id: 'durum', label: 'Dürüm / ekmek arası', emoji: '🌯' },
  { id: 'patates', label: 'Patates', emoji: '🥔' },
];

/** Kayıtlı tercihlerin kısa özeti (sihirbazda ve hub'da gösterilir). */
export function tasteSummary(prefs, ingredients = []) {
  const names = Object.fromEntries(ingredients.map((item) => [item.id, item.name]));
  const pick = (options, ids) => options.filter((option) => (ids || []).includes(option.id)).map((option) => option.label);
  const parts = [];
  const proteins = pick(FAVORITE_PROTEIN_OPTIONS, prefs?.favoriteProteins);
  const bases = pick(FAVORITE_BASE_OPTIONS, prefs?.favoriteBases);
  if (proteins.length || bases.length) parts.push(`Sevdikleri: ${[...proteins, ...bases].join(', ')}`);
  const dislikes = (prefs?.dislikedIngredientIds || []).map((id) => names[id]).filter(Boolean);
  if (dislikes.length) parts.push(`Sevmedikleri: ${dislikes.slice(0, 6).join(', ')}${dislikes.length > 6 ? ` +${dislikes.length - 6}` : ''}`);
  return parts;
}

/** Kullanıcı tercih ekranını en az bir kez doldurdu mu? */
export const hasTasteProfile = (prefs) => Boolean(prefs?.tasteSaved
  || (prefs?.favoriteProteins || []).length || (prefs?.favoriteBases || []).length || (prefs?.dislikedIngredientIds || []).length);

export const EQUIPMENT_OPTIONS = [
  { id: 'firin', label: 'Fırın', icon: 'flame-outline' },
  { id: 'airfryer', label: 'Airfryer', icon: 'thermometer-outline' },
  { id: 'thermomix', label: 'Thermomix', icon: 'hardware-chip-outline' },
  { id: 'duduklu', label: 'Düdüklü tencere', icon: 'timer-outline' },
  { id: 'blender', label: 'Blender / rondo', icon: 'water-outline' },
  { id: 'mikser', label: 'Mikser', icon: 'sync-outline' },
];

/** Mutfaklar: emoji ve renk, fotoğraf gelene kadar kartın görseli. */
export const CUISINE_OPTIONS = [
  { id: 'turk', label: 'Türk mutfağı', emoji: '🥘', color: '#C2410C', hint: 'Kuru fasulye, karnıyarık, mercimek' },
  { id: 'italyan', label: 'İtalyan', emoji: '🍝', color: '#15803D', hint: 'Makarna, risotto, lavaş pizza' },
  { id: 'meksika', label: 'Meksika', emoji: '🌮', color: '#B45309', hint: 'Burrito, taco, fajita' },
  { id: 'asya', label: 'Uzak Doğu', emoji: '🥢', color: '#B91C1C', hint: 'Teriyaki, wok pilav, erişte' },
  { id: 'hint', label: 'Hint', emoji: '🍛', color: '#CA8A04', hint: 'Köri, dal, nohut körisi' },
  { id: 'ortadogu', label: 'Orta Doğu', emoji: '🧆', color: '#7C3AED', hint: 'Falafel, humus, shawarma' },
  { id: 'akdeniz', label: 'Akdeniz & Yunan', emoji: '🫒', color: '#0369A1', hint: 'Souvlaki, Yunan salatası' },
  { id: 'amerikan', label: 'Amerikan', emoji: '🍔', color: '#1D4ED8', hint: 'Burger, mac and cheese, brownie' },
  { id: 'sokak', label: 'Sokak lezzetleri', emoji: '🌯', color: '#BE185D', hint: 'Tantuni, kumpir, balık ekmek' },
];
export const cuisineOf = (id) => CUISINE_OPTIONS.find((item) => item.id === id) || CUISINE_OPTIONS[0];

export const METHOD_LABELS = { ocak: 'Ocakta', firin: 'Fırında', airfryer: 'Airfryer', thermomix: 'Thermomix', duduklu: 'Düdüklüde' };
export const METHOD_ICONS = { ocak: 'flame-outline', firin: 'flame-outline', airfryer: 'thermometer-outline', thermomix: 'hardware-chip-outline', duduklu: 'timer-outline' };
export const TYPE_OPTIONS = [
  { id: 'ana', label: 'Ana yemek' },
  { id: 'corba', label: 'Çorba' },
  { id: 'kahvalti', label: 'Kahvaltı' },
  { id: 'tatli', label: 'Tatlı' },
  { id: 'yan', label: 'Yan yemek' },
];
export const DESSERT_OPTIONS = [0, 1, 2, 3];

const TR_MAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** Tarif/malzeme kimliği: "Fırında Tavuk Şiş" → "firinda-tavuk-sis". */
export const slugify = (value) => String(value || '')
  .toLocaleLowerCase('tr-TR')
  .replace(/[çğıöşüâîû]/g, (char) => TR_MAP[char])
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 80);

/** Bekleme süresi metni: "2 saat buzdolabında" gibi. */
export function waitLabel(hours) {
  const value = Number(hours || 0);
  if (!value) return null;
  if (value < 1) return `${Math.round(value * 60)} dk bekletme`;
  return `${value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} saat bekletme`;
}
export const MINUTE_OPTIONS = [15, 30, 45, 60, 90];
export const DISTANCE_OPTIONS = [1, 2, 3, 5];

export const DAY_PRESETS = [
  { id: 'weekday-dinner', label: 'Hafta içi akşamları', days: [0, 1, 2, 3, 4], meals: ['aksam'] },
  { id: 'every-dinner', label: 'Her akşam', days: [0, 1, 2, 3, 4, 5, 6], meals: ['aksam'] },
  { id: 'lunch-dinner', label: 'Öğle + akşam', days: [0, 1, 2, 3, 4, 5, 6], meals: ['ogle', 'aksam'] },
  { id: 'all', label: 'Her gün 3 öğün', days: [0, 1, 2, 3, 4, 5, 6], meals: MEALS },
];

const pad = (value) => String(value).padStart(2, '0');
export const toIsoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Verilen tarihin haftasının pazartesi günü (yerel tarih, YYYY-MM-DD). */
export function mondayOf(date = new Date(), weekOffset = 0) {
  const value = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (value.getDay() + 6) % 7;
  value.setDate(value.getDate() - offset + weekOffset * 7);
  return toIsoDate(value);
}

const parseIso = (iso) => {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

/** "21–27 Ara" biçiminde hafta etiketi. */
export function weekRangeLabel(weekStart, locale = getLocale()) {
  const start = parseIso(weekStart);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const month = (date) => date.toLocaleDateString(locale, { month: 'short' });
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${month(end)}`
    : `${start.getDate()} ${month(start)} – ${end.getDate()} ${month(end)}`;
}

export const dayDate = (weekStart, day) => {
  const date = parseIso(weekStart);
  date.setDate(date.getDate() + day);
  return date;
};

export const slotKey = (day, meal) => `${day}-${meal}`;

export function hasMeal(days, day, meal) {
  return (days || []).some((entry) => entry.day === day && entry.meals.includes(meal));
}

/** Gün/öğün ızgarasında bir hücreyi açıp kapatır; sıralı ve boş günsüz döner. */
export function toggleMeal(days, day, meal) {
  const map = new Map((days || []).map((entry) => [entry.day, new Set(entry.meals)]));
  const meals = map.get(day) || new Set();
  if (meals.has(meal)) meals.delete(meal);
  else meals.add(meal);
  map.set(day, meals);
  return [...map.entries()]
    .filter(([, set]) => set.size > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([entryDay, set]) => ({ day: entryDay, meals: MEALS.filter((item) => set.has(item)) }));
}

export function applyPreset(preset) {
  return preset.days.map((day) => ({ day, meals: [...preset.meals] }));
}

export const countMeals = (days) => (days || []).reduce((sum, entry) => sum + entry.meals.length, 0);

/** Planın tüm öğünlerini kilit sözlüğüne çevirir (kaydetmek veya tek öğünü değiştirmek için). */
export function buildLocks(slots, exceptKey = null) {
  const locks = {};
  for (const slot of slots || []) {
    if (slot.key === exceptKey) continue;
    locks[slot.key] = slot.leftover ? LEFTOVER : slot.recipeId;
  }
  return locks;
}

/**
 * Kişisel plan ile ev planını gün gün tek listede birleştirir.
 * Ev planında olduğum öğünler "house", benim planımdakiler "personal" olarak işaretlenir.
 */
export function mergeWeek(personal, house, includesMe) {
  const rows = [];
  const add = (dto, source) => {
    const plan = dto?.plan;
    if (!plan) return;
    for (const slot of plan.slots || []) {
      rows.push({
        ...slot,
        source,
        planId: dto.id,
        recipe: plan.recipes?.[slot.recipeId],
        side: slot.sideId ? plan.recipes?.[slot.sideId] : null,
        servings: plan.servings,
        cookName: slot.cookUserId ? dto.participants?.find((p) => p.userId === slot.cookUserId)?.name : null,
      });
    }
  };
  if (house && includesMe !== false) add(house, 'house');
  add(personal, 'personal');
  rows.sort((a, b) => a.day - b.day || MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal));

  return DAY_NAMES.map((name, day) => ({ day, name, meals: rows.filter((row) => row.day === day) }))
    .filter((group) => group.meals.length > 0);
}

const money = (value) => `${Math.round(Number(value || 0)).toLocaleString('tr-TR')} TL`;

/** Paylaşılabilir düz metin alışveriş listesi. */
export function shoppingListText(plan, title) {
  const lines = [title || 'Haftalık market listesi', ''];
  const split = plan?.bestSplit?.assignment || null;
  let aisle = null;
  for (const line of (plan?.shopping || []).filter((item) => !item.staple)) {
    if (line.aisle !== aisle) {
      aisle = line.aisle;
      lines.push(`— ${aisle} —`);
    }
    const where = split?.[line.ingredientId] ? ` (${marketLabel(split[line.ingredientId])})` : '';
    lines.push(`• ${line.name}: ${line.buy}${where}`);
  }
  const staples = (plan?.shopping || []).filter((item) => item.staple).map((item) => item.name);
  if (staples.length) {
    lines.push('', `Evde yoksa: ${staples.join(', ')}`);
  }
  if (plan?.estimatedTotal) {
    const best = plan.bestMarket ? ` (${plan.bestMarket.label})` : '';
    lines.push('', `Tahmini toplam: ${money(plan.estimatedTotal)}${best}`);
  }
  return lines.join('\n');
}

const MARKET_LABELS = {
  bim: 'BİM', a101: 'A101', sok: 'ŞOK', migros: 'Migros', carrefour: 'CarrefourSA', tarim_kredi: 'Tarım Kredi', hakmar: 'Hakmar',
};
export const marketLabel = (id) => MARKET_LABELS[id] || id;

/** Tarif kartındaki porsiyon miktarını kişi sayısına göre büyütür. */
export function scaleAmount(item, servings) {
  const count = Math.max(1, Number(servings) || 1);
  const amount = String(item?.amount || '');
  if (count === 1) return amount;
  const perUnit = Number(item?.gramsPerUnit || 0);
  if (perUnit > 0) {
    const grams = Number(item.grams || 0) * count;
    const pieces = grams / perUnit;
    if (pieces < 0.75) return `${Math.round(grams).toLocaleString('tr-TR')} g`;
    return `${(Math.round(pieces * 2) / 2).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} adet`;
  }
  const match = amount.match(/^([\d.,]+)\s*(g|kg|ml|L)$/);
  if (!match) return amount.endsWith('adet')
    ? `${(parseFloat(amount.replace(',', '.')) * count).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} adet`
    : amount;
  const grams = Number(item.grams || 0) * count;
  const liquid = match[2] === 'ml' || match[2] === 'L';
  if (grams >= 1000) return `${(grams / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${liquid ? 'L' : 'kg'}`;
  return `${Math.round(grams).toLocaleString('tr-TR')} ${liquid ? 'ml' : 'g'}`;
}

/** Konum izni ya da adres servisi yoksa kullanılacak il merkezleri. */
export const PROVINCES = [
  ['Adana', 37.0, 35.3213], ['Adıyaman', 37.7648, 38.2786], ['Afyonkarahisar', 38.7507, 30.5567], ['Ağrı', 39.7191, 43.0503],
  ['Aksaray', 38.3687, 34.037], ['Amasya', 40.6499, 35.8353], ['Ankara', 39.9334, 32.8597], ['Antalya', 36.8969, 30.7133],
  ['Ardahan', 41.1105, 42.7022], ['Artvin', 41.1828, 41.8183], ['Aydın', 37.856, 27.8416], ['Balıkesir', 39.6484, 27.8826],
  ['Bartın', 41.6344, 32.3375], ['Batman', 37.8812, 41.1351], ['Bayburt', 40.2552, 40.2249], ['Bilecik', 40.1451, 29.9799],
  ['Bingöl', 38.8847, 40.4986], ['Bitlis', 38.4006, 42.1095], ['Bolu', 40.735, 31.6061], ['Burdur', 37.7203, 30.2908],
  ['Bursa', 40.1885, 29.061], ['Çanakkale', 40.1553, 26.4142], ['Çankırı', 40.6013, 33.6134], ['Çorum', 40.5506, 34.9556],
  ['Denizli', 37.7765, 29.0864], ['Diyarbakır', 37.9144, 40.2306], ['Düzce', 40.8438, 31.1565], ['Edirne', 41.6818, 26.5623],
  ['Elazığ', 38.681, 39.2264], ['Erzincan', 39.75, 39.5], ['Erzurum', 39.9, 41.27], ['Eskişehir', 39.7767, 30.5206],
  ['Gaziantep', 37.0662, 37.3833], ['Giresun', 40.9128, 38.3895], ['Gümüşhane', 40.4386, 39.5086], ['Hakkari', 37.5833, 43.7333],
  ['Hatay', 36.2021, 36.16], ['Iğdır', 39.9237, 44.045], ['Isparta', 37.7648, 30.5566], ['İstanbul', 41.0082, 28.9784],
  ['İzmir', 38.4237, 27.1428], ['Kahramanmaraş', 37.5858, 36.9371], ['Karabük', 41.2061, 32.6204], ['Karaman', 37.1759, 33.2287],
  ['Kars', 40.6013, 43.0975], ['Kastamonu', 41.3887, 33.7827], ['Kayseri', 38.7312, 35.4787], ['Kilis', 36.7184, 37.1212],
  ['Kırıkkale', 39.8468, 33.5153], ['Kırklareli', 41.7333, 27.2167], ['Kırşehir', 39.1425, 34.1709], ['Kocaeli', 40.8533, 29.8815],
  ['Konya', 37.8667, 32.4833], ['Kütahya', 39.4167, 29.9833], ['Malatya', 38.3552, 38.3095], ['Manisa', 38.6191, 27.4289],
  ['Mardin', 37.3212, 40.7245], ['Mersin', 36.8, 34.6333], ['Muğla', 37.2153, 28.3636], ['Muş', 38.9462, 41.7539],
  ['Nevşehir', 38.6939, 34.6857], ['Niğde', 37.9667, 34.6833], ['Ordu', 40.9839, 37.8764], ['Osmaniye', 37.0742, 36.2478],
  ['Rize', 41.0201, 40.5234], ['Sakarya', 40.7569, 30.3783], ['Samsun', 41.2928, 36.3313], ['Siirt', 37.9333, 41.95],
  ['Sinop', 42.0231, 35.1531], ['Sivas', 39.7477, 37.0179], ['Şanlıurfa', 37.1591, 38.7969], ['Şırnak', 37.5164, 42.4611],
  ['Tekirdağ', 40.9833, 27.5167], ['Tokat', 40.3167, 36.55], ['Trabzon', 41.0015, 39.7178], ['Tunceli', 39.1079, 39.5401],
  ['Uşak', 38.6823, 29.4082], ['Van', 38.4891, 43.4089], ['Yalova', 40.65, 29.2667], ['Yozgat', 39.8181, 34.8147],
  ['Zonguldak', 41.4564, 31.7987],
].map(([name, latitude, longitude]) => ({ name, latitude, longitude }));

const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR');
export const searchProvinces = (query) => {
  const needle = fold(query).trim();
  return needle ? PROVINCES.filter((item) => fold(item.name).includes(needle)) : PROVINCES;
};

export function defaultPreferences() {
  return {
    dislikedIngredientIds: [],
    allergens: [],
    diet: 'hepsi',
    styles: [],
    focus: 'dengeli',
    maxMinutes: 45,
    weekendMaxMinutes: 90,
    weeklyBudget: null,
    equipment: ['firin'],
    cuisines: [],
    dessertsPerWeek: 0,
    favoriteProteins: [],
    favoriteBases: [],
    addSides: true,
    leftovers: false,
    days: applyPreset(DAY_PRESETS[0]),
    location: null,
    markets: [],
  };
}
