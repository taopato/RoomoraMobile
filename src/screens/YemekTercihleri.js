import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Alert, Text } from '../shared/i18n';
import TasteEditor from '../components/TasteEditor';
import { defaultPreferences, DIET_OPTIONS } from '../utils/mealPlan';

/**
 * Kalıcı yemek tercihleri: bir kez doldurulur, her planda (kişisel ve ev) kullanılır.
 * Ev planında ev arkadaşlarının tercihleri de otomatik eklenir.
 */
export default function YemekTercihleri({ navigation, route }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState(null);
  const [prefs, setPrefs] = useState(defaultPreferences());

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const [optionsResponse, prefsResponse] = await Promise.all([mealPlansApi.options(), mealPlansApi.getPreferences()]);
      setOptions(optionsResponse.data);
      setPrefs({ ...defaultPreferences(), ...(prefsResponse.data?.preferences || {}) });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const update = (patch) => setPrefs((current) => ({ ...current, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      // Sunucu yalnız tercih alanlarını alır; sevilen tarifler ve kiler listesi kendi kaydından korunur.
      const latest = await mealPlansApi.getPreferences().catch(() => null);
      const base = { ...defaultPreferences(), ...(latest?.data?.preferences || prefs) };
      await mealPlansApi.savePreferences({
        ...base,
        favoriteProteins: prefs.favoriteProteins || [],
        favoriteBases: prefs.favoriteBases || [],
        dislikedIngredientIds: prefs.dislikedIngredientIds || [],
        allergens: prefs.allergens || [],
        diet: prefs.diet,
        tasteSaved: true,
      });
      if (route?.params?.fromWizard) navigation.goBack();
      else Alert.alert('Kaydedildi', 'Tercihlerin bundan sonraki bütün planlarda kullanılacak.', [{ text: 'Tamam', onPress: () => navigation.goBack() }]);
    } catch {
      Alert.alert('Kaydedilemedi', 'Bağlantını kontrol edip tekrar dene.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || error) {
    return (
      <View style={styles.screen}>
        <View style={styles.headerWrap}><PageHeader title="Yemek tercihlerim" onBack={() => navigation.goBack()} /></View>
        {loading ? <LoadingState /> : <ErrorState onRetry={load} />}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="Yemek tercihlerim" subtitle="Bir kez seç, her planda kullanılsın" onBack={() => navigation.goBack()} />
        <TasteEditor
          prefs={prefs}
          update={update}
          ingredients={options?.ingredients || []}
          allergens={options?.allergens}
          houseNote="Ev menüsünde ev arkadaşlarının tercihleri de otomatik eklenir; herkes kendi tercihini bir kez girer."
        />
        <View style={styles.card}>
          <Text style={styles.label}>Beslenme</Text>
          <View style={styles.pills}>
            {DIET_OPTIONS.map((option) => (
              <Pill key={option.id} label={option.label} active={prefs.diet === option.id} onPress={() => update({ diet: option.id })} />
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {saving ? <ActivityIndicator color={theme.colors.primary[600]} /> : <PrimaryButton label="Kaydet" icon="checkmark" onPress={save} />}
      </View>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  headerWrap: { paddingTop: insets.top + 6, paddingHorizontal: 18 },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 120 },
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    gap: 10,
  },
  label: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14, marginTop: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
});
