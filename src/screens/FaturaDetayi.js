import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { expensesApi, houseApi } from '../services/api';
import {
  getCategoryDisplayName,
  getCategoryIconName,
  normalizeExpenseCategoryKey,
} from '../constants/ExpenseEnums';
import { useTheme } from '../shared/theme/ThemeProvider';
import Toast from '../components/Toast';

import { Alert, Text } from '../shared/i18n';
import { getLocale } from '../shared/i18n/runtime';
import { parseApiDate } from '../shared/format/date';

import { TouchableOpacity } from '../shared/i18n';

const formatAmount = (amount) => new Intl.NumberFormat(getLocale(), {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
}).format(Number(amount || 0));

const formatDate = (value) => {
  if (!value) return 'Belirtilmedi';
  const date = parseApiDate(value);
  if (Number.isNaN(date.getTime())) return 'Belirtilmedi';
  return date.toLocaleDateString(getLocale(), { day: '2-digit', month: 'long', year: 'numeric' });
};

const inferCategory = (bill) => {
  const mapped = normalizeExpenseCategoryKey(bill?.category);
  if (mapped && mapped !== 'Other') return mapped;
  const text = `${bill?.tur || ''} ${bill?.description || ''}`.toLocaleLowerCase('tr-TR');
  if (text.includes('elektrik')) return 'Electricity';
  if (/(doğalgaz|dogalgaz|gaz)/.test(text)) return 'Gas';
  if (text.includes('internet')) return 'Internet';
  if (text.includes('kira')) return 'Rent';
  if (/(^|\s)su(\s|$)/.test(text)) return 'Water';
  return mapped || 'Other';
};

const DetailRow = ({ icon, label, value, styles, theme, last }) => (
  <View style={[styles.detailRow, last && styles.detailRowLast]}>
    <View style={styles.detailIcon}>
      <Ionicons name={icon} size={18} color={theme.colors.primary[600]} />
    </View>
    <View style={styles.detailBody}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  </View>
);

