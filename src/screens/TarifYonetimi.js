import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealCatalogApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { cuisineOf, TYPE_OPTIONS } from '../utils/mealPlan';
import FoodPhoto from '../components/FoodPhoto';

const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR');

/** Yönetici: veritabanındaki tarif ve malzemeler. */
export default function TarifYonetimi({ navigation }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [tab, setTab] = useState('recipes');
  const [recipes, setRecipes] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [recipeResponse, ingredientResponse] = await Promise.all([mealCatalogApi.recipes(), mealCatalogApi.ingredients()]);
      setRecipes(recipeResponse.data || []);
      setIngredients(ingredientResponse.data || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const needle = fold(query).trim();
  const data = (tab === 'recipes' ? recipes : ingredients).filter((item) => !needle || fold(item.name).includes(needle) || item.id.includes(needle));
  const typeLabel = (id) => TYPE_OPTIONS.find((item) => item.id === id)?.label || id;

  const header = (
    <>
      <PageHeader title="Tarif Yönetimi" subtitle={`${recipes.filter((r) => r.isActive).length} tarif · ${ingredients.length} malzeme`} onBack={() => navigation.goBack()} />
      <View style={styles.row}>
        <Pill label="Tarifler" active={tab === 'recipes'} onPress={() => setTab('recipes')} />
        <Pill label="Malzemeler" active={tab === 'ingredients'} onPress={() => setTab('ingredients')} />
      </View>
      <View style={styles.inputWrap}>
        <Ionicons name="search" size={18} color={theme.colors.text.secondary} />
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Ara" placeholderTextColor={theme.colors.text.disabled} />
      </View>
      <View style={styles.cta}>
        <PrimaryButton
          label={tab === 'recipes' ? 'Yeni tarif ekle' : 'Yeni malzeme ekle'}
          icon="add"
          onPress={() => navigation.navigate(tab === 'recipes' ? 'TarifDuzenle' : 'MalzemeDuzenle', {})}
        />
      </View>
      {loading ? <LoadingState /> : error ? <ErrorState onRetry={load} /> : null}
    </>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={loading || error ? [] : data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (tab === 'recipes' ? (
          <TouchableOpacity style={[styles.item, !item.isActive && styles.inactive]} onPress={() => navigation.navigate('TarifDuzenle', { id: item.id })}>
            <FoodPhoto id={item.id} emoji={cuisineOf(item.cuisine).emoji} color={cuisineOf(item.cuisine).color} emojiSize={20} style={styles.art} />
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta}>
                {[typeLabel(item.type), `${item.minutes} dk`, `${item.items} malzeme`, item.source === 'admin' ? 'elle eklendi' : null, !item.isActive ? 'pasif' : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {item.broken ? <Ionicons name="warning" size={18} color="#b45309" /> : <Ionicons name="chevron-forward" size={18} color={theme.colors.text.secondary} />}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.item, !item.isActive && styles.inactive]} onPress={() => navigation.navigate('MalzemeDuzenle', { id: item.id })}>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta}>{`${item.aisle} · ${Number(item.price).toLocaleString('tr-TR')} TL/${item.unit}${item.staple ? ' · evde bulunur' : ''}`}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.text.secondary} />
          </TouchableOpacity>
        ))}
      />
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingHorizontal: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  input: { flex: 1, paddingVertical: 10, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15 },
  cta: { marginTop: 10, marginBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, padding: 12, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  inactive: { opacity: 0.5 },
  art: { width: 40, height: 40, borderRadius: 10 },
  name: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  meta: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
});
