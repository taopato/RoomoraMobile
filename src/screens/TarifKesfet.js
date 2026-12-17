import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill } from '../shared/ui/roomora/CanonicalUI';
import { Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { CUISINE_OPTIONS, cuisineOf, METHOD_LABELS, TYPE_OPTIONS, waitLabel } from '../utils/mealPlan';

const METHOD_FILTERS = ['airfryer', 'thermomix', 'duduklu', 'firin'];

/** Tüm tarifler: mutfak, tür ve yapılışa (airfryer, Thermomix…) göre süzülür. */
export default function TarifKesfet({ navigation, route }) {
  const params = route?.params || {};
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [cuisine, setCuisine] = useState(params.cuisine || '');
  const [type, setType] = useState(params.type || '');
  const [method, setMethod] = useState(params.method || '');
  const [query, setQuery] = useState('');
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  const load = async () => {
    const current = ++requestId.current;
    setLoading(true);
    setError(false);
    try {
      const response = await mealPlansApi.recipes({
        cuisine: cuisine || undefined,
        type: type || undefined,
        method: method || undefined,
        query: query.trim() || undefined,
      });
      if (current === requestId.current) setRecipes(response.data.recipes || []);
    } catch {
      if (current === requestId.current) setError(true);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [cuisine, type, method, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const header = (
    <>
      <PageHeader title="Tarifler" subtitle="Mutfağa, türe ya da aletine göre bul" onBack={() => navigation.goBack()} />
      <View style={styles.inputWrap}>
        <Ionicons name="search" size={18} color={theme.colors.text.secondary} />
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Tarif ya da malzeme ara" placeholderTextColor={theme.colors.text.disabled} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Pill label="Tüm mutfaklar" active={!cuisine} onPress={() => setCuisine('')} />
        {CUISINE_OPTIONS.map((option) => (
          <Pill key={option.id} label={`${option.emoji} ${option.label}`} active={cuisine === option.id} onPress={() => setCuisine(cuisine === option.id ? '' : option.id)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Pill label="Her tür" active={!type} onPress={() => setType('')} />
        {TYPE_OPTIONS.map((option) => (
          <Pill key={option.id} label={option.label} active={type === option.id} onPress={() => setType(type === option.id ? '' : option.id)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {METHOD_FILTERS.map((id) => (
          <Pill key={id} label={METHOD_LABELS[id]} active={method === id} onPress={() => setMethod(method === id ? '' : id)} />
        ))}
      </ScrollView>
      {!loading && !error ? <Text style={styles.count}>{`${recipes.length} tarif`}</Text> : null}
      {loading && !recipes.length ? <LoadingState /> : null}
      {error ? <ErrorState onRetry={load} /> : null}
    </>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={error ? [] : recipes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const info = cuisineOf(item.cuisine);
          const wait = waitLabel(item.waitHours);
          const extra = (item.methods || []).filter((m) => m !== 'ocak' && m !== 'firin').map((m) => METHOD_LABELS[m]);
          return (
            <TouchableOpacity
              style={styles.item}
              onPress={() => navigation.navigate('TarifDetayi', { recipeId: item.id, servings: 2, recipe: { id: item.id, name: item.name } })}
              activeOpacity={0.86}
            >
              <View style={[styles.art, { backgroundColor: `${info.color}1A` }]}><Text style={styles.emoji}>{info.emoji}</Text></View>
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>{`${item.name}${item.liked ? ' ♥' : ''}`}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[`${item.minutes} dk`, wait, item.difficulty !== 'kolay' ? 'orta zorluk' : null, item.vegetarian ? 'vejetaryen' : null, extra.length ? extra.join(', ') : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.text.secondary} />
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 },
  flex: { flex: 1 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingHorizontal: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  input: { flex: 1, paddingVertical: 10, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15 },
  row: { gap: 8, paddingVertical: 4, paddingRight: 8, marginTop: 6 },
  count: { marginTop: 10, marginBottom: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 10, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  art: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  name: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  meta: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
});
