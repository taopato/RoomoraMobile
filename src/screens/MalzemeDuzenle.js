import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealCatalogApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Alert, Text, TextInput } from '../shared/i18n';
import { slugify } from '../utils/mealPlan';

const KIND_LABELS = {
  red: 'Kırmızı et', poultry: 'Tavuk', fish: 'Balık', egg: 'Yumurta', dairy: 'Süt ürünü', fat: 'Yağ', veg: 'Sebze', herb: 'Yeşillik',
  fruit: 'Meyve', grain: 'Tahıl/ekmek', legume: 'Bakliyat', nut: 'Kuruyemiş', spice: 'Baharat', other: 'Diğer',
};
const MEASURE_LABELS = { weight: 'Gram (tartı)', volume: 'Bardak/kaşık', piece: 'Adet', spice: 'Baharat (kaşık)', bunch: 'Demet' };
const UNIT_LABELS = { kg: 'kg', lt: 'litre', adet: 'adet' };
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const emptyIngredient = () => ({
  id: '', name: '', kind: 'veg', aisle: 'Meyve & Sebze', unit: 'kg', gramsPerUnit: 0, packs: [], loose: false, price: 0,
  protein: 0, kcal: 0, shelfDays: 30, allergens: [], staple: false, free: false, season: [],
  search: { q: '', cat: [], must: [], not: [] },
  measure: { style: 'weight', cup: 0, tbsp: 0, tsp: 0, piece: 0, label: '', note: null, whole: false },
});
const num = (text) => Number(String(text).replace(',', '.')) || 0;
const show = (value) => (value ? String(value).replace('.', ',') : '');

