import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealCatalogApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Alert, Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { CUISINE_OPTIONS, EQUIPMENT_OPTIONS, MEAL_LABELS, METHOD_LABELS, slugify, TYPE_OPTIONS } from '../utils/mealPlan';

const STYLE_LABELS = { ev: 'Ev yemeği', pratik: 'Pratik', fit: 'Fit', dunya: 'Dünya', ekonomik: 'Ekonomik' };
const EXTRA_METHODS = ['airfryer', 'thermomix', 'duduklu', 'firin'];

const emptyRecipe = () => ({
  id: '',
  name: '',
  type: 'ana',
  cuisine: 'turk',
  difficulty: 'kolay',
  minutes: 30,
  waitHours: 0,
  meals: ['ogle', 'aksam'],
  styles: ['ev'],
  equip: [],
  sides: [],
  keeps: false,
  soak: false,
  img: false,
  isActive: true,
  items: [],
  steps: [],
  methods: [],
});

const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR');
const toggleIn = (list, id) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
const parseNumber = (text) => Number(String(text).replace(',', '.')) || 0;

export default function TarifDuzenle({ navigation, route }) {
  const editingId = route?.params?.id || null;
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [recipe, setRecipe] = useState(emptyRecipe());
  const [stepsText, setStepsText] = useState('');
  const [methodTexts, setMethodTexts] = useState({});
  const [ingredients, setIngredients] = useState([]);
  const [picker, setPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const [ingredientResponse, recipeResponse] = await Promise.all([
        mealCatalogApi.ingredients(),
        editingId ? mealCatalogApi.recipe(editingId) : Promise.resolve(null),
      ]);
      setIngredients((ingredientResponse.data || []).filter((item) => item.isActive));
      if (recipeResponse) {
        const data = { ...emptyRecipe(), ...recipeResponse.data };
        setRecipe(data);
        setStepsText((data.steps || []).join('\n'));
        setMethodTexts(Object.fromEntries((data.methods || []).map((m) => [m.method, { minutes: String(m.minutes || ''), steps: (m.steps || []).join('\n') }])));
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Yeni malzeme ekranından dönünce malzeme listesini tazele.
  useEffect(() => navigation.addListener('focus', async () => {
    try {
      const response = await mealCatalogApi.ingredients();
      setIngredients((response.data || []).filter((item) => item.isActive));
    } catch {
      // Liste eskisiyle kalır.
    }
  }), [navigation]);

  const byId = useMemo(() => Object.fromEntries(ingredients.map((item) => [item.id, item])), [ingredients]);
  const update = (patch) => setRecipe((current) => ({ ...current, ...patch }));

  const body = () => ({
    ...recipe,
    id: editingId || recipe.id || slugify(recipe.name),
    name: recipe.name.trim(),
    minutes: Math.round(parseNumber(recipe.minutes)),
    waitHours: parseNumber(recipe.waitHours),
    items: recipe.items.map((item) => ({ ...item, grams: parseNumber(item.grams) })),
    steps: stepsText.split('\n').map((line) => line.trim()).filter(Boolean),
    methods: Object.entries(methodTexts)
      .map(([method, value]) => ({ method, minutes: Math.round(parseNumber(value.minutes)) || null, steps: value.steps.split('\n').map((line) => line.trim()).filter(Boolean) }))
      .filter((method) => method.steps.length > 0),
  });

  const runPreview = async () => {
    setMessage(null);
    try {
      const response = await mealCatalogApi.preview(body(), 2);
      setPreview(response.data);
    } catch (exception) {
      setPreview(null);
      setMessage(exception?.response?.data?.message || 'Önizleme yapılamadı.');
    }
  };

  const save = async () => {
    const payload = body();
    if (!payload.id) {
      setMessage('Önce tarifin adını yaz.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await mealCatalogApi.saveRecipe(payload.id, payload);
      Alert.alert('Kaydedildi', 'Tarif hemen uygulamada görünür.');
      navigation.goBack();
    } catch (exception) {
      setMessage(exception?.response?.data?.message || 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const disable = () => {
    Alert.alert('Tarif kaldırılsın mı?', 'Tarif planlarda ve listelerde görünmez; silinmez, sonra yeniden açabilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Kaldır',
        style: 'destructive',
        onPress: async () => {
          try {
            await mealCatalogApi.disableRecipe(editingId);
            navigation.goBack();
          } catch {
            setMessage('Kaldırılamadı.');
          }
        },
      },
    ]);
  };

  const insertPlaceholder = (id) => {
    const text = stepsText.endsWith('\n') || !stepsText ? stepsText : `${stepsText} `;
    setStepsText(`${text}{${id}} `);
  };

  if (loading) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Tarif" onBack={() => navigation.goBack()} /><LoadingState /></View></View>;
  if (error) return <View style={styles.screen}><View style={styles.content}><PageHeader title="Tarif" onBack={() => navigation.goBack()} /><ErrorState onRetry={load} /></View></View>;

  const pickerList = ingredients.filter((item) => !recipe.items.some((row) => row.ingredientId === item.id) && (!pickerQuery || fold(item.name).includes(fold(pickerQuery)))).slice(0, 30);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title={editingId ? 'Tarifi düzenle' : 'Yeni tarif'} subtitle={editingId || (recipe.name ? slugify(recipe.name) : undefined)} onBack={() => navigation.goBack()} />

        <View style={styles.card}>
          <Text style={styles.label}>Tarifin adı</Text>
          <TextInput style={styles.field} value={recipe.name} onChangeText={(name) => update({ name })} placeholder="Örn. Fırında karnabahar" placeholderTextColor={theme.colors.text.disabled} />
          <Text style={styles.label}>Tür</Text>
          <View style={styles.pills}>
            {TYPE_OPTIONS.map((option) => (
              <Pill key={option.id} label={option.label} active={recipe.type === option.id} onPress={() => update({ type: option.id, meals: option.id === 'tatli' ? ['tatli'] : option.id === 'kahvalti' ? ['kahvalti'] : recipe.meals.filter((m) => m !== 'tatli').length ? recipe.meals.filter((m) => m !== 'tatli') : ['ogle', 'aksam'] })} />
            ))}
          </View>
          {recipe.type !== 'tatli' ? (
            <>
              <Text style={styles.label}>Hangi öğünlerde?</Text>
              <View style={styles.pills}>
                {['kahvalti', 'ogle', 'aksam'].map((meal) => (
                  <Pill key={meal} label={MEAL_LABELS[meal]} active={recipe.meals.includes(meal)} onPress={() => update({ meals: toggleIn(recipe.meals, meal) })} />
                ))}
              </View>
            </>
          ) : null}
          <Text style={styles.label}>Mutfak</Text>
          <View style={styles.pills}>
            {CUISINE_OPTIONS.map((option) => (
              <Pill key={option.id} label={`${option.emoji} ${option.label}`} active={recipe.cuisine === option.id} onPress={() => update({ cuisine: option.id })} />
            ))}
          </View>
          <Text style={styles.label}>Tarz</Text>
          <View style={styles.pills}>
            {Object.entries(STYLE_LABELS).map(([id, label]) => (
              <Pill key={id} label={label} active={recipe.styles.includes(id)} onPress={() => update({ styles: toggleIn(recipe.styles, id) })} />
            ))}
          </View>
          <View style={styles.inline}>
            <View style={styles.flex}>
              <Text style={styles.label}>Süre (dk)</Text>
              <TextInput style={styles.field} value={String(recipe.minutes ?? '')} onChangeText={(minutes) => update({ minutes: minutes.replace(/[^\d]/g, '') })} keyboardType="number-pad" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.label}>Bekletme (saat)</Text>
              <TextInput style={styles.field} value={String(recipe.waitHours ?? '')} onChangeText={(waitHours) => update({ waitHours: waitHours.replace(/[^\d.,]/g, '') })} keyboardType="decimal-pad" />
            </View>
          </View>
          <Text style={styles.label}>Zorluk</Text>
          <View style={styles.pills}>
            {[['kolay', 'Kolay'], ['orta', 'Orta'], ['zor', 'Zor']].map(([id, label]) => (
              <Pill key={id} label={label} active={recipe.difficulty === id} onPress={() => update({ difficulty: id })} />
            ))}
          </View>
          <Text style={styles.label}>Gerekli alet (ana yapılış)</Text>
          <View style={styles.pills}>
            {EQUIPMENT_OPTIONS.map((option) => (
              <Pill key={option.id} label={option.label} active={recipe.equip.includes(option.id)} onPress={() => update({ equip: toggleIn(recipe.equip, option.id) })} />
            ))}
          </View>
          <Row styles={styles} title="Bakliyat bir gece önceden ıslatılır" value={recipe.soak} onChange={(soak) => update({ soak })} />
          <Row styles={styles} title="Ertesi güne saklanabilir" value={recipe.keeps} onChange={(keeps) => update({ keeps })} />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Malzemeler (1 kişilik, gram)</Text>
          <Text style={styles.helper}>Miktarı bir kişi için gram olarak yaz; uygulama kişi sayısına göre su bardağı, kaşık, adet olarak gösterir. Sıvılarda ml ≈ gram.</Text>
          {recipe.items.map((item, index) => (
            <View key={item.ingredientId} style={styles.itemRow}>
              <View style={styles.flex}>
                <Text style={styles.itemName}>{byId[item.ingredientId]?.name || item.ingredientId}</Text>
                <Text style={styles.itemId}>{`{${item.ingredientId}}`}</Text>
              </View>
              <TextInput
                style={styles.grams}
                value={String(item.grams ?? '')}
                onChangeText={(grams) => update({ items: recipe.items.map((row, i) => (i === index ? { ...row, grams: grams.replace(/[^\d.,]/g, '') } : row)) })}
                keyboardType="decimal-pad"
                accessibilityLabel="Gram"
              />
              <Text style={styles.unit}>g</Text>
              <TouchableOpacity onPress={() => update({ items: recipe.items.map((row, i) => (i === index ? { ...row, optional: !row.optional } : row)) })} style={[styles.optional, item.optional && styles.optionalActive]}>
                <Text style={[styles.optionalText, item.optional && styles.optionalTextActive]}>isteğe bağlı</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => update({ items: recipe.items.filter((_, i) => i !== index) })} accessibilityLabel="Kaldır">
                <Ionicons name="close-circle" size={20} color={theme.colors.text.secondary} />
              </TouchableOpacity>
            </View>
          ))}
          {picker ? (
            <>
              <TextInput style={styles.field} value={pickerQuery} onChangeText={setPickerQuery} placeholder="Malzeme ara" placeholderTextColor={theme.colors.text.disabled} autoFocus />
              <View style={styles.pills}>
                {pickerList.map((item) => (
                  <Pill key={item.id} label={item.name} onPress={() => { update({ items: [...recipe.items, { ingredientId: item.id, grams: '', optional: false }] }); setPickerQuery(''); setPicker(false); }} />
                ))}
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('MalzemeDuzenle', {})}>
                <Text style={styles.link}>Listede yok mu? Yeni malzeme ekle</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity onPress={() => setPicker(true)} style={styles.addRow}>
              <Ionicons name="add-circle-outline" size={20} color={theme.colors.primary[700]} />
              <Text style={styles.link}>Malzeme ekle</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Yapılışı (her satır bir adım)</Text>
          <Text style={styles.helper}>
            {'Miktar için malzemenin kodunu süslü parantezle yaz: "{sogan} soğanı doğra" → "1 orta boy soğanı doğra". Yarısı için {sogan:0.5}. Su için kişi başı ml: {su:200}. Pilav suyu için pirincin katı: {su=pirinc*1.5}.'}
          </Text>
          <View style={styles.pills}>
            {recipe.items.map((item) => <Pill key={item.ingredientId} label={`{${item.ingredientId}}`} onPress={() => insertPlaceholder(item.ingredientId)} />)}
            <Pill label="{su:200}" onPress={() => insertPlaceholder('su:200')} />
          </View>
          <TextInput style={[styles.field, styles.multiline]} value={stepsText} onChangeText={setStepsText} multiline placeholder={'{sogan} soğanı küçük doğra.\nTencerede {zeytinyagi} zeytinyağında 5 dakika kavur.'} placeholderTextColor={theme.colors.text.disabled} textAlignVertical="top" />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Başka aletle yapılışı (isteğe bağlı)</Text>
          <Text style={styles.helper}>Airfryer, Thermomix ya da düdüklü için ayrı adımlar yazarsan, o alete sahip olanlar bu adımları görür.</Text>
          <View style={styles.pills}>
            {EXTRA_METHODS.map((method) => (
              <Pill
                key={method}
                label={METHOD_LABELS[method]}
                active={!!methodTexts[method]}
                onPress={() => setMethodTexts((current) => {
                  const next = { ...current };
                  if (next[method]) delete next[method];
                  else next[method] = { minutes: '', steps: '' };
                  return next;
                })}
              />
            ))}
          </View>
          {Object.entries(methodTexts).map(([method, value]) => (
            <View key={method} style={styles.methodBox}>
              <Text style={styles.label}>{METHOD_LABELS[method]}</Text>
              <TextInput style={styles.field} value={value.minutes} onChangeText={(minutes) => setMethodTexts((current) => ({ ...current, [method]: { ...current[method], minutes: minutes.replace(/[^\d]/g, '') } }))} placeholder="Süre (dk)" keyboardType="number-pad" placeholderTextColor={theme.colors.text.disabled} />
              <TextInput style={[styles.field, styles.multiline]} value={value.steps} onChangeText={(steps) => setMethodTexts((current) => ({ ...current, [method]: { ...current[method], steps } }))} multiline textAlignVertical="top" placeholder="Her satır bir adım" placeholderTextColor={theme.colors.text.disabled} />
            </View>
          ))}
        </View>

        {message ? <Text style={styles.error}>{message}</Text> : null}
        {preview ? (
          <View style={styles.card}>
            <Text style={styles.label}>Önizleme · 2 kişi</Text>
            {preview.items.map((item) => <Text key={item.ingredientId} style={styles.previewLine}>{`• ${item.name}: ${item.amount}${item.optional ? ' (isteğe bağlı)' : ''}`}</Text>)}
            {preview.steps.map((step, index) => <Text key={index} style={styles.previewLine}>{`${index + 1}. ${step}`}</Text>)}
          </View>
        ) : null}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.secondary} onPress={runPreview}>
            <Ionicons name="eye-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.secondaryText}>Önizle</Text>
          </TouchableOpacity>
          <View style={styles.flex}>
            <PrimaryButton label={saving ? 'Kaydediliyor...' : 'Kaydet'} icon="checkmark" onPress={save} disabled={saving} />
          </View>
        </View>
        {editingId ? (
          <View style={styles.footerRow}>
            <Row styles={styles} title="Yayında" value={recipe.isActive !== false} onChange={(isActive) => update({ isActive })} />
            {recipe.isActive !== false ? (
              <TouchableOpacity onPress={disable}><Text style={styles.danger}>Tarifi kaldır</Text></TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Row({ styles, title, value, onChange }) {
  return (
    <View style={styles.switchRow}>
      <Text style={styles.switchText}>{title}</Text>
      <Switch value={!!value} onValueChange={onChange} />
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
  multiline: { minHeight: 140 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inline: { flexDirection: 'row', gap: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.colors.neutral[100] },
  itemName: { color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 14 },
  itemId: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 11 },
  grams: { width: 62, paddingHorizontal: 8, paddingVertical: 6, textAlign: 'right', borderRadius: theme.radius.sm || 6, borderWidth: 1, borderColor: theme.colors.neutral[200], color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  unit: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  optional: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  optionalActive: { backgroundColor: theme.colors.primary[600], borderColor: theme.colors.primary[600] },
  optionalText: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 10 },
  optionalTextActive: { color: theme.colors.text.onPrimary },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  link: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 14 },
  methodBox: { gap: 8, marginTop: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  switchText: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 14 },
  error: { marginTop: 12, color: '#b91c1c', fontFamily: theme.typography.semibold, fontSize: 13 },
  previewLine: { color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  secondary: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.primary[300] },
  secondaryText: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 14 },
  footerRow: { marginTop: 18, gap: 12 },
  danger: { color: '#b91c1c', fontFamily: theme.typography.semibold, fontSize: 14 },
});
