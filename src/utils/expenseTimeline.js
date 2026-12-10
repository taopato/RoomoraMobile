import { getReceiptStoreName } from './receiptPresentation.js';
import { parseApiDate } from '../shared/format/date.js';

const validDate = (value) => {
  const date = value ? parseApiDate(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

export const attachReceiptDates = (expenses, receipts) => {
  const byExpenseId = new Map(
    (receipts || [])
      .filter((receipt) => receipt.convertedExpenseId != null)
      .map((receipt) => [Number(receipt.convertedExpenseId), receipt])
  );

  return expenses.map((expense) => {
    const receipt = byExpenseId.get(Number(expense.id));
    if (!receipt) return expense;
    return {
      ...expense,
      receiptUploadedAt: receipt.createdAt,
      receiptDate: receipt.receiptDate,
      receiptStoreName: getReceiptStoreName(receipt),
    };
  });
};

// Kaydın listeye düştüğü an: gerçek giriş anı (recordedAt). Planın aylık taksiti ise
// paylaşılmaya başladığı gün (postDate) daha geç olduğu için o gün listeye "yeni" olarak girer.
export const getAddedDate = (expense) => {
  const raw = expense?._raw || {};
  const recorded = validDate(raw.recordedAt ?? raw.RecordedAt);
  if (recorded) {
    const isPlanPeriod = (raw.parentExpenseId ?? raw.ParentExpenseId) != null;
    const postDate = isPlanPeriod ? validDate(raw.postDate ?? raw.PostDate) : null;
    return postDate && postDate > recorded ? postDate : recorded;
  }
  return validDate(expense?.receiptUploadedAt)
    || validDate(raw.kayitTarihi ?? raw.KayitTarihi)
    || validDate(raw.createdDate ?? raw.CreatedDate);
};

export const getTimelineDate = (expense, mode = 'added') => {
  const raw = expense?._raw || {};
  const expenseDate = validDate(expense?.receiptDate)
    || validDate(raw.postDate ?? raw.PostDate)
    || validDate(expense?.date);
  const addedDate = getAddedDate(expense);
  // Plan satırının "harcama tarihi" ileri bir taksittir; listede eklendiği an gösterilir
  if (expense?.isPlan) return addedDate || expenseDate || new Date(0);

  return mode === 'expense'
    ? (expenseDate || addedDate || new Date(0))
    : (addedDate || expenseDate || new Date(0));
};

export const sortExpensesByTimeline = (expenses, mode = 'added') => [...expenses].sort((a, b) => {
  const difference = getTimelineDate(b, mode).getTime() - getTimelineDate(a, mode).getTime();
  return difference || Number(b.id || 0) - Number(a.id || 0);
});

// Harcama akışı: henüz paylaşılmaya başlamamış (ileri tarihli) kayıtları gizler ve taksit planlarını
// eklendikleri anda görünür kılar. Plan satırı bilgi amaçlıdır; tutarı toplamlara katılmaz çünkü
// her ay taksitler ayrı satır olarak gelir.
export const buildExpenseFeed = (expenses, installmentPlans = [], now = new Date()) => {
  const visible = (expenses || []).filter((item) => {
    const raw = item?._raw || {};
    // Yalnız plan taksitleri gizlenir; elle girilen kayıt bugünün 12:00'si gibi ileri bir saatte olabilir
    if ((raw.parentExpenseId ?? raw.ParentExpenseId) == null) return true;
    const effective = validDate(raw.postDate ?? raw.PostDate) || validDate(item?.date);
    return !effective || effective <= now;
  });
  const plans = (installmentPlans || []).map((plan) => {
    const raw = plan?._raw || {};
    const count = Number(raw.installmentCount ?? raw.InstallmentCount) || 0;
    return {
      ...plan,
      isPlan: true,
      installmentCount: count,
      monthlyAmount: count > 0 ? Math.floor((Number(plan.amount) || 0) * 100 / count) / 100 : 0,
    };
  }).filter((plan) => {
    const added = getAddedDate(plan);
    return !added || added <= now;
  });
  return [...visible, ...plans];
};
