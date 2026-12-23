import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../shared/theme/ThemeProvider';
import { Pill } from '../shared/ui/roomora/CanonicalUI';
import { Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { ALLERGEN_LABELS, FAVORITE_BASE_OPTIONS, FAVORITE_PROTEIN_OPTIONS } from '../utils/mealPlan';
import FoodPhoto from './FoodPhoto';

const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR');
const toggleIn = (list, value) => ((list || []).includes(value) ? list.filter((item) => item !== value) : [...(list || []), value]);

/**
 * Damak zevki: evde en çok ne yenir, yanında ne sever, neleri sevmez, alerjiler.
 * Sihirbazda ve "Yemek tercihlerim" ekranında aynı bileşen kullanılır.
 * Seçilen malzeme listede yerinde kalır (yukarı taşınmaz), sayfa zıplamaz.
 */
export default function TasteEditor({ prefs, update, ingredients = [], allergens, houseNote }) {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [query, setQuery] = useState('');

  const disliked = prefs.dislikedIngredientIds || [];
  const groups = useMemo(() => {
    const needle = fold(query).trim();
    const map = new Map();
    for (const item of ingredients) {
      if (needle && !fold(item.name).includes(needle)) continue;
      const aisle = item.aisle || 'Diğer';
      if (!map.has(aisle)) map.set(aisle, []);
      map.get(aisle).push(item);
    }
    return [...map.entries()];
  }, [ingredients, query]);
  const dislikedNames = ingredients.filter((item) => disliked.includes(item.id)).map((item) => item.name);

  return (
    <>
      {houseNote ? <Text style={styles.helperBox}>{houseNote}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.label}>Evde en çok ne yenir?</Text>
        <Text style={styles.helper}>Seçtiklerin haftada daha sık gelir; seçmediğin et ve balık yemekleri geri planda kalır.</Text>
        <View style={styles.grid}>
          {FAVORITE_PROTEIN_OPTIONS.map((option) => (
            <ChoiceTile
              key={option.id}
              styles={styles}
              theme={theme}
              option={option}
              active={(prefs.favoriteProteins || []).includes(option.id)}
              onPress={() => update({ favoriteProteins: toggleIn(prefs.favoriteProteins, option.id) })}
            />
          ))}
        </View>
        <Text style={[styles.label, styles.spaced]}>Yanında ne seversiniz?</Text>
        <View style={styles.grid}>
          {FAVORITE_BASE_OPTIONS.map((option) => (
            <ChoiceTile
              key={option.id}
              styles={styles}
              theme={theme}
              option={option}
              active={(prefs.favoriteBases || []).includes(option.id)}
              onPress={() => update({ favoriteBases: toggleIn(prefs.favoriteBases, option.id) })}
            />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Sevmediklerin</Text>
          <Text style={styles.count}>{disliked.length ? `${disliked.length} seçili` : ''}</Text>
        </View>
        <Text style={styles.helper} numberOfLines={2}>
          {dislikedNames.length ? dislikedNames.join(', ') : 'Bunları içeren yemekler hiç önerilmez. Dokunarak seç, tekrar dokunarak kaldır.'}
        </Text>
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={18} color={theme.colors.text.secondary} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Malzeme ara (örn. patlıcan)"
            placeholderTextColor={theme.colors.text.disabled}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Aramayı temizle">
              <Ionicons name="close-circle" size={18} color={theme.colors.text.secondary} />
            </TouchableOpacity>
          ) : null}
        </View>
        {groups.length === 0 ? <Text style={styles.helper}>Bu adla malzeme yok.</Text> : null}
        {groups.map(([aisle, items]) => (
          <View key={aisle} style={styles.group}>
            <Text style={styles.aisle}>{aisle}</Text>
            <View style={styles.pills}>
              {items.map((item) => (
                <Pill
                  key={item.id}
                  label={item.name}
                  active={disliked.includes(item.id)}
                  onPress={() => update({ dislikedIngredientIds: toggleIn(disliked, item.id) })}
                />
              ))}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Alerji / intolerans</Text>
        <View style={styles.pills}>
          {(allergens || Object.keys(ALLERGEN_LABELS)).map((id) => (
            <Pill key={id} label={ALLERGEN_LABELS[id] || id} active={(prefs.allergens || []).includes(id)} onPress={() => update({ allergens: toggleIn(prefs.allergens, id) })} />
          ))}
        </View>
      </View>
    </>
  );
}

function ChoiceTile({ styles, theme, option, active, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.tile, active && styles.tileActive]}
      onPress={onPress}
      activeOpacity={0.86}
      accessibilityLabel={option.label}
      accessibilityState={{ selected: active }}
    >
      <FoodPhoto id={option.id} emoji={option.emoji} style={styles.tilePhoto} />
      <Text style={[styles.tileText, active && styles.tileTextActive]} numberOfLines={2}>{option.label}</Text>
      {active ? (
        <View style={styles.tileCheck}>
          <Ionicons name="checkmark" size={12} color={theme.colors.text.onPrimary} />
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    gap: 10,
  },
  helperBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
    color: theme.colors.primary[800],
    fontFamily: theme.typography.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  label: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14, marginTop: 2 },
  spaced: { marginTop: 8 },
  helper: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  count: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: '31.5%',
    minHeight: 76,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.neutral[200],
    backgroundColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileActive: { borderColor: theme.colors.primary[600], backgroundColor: theme.colors.primary[50] },
  tilePhoto: { width: 48, height: 48, borderRadius: 24 },
  tileText: { textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 12, lineHeight: 15 },
  tileTextActive: { color: theme.colors.primary[800], fontFamily: theme.typography.semibold },
  tileCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary[600],
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    backgroundColor: theme.colors.background,
  },
  input: { flex: 1, paddingVertical: 10, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 14 },
  group: { gap: 6 },
  aisle: { color: theme.colors.text.secondary, fontFamily: theme.typography.semibold, fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
