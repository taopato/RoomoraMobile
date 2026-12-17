import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { mealCatalogApi, mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, money, PageHeader, Pill } from '../shared/ui/roomora/CanonicalUI';
import { Text, TouchableOpacity } from '../shared/i18n';
import { MEAL_LABELS, mergeWeek, mondayOf, weekRangeLabel } from '../utils/mealPlan';

export default function YemekPlani({ navigation, route }) {
  const params = route?.params || {};
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const houseId = params.houseId || user?.defaultHouseId || null;

  const [weekOffset, setWeekOffset] = useState(0);
  const [week, setWeek] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const weekStart = mondayOf(new Date(), weekOffset);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    mealCatalogApi.me().then((response) => setIsAdmin(!!response.data?.isAdmin)).catch(() => setIsAdmin(false));
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(false);
    try {
      const response = await mealPlansApi.week(houseId || undefined, weekStart);
      setWeek(response.data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [houseId, weekStart]);

  useFocusEffect(useCallback(() => { load(!!week); }, [load])); // eslint-disable-line react-hooks/exhaustive-deps

  const personal = week?.personal || null;
  const house = week?.house || null;
  const includesMe = week?.includesMe !== false;
  const days = useMemo(() => mergeWeek(personal, house, includesMe), [personal, house, includesMe]);

  const openWizard = (scope) => navigation.navigate('YemekPlaniSihirbazi', {
    houseId,
    houseName: params.houseName,
    scope,
    weekStart,
  });
  const openPlan = (dto) => navigation.navigate('YemekPlaniSonuc', { planId: dto.id, houseName: params.houseName });

  const PlanCard = ({ dto, kind }) => {
    const isHouse = kind === 'house';
    if (!dto) {
      return (
        <TouchableOpacity style={[styles.planCard, styles.planCardEmpty]} onPress={() => openWizard(kind)} activeOpacity={0.88}>
          <View style={styles.planIcon}><Ionicons name={isHouse ? 'home-outline' : 'person-outline'} size={20} color={theme.colors.primary[700]} /></View>
          <View style={styles.flex}>
            <Text style={styles.planTitle}>{isHouse ? 'Ev menüsü oluştur' : 'Kişisel plan oluştur'}</Text>
            <Text style={styles.planHint}>
              {isHouse
                ? 'Ev arkadaşlarınla ortak öğünler. Herkesin sevmedikleri hesaba katılır.'
                : house && includesMe ? 'Ev menüsünde olmayan öğünlerin için.' : 'Sadece senin için haftalık plan.'}
            </Text>
          </View>
          <Ionicons name="add-circle" size={24} color={theme.colors.primary[600]} />
        </TouchableOpacity>
      );
    }
    const plan = dto.plan || {};
    return (
      <TouchableOpacity style={styles.planCard} onPress={() => openPlan(dto)} activeOpacity={0.88}>
        <View style={styles.planIcon}><Ionicons name={isHouse ? 'home' : 'person'} size={20} color={theme.colors.primary[700]} /></View>
        <View style={styles.flex}>
          <Text style={styles.planTitle}>{isHouse ? 'Ev menüsü' : 'Kişisel plan'}</Text>
          <Text style={styles.planHint}>
            {`${(plan.slots || []).length} öğün · ${plan.servings || 1} kişi · ~${money(plan.estimatedTotal)}${plan.bestMarket ? ` (${plan.bestMarket.label})` : ''}`}
          </Text>
          {isHouse && dto.ownerName ? <Text style={styles.planHint}>{`Hazırlayan: ${dto.ownerName}`}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.colors.neutral[400]} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} />}
      >
        <PageHeader title="Haftalık Menü" subtitle={params.houseName} onBack={() => navigation.goBack()} />

        <View style={styles.weekRow}>
          <Pill label="Bu hafta" active={weekOffset === 0} onPress={() => setWeekOffset(0)} />
          <Pill label="Gelecek hafta" active={weekOffset === 1} onPress={() => setWeekOffset(1)} />
        </View>
        <Text style={styles.weekLabel}>{weekRangeLabel(weekStart)}</Text>

        <View style={styles.tools}>
          <ToolButton styles={styles} theme={theme} icon="restaurant-outline" label="Bugün ne pişirsem?" onPress={() => navigation.navigate('NePisirsem')} />
          <ToolButton styles={styles} theme={theme} icon="book-outline" label="Tarifler" onPress={() => navigation.navigate('TarifKesfet')} />
          <ToolButton styles={styles} theme={theme} icon="heart-outline" label="Tat testi" onPress={() => navigation.navigate('TatTesti')} />
        </View>
        {isAdmin ? (
          <TouchableOpacity style={styles.adminRow} onPress={() => navigation.navigate('TarifYonetimi')} activeOpacity={0.86}>
            <Ionicons name="create-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.adminText}>Tarif Yönetimi</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.colors.text.secondary} />
          </TouchableOpacity>
        ) : null}

        {loading && !week ? <LoadingState label="Menü yükleniyor..." /> : error && !week ? <ErrorState onRetry={() => load()} /> : (
          <>
            {houseId && (!house || includesMe) ? <PlanCard dto={house} kind="house" /> : null}
            {house && !includesMe ? (
              <View style={styles.note}>
                <Ionicons name="information-circle-outline" size={18} color={theme.colors.primary[700]} />
                <Text style={styles.noteText}>Bu haftanın ev menüsünde yer almıyorsun.</Text>
              </View>
            ) : null}
            <PlanCard dto={personal} kind="personal" />

            {days.length ? (
              <>
                <Text style={styles.sectionTitle}>Haftanın menüsü</Text>
                {days.map((group) => (
                  <View key={group.day} style={styles.dayBlock}>
                    <Text style={styles.dayName}>{group.name}</Text>
                    {group.meals.map((row) => (
                      <TouchableOpacity
                        key={`${row.source}-${row.key}`}
                        style={styles.mealRow}
                        onPress={() => row.recipe && navigation.navigate('TarifDetayi', { recipe: row.recipe, side: row.side, servings: row.servings })}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.mealLabel}>{MEAL_LABELS[row.meal]}</Text>
                        <View style={styles.flex}>
                          <Text style={styles.mealName} numberOfLines={1}>
                            {`${row.recipe?.name || 'Tarif'}${row.leftover ? ' (dünden)' : ''}`}
                          </Text>
                          {row.side || row.cookName ? (
                            <Text style={styles.mealSub} numberOfLines={1}>
                              {[row.side ? `+ ${row.side.name}` : null, row.cookName ? `Pişiren: ${row.cookName.split(' ')[0]}` : null].filter(Boolean).join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                        <View style={[styles.badge, row.source === 'house' ? styles.badgeHouse : styles.badgePersonal]}>
                          <Text style={[styles.badgeText, row.source === 'house' ? styles.badgeTextHouse : styles.badgeTextPersonal]}>
                            {row.source === 'house' ? 'Ev' : 'Kişisel'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                ))}
              </>
            ) : (
              <View style={styles.empty}>
                <Ionicons name="restaurant-outline" size={36} color={theme.colors.primary[400]} />
                <Text style={styles.emptyTitle}>Bu hafta için plan yok</Text>
                <Text style={styles.emptyText}>
                  Birkaç soruya cevap ver; sevmediklerini çıkaralım, bütçene uygun bir menü ve yakındaki marketlerin fiyatlarıyla alışveriş listesi hazırlayalım.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function ToolButton({ styles, theme, icon, label, onPress }) {
  return (
    <TouchableOpacity style={styles.tool} onPress={onPress} activeOpacity={0.86} accessibilityLabel={label}>
      <View style={styles.toolIcon}><Ionicons name={icon} size={20} color={theme.colors.primary[700]} /></View>
      <Text style={styles.toolLabel} numberOfLines={2}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  tools: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tool: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  toolIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  toolLabel: { textAlign: 'center', color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 12 },
  adminRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.primary[50] },
  adminText: { flex: 1, color: theme.colors.primary[800], fontFamily: theme.typography.semibold, fontSize: 14 },
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 },
  flex: { flex: 1 },
  weekRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  weekLabel: { marginTop: 8, marginBottom: 4, color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  planCardEmpty: { borderStyle: 'dashed', borderColor: theme.colors.primary[300], backgroundColor: theme.colors.primary[50] },
  planIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[100] },
  planTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  planHint: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  note: { flexDirection: 'row', gap: 8, marginTop: 10, padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.primary[50] },
  noteText: { flex: 1, color: theme.colors.primary[800], fontFamily: theme.typography.medium, fontSize: 13 },
  sectionTitle: { marginTop: 22, color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 17 },
  dayBlock: { marginTop: 12 },
  dayName: { marginBottom: 6, color: theme.colors.text.secondary, fontFamily: theme.typography.bold, fontSize: 13, textTransform: 'uppercase' },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  mealLabel: { width: 62, color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 12 },
  mealName: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  mealSub: { marginTop: 1, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeHouse: { backgroundColor: theme.colors.primary[50] },
  badgePersonal: { backgroundColor: theme.colors.success[50] },
  badgeText: { fontFamily: theme.typography.semibold, fontSize: 11 },
  badgeTextHouse: { color: theme.colors.primary[700] },
  badgeTextPersonal: { color: theme.colors.success[700] },
  empty: { alignItems: 'center', gap: 8, marginTop: 32, paddingHorizontal: 16 },
  emptyTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  emptyText: { textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 13, lineHeight: 19 },
});
