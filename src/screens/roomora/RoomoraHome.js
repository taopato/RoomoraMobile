import React, { useEffect, useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { houseApi } from '../../services/api';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { resolveMediaUrl } from '../../shared/config/env';
import useRoomoraDashboard from '../../hooks/useRoomoraDashboard';
import {
  ActionTile,
  BalanceCard,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  PageHeader,
  SectionHeader,
} from '../../shared/ui/roomora/CanonicalUI';
import {
  getExpenseDisplayTitle,
  getItemDate,
  shortName,
} from '../../utils/expenseHelpers';
import { buildExpenseFeed, getAddedDate, sortExpensesByTimeline } from '../../utils/expenseTimeline';
import PushPermissionBanner from '../../components/PushPermissionBanner';
import { buildMonthlyBillChecklist } from '../../utils/monthlyBillChecklist';
import { getCategoryIconName } from '../../constants/ExpenseEnums';
import BrandMark from '../../components/BrandMark';

import { Text } from '../../shared/i18n';
import { getLocale } from '../../shared/i18n/runtime';
import { parseApiDate } from '../../shared/format/date';

import { TouchableOpacity } from '../../shared/i18n';

const dayLabel = (date) => {
  const value = date instanceof Date ? date : parseApiDate(date);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (value.toDateString() === today.toDateString()) return 'Bugün';
  if (value.toDateString() === yesterday.toDateString()) return 'Dün';
  return value.toLocaleDateString(getLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function RoomoraHome({ navigation }) {
  const { user, setDefaultHouseId } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useRoomoraDashboard(user);
  const screenError = data.errors?.expenses || data.errors?.debt;
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const firstName = String(user?.fullName || 'Kullanıcı').trim().split(/\s+/)[0];
  const isTrip = String(data.groupType || '').toLowerCase() === 'trip';
  // Son eklenen en üstte: fatura tarihi bugünün 12:00'si olsa bile girildiği an listeye düşer
  const feed = sortExpensesByTimeline(buildExpenseFeed(data.expenses, data.installmentPlans));
  const recent = feed.slice(0, 4);
  // Son Fatura satırı Son İşlemler'i tekrar ediyordu; yerine bu ayın fatura durumu gösterilir
  const billChecklist = isTrip ? [] : buildMonthlyBillChecklist(data.expenses, data.scheduled, new Date());
  const missingBills = billChecklist.filter((item) => item.status === 'missing');
  const pendingReceiptCount = data.pendingReceipts?.length || 0;

  useEffect(() => {
    if (!user?.id || user?.defaultHouseId) return;
    let active = true;
    houseApi.getUserHouses(Number(user.id))
      .then(async (response) => {
        const houses = Array.isArray(response?.data) ? response.data : [];
        if (active && houses[0]) {
          await setDefaultHouseId(houses[0].id, houses[0].name, houses[0].groupType || 'Home');
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [setDefaultHouseId, user?.defaultHouseId, user?.id]);

  const requireHouse = (route, params = {}) => {
    if (!data.houseId) {
      navigation.navigate('GrupListesi', { redirectTo: route });
      return;
    }
    navigation.navigate(route, {
      houseId: data.houseId,
      houseName: data.houseName,
      ...params,
    });
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={data.refreshing}
            onRefresh={data.refresh}
            tintColor={theme.colors.primary[600]}
          />
        )}
      >
        <PageHeader
          title={`Merhaba, ${firstName}`}
          subtitle={data.houseId ? data.houseName : 'Roomora’ya hoş geldin'}
          avatar={resolveMediaUrl(user?.profileImageUrl)}
          avatarName={user?.fullName}
          onAvatarPress={() => navigation.navigate('ProfilDuzenle')}
        />
        <View style={styles.brandStrip}>
          <BrandMark variant="logo" size={40} />
          <View style={styles.brandCopy}>
            <Text style={styles.brandName}>Roomora</Text>
          </View>
          <TouchableOpacity
            style={styles.notificationButton}
            onPress={() => navigation.navigate('Bildirimler')}
            accessibilityLabel="Bildirimler"
          >
            <Ionicons name="notifications-outline" size={19} color={theme.colors.primary[700]} />
            {data.pendingPayments.length > 0 ? <View style={styles.notificationDot} /> : null}
          </TouchableOpacity>
        </View>

        {data.loading ? (
          <LoadingState label="Grup özeti hazırlanıyor..." />
        ) : screenError ? (
          <ErrorState description={screenError} onRetry={data.retry} />
        ) : !data.houseId ? (
          <EmptyState
            icon="people-outline"
            title="Önce bir grup seçelim"
            description="Harcamalarını ve bakiyeni görebilmek için bir ev veya gezi grubu oluştur ya da mevcut grubunu seç."
            action="Gruplarımı Aç"
            onAction={() => navigation.navigate('GrupListesi')}
          />
        ) : (
          <>
            <PushPermissionBanner />

            {pendingReceiptCount > 0 && (
              <ListRow
                icon="document-text-outline"
                title={`${pendingReceiptCount} fiş taslağın bekliyor`}
                subtitle="Harcamaya çevirmek için dokun"
                badge="TASLAK"
                badgeTone="warning"
                onPress={() => requireHouse('FisGecmisi')}
              />
            )}

            <BalanceCard
              balance={data.balance}
              payable={data.payable}
              receivable={data.receivable}
              pendingCount={data.pendingPayments.length}
              onPress={() => requireHouse('DebtSummaryScreen')}
            />

            <View style={styles.actionGrid}>
              <ActionTile
                icon="add-circle-outline"
                label="Harcama Ekle"
                onPress={() => requireHouse('HarcamaEkle')}
              />
              <ActionTile
                icon="card-outline"
                label="Ödeme Yap"
                onPress={() => requireHouse('OdemeEkle')}
                tone="green"
              />
            </View>

            {billChecklist.length > 0 && (
              <>
                <SectionHeader
                  title="Bu Ayın Faturaları"
                  action="Tümünü Gör"
                  onAction={() => navigation.navigate('MainTabs', { screen: 'Faturalar' })}
                />
                <ListRow
                  icon={missingBills.length ? 'alert-circle-outline' : 'checkmark-circle-outline'}
                  title={`${billChecklist.length - missingBills.length}/${billChecklist.length} fatura girildi`}
                  subtitle={missingBills.length
                    ? `Eksik: ${missingBills.map((item) => item.label).join(', ')}`
                    : 'Bu ayın bütün faturaları girildi'}
                  subtitleLines={2}
                  badge={missingBills.length ? 'EKSİK' : 'TAMAM'}
                  badgeTone={missingBills.length ? 'warning' : 'success'}
                  onPress={() => navigation.navigate('MainTabs', { screen: 'Faturalar' })}
                />
              </>
            )}

            <SectionHeader
              title="Son İşlemler"
              action="Tümünü Gör"
              onAction={() => navigation.navigate('MainTabs', { screen: 'TumHarcamalar' })}
            />
            {recent.length === 0 ? (
              <EmptyState
                icon="receipt-outline"
                title="Henüz hareket yok"
                description="İlk ortak harcamanı birkaç saniye içinde ekleyebilirsin."
                action="Harcama Ekle"
                onAction={() => requireHouse('HarcamaEkle')}
              />
            ) : recent.map((item) => (
              <ListRow
                key={item.isPlan ? `plan-${item.id}` : String(item.id)}
                icon={item.isPlan ? 'calendar-outline' : getCategoryIconName(item.key)}
                title={getExpenseDisplayTitle(item)}
                subtitle={item.isPlan
                  ? `${dayLabel(getAddedDate(item))} · ${item.installmentCount} taksit${item.payerName ? ` · Ödeyen: ${shortName(item.payerName)}` : ''}`
                  : `${dayLabel(getAddedDate(item) || getItemDate(item))}${item.payerName ? ` · Ödeyen: ${shortName(item.payerName)}` : ''}`}
                amount={item.amount}
                badge={item.isPlan ? 'TAKSİT PLANI' : undefined}
                onPress={() => (item.isPlan
                  ? navigation.navigate('MainTabs', { screen: 'Faturalar' })
                  : requireHouse('HarcamaDetayi', { expenseId: item.id }))}
              />
            ))}

            <TouchableOpacity style={styles.houseFooter} onPress={() => navigation.navigate('GrupListesi')}>
              <Ionicons name="location-outline" size={15} color={theme.colors.text.secondary} />
              <Text style={styles.houseFooterText}>{data.houseName}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: {
    paddingTop: insets.top + 6,
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  actionGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  brandStrip: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  brandCopy: { flex: 1 },
  brandName: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 15 },
  brandTagline: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 11, marginTop: 1 },
  notificationButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary[50],
  },
  notificationDot: {
    position: 'absolute',
    right: 8,
    top: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.error[600],
  },
  houseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 18,
  },
  houseFooterText: {
    color: theme.colors.text.secondary,
    fontFamily: theme.typography.medium,
    fontSize: 12,
  },
});
