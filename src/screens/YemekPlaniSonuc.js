import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, money, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Alert, Text, TouchableOpacity } from '../shared/i18n';
import {
  buildLocks,
  MEAL_LABELS,
  marketLabel,
  mergeWeek,
  shoppingListText,
  weekRangeLabel,
} from '../utils/mealPlan';
import FoodPhoto, { hasFoodPhoto } from '../components/FoodPhoto';

const TABS = [
  { id: 'menu', label: 'Menü', icon: 'restaurant-outline' },
  { id: 'list', label: 'Alışveriş', icon: 'cart-outline' },
  { id: 'markets', label: 'Marketler', icon: 'storefront-outline' },
];

const requestFromSaved = (dto) => ({
  scope: dto.scope,
  houseId: dto.houseId || undefined,
  participantUserIds: dto.scope === 'house' ? (dto.participants || []).map((item) => item.userId) : undefined,
  servings: dto.servings || dto.plan?.servings,
  weekStart: dto.weekStart,
  preferences: dto.preferences,
  savePreferences: false,
  linkHousePlan: true,
  seed: dto.plan?.seed,
});

export default function YemekPlaniSonuc({ navigation, route }) {
  const params = route?.params || {};
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const me = Number(user?.id);

  const [loading, setLoading] = useState(!params.result);
  const [loadError, setLoadError] = useState(false);
  const [saved, setSaved] = useState(null);
  const [request, setRequest] = useState(params.request || null);
  const [plan, setPlan] = useState(params.result?.plan || null);
  const [participants, setParticipants] = useState(params.result?.participants || []);
  const [housePlan, setHousePlan] = useState(params.result?.housePlan || null);
  const [dirty, setDirty] = useState(!params.planId);
  const [tab, setTab] = useState('menu');
  const [busy, setBusy] = useState(null);
  const [avoid, setAvoid] = useState({});
  const [userLocks, setUserLocks] = useState({});
  const [checked, setChecked] = useState({});

  const applySaved = useCallback((dto) => {
    setSaved(dto);
    setPlan(dto.plan);
    setParticipants(dto.participants || []);
    setRequest(requestFromSaved(dto));
    setUserLocks(Object.fromEntries((dto.plan?.slots || []).filter((slot) => slot.locked).map((slot) => [slot.key, true])));
    setDirty(false);
  }, []);

  const load = useCallback(async () => {
    if (!params.planId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const response = await mealPlansApi.get(params.planId);
      applySaved(response.data);
      if (response.data.scope === 'personal' && response.data.houseId) {
        const week = await mealPlansApi.week(response.data.houseId, response.data.weekStart);
        setHousePlan(week.data?.includesMe ? week.data?.house || null : null);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [applySaved, params.planId]);

  useEffect(() => { load(); }, [load]);

  const isHouse = (saved?.scope || request?.scope) === 'house';
  const title = isHouse ? 'Ev menüsü' : 'Kişisel plan';
  const weekStart = saved?.weekStart || request?.weekStart || params.result?.weekStart;

  const days = useMemo(() => {
    if (!plan) return [];
    const own = { id: saved?.id, plan, participants };
    return isHouse ? mergeWeek(null, own, true) : mergeWeek(own, housePlan, true);
  }, [plan, participants, housePlan, isHouse, saved?.id]);

  const regenerate = async (locks, nextAvoid, seed) => {
    const body = { ...request, locks, avoid: nextAvoid, seed, savePreferences: false };
    const response = await mealPlansApi.generate(body);
    setPlan(response.data.plan);
    setRequest({ ...request, seed: response.data.plan.seed });
    if (response.data.housePlan !== undefined) setHousePlan(response.data.housePlan || null);
    setDirty(true);
  };

  const swapSlot = async (slot) => {
    if (busy) return;
    const nextAvoid = { ...avoid, [slot.key]: [...(avoid[slot.key] || []), slot.recipeId] };
    setBusy(slot.key);
    try {
      await regenerate(buildLocks(plan.slots, slot.key), nextAvoid, plan.seed);
      setAvoid(nextAvoid);
      setUserLocks((current) => ({ ...current, [slot.key]: false }));
    } catch (error) {
      Alert.alert('Değiştirilemedi', error?.response?.data?.message || 'Bu öğün için başka uygun tarif kalmamış olabilir.');
    } finally {
      setBusy(null);
    }
  };

  const regenerateAll = async () => {
    if (busy) return;
    setBusy('all');
    try {
      const locks = buildLocks(plan.slots.filter((slot) => userLocks[slot.key]));
      await regenerate(locks, avoid, undefined);
    } catch (error) {
      Alert.alert('Yenilenemedi', error?.response?.data?.message || 'Lütfen tekrar dene.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    try {
      const cooks = isHouse ? Object.fromEntries(plan.slots.map((slot) => [slot.key, slot.cookUserId ?? null])) : undefined;
      const response = await mealPlansApi.save({ ...request, locks: buildLocks(plan.slots), seed: plan.seed, cooks, savePreferences: false });
      applySaved(response.data);
      Alert.alert('Plan kaydedildi', isHouse
        ? 'Ev arkadaşların menüyü görebilir. Alışveriş listesini Ev Notları\'na da ekleyebilirsin.'
        : 'Planın bu hafta için kaydedildi.');
    } catch (error) {
      Alert.alert('Kaydedilemedi', error?.response?.data?.message || 'Lütfen tekrar dene.');
    } finally {
      setBusy(null);
    }
  };

  const chooseCook = (slot) => {
    if (!isHouse) return;
    const apply = async (userId) => {
      if (!saved?.id || dirty) {
        setPlan({ ...plan, slots: plan.slots.map((item) => (item.key === slot.key ? { ...item, cookUserId: userId } : item)) });
        setDirty(true);
        return;
      }
      try {
        const response = await mealPlansApi.setCook(saved.id, slot.key, userId);
        applySaved(response.data);
      } catch (error) {
        Alert.alert('Değiştirilemedi', error?.response?.data?.message || 'Lütfen tekrar dene.');
      }
    };
    Alert.alert('Kim pişirecek?', `${MEAL_LABELS[slot.meal]} · ${slot.recipe?.name || ''}`, [
      ...participants.map((person) => ({ text: person.userId === me ? `${person.name} (ben)` : person.name, onPress: () => apply(person.userId) })),
      { text: 'Belirtme', onPress: () => apply(null) },
      { text: 'Vazgeç', style: 'cancel' },
    ]);
  };

  const shareList = async () => {
    const label = `${title} · ${weekRangeLabel(weekStart)}`;
    try {
      await Share.share({ message: shoppingListText(plan, label) });
    } catch {
      // Kullanıcı paylaşımı kapattı.
    }
  };

  const exportNotes = async () => {
    if (!saved?.id) return;
    setBusy('notes');
    try {
      const response = await mealPlansApi.exportToNotes(saved.id);
      Alert.alert(
        response.data.created ? 'Ev Notları\'na eklendi' : 'Liste zaten Ev Notları\'nda',
        `"${response.data.title}" listesinden ev arkadaşlarınla birlikte işaretleyebilirsiniz.`,
        [{ text: 'Tamam' }, { text: 'Notları Aç', onPress: () => navigation.navigate('MainTabs', { screen: 'Notlar' }) }],
      );
      setSaved({ ...saved, notesSectionId: response.data.sectionId });
    } catch (error) {
      Alert.alert('Eklenemedi', error?.response?.data?.message || 'Lütfen tekrar dene.');
    } finally {
      setBusy(null);
    }
  };

  const remove = () => {
    if (!saved?.id) return;
    Alert.alert('Planı sil', 'Bu haftanın planı silinsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await mealPlansApi.remove(saved.id);
            navigation.goBack();
          } catch (error) {
            Alert.alert('Silinemedi', error?.response?.data?.message || 'Lütfen tekrar dene.');
          }
        },
      },
    ]);
  };

  if (loading || loadError || !plan) {
    return (
      <View style={styles.screen}>
        <View style={styles.headerWrap}><PageHeader title="Haftalık Menü" onBack={() => navigation.goBack()} /></View>
        {loadError || (!loading && !plan) ? <ErrorState onRetry={load} /> : <LoadingState label="Plan yükleniyor..." />}
      </View>
    );
  }

  const buyable = (plan.shopping || []).filter((line) => !line.staple);
  const staples = (plan.shopping || []).filter((line) => line.staple);
  const best = plan.bestMarket;
  const overBudget = plan.weeklyBudget && plan.estimatedTotal > plan.weeklyBudget;
  const ownSlots = plan.slots.length;

  const renderMenu = () => (
    <>
      {(plan.notes || []).map((note) => (
        <View key={note} style={styles.note}>
          <Ionicons name="information-circle-outline" size={18} color={theme.colors.primary[700]} />
          <Text style={styles.noteText}>{note}</Text>
        </View>
      ))}
      {days.map((group) => (
        <View key={group.day} style={styles.dayBlock}>
          <Text style={styles.dayName}>{group.name}</Text>
          {group.meals.map((row) => {
            const readOnly = row.source === 'house' && !isHouse;
            const locked = !!userLocks[row.key];
            return (
              <TouchableOpacity
                key={`${row.source}-${row.key}`}
                style={[styles.mealCard, readOnly && styles.mealCardMuted]}
                onPress={() => row.recipe && navigation.navigate('TarifDetayi', { recipe: row.recipe, side: row.side, servings: row.servings })}
                activeOpacity={0.88}
              >
                <View style={styles.mealHead}>
                  <View style={styles.mealInfo}>
                    <View style={styles.mealTop}>
                      <Text style={styles.mealLabel}>{MEAL_LABELS[row.meal]}</Text>
                      {readOnly ? <Badge styles={styles} text="Ev menüsünde" tone="info" /> : null}
                      {row.leftover ? <Badge styles={styles} text="Dünden kalan" tone="success" /> : null}
                      {locked ? <Badge styles={styles} text="Kilitli" tone="neutral" /> : null}
                    </View>
                    <Text style={styles.mealName}>{row.recipe?.name || 'Tarif'}</Text>
                    {row.side ? <Text style={styles.mealSide}>{`+ ${row.side.name}`}</Text> : null}
                    <View style={styles.mealMeta}>
                      {!row.leftover ? <Meta styles={styles} theme={theme} icon="time-outline" text={`${row.recipe?.minutes || 0} dk`} /> : null}
                      {row.recipe?.costPerPortion ? <Meta styles={styles} theme={theme} icon="pricetag-outline" text={`~${Math.round(row.recipe.costPerPortion)} TL/kişi`} /> : null}
                      {row.recipe?.proteinPerPortion ? <Meta styles={styles} theme={theme} icon="barbell-outline" text={`${Math.round(row.recipe.proteinPerPortion)} g protein`} /> : null}
                    </View>
                  </View>
                  {/* Fotoğrafı olmayan tarifte kart eskisi gibi kalır */}
                  {hasFoodPhoto(row.recipe?.id) ? <FoodPhoto id={row.recipe.id} style={styles.mealPhoto} /> : null}
                </View>
                {!readOnly ? (
                  <View style={styles.mealActions}>
                    {isHouse && !row.leftover && row.meal !== 'kahvalti' ? (
                      <TouchableOpacity style={styles.cookChip} onPress={() => chooseCook(row)}>
                        <Ionicons name="person-circle-outline" size={16} color={theme.colors.primary[700]} />
                        <Text style={styles.cookText}>{row.cookName ? `Pişiren: ${row.cookName.split(' ')[0]}` : 'Pişiren seç'}</Text>
                      </TouchableOpacity>
                    ) : <View style={{ flex: 1 }} />}
                    <TouchableOpacity
                      style={styles.iconButton}
                      onPress={() => setUserLocks((current) => ({ ...current, [row.key]: !current[row.key] }))}
                      accessibilityLabel={locked ? 'Kilidi aç' : 'Bu öğünü kilitle'}
                    >
                      <Ionicons name={locked ? 'lock-closed' : 'lock-open-outline'} size={18} color={theme.colors.text.secondary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconButton} onPress={() => swapSlot(row)} disabled={!!busy} accessibilityLabel="Bu öğünü değiştir">
                      {busy === row.key ? <ActivityIndicator size="small" color={theme.colors.primary[600]} /> : <Ionicons name="refresh" size={18} color={theme.colors.primary[700]} />}
                    </TouchableOpacity>
                  </View>
                ) : row.cookName ? (
                  <Text style={styles.mealSide}>{`Pişiren: ${row.cookName}`}</Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
      <TouchableOpacity style={styles.outlineButton} onPress={regenerateAll} disabled={!!busy}>
        {busy === 'all' ? <ActivityIndicator color={theme.colors.primary[700]} /> : <Ionicons name="shuffle" size={18} color={theme.colors.primary[700]} />}
        <Text style={styles.outlineButtonText}>Kilitli olmayanları yeniden öner</Text>
      </TouchableOpacity>
    </>
  );

  const renderList = () => {
    let aisle = null;
    return (
      <>
        <View style={styles.rowButtons}>
          <TouchableOpacity style={[styles.outlineButton, styles.flex]} onPress={shareList}>
            <Ionicons name="share-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.outlineButtonText}>Paylaş</Text>
          </TouchableOpacity>
          {saved?.id && saved?.houseId ? (
            <TouchableOpacity style={[styles.outlineButton, styles.flex]} onPress={exportNotes} disabled={busy === 'notes'}>
              {busy === 'notes' ? <ActivityIndicator color={theme.colors.primary[700]} /> : <Ionicons name="document-text-outline" size={18} color={theme.colors.primary[700]} />}
              <Text style={styles.outlineButtonText}>{saved.notesSectionId ? 'Ev Notları\'nda' : 'Ev Notları\'na ekle'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {!saved?.id && request?.houseId ? <Text style={styles.helper}>Ev Notları'na eklemek için önce planı kaydet.</Text> : null}
        {buyable.map((line) => {
          const header = line.aisle !== aisle ? (aisle = line.aisle) : null;
          const cost = best ? line.marketCosts?.[best.market] : null;
          const done = !!checked[line.ingredientId];
          return (
            <View key={line.ingredientId}>
              {header ? <Text style={styles.aisle}>{header}</Text> : null}
              <TouchableOpacity style={styles.listRow} onPress={() => setChecked({ ...checked, [line.ingredientId]: !done })} activeOpacity={0.85}>
                <Ionicons name={done ? 'checkbox' : 'square-outline'} size={22} color={done ? theme.colors.success[600] : theme.colors.neutral[400]} />
                <View style={styles.flex}>
                  <Text style={[styles.listName, done && styles.done]}>{line.name}</Text>
                  <Text style={styles.listHint} numberOfLines={2}>
                    {`${line.buy}${line.spare ? ` · artan ~${line.spare}` : ''}`}
                  </Text>
                </View>
                <Text style={styles.listCost}>{money(cost ?? line.estimatedCost)}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
        {staples.length ? (
          <View style={styles.note}>
            <Ionicons name="home-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.noteText}>{`Evde yoksa: ${staples.map((line) => line.name).join(', ')}`}</Text>
          </View>
        ) : null}
      </>
    );
  };

  const renderMarkets = () => (
    <>
      <View style={styles.note}>
        <Ionicons name={plan.priceSource === 'estimated' ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={18} color={theme.colors.primary[700]} />
        <Text style={styles.noteText}>
          {plan.priceSource === 'estimated'
            ? 'Fiyatlar tahmini. Konum seçersen yakındaki marketlerin güncel fiyatlarını kullanırız.'
            : `Fiyatlar TÜBİTAK Market Fiyatı verisinden${request?.preferences?.location?.label ? `, ${request.preferences.location.label} çevresi için` : ''}. Bulunamayan ürünlerde tahmini fiyat kullanıldı.`}
        </Text>
      </View>
      {plan.bestSplit ? (
        <View style={[styles.card, styles.splitCard]}>
          <Text style={styles.cardTitle}>{`İki markete böl: ${plan.bestSplit.markets.map(marketLabel).join(' + ')}`}</Text>
          <Text style={styles.cardValue}>{money(plan.bestSplit.total)}</Text>
          <Text style={styles.helper}>{`Tek markete göre ${money(plan.bestSplit.saving)} daha ucuz.`}</Text>
          {plan.bestSplit.markets.map((market) => {
            const names = buyable.filter((line) => plan.bestSplit.assignment?.[line.ingredientId] === market).map((line) => line.name);
            return names.length ? <Text key={market} style={styles.listHint}>{`${marketLabel(market)}: ${names.join(', ')}`}</Text> : null;
          })}
        </View>
      ) : null}
      {(plan.markets || []).map((market, index) => (
        <View key={market.market} style={styles.marketRow}>
          <View style={styles.flex}>
            <View style={styles.mealTop}>
              <Text style={styles.listName}>{market.label}</Text>
              {index === 0 ? <Badge styles={styles} text="En ucuz" tone="success" /> : null}
            </View>
            <Text style={styles.listHint}>
              {`${market.pricedLines}/${market.pricedLines + market.estimatedLines} ürün güncel fiyatlı${market.branchName ? ` · ${market.branchName}${market.branchDistanceMeters != null ? ` (${market.branchDistanceMeters < 1000 ? `${market.branchDistanceMeters} m` : `${(market.branchDistanceMeters / 1000).toFixed(1)} km`})` : ''}` : ''}`}
            </Text>
          </View>
          <Text style={styles.listCost}>{money(market.total)}</Text>
        </View>
      ))}
      {!(plan.markets || []).length ? <Text style={styles.helper}>Karşılaştırılacak market bulunamadı.</Text> : null}
    </>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader
          title={title}
          subtitle={`${weekRangeLabel(weekStart)} · ${plan.servings} kişi`}
          onBack={() => navigation.goBack()}
          rightIcon={saved?.id ? 'trash-outline' : undefined}
          onRightPress={remove}
        />

        <View style={styles.summary}>
          <View style={styles.flex}>
            <Text style={styles.summaryLabel}>{best ? `Tahmini market tutarı · ${best.label}` : 'Tahmini market tutarı'}</Text>
            <Text style={styles.summaryValue}>{money(plan.estimatedTotal)}</Text>
            <Text style={styles.summaryHint}>
              {`${ownSlots} öğün · kişi başı öğün ~${money(plan.estimatedTotal / Math.max(1, ownSlots * plan.servings))}`}
            </Text>
          </View>
          {plan.weeklyBudget ? (
            <View style={[styles.budgetBadge, overBudget && styles.budgetOver]}>
              <Text style={[styles.budgetText, overBudget && styles.budgetTextOver]}>
                {overBudget ? 'Bütçe aşıldı' : 'Bütçe içinde'}
              </Text>
              <Text style={[styles.budgetText, overBudget && styles.budgetTextOver]}>{money(plan.weeklyBudget)}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.tabs}>
          {TABS.map((item) => (
            <Pill key={item.id} icon={item.icon} label={item.label} active={tab === item.id} onPress={() => setTab(item.id)} />
          ))}
        </View>

        {tab === 'menu' ? renderMenu() : tab === 'list' ? renderList() : renderMarkets()}
      </ScrollView>

      {dirty ? (
        <View style={styles.footer}>
          <PrimaryButton
            label={busy === 'save' ? 'Kaydediliyor...' : saved?.id ? 'Değişiklikleri Kaydet' : isHouse ? 'Ev Menüsünü Kaydet' : 'Planı Kaydet'}
            icon="checkmark"
            onPress={save}
            disabled={!!busy}
          />
        </View>
      ) : null}
    </View>
  );
}

function Badge({ styles, text, tone }) {
  return (
    <View style={[styles.badge, styles[`badge_${tone}`]]}>
      <Text style={[styles.badgeText, styles[`badgeText_${tone}`]]}>{text}</Text>
    </View>
  );
}

function Meta({ styles, theme, icon, text }) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={13} color={theme.colors.text.secondary} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  headerWrap: { paddingTop: insets.top + 6, paddingHorizontal: 18 },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 120 },
  flex: { flex: 1 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    padding: 16,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary[900],
  },
  summaryLabel: { color: theme.colors.balanceHero.muted, fontFamily: theme.typography.medium, fontSize: 12 },
  summaryValue: { color: theme.colors.text.onPrimary, fontFamily: theme.typography.extrabold, fontSize: 26, marginTop: 2 },
  summaryHint: { color: theme.colors.balanceHero.muted, fontFamily: theme.typography.regular, fontSize: 12, marginTop: 2 },
  budgetBadge: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: theme.radius.md, backgroundColor: theme.colors.success[50], alignItems: 'center' },
  budgetOver: { backgroundColor: theme.colors.error[50] },
  budgetText: { color: theme.colors.success[700], fontFamily: theme.typography.bold, fontSize: 12 },
  budgetTextOver: { color: theme.colors.error[700] },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 4 },
  note: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
  },
  noteText: { flex: 1, color: theme.colors.primary[800], fontFamily: theme.typography.medium, fontSize: 13, lineHeight: 18 },
  helper: { marginTop: 6, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  dayBlock: { marginTop: 16, gap: 8 },
  dayName: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  mealCard: {
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    gap: 4,
  },
  mealCardMuted: { backgroundColor: theme.colors.neutral[50] },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mealInfo: { flex: 1, gap: 4 },
  mealPhoto: { width: 68, height: 68, borderRadius: 12 },
  mealTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  mealLabel: { color: theme.colors.primary[700], fontFamily: theme.typography.bold, fontSize: 12, textTransform: 'uppercase' },
  mealName: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  mealSide: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  mealMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  mealActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  cookChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  cookText: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 13 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.neutral[100],
  },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badge_info: { backgroundColor: theme.colors.primary[50] },
  badge_success: { backgroundColor: theme.colors.success[50] },
  badge_neutral: { backgroundColor: theme.colors.neutral[100] },
  badgeText: { fontFamily: theme.typography.semibold, fontSize: 11 },
  badgeText_info: { color: theme.colors.primary[700] },
  badgeText_success: { color: theme.colors.success[700] },
  badgeText_neutral: { color: theme.colors.text.secondary },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: 16,
    paddingHorizontal: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary[300],
    backgroundColor: theme.colors.primary[50],
  },
  outlineButtonText: { color: theme.colors.primary[700], fontFamily: theme.typography.bold, fontSize: 14 },
  rowButtons: { flexDirection: 'row', gap: 10 },
  aisle: { marginTop: 16, marginBottom: 6, color: theme.colors.text.secondary, fontFamily: theme.typography.bold, fontSize: 12, textTransform: 'uppercase' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[100],
  },
  listName: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 15 },
  listHint: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, marginTop: 2 },
  listCost: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 14 },
  done: { textDecorationLine: 'line-through', color: theme.colors.text.disabled },
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    gap: 4,
  },
  splitCard: { borderColor: theme.colors.success[200], backgroundColor: theme.colors.success[50] },
  cardTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 14 },
  cardValue: { color: theme.colors.success[700], fontFamily: theme.typography.extrabold, fontSize: 22 },
  marketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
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
