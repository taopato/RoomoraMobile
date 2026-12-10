import { getItemDate } from './expenseHelpers.js';

// Evdeki temel aylık faturalar; sıra kullanıcıların alışık olduğu sırayla aynı.
export const MONTHLY_BILL_ITEMS = [
  { key: 'Rent', label: 'Kira', icon: 'home-outline' },
  { key: 'Gas', label: 'Doğalgaz', icon: 'flame-outline' },
  { key: 'Electricity', label: 'Elektrik', icon: 'flash-outline' },
  { key: 'Water', label: 'Su', icon: 'water-outline' },
  { key: 'Internet', label: 'İnternet', icon: 'wifi-outline' },
];

// Backend RecurringCharge.ChargeType: Rent=0, Internet=1, Electric=2, Water=3, Gas=4, Other=99.
const SCHEDULED_TYPE_TO_KEY = {
  0: 'Rent', 1: 'Internet', 2: 'Electricity', 3: 'Water', 4: 'Gas',
  rent: 'Rent', internet: 'Internet', electric: 'Electricity', electricity: 'Electricity', water: 'Water', gas: 'Gas',
};

const scheduledKey = (plan) => {
  const type = plan?.type ?? plan?.Type ?? plan?.chargeType ?? plan?.ChargeType;
  if (type == null) return null;
  return SCHEDULED_TYPE_TO_KEY[typeof type === 'string' ? type.toLowerCase() : Number(type)] || null;
};

const isSameMonth = (date, now) =>
  date instanceof Date &&
  Number.isFinite(date.getTime()) &&
  date.getFullYear() === now.getFullYear() &&
  date.getMonth() === now.getMonth();

// Vadesi belli olan faturalar: o gün gelene kadar girilmemiş olması eksik sayılmaz (turuncu, "bekliyor").
// Ev bir kira planı kurmuşsa planın günü, yoksa ayın 15'i kullanılır.
export const DEFAULT_BILL_DUE_DAYS = { Rent: 15 };

const scheduledDueDay = (scheduled, key) => {
  const plan = (scheduled || []).find((item) => scheduledKey(item) === key && item?.isActive !== false && item?.IsActive !== false);
  const day = Number(plan?.dueDay ?? plan?.DueDay);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
};

/**
 * Bu ay hangi temel faturaların girildiğini döndürür.
 * status: 'entered' (bu ay tarihli kayıt var), 'planned' (aktif planlı ödeme var),
 * 'pending' (henüz vadesi gelmedi), 'missing'.
 */
export const buildMonthlyBillChecklist = (expenses = [], scheduled = [], now = new Date(), dueDays = DEFAULT_BILL_DUE_DAYS) => {
  const entered = new Map();
  for (const item of expenses) {
    if (!item?.key || item?.isPlan) continue;
    if (!isSameMonth(getItemDate(item), now)) continue;
    const current = entered.get(item.key) || { count: 0, amount: 0 };
    entered.set(item.key, { count: current.count + 1, amount: current.amount + Number(item.amount || 0) });
  }

  const planned = new Set(
    (scheduled || [])
      .filter((plan) => plan?.isActive !== false && plan?.IsActive !== false)
      .map(scheduledKey)
      .filter(Boolean)
  );

  return MONTHLY_BILL_ITEMS.map((bill) => {
    const hit = entered.get(bill.key);
    if (hit) return { ...bill, status: 'entered', count: hit.count, amount: hit.amount };
    if (planned.has(bill.key)) return { ...bill, status: 'planned', count: 0, amount: 0 };
    const dueDay = scheduledDueDay(scheduled, bill.key) ?? dueDays?.[bill.key] ?? null;
    if (dueDay && now.getDate() < dueDay) return { ...bill, status: 'pending', dueDay, count: 0, amount: 0 };
    return { ...bill, status: 'missing', dueDay, count: 0, amount: 0 };
  });
};

// Eksik fatura hatırlatması: ayın 20'sine kadar bekler, sonrasında ay bitene kadar her akşam bir kez.
// Uygulama her açıldığında yeniden hesaplanır; fatura girilince hatırlatma iptal olur.
export const MISSING_BILL_REMINDER_DAY = 20;
export const MISSING_BILL_REMINDER_HOUR = 19;

export const getMissingBillReminderDate = (now = new Date()) => {
  const target = new Date(now.getFullYear(), now.getMonth(), MISSING_BILL_REMINDER_DAY, MISSING_BILL_REMINDER_HOUR, 0, 0, 0);
  if (target > now) return target;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, MISSING_BILL_REMINDER_HOUR, 0, 0, 0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), MISSING_BILL_REMINDER_HOUR, 0, 0, 0);
  const next = today > now ? today : tomorrow;
  return next.getMonth() === now.getMonth() ? next : null;
};

const joinTurkish = (labels) => labels.length <= 1
  ? (labels[0] || '')
  : `${labels.slice(0, -1).join(', ')} ve ${labels[labels.length - 1]}`;

export const buildMissingBillReminderText = (missingLabels, monthName) => {
  if (!missingLabels?.length) return null;
  const month = monthName ? monthName.charAt(0).toLocaleUpperCase('tr-TR') + monthName.slice(1) : '';
  return {
    title: 'Eksik fatura var',
    body: `${month ? `${month}: ` : ''}${joinTurkish(missingLabels)} henüz girilmedi.`,
  };
};
