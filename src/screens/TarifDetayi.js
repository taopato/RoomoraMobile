import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../shared/theme/ThemeProvider';
import { PageHeader } from '../shared/ui/roomora/CanonicalUI';
import { Text, TouchableOpacity } from '../shared/i18n';
import { scaleAmount } from '../utils/mealPlan';

export default function TarifDetayi({ navigation, route }) {
  const { recipe, side, servings: initialServings } = route?.params || {};
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [servings, setServings] = useState(Math.max(1, Number(initialServings) || 1));

  if (!recipe) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}><PageHeader title="Tarif" onBack={() => navigation.goBack()} /></View>
      </View>
    );
  }

  const renderRecipe = (card, compact) => (
    <>
      <Text style={styles.sectionTitle}>{compact ? `Yanında: ${card.name}` : 'Malzemeler'}</Text>
      <View style={styles.card}>
        {(card.items || []).map((item) => (
          <View key={item.ingredientId} style={styles.itemRow}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemAmount}>{scaleAmount(item, servings)}</Text>
          </View>
        ))}
      </View>
      {(card.steps || []).length ? (
        <>
          <Text style={styles.sectionTitle}>{compact ? 'Hazırlanışı' : 'Yapılışı'}</Text>
          {card.steps.map((step, index) => (
            <View key={`${card.id}-${index}`} style={styles.stepRow}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </>
      ) : null}
    </>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader title={recipe.name} onBack={() => navigation.goBack()} />

        <View style={styles.metaRow}>
          <Meta styles={styles} theme={theme} icon="time-outline" text={`${recipe.minutes} dk`} />
          {recipe.proteinPerPortion ? <Meta styles={styles} theme={theme} icon="barbell-outline" text={`${Math.round(recipe.proteinPerPortion)} g protein`} /> : null}
          {recipe.kcalPerPortion ? <Meta styles={styles} theme={theme} icon="flame-outline" text={`${Math.round(recipe.kcalPerPortion)} kcal`} /> : null}
          {recipe.costPerPortion ? <Meta styles={styles} theme={theme} icon="pricetag-outline" text={`~${Math.round(recipe.costPerPortion)} TL/kişi`} /> : null}
        </View>

        {recipe.soak ? (
          <View style={styles.note}>
            <Ionicons name="water-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.noteText}>Bakliyatı bir gece önceden ıslatmayı unutma.</Text>
          </View>
        ) : null}

        <View style={styles.servings}>
          <Text style={styles.servingsLabel}>Kişi sayısı</Text>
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

        {renderRecipe(recipe, false)}
        {side ? renderRecipe(side, true) : null}
      </ScrollView>
    </View>
  );
}

function Meta({ styles, theme, icon, text }) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={15} color={theme.colors.text.secondary} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  note: { flexDirection: 'row', gap: 8, marginTop: 12, padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.primary[50] },
  noteText: { flex: 1, color: theme.colors.primary[800], fontFamily: theme.typography.medium, fontSize: 13 },
  servings: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    padding: 12,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  servingsLabel: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepperButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  stepperValue: { minWidth: 20, textAlign: 'center', color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  sectionTitle: { marginTop: 20, marginBottom: 8, color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  card: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200], paddingHorizontal: 14 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.neutral[100] },
  itemName: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 14 },
  itemAmount: { color: theme.colors.text.secondary, fontFamily: theme.typography.semibold, fontSize: 14 },
  stepRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  stepNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[600] },
  stepNumberText: { color: theme.colors.text.onPrimary, fontFamily: theme.typography.bold, fontSize: 13 },
  stepText: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15, lineHeight: 22 },
});