/** Yönetici: malzeme ekle/düzenle (fiyat, reyon, ev ölçüsü, mevsim). */
export default function MalzemeDuzenle({ navigation, route }) {
  const editingId = route?.params?.id || null;
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [item, setItem] = useState(emptyIngredient());
  const [text, setText] = useState({});
  const [options, setOptions] = useState(null);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const [optionResponse, itemResponse] = await Promise.all([
        mealCatalogApi.options(),
        editingId ? mealCatalogApi.ingredient(editingId) : Promise.resolve(null),
      ]);
      setOptions(optionResponse.data);
      if (itemResponse) {
        const data = { ...emptyIngredient(), ...itemResponse.data.ingredient };
        setItem(data);
        setIsActive(itemResponse.data.isActive);
        setText({
          price: show(data.price), gramsPerUnit: show(data.gramsPerUnit), cup: show(data.measure.cup), tbsp: show(data.measure.tbsp),
          tsp: show(data.measure.tsp), piece: show(data.measure.piece), protein: show(data.protein), kcal: show(data.kcal),
        });
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch) => setItem((current) => ({ ...current, ...patch }));
  const updateMeasure = (patch) => setItem((current) => ({ ...current, measure: { ...current.measure, ...patch } }));
  const field = (key, placeholder, half = false) => (
    <TextInput
      style={[styles.field, half && styles.half]}
      value={text[key] ?? ''}
      onChangeText={(value) => setText((current) => ({ ...current, [key]: value.replace(/[^\d.,]/g, '') }))}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={theme.colors.text.disabled}
    />
  );

  const save = async () => {
    const id = editingId || slugify(item.name);
    if (!id) {
      setMessage('Önce malzemenin adını yaz.');
      return;
    }
    const payload = {
      ...item,
      id,
      price: num(text.price),
      gramsPerUnit: num(text.gramsPerUnit),
      protein: num(text.protein),
      kcal: num(text.kcal),
      measure: { ...item.measure, cup: num(text.cup), tbsp: num(text.tbsp), tsp: num(text.tsp), piece: num(text.piece) },
    };
    setSaving(true);
    setMessage(null);
    try {
      await mealCatalogApi.saveIngredient(id, { ingredient: payload, isActive });
      Alert.alert('Kaydedildi', `${payload.name} tariflerde kullanılabilir.`);
      navigation.goBack();
    } catch (exception) {
      setMessage(exception?.response?.data?.message || 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Malzeme" onBack={() => navigation.goBack()} /><LoadingState /></View></View>;
  if (error) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Malzeme" onBack={() => navigation.goBack()} /><ErrorState onRetry={load} /></View></View>;

  const style = item.measure.style;
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title={editingId ? item.name || 'Malzeme' : 'Yeni malzeme'} subtitle={editingId || (item.name ? slugify(item.name) : undefined)} onBack={() => navigation.goBack()} />

        <View style={styles.card}>
          <Text style={styles.label}>Adı</Text>
          <TextInput style={styles.field} value={item.name} onChangeText={(name) => update({ name })} placeholder="Örn. Hindistan cevizi sütü" placeholderTextColor={theme.colors.text.disabled} />
          <Text style={styles.label}>Türü</Text>
          <View style={styles.pills}>
            {(options?.kinds || Object.keys(KIND_LABELS)).map((id) => <Pill key={id} label={KIND_LABELS[id] || id} active={item.kind === id} onPress={() => update({ kind: id })} />)}
          </View>
          <Text style={styles.label}>Market reyonu</Text>
          <View style={styles.pills}>
            {(options?.aisles || []).map((aisle) => <Pill key={aisle} label={aisle} active={item.aisle === aisle} onPress={() => update({ aisle })} />)}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Evde hep bulunur (tuz, baharat gibi; listeye "evde yoksa" diye yazılır)</Text>
            <Switch value={!!item.staple} onValueChange={(staple) => update({ staple })} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Fiyat</Text>
          <View style={styles.pills}>
            {Object.entries(UNIT_LABELS).map(([id, label]) => <Pill key={id} label={`${label} başına`} active={item.unit === id} onPress={() => update({ unit: id })} />)}
          </View>
          {field('price', `TL / ${UNIT_LABELS[item.unit]}`)}
          {item.unit === 'adet' ? (
            <>
              <Text style={styles.label}>Bir adedi kaç gram?</Text>
              {field('gramsPerUnit', 'Örn. yumurta 55')}
            </>
          ) : null}
          <Text style={styles.helper}>Konum seçen kullanıcılar için fiyat zaten marketlerden canlı çekilir; bu fiyat tahmin için kullanılır.</Text>
          <Text style={styles.label}>Market aramasında kullanılacak kelime</Text>
          <TextInput style={styles.field} value={item.search?.q || ''} onChangeText={(q) => update({ search: { ...item.search, q } })} placeholder="Boşsa adı kullanılır" placeholderTextColor={theme.colors.text.disabled} />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Tarifte nasıl ölçülür?</Text>
          <View style={styles.pills}>
            {Object.entries(MEASURE_LABELS).map(([id, label]) => <Pill key={id} label={label} active={style === id} onPress={() => updateMeasure({ style: id })} />)}
          </View>
          {style === 'volume' ? (
            <>
              <Text style={styles.helper}>Bir su bardağı (200 ml) ve bir yemek kaşığı kaç gram geliyor?</Text>
              <View style={styles.inline}>{field('cup', '1 su bardağı (g)', true)}{field('tbsp', '1 yemek kaşığı (g)', true)}</View>
              {field('tsp', '1 çay kaşığı (g, isteğe bağlı)')}
            </>
          ) : null}
          {style === 'spice' ? <View style={styles.inline}>{field('tsp', '1 çay kaşığı (g)', true)}{field('tbsp', '1 yemek kaşığı (g)', true)}</View> : null}
          {style === 'piece' || style === 'bunch' ? (
            <>
              <Text style={styles.helper}>{style === 'bunch' ? 'Bir demet kaç gram?' : 'Bir adedi kaç gram? (örn. orta boy soğan 120)'}</Text>
              <View style={styles.inline}>
                {field('piece', 'Gram', true)}
                <TextInput style={[styles.field, styles.half]} value={item.measure.label || ''} onChangeText={(label) => updateMeasure({ label })} placeholder="Adı: orta boy, diş, dilim" placeholderTextColor={theme.colors.text.disabled} />
              </View>
              {field('tbsp', 'Az miktarda: 1 yemek kaşığı (g, isteğe bağlı)')}
              <View style={styles.switchRow}>
                <Text style={styles.switchText}>Bölünmez (yumurta gibi; en az 1 adet yazılır)</Text>
                <Switch value={!!item.measure.whole} onValueChange={(whole) => updateMeasure({ whole })} />
              </View>
            </>
          ) : null}
          <TextInput style={styles.field} value={item.measure.note || ''} onChangeText={(note) => updateMeasure({ note: note || null })} placeholder="Not: rendelenmiş, kıyılmış, suyu…" placeholderTextColor={theme.colors.text.disabled} />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Mevsimi (boşsa her zaman)</Text>
          <View style={styles.pills}>
            {MONTHS.map((label, index) => {
              const month = index + 1;
              const active = (item.season || []).includes(month);
              return <Pill key={label} label={label} active={active} onPress={() => update({ season: active ? item.season.filter((m) => m !== month) : [...(item.season || []), month].sort((a, b) => a - b) })} />;
            })}
          </View>
          <Text style={styles.label}>100 gramda (isteğe bağlı)</Text>
          <View style={styles.inline}>{field('protein', 'Protein (g)', true)}{field('kcal', 'Kalori (kcal)', true)}</View>
          {editingId ? (
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>Kullanımda</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
            </View>
          ) : null}
        </View>

        {message ? <Text style={styles.error}>{message}</Text> : null}
        <View style={styles.cta}>
          <PrimaryButton label={saving ? 'Kaydediliyor...' : 'Kaydet'} icon="checkmark" onPress={save} disabled={saving} />
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 60 },
  flex: { flex: 1 },
  card: { marginTop: 12, padding: 14, gap: 8, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  label: { marginTop: 4, color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  helper: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  field: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: theme.radius.md, backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.neutral[200], color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inline: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  switchText: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 13 },
  error: { marginTop: 12, color: '#b91c1c', fontFamily: theme.typography.semibold, fontSize: 13 },
  cta: { marginTop: 16 },
});
