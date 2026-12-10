import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { expensesApi, houseApi, paymentsApi, receiptsApi, scheduledChargesApi } from '../services/api';
import { normalizeExpense } from '../utils/expenseClassifier';
import { deduplicateMonthlyPlans, getInstallmentPlans, getItemDate, sortByDateDesc } from '../utils/expenseHelpers';
import { attachReceiptDates } from '../utils/expenseTimeline';
import { getPendingReceipts } from '../utils/receiptDrafts';
import { buildMissingBillReminderText, buildMonthlyBillChecklist, getMissingBillReminderDate } from '../utils/monthlyBillChecklist';
import { syncBillReminders, syncMissingBillReminder } from '../services/pushNotifications';

const arrayFrom = (response) => {
  const body = response?.data?.data ?? response?.data?.items ?? response?.data;
  return Array.isArray(body) ? body : [];
};

export default function useRoomoraDashboard(user) {
  const houseId = Number(user?.defaultHouseId || 0) || null;
  const [state, setState] = useState({
    loading: true,
    refreshing: false,
    error: '',
    errors: {},
    expenses: [],
    installmentPlans: [],
    scheduled: [],
    pendingPayments: [],
    pendingReceipts: [],
    payable: 0,
    receivable: 0,
  });

  const load = useCallback(async (refreshing = false) => {
    if (!houseId || !user?.id) {
      setState((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: '',
        errors: {},
        expenses: [],
        installmentPlans: [],
        scheduled: [],
        pendingPayments: [],
        pendingReceipts: [],
        payable: 0,
        receivable: 0,
      }));
      return;
    }

    setState((prev) => ({
      ...prev,
      loading: !refreshing && prev.expenses.length === 0,
      refreshing,
      error: '',
      errors: {},
    }));
    const isTrip = String(user?.defaultHouseType || '').toLowerCase() === 'trip';
    const results = await Promise.allSettled([
      expensesApi.getByHouse(houseId),
      houseApi.getUserDebts(Number(user.id), houseId),
      paymentsApi.getPendingPayments(Number(user.id)),
      isTrip ? Promise.resolve({ data: [] }) : scheduledChargesApi.getByHouse(houseId),
      receiptsApi.getByHouse(houseId),
    ]);

    const expenseResponse = results[0].status === 'fulfilled' ? results[0].value : null;
    const debtResponse = results[1].status === 'fulfilled' ? results[1].value : null;
    const pendingResponse = results[2].status === 'fulfilled' ? results[2].value : null;
    const scheduledResponse = results[3].status === 'fulfilled' ? results[3].value : null;
    const errors = {
      expenses: results[0].status === 'rejected' ? 'Giderler şu anda alınamıyor.' : '',
      debt: results[1].status === 'rejected' ? 'Borç ve alacak bilgileri şu anda alınamıyor.' : '',
      pendingPayments: results[2].status === 'rejected' ? 'Bekleyen ödemeler şu anda alınamıyor.' : '',
      scheduled: results[3].status === 'rejected' ? 'Planlı ödemeler şu anda alınamıyor.' : '',
    };

    const receipts = results[4].status === 'fulfilled' ? arrayFrom(results[4].value) : [];
    const allExpenses = arrayFrom(expenseResponse).map(normalizeExpense);
    const installmentPlans = getInstallmentPlans(allExpenses);
    const expenses = sortByDateDesc(attachReceiptDates(
      deduplicateMonthlyPlans(allExpenses),
      receipts
    ));
    const debtBody = debtResponse?.data?.data ?? debtResponse?.data ?? {};
    const totals = Array.isArray(debtBody?.totals) ? debtBody.totals : [];
    const mine = totals.find((item) => Number(item.userId) === Number(user.id)) || debtBody;
    // Karşılıklı borçlar netlenir: A, B'ye 3.756 ve B, A'ya 3.005 borçluysa gerçekte A 751 öder.
    // Borçlar ekranı net çiftleri gösteriyor; ana kart da aynı rakamı göstermeli.
    const pairs = Array.isArray(debtBody?.pairs) ? debtBody.pairs : null;
    const me = Number(user.id);
    const netPayable = pairs ? pairs.filter((pair) => Number(pair.fromUserId) === me).reduce((sum, pair) => sum + Number(pair.netAmount || 0), 0) : null;
    const netReceivable = pairs ? pairs.filter((pair) => Number(pair.toUserId) === me).reduce((sum, pair) => sum + Number(pair.netAmount || 0), 0) : null;

    const scheduled = arrayFrom(scheduledResponse);
    if (!isTrip) syncBillReminders(scheduled, true).catch(() => {});
    if (!isTrip && !errors.expenses) {
      const now = new Date();
      const missing = buildMonthlyBillChecklist(expenses, scheduled, now).filter((item) => item.status === 'missing');
      const text = buildMissingBillReminderText(missing.map((item) => item.label), now.toLocaleDateString('tr-TR', { month: 'long' }));
      syncMissingBillReminder({ ...(text || {}), date: getMissingBillReminderDate(now), houseId }).catch(() => {});
    }

    setState({
      loading: false,
      refreshing: false,
      error: Object.values(errors).find(Boolean) || '',
      errors,
      expenses,
      installmentPlans,
      scheduled,
      pendingPayments: arrayFrom(pendingResponse),
      pendingReceipts: getPendingReceipts(receipts, user.id),
      payable: netPayable ?? Number(mine?.payable ?? mine?.borc ?? mine?.totalDebt ?? 0),
      receivable: netReceivable ?? Number(mine?.receivable ?? mine?.alacak ?? mine?.totalReceivable ?? 0),
    });
  }, [houseId, user?.defaultHouseType, user?.id]);

  useFocusEffect(useCallback(() => {
    load(false);
  }, [load]));

  const monthExpenses = useMemo(() => {
    const now = new Date();
    return state.expenses.filter((item) => {
      const date = getItemDate(item);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    });
  }, [state.expenses]);

  return {
    ...state,
    houseId,
    houseName: user?.defaultHouseName || 'Aktif Ev',
    groupType: user?.defaultHouseType || 'Home',
    balance: state.receivable - state.payable,
    monthExpenses,
    refresh: () => load(true),
    retry: () => load(false),
  };
}
