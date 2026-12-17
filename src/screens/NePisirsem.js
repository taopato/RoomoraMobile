import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { cuisineOf, METHOD_LABELS } from '../utils/mealPlan';

const KIND_FILTERS = [
  { id: '', label: 'Hepsi' },
  { id: 'ana', label: 'Ana yemek' },
  { id: 'kahvalti', label: 'Kahvaltı' },
  { id: 'corba', label: 'Çorba' },
  { id: 'tatli', label: 'Tatlı' },
];
// Kilerde genelde bulunanlar: ilk açılışta öneri olarak gösterilir.
const PANTRY_HINTS = ['aycicek-yagi', 'zeytinyagi', 'tereyagi', 'salca', 'un', 'pirinc', 'bulgur', 'makarna', 'sogan', 'sarimsak', 'yumurta', 'sut', 'yogurt'];
const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR');

/** "Bugün ne pişirsem?": evdeki malzemelere göre öneriler. */
export default function NePisirsem({ navigation }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [ingredients, setIngredients] = useState([]);
  const [have, setHave] = useState([]);
  const [pantry, setPantry] = useState([]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [servings, setServings] = useState(2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [result, setResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [editingPantry, setEditingPantry] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const [options, prefs] = await Promise.all([mealPlansApi.options(), mealPlansApi.getPreferences()]);
      setIngredients(options.data.ingredients || []);
      setPantry(prefs.data?.preferences?.pantry || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const byId = useMemo(() => Object.fromEntries(ingredients.map((item) => [item.id, item])), [ingredients]);
  const groups = useMemo(() => {
    const needle = fold(query).trim();
    const list = ingredients.filter((item) => !needle || fold(item.name).includes(needle));
    const map = new Map();
    for (const item of list) {
      if (!map.has(item.aisle)) map.set(item.aisle, []);
      map.get(item.aisle).push(item);
    }
    return [...map.entries()];
  }, [ingredients, query]);

  const toggle = (list, setList, id) => setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

  const savePantry = async (next) => {
    setPantry(next);
    try {
      await mealPlansApi.savePantry(next);
    } catch {
      // Kiler listesi kaydedilemese de öneri bu oturumda çalışır.
    }
  };

  const suggest = async () => {
    setSearching(true);
    setSearchError(null);
    try {
      const response = await mealPlansApi.suggest({ have, servings, type: type || undefined, maxMissing: 2, limit: 30 });
      setResult(response.data);
    } catch (exception) {
      setSearchError(exception?.response?.data?.message || 'Öneriler alınamadı. Tekrar dene.');
    } finally {
      setSearching(false);
    }
  };

  if (loading) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Bugün ne pişirsem?" onBack={() => navigation.goBack()} /><LoadingState /></View></View>;
  if (error) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Bugün ne pişirsem?" onBack={() => navigation.goBack()} /><ErrorState onRetry={load} /></View></View>;

  const openRecipe = (item) => navigation.navigate('TarifDetayi', { recipeId: item.recipeId, servings, recipe: { id: item.recipeId, name: item.name, method: item.method } });

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="Bugün ne pişirsem?" subtitle="Elindekileri seç, ne yapabileceğini söyleyelim" onBack={() => navigation.goBack()} />

        {result ? (
          <>
            <TouchableOpacity style={styles.backToPick} onPress={() => setResult(null)}>
              <Ionicons name="chevron-back" size={16} color={theme.colors.primary[700]} />
              <Text style={styles.backToPickText}>{`Malzemeleri değiştir (${have.length} seçili)`}</Text>
            </TouchableOpacity>
            {result.ready?.length ? (
              <>
                <Text style={styles.sectionTitle}>Hemen yapabileceklerin</Text>
                {result.ready.map((item) => <SuggestionRow key={item.recipeId} styles={styles} theme={theme} item={item} onPress={() => openRecipe(item)} />)}
              </>
            ) : null}
            {result.almost?.length ? (
              <>
                <Text style={styles.sectionTitle}>{result.widened ? 'Biraz alışverişle' : 'Birkaç eksikle'}</Text>
                {result.widened ? <Text style={styles.helper}>Seçtiklerinle tam uyan tarif az çıktı; eksikleri en az olanları gösteriyoruz. Soğan, domates gibi evde hep olanları "Evde hep olanlar" listesine eklersen öneriler artar.</Text> : null}
                {result.almost.map((item) => <SuggestionRow key={item.recipeId} styles={styles} theme={theme} item={item} onPress={() => openRecipe(item)} />)}
              </>
            ) : null}
            {!result.ready?.length && !result.almost?.length ? (
              <View style={styles.empty}>
                <Ionicons name="search-outline" size={32} color={theme.colors.primary[400]} />
                <Text style={styles.emptyText}>Bu malzemelerle uygun tarif bulamadık. Birkaç malzeme daha ekle ya da "Evde hep olanlar" listesini doldur.</Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Evde hep olanlar</Text>
                <TouchableOpacity onPress={() => setEditingPantry(!editingPantry)}>
                  <Text style={styles.link}>{editingPantry ? 'Bitti' : 'Düzenle'}</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.helper}>Yağ, salça, un gibi hep bulunanları bir kez seç; her öneride hesaba katılır. Tuz ve baharatlar zaten var sayılır.</Text>
              <View style={styles.pills}>
                {(editingPantry ? PANTRY_HINTS.filter((id) => byId[id]).concat(pantry.filter((id) => !PANTRY_HINTS.includes(id))) : pantry).map((id) => (
                  <Pill key={id} label={byId[id]?.name || id} active={pantry.includes(id)} onPress={() => editingPantry && savePantry(pantry.includes(id) ? pantry.filter((item) => item !== id) : [...pantry, id])} />
                ))}
                {!pantry.length && !editingPantry ? <Text style={styles.helper}>Henüz seçilmedi.</Text> : null}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>Ne yapmak istiyorsun?</Text>
              <View style={styles.pills}>
                {KIND_FILTERS.map((option) => <Pill key={option.id || 'all'} label={option.label} active={type === option.id} onPress={() => setType(option.id)} />)}
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Kaç kişi?</Text>
                <View style={styles.stepper}>
                  <TouchableOpacity style={styles.stepperButton} onPress={() => setServings(Math.max(1, servings - 1))} accessibilityLabel="Azalt">
                    <Ionicons name="remove" size={18} color={theme.colors.primary[700]} />
                  </TouchableOpacity>
                  <Text style={styles.stepperValue}>{servings}</Text>
                  <TouchableOpacity style={styles.stepperButton} onPress={() => setServings(Math.min(12, servings + 1))} accessibilityLabel="Artır">
                    <Ionicons name="add" size={18} color={theme.colors.primary[700]} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Bugün elinde neler var?</Text>
                {have.length ? (
                  <TouchableOpacity onPress={() => setHave([])}>
                    <Text style={styles.link}>Temizle</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {/* Seçilenler listede yerinde işaretlenir; üstte ayrı çip açılmaz, sayfa kaymaz. */}
              <Text style={styles.helper} numberOfLines={2}>
                {have.length ? have.map((id) => byId[id]?.name || id).join(', ') : 'Örneğin tavuk, kabak, yoğurt… En az bir malzeme seç.'}
              </Text>
              <View style={styles.inputWrap}>
                <Ionicons name="search" size={18} color={theme.colors.text.secondary} />
                <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Malzeme ara" placeholderTextColor={theme.colors.text.disabled} />
              </View>
              {groups.map(([aisle, items]) => (
                <View key={aisle}>
                  <Text style={styles.aisle}>{aisle}</Text>
                  <View style={styles.pills}>
                    {items.map((item) => (
                      <Pill key={item.id} label={item.name} active={have.includes(item.id)} onPress={() => toggle(have, setHave, item.id)} />
                    ))}
                  </View>
                </View>
              ))}
            </View>

            {searchError ? <Text style={styles.error}>{searchError}</Text> : null}
          </>
        )}
      </ScrollView>
      {!result ? (
        <View style={styles.footer}>
          <PrimaryButton
            label={searching ? 'Bakılıyor...' : have.length ? `Ne pişirebilirim? (${have.length})` : 'Ne pişirebilirim?'}
            icon="restaurant-outline"
            onPress={suggest}
            disabled={!have.length || searching}
          />
        </View>
      ) : null}
    </View>
  );
}

function SuggestionRow({ styles, theme, item, onPress }) {
  const cuisine = cuisineOf(item.cuisine);
  return (
    <TouchableOpacity style={styles.suggestion} onPress={onPress} activeOpacity={0.86}>
      <View style={[styles.suggestionArt, { backgroundColor: `${cuisine.color}1A` }]}>
        <Text style={styles.suggestionEmoji}>{cuisine.emoji}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.suggestionName} numberOfLines={1}>{`${item.name}${item.liked ? ' ♥' : ''}`}</Text>
        <Text style={styles.suggestionMeta} numberOfLines={1}>{`${item.minutes} dk · ${METHOD_LABELS[item.method] || ''} · Kullanır: ${item.uses.join(', ')}`}</Text>
        {item.missing.length ? (
          <Text style={styles.missing} numberOfLines={2}>
            {`Eksik: ${item.missing.map((m) => `${m.name} (${m.amount})`).join(', ')} · ~${Math.round(item.missingCost)} TL`}
          </Text>
        ) : (
          <Text style={styles.ready}>Hepsi evde var</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.text.secondary} />
    </TouchableOpacity>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 110 },
  flex: { flex: 1 },
  card: { marginTop: 12, padding: 14, gap: 10, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  label: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  helper: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  link: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 13 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aisle: { marginTop: 6, marginBottom: 6, color: theme.colors.text.secondary, fontFamily: theme.typography.bold, fontSize: 12, textTransform: 'uppercase' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  input: { flex: 1, paddingVertical: 10, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepperButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  stepperValue: { minWidth: 20, textAlign: 'center', color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: insets.bottom + 12,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.neutral[200],
  },
  error: { marginTop: 12, color: theme.colors.danger?.[600] || '#b91c1c', fontFamily: theme.typography.medium, fontSize: 13 },
  backToPick: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  backToPickText: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 13 },
  sectionTitle: { marginTop: 18, marginBottom: 4, color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 12, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  suggestionArt: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  suggestionEmoji: { fontSize: 26 },
  suggestionName: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  suggestionMeta: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  missing: { marginTop: 3, color: theme.colors.warning?.[700] || '#b45309', fontFamily: theme.typography.medium, fontSize: 12, lineHeight: 16 },
  ready: { marginTop: 3, color: theme.colors.success?.[700] || '#15803d', fontFamily: theme.typography.semibold, fontSize: 12 },
  empty: { alignItems: 'center', gap: 10, marginTop: 30, paddingHorizontal: 12 },
  emptyText: { textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 13, lineHeight: 19 },
});