export default function FaturaDetayi({ route, navigation }) {
  const { billId, houseId, houseName, initialBill = null } = route?.params || {};
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [bill, setBill] = useState(initialBill);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(!initialBill);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });

  const load = useCallback(async (silent = false) => {
    if (!billId) {
      setToast({ visible: true, message: 'Fatura bilgisi bulunamadı.', type: 'error' });
      setLoading(false);
      return;
    }
    if (!silent && !initialBill) setLoading(true);
    try {
      const response = await expensesApi.getById(billId);
      const data = response?.data?.data ?? response?.data;
      setBill(data || null);
      const resolvedHouseId = Number(data?.houseId || houseId || 0);
      if (resolvedHouseId) {
        try {
          const memberResponse = await houseApi.getMembers(resolvedHouseId);
          const rawMembers = memberResponse?.data?.data ?? memberResponse?.data ?? [];
          setMembers((Array.isArray(rawMembers) ? rawMembers : []).map((member) => ({
            id: Number(member.userId ?? member.user?.id ?? member.id),
            name: member.fullName ?? member.name ?? member.user?.fullName ?? 'Ev üyesi',
          })).filter((member) => member.id > 0));
        } catch {
          setMembers([]);
        }
      }
    } catch (error) {
      setToast({
        visible: true,
        message: error?.response?.data?.message || 'Fatura detayları yüklenemedi.',
        type: 'error',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [billId, houseId, initialBill]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = () => Alert.alert(
    'Faturayı sil',
    'Tutar yanlışsa silmek yerine düzenleyebilirsin. Silersen fatura ve borç dağılımı geri alınamaz.',
    [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Düzenle', onPress: () => navigation.navigate('FaturaEkle', {
        billId,
        houseId: houseId || bill?.houseId,
        houseName,
        isEditing: true,
        initialBill: bill,
      }) },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await expensesApi.remove(billId);
            try {
              const bus = (await import('../shared/events/bus')).default;
              bus.emit('expenses:updated', { houseId });
            } catch {}
            navigation.goBack();
          } catch (error) {
            setToast({
              visible: true,
              message: error?.response?.data?.message || 'Fatura silinemedi.',
              type: 'error',
            });
          } finally {
            setDeleting(false);
          }
        },
      },
    ]
  );

  if (loading) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity accessibilityLabel="Geri" style={styles.headerButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={25} color={theme.colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Fatura Detayı</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.colors.primary[600]} />
          <Text style={styles.loadingText}>Fatura yükleniyor...</Text>
        </View>
      </View>
    );
  }

  if (!bill) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity accessibilityLabel="Geri" style={styles.headerButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={25} color={theme.colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Fatura Detayı</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.loadingWrap}>
          <Ionicons name="document-text-outline" size={42} color={theme.colors.text.disabled} />
          <Text style={styles.emptyTitle}>Fatura bulunamadı</Text>
        </View>
      </View>
    );
  }

  const category = inferCategory(bill);
  const title = getCategoryDisplayName(category);
  const icon = getCategoryIconName(category);
  const billDate = bill.postDate || bill.kayitTarihi || bill.createdDate;
  const dueDate = bill.dueDate || billDate;
  const note = bill.note || bill.description;
  const isGenericNote = !note || String(note).trim() === String(bill.tur || '').trim();
  const shares = (Array.isArray(bill.shares) ? bill.shares : [])
    .map((share) => ({
      userId: Number(share.userId ?? share.UserId),
      amount: Number(share.paylasimTutar ?? share.PaylasimTutar ?? 0),
    }))
    .filter((share) => share.userId > 0);
  const payerId = Number(bill.odeyenUserId || 0);
  const currentUserId = Number(user?.id || 0);
  const currentShare = shares.find((share) => share.userId === currentUserId);
  const canReportPayment = payerId > 0 && currentUserId > 0 && payerId !== currentUserId && Number(currentShare?.amount || 0) > 0;
  const payerName = bill.odeyenKullaniciAdi || 'Ödemeyi yapan ev üyesi';

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityLabel="Geri" style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={25} color={theme.colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Fatura Detayı</Text>
        <View style={styles.headerButton} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(true); }}
            colors={[theme.colors.primary[600]]}
          />
        )}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroIcon}>
            <Ionicons name={icon} size={30} color={theme.colors.primary[700]} />
          </View>
          <Text style={styles.amount}>{formatAmount(bill.tutar ?? bill.amount)}</Text>
          <Text style={styles.heroTitle}>{title} Faturası</Text>
          <Text style={styles.heroSubtitle} numberOfLines={1}>{houseName || 'Aktif ev'}</Text>
          <View style={styles.paidPill}>
            <Ionicons name="checkmark-circle" size={15} color={theme.colors.success[700]} />
            <Text style={styles.paidPillText}>{payerName} tarafından ödendi</Text>
          </View>
        </View>

        <View style={styles.detailCard}>
          <Text style={styles.sectionTitle}>Fatura bilgileri</Text>
          <DetailRow icon="receipt-outline" label="Fatura türü" value={title} styles={styles} theme={theme} />
          <DetailRow icon="person-outline" label="Ödemeyi yapan" value={bill.odeyenKullaniciAdi || 'Belirtilmedi'} styles={styles} theme={theme} />
          <DetailRow icon="create-outline" label="Kaydı oluşturan" value={bill.kaydedenKullaniciAdi || 'Belirtilmedi'} styles={styles} theme={theme} />
          <DetailRow icon="calendar-outline" label="Fatura tarihi" value={formatDate(billDate)} styles={styles} theme={theme} />
          <DetailRow
            icon="calendar-number-outline"
            label={category === 'Water' ? 'Ödeme tarihi' : 'Son ödeme tarihi'}
            value={formatDate(category === 'Water' ? billDate : dueDate)}
            styles={styles}
            theme={theme}
            last
          />
        </View>

        <View style={styles.shareCard}>
          <View style={styles.shareHeader}>
            <Text style={styles.sectionTitle}>Paylaşım</Text>
            <Text style={styles.shareCount}>{shares.length} kişi</Text>
          </View>
          {shares.length > 0 ? shares.map((share, index) => {
            const member = members.find((item) => item.id === share.userId);
            const name = member?.name || `Ev üyesi #${share.userId}`;
            return (
              <View key={share.userId} style={[styles.shareRow, index > 0 && styles.shareDivider]}>
                <View style={styles.shareAvatar}>
                  <Text style={styles.shareAvatarText}>{name.trim().charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.shareBody}>
                  <Text style={styles.shareName} numberOfLines={1}>{name}{share.userId === currentUserId ? ' (Sen)' : ''}</Text>
                  <Text style={styles.shareRole}>{share.userId === payerId ? 'Ödemeyi yapan' : 'Faturadaki payı'}</Text>
                </View>
                <Text style={styles.shareAmount}>{formatAmount(share.amount)}</Text>
              </View>
            );
          }) : (
            <Text style={styles.shareEmpty}>Bu fatura için paylaşım bilgisi bulunamadı.</Text>
          )}
        </View>

        {!isGenericNote && (
          <View style={styles.noteCard}>
            <Ionicons name="chatbox-ellipses-outline" size={20} color={theme.colors.success[600]} />
            <View style={styles.noteBody}>
              <Text style={styles.noteLabel}>Not</Text>
              <Text style={styles.noteText}>{note}</Text>
            </View>
          </View>
        )}

        <View style={styles.paymentInfoCard}>
          <Ionicons name="information-circle-outline" size={21} color={theme.colors.primary[700]} />
          <Text style={styles.paymentInfoText}>
            {canReportPayment
              ? `Fatura kuruma ${payerName} tarafından ödendi. ${formatAmount(currentShare?.amount)} tutarındaki payını bu kişiye gönderdikten sonra aşağıdan bildirim yap.`
              : 'Fatura ödenmiş ve grup üyeleri arasında paylaştırılmıştır. Üyelerin açık payları Borç / Alacak ekranından takip edilir.'}
          </Text>
        </View>

        {canReportPayment && (
          <TouchableOpacity
            style={styles.paymentButton}
            onPress={() => navigation.navigate('OdemeEkle', {
              houseId: houseId || bill.houseId,
              houseName,
              toUserId: payerId,
              maxAmount: Number(currentShare?.amount || 0),
            })}
            activeOpacity={0.88}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color={theme.colors.text.onPrimary} />
            <Text style={styles.paymentButtonText}>Payımı Ödediğimi Bildir</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => navigation.navigate('FaturaEkle', {
              billId,
              houseId: houseId || bill.houseId,
              houseName,
              isEditing: true,
              initialBill: bill,
            })}
            activeOpacity={0.88}
          >
            <Ionicons name="create-outline" size={19} color={theme.colors.text.onPrimary} />
            <Text style={styles.editButtonText}>Düzenle</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={remove}
            disabled={deleting}
            activeOpacity={0.88}
          >
            {deleting ? (
              <ActivityIndicator size="small" color={theme.colors.error[700]} />
            ) : (
              <>
                <Ionicons name="trash-outline" size={19} color={theme.colors.error[700]} />
                <Text style={styles.deleteButtonText}>Sil</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    minHeight: 56 + insets.top,
    paddingTop: insets.top,
    paddingHorizontal: 14,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: theme.colors.text.primary, fontSize: 19, fontWeight: '800' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { color: theme.colors.text.secondary, marginTop: 12 },
  emptyTitle: { color: theme.colors.text.primary, fontSize: 17, fontWeight: '700', marginTop: 12 },
  content: { padding: 18, paddingBottom: insets.bottom + 36 },
  heroCard: {
    borderRadius: 8,
    backgroundColor: theme.colors.background,
    paddingVertical: 24,
    paddingHorizontal: 18,
    marginBottom: 14,
    alignItems: 'center',
  },
  heroIcon: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  heroTitle: { color: theme.colors.text.primary, fontSize: 18, fontWeight: '800', marginTop: 7 },
  heroSubtitle: { color: theme.colors.text.secondary, fontSize: 13, marginTop: 3 },
  amount: { color: theme.colors.text.primary, fontSize: 35, fontWeight: '800', marginTop: 18 },
  paidPill: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 13, borderRadius: 16, backgroundColor: theme.colors.success[50], paddingHorizontal: 11, paddingVertical: 6 },
  paidPillText: { color: theme.colors.success[700], fontSize: 12, fontWeight: '700' },
  detailCard: {
    borderRadius: 8,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    paddingHorizontal: 16,
    paddingTop: 16,
    marginBottom: 12,
  },
  sectionTitle: { color: theme.colors.text.primary, fontSize: 15, fontWeight: '800', marginBottom: 8 },
  detailRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.neutral[100] },
  detailRowLast: { borderBottomWidth: 0 },
  detailIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  detailBody: { flex: 1, marginLeft: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  detailLabel: { color: theme.colors.text.secondary, fontSize: 13 },
  detailValue: { flex: 1, color: theme.colors.text.primary, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  shareCard: {
    borderRadius: 8,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    padding: 16,
    marginBottom: 12,
  },
  shareHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  shareCount: { color: theme.colors.primary[700], fontSize: 12, fontWeight: '700' },
  shareRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareDivider: { borderTopWidth: 1, borderTopColor: theme.colors.neutral[100] },
  shareAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50] },
  shareAvatarText: { color: theme.colors.primary[700], fontSize: 12, fontWeight: '800' },
  shareBody: { flex: 1 },
  shareName: { color: theme.colors.text.primary, fontSize: 13, fontWeight: '700' },
  shareRole: { color: theme.colors.text.secondary, fontSize: 11, marginTop: 2 },
  shareAmount: { color: theme.colors.primary[700], fontSize: 13, fontWeight: '800' },
  shareEmpty: { color: theme.colors.text.secondary, fontSize: 13, lineHeight: 18, paddingVertical: 10 },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 8,
    backgroundColor: theme.colors.success[50],
    borderWidth: 1,
    borderColor: theme.colors.success[100],
    padding: 14,
    marginBottom: 12,
  },
  noteBody: { flex: 1, marginLeft: 10 },
  noteLabel: { color: theme.colors.success[700], fontSize: 12, fontWeight: '800' },
  noteText: { color: theme.colors.text.primary, fontSize: 14, lineHeight: 20, marginTop: 3 },
  paymentInfoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.primary[100],
    backgroundColor: theme.colors.primary[50],
    padding: 13,
    marginBottom: 12,
  },
  paymentInfoText: { flex: 1, color: theme.colors.text.primary, fontSize: 13, lineHeight: 19 },
  paymentButton: {
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: theme.colors.primary[600],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  paymentButtonText: { color: theme.colors.text.onPrimary, fontSize: 15, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  editButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 8,
    backgroundColor: theme.colors.primary[900],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  editButtonText: { color: theme.colors.text.onPrimary, fontSize: 14, fontWeight: '800' },
  deleteButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 8,
    backgroundColor: theme.colors.error[50],
    borderWidth: 1,
    borderColor: theme.colors.error[100],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  deleteButtonText: { color: theme.colors.error[700], fontSize: 14, fontWeight: '800' },
});
