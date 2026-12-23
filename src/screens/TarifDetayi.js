import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { PageHeader, Pill } from '../shared/ui/roomora/CanonicalUI';
import { Text, TouchableOpacity } from '../shared/i18n';
import { cuisineOf, METHOD_ICONS, METHOD_LABELS, scaleAmount, waitLabel } from '../utils/mealPlan';
import FoodPhoto, { hasFoodPhoto } from '../components/FoodPhoto';

/**
 * Tarif kartı. Malzemeler ve adımlar sunucudan kişi sayısına ve yapılışa (ocak, fırın, airfryer, Thermomix…)
 * göre ev ölçüleriyle gelir. Sunucuya ulaşılamazsa plandaki kart gösterilir.
 */
export default function TarifDetayi({ navigation, route }) {
  const params = route?.params || {};
  const recipeId = params.recipeId || params.recipe?.id;
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [servings, setServings] = useState(Math.max(1, Number(params.servings) || 2));
  const [method, setMethod] = useState(params.recipe?.method || null);
  const [card, setCard] = useState(null);
  const [sideCard, setSideCard] = useState(null);
  const [liked, setLiked] = useState(null);
  const [loading, setLoading] = useState(!!recipeId);
  const [offline, setOffline] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!recipeId) return undefined;
    const current = ++requestId.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [main, side] = await Promise.all([
          mealPlansApi.recipe(recipeId, servings, method || undefined),
          params.side?.id ? mealPlansApi.recipe(params.side.id, servings).catch(() => null) : Promise.resolve(null),
        ]);
        if (current !== requestId.current) return;
        setCard(main.data.card);
        setSideCard(side?.data?.card || null);
        setLiked(main.data.liked ? 'like' : main.data.disliked ? 'dislike' : null);
        if (!method) setMethod(main.data.card.method);
        setOffline(false);
      } catch {
        if (current === requestId.current) setOffline(true);
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    }, card ? 250 : 0);
    return () => clearTimeout(timer);
  }, [recipeId, servings, method]); // eslint-disable-line react-hooks/exhaustive-deps

  const rate = async (answer) => {
    const previous = liked;
    const next = liked === answer ? 'clear' : answer;
    setLiked(next === 'clear' ? null : next);
    try {
      await mealPlansApi.answerQuiz({ [recipeId]: next });
    } catch {
      setLiked(previous);
    }
  };

  // Sunucu kartı yoksa plandaki (eski) kart, miktarlar yerelde ölçeklenir.
  const fallback = !card && params.recipe ? params.recipe : null;
  const shown = card || fallback;

  if (!shown && !loading) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}><PageHeader title="Tarif" onBack={() => navigation.goBack()} /></View>
      </View>
    );
  }

  const cuisine = shown?.cuisine ? cuisineOf(shown.cuisine) : null;
  const wait = waitLabel(shown?.waitHours);

  const renderRecipe = (recipe, compact, serverAmounts) => (
    <>
      <Text style={styles.sectionTitle}>{compact ? `Yanında: ${recipe.name}` : 'Malzemeler'}</Text>
      <View style={styles.card}>
        {(recipe.items || []).map((item) => (
          <View key={item.ingredientId} style={styles.itemRow}>
            <View style={styles.flex}>
              <Text style={styles.itemName}>{item.name}</Text>
              {item.optional || item.note ? (
                <Text style={styles.itemNote}>{[item.note, item.optional ? 'isteğe bağlı' : null].filter(Boolean).join(' · ')}</Text>
              ) : null}
            </View>
            <Text style={styles.itemAmount}>{serverAmounts ? item.amount : scaleAmount(item, servings)}</Text>
          </View>
        ))}
      </View>
      {(recipe.steps || []).length ? (
        <>
          <Text style={styles.sectionTitle}>{compact ? 'Hazırlanışı' : 'Yapılışı'}</Text>
          {recipe.steps.map((step, index) => (
            <View key={`${recipe.id}-${index}`} style={styles.stepRow}>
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
        <PageHeader title={shown?.name || 'Tarif'} onBack={() => navigation.goBack()} />

        {shown ? (
          <>
            {hasFoodPhoto(shown.id || recipeId) ? <FoodPhoto id={shown.id || recipeId} style={styles.photo} /> : null}
            <View style={styles.metaRow}>
              {cuisine ? <Meta styles={styles} theme={theme} emoji={cuisine.emoji} text={cuisine.label} /> : null}
              <Meta styles={styles} theme={theme} icon="time-outline" text={`${shown.minutes} dk`} />
              {shown.difficulty && shown.difficulty !== 'kolay' ? <Meta styles={styles} theme={theme} icon="speedometer-outline" text={shown.difficulty === 'orta' ? 'Orta zorluk' : 'Zor'} /> : null}
              {shown.kcalPerPortion ? <Meta styles={styles} theme={theme} icon="flame-outline" text={`${Math.round(shown.kcalPerPortion)} kcal`} /> : null}
              {shown.costPerPortion ? <Meta styles={styles} theme={theme} icon="pricetag-outline" text={`~${Math.round(shown.costPerPortion)} TL/kişi`} /> : null}
            </View>

            {shown.soak ? (
              <View style={styles.note}>
                <Ionicons name="water-outline" size={18} color={theme.colors.primary[700]} />
                <Text style={styles.noteText}>Bakliyatı bir gece önceden ıslatmayı unutma.</Text>
              </View>
            ) : null}
            {wait ? (
              <View style={styles.note}>
                <Ionicons name="snow-outline" size={18} color={theme.colors.primary[700]} />
                <Text style={styles.noteText}>{`Servisten önce ${wait} gerekir; erken başla.`}</Text>
              </View>
            ) : null}

            {(card?.methods || []).length > 1 ? (
              <>
                <Text style={styles.label}>Nasıl pişireceksin?</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
                  {card.methods.map((option) => (
                    <Pill
                      key={option.id}
                      icon={METHOD_ICONS[option.id]}
                      label={`${METHOD_LABELS[option.id] || option.label} · ${option.minutes} dk`}
                      active={method === option.id}
                      onPress={() => setMethod(option.id)}
                    />
                  ))}
                </ScrollView>
              </>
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
            {loading && card ? <ActivityIndicator style={styles.spinner} color={theme.colors.primary[600]} /> : null}
            {offline && fallback ? (
              <Text style={styles.offline}>Güncel tarif alınamadı; plandaki tarif gösteriliyor.</Text>
            ) : null}

            {renderRecipe(shown, false, !!card)}
            {sideCard ? renderRecipe(sideCard, true, true) : params.side ? renderRecipe(params.side, true, false) : null}

            {recipeId && card ? (
              <View style={styles.rateBox}>
                <Text style={styles.rateTitle}>Bu tarifi sevdin mi?</Text>
                <Text style={styles.rateHint}>Sevdiklerin planlarda daha sık çıkar, sevmediklerin hiç çıkmaz.</Text>
                <View style={styles.rateRow}>
                  <TouchableOpacity style={[styles.rateButton, liked === 'like' && styles.rateLike]} onPress={() => rate('like')} accessibilityLabel="Sevdim">
                    <Ionicons name={liked === 'like' ? 'heart' : 'heart-outline'} size={18} color={liked === 'like' ? theme.colors.text.onPrimary : theme.colors.primary[700]} />
                    <Text style={[styles.rateText, liked === 'like' && styles.rateTextActive]}>Sevdim</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.rateButton, liked === 'dislike' && styles.rateDislike]} onPress={() => rate('dislike')} accessibilityLabel="Bana göre değil">
                    <Ionicons name="thumbs-down-outline" size={18} color={liked === 'dislike' ? theme.colors.text.onPrimary : theme.colors.text.secondary} />
                    <Text style={[styles.rateText, liked === 'dislike' && styles.rateTextActive]}>Bana göre değil</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <ActivityIndicator style={styles.spinner} color={theme.colors.primary[600]} />
        )}
      </ScrollView>
    </View>
  );
}

function Meta({ styles, theme, icon, emoji, text }) {
  return (
    <View style={styles.metaItem}>
      {emoji ? <Text style={styles.metaEmoji}>{emoji}</Text> : <Ionicons name={icon} size={15} color={theme.colors.text.secondary} />}
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 },
  flex: { flex: 1 },
  photo: { width: '100%', height: 190, marginTop: 8, marginBottom: 4, borderRadius: theme.radius.lg },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaEmoji: { fontSize: 14 },
  metaText: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  note: { flexDirection: 'row', gap: 8, marginTop: 12, padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.primary[50] },
  noteText: { flex: 1, color: theme.colors.primary[800], fontFamily: theme.typography.medium, fontSize: 13 },
  label: { marginTop: 16, marginBottom: 8, color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  pills: { gap: 8, paddingRight: 8 },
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
  spinner: { marginTop: 12 },
  offline: { marginTop: 10, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  sectionTitle: { marginTop: 20, marginBottom: 8, color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  card: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200], paddingHorizontal: 14 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.neutral[100] },
  itemName: { color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 14 },
  itemNote: { marginTop: 1, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  itemAmount: { maxWidth: '50%', textAlign: 'right', color: theme.colors.text.secondary, fontFamily: theme.typography.semibold, fontSize: 14 },
  stepRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  stepNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[600] },
  stepNumberText: { color: theme.colors.text.onPrimary, fontFamily: theme.typography.bold, fontSize: 13 },
  stepText: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.regular, fontSize: 15, lineHeight: 22 },
  rateBox: { marginTop: 18, padding: 14, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  rateTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  rateHint: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  rateRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  rateButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  rateLike: { backgroundColor: theme.colors.primary[600], borderColor: theme.colors.primary[600] },
  rateDislike: { backgroundColor: theme.colors.neutral[500], borderColor: theme.colors.neutral[500] },
  rateText: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 13 },
  rateTextActive: { color: theme.colors.text.onPrimary },
});
