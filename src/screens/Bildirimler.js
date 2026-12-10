import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../shared/theme/ThemeProvider';
import { useAuth } from '../context/AuthContext';
import { notificationsApi, paymentsApi } from '../services/api';
import { PageHeader, SectionHeader } from '../shared/ui/roomora/CanonicalUI';
import { parseApiDate } from '../shared/format/date';

import { Text } from '../shared/i18n';
import { getLocale } from '../shared/i18n/runtime';

import { TouchableOpacity } from '../shared/i18n';

const formatCurrency = (amount) =>
  new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const CATEGORY_ICON = { payment: 'card-outline', bill: 'receipt-outline', group: 'people-outline' };

const timeLabel = (value) => {
  const date = parseApiDate(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
  const en = getLocale().startsWith('en');
  if (diffMinutes < 1) return en ? 'just now' : 'şimdi';
  if (diffMinutes < 60) return en ? `${diffMinutes} min ago` : `${diffMinutes} dk önce`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return en ? `${diffHours} h ago` : `${diffHours} sa önce`;
  return date.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
};

const parseData = (json) => {
  try { return json ? JSON.parse(json) : {}; } catch { return {}; }
};

export default function Bildirimler({ navigation }) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState([]);
  const [activity, setActivity] = useState([]);

  const load = useCallback(async (opts = { silent: false }) => {
    if (!user?.id) {
      setItems([]);
      setActivity([]);
      setLoading(false);
      return;
    }
    if (!opts.silent) setLoading(true);
    const [pendingResult, activityResult] = await Promise.allSettled([
      paymentsApi.getPendingPayments(Number(user.id)),
      notificationsApi.mine(Number(user.defaultHouseId) || undefined),
    ]);
    try {
      const raw = pendingResult.status === 'fulfilled' ? (pendingResult.value?.data?.data ?? pendingResult.value?.data ?? []) : [];
      setItems(Array.isArray(raw) ? raw : []);
      const feed = activityResult.status === 'fulfilled' ? activityResult.value?.data?.items : null;
      const list = Array.isArray(feed) ? feed : [];
      setActivity(list);
      // Ekran açıldığında tüm hareketler okunmuş sayılır
      if (list.some((entry) => !entry.isRead)) notificationsApi.markAllRead().catch(() => {});
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, user?.defaultHouseId]);

  const openActivity = (entry) => {
    const data = parseData(entry.dataJson);
    const route = data?.route;
    if (!route) return;
    if (route === 'Faturalar') navigation.navigate('MainTabs', { screen: 'Faturalar' });
    else if (route === 'MainTabs') navigation.navigate('MainTabs');
    else if (route !== 'Bildirimler') navigation.navigate(route, data);
  };
  const en = getLocale().startsWith('en');

  useFocusEffect(
    useCallback(() => {
      load({ silent: false });
    }, [load])
  );

  const onRefresh = () => {
    setRefreshing(true);
    load({ silent: true });
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary[600]} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 4 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary[500]]} />}
      >
        <PageHeader title="Bildirimler" onBack={() => navigation.goBack()} />
        <Text style={styles.subtitle}>Onay bekleyen ödemeler ve evdeki son hareketler burada listelenir.</Text>

        {items.length === 0 && activity.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.primary[50] }]}>
              <Ionicons name="notifications-outline" size={30} color={theme.colors.primary[600]} />
            </View>
            <Text style={styles.emptyTitle}>Henüz bildirim yok</Text>
            <Text style={styles.emptyDesc}>Biri seni ilgilendiren bir harcama eklediğinde veya ödeme bildirdiğinde burada göreceksin.</Text>
          </View>
        ) : null}

        {items.length > 0 && <SectionHeader title="Onay Bekleyenler" />}
        {items.map((item, index) => (
          <TouchableOpacity
            key={item.id ?? index}
            style={styles.row}
            activeOpacity={0.86}
            onPress={() => navigation.navigate('BekleyenOdemeler', { userId: user?.id })}
          >
            <View style={[styles.rowIcon, { backgroundColor: theme.colors.warning[50] }]}>
              <Ionicons name="time-outline" size={20} color={theme.colors.warning[700]} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title || item.description || 'Onay bekleyen ödeme'}
              </Text>
              <Text style={styles.rowDesc} numberOfLines={1}>
                {formatCurrency(item.amount ?? item.tutar)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.neutral[400]} />
          </TouchableOpacity>
        ))}

        {activity.length > 0 && <SectionHeader title="Son Hareketler" />}
        {activity.map((entry) => (
          <TouchableOpacity
            key={String(entry.id)}
            style={[styles.row, !entry.isRead && styles.rowUnread]}
            activeOpacity={0.86}
            onPress={() => openActivity(entry)}
          >
            <View style={[styles.rowIcon, { backgroundColor: theme.colors.primary[50] }]}>
              <Ionicons name={CATEGORY_ICON[entry.category] || 'notifications-outline'} size={20} color={theme.colors.primary[700]} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle} numberOfLines={1}>{en ? entry.titleEn || entry.title : entry.title}</Text>
              <Text style={styles.rowDesc} numberOfLines={2}>{en ? entry.bodyEn || entry.body : entry.body}</Text>
              <Text style={styles.rowTime}>{timeLabel(entry.createdAt)}</Text>
            </View>
            {!entry.isRead && <View style={[styles.unreadDot, { backgroundColor: theme.colors.primary[600] }]} />}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme) =>
  StyleSheet.create({
    container: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 20, paddingBottom: 100 },
    title: { fontSize: 24, fontWeight: '900', color: theme.colors.text.primary, marginBottom: 6 },
    subtitle: { fontSize: 14, color: theme.colors.text.secondary, marginBottom: 20, lineHeight: 20 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.neutral[200],
      borderRadius: 8,
      padding: 14,
      marginBottom: 12,
    },
    rowIcon: {
      width: 42,
      height: 42,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    rowBody: { flex: 1 },
    rowTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.text.primary, marginBottom: 2 },
    rowDesc: { fontSize: 13, color: theme.colors.text.secondary },
    rowTime: { fontSize: 11, color: theme.colors.text.secondary, marginTop: 4 },
    rowUnread: { borderColor: theme.colors.primary[200] },
    unreadDot: { width: 8, height: 8, borderRadius: 4, marginLeft: 8 },
    emptyCard: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 48,
      paddingHorizontal: 24,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.neutral[200],
      borderRadius: 8,
    },
    emptyIconWrap: {
      width: 64,
      height: 64,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: theme.colors.text.primary, marginBottom: 6 },
    emptyDesc: { fontSize: 13, color: theme.colors.text.secondary, textAlign: 'center', lineHeight: 19 },
  });
