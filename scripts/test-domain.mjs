import assert from 'node:assert/strict';
import { paidFromLedgerLines, summarizeInstallmentDebt } from '../src/utils/installmentProgress.js';
import { isPersonalExpense, matchesScope } from '../src/utils/expensePeopleFilter.js';
import { suggestExpenseCategory } from '../src/utils/expenseClassifier.js';
import { buildMissingBillReminderText, buildMonthlyBillChecklist, getMissingBillReminderDate } from '../src/utils/monthlyBillChecklist.js';
import { normalizeExpense as normalizeForChecklist } from '../src/utils/expenseClassifier.js';
import {
  formatTurkishIbanDigits,
  formatTurkishMobile,
  getTurkishMobileDigits,
  isValidTurkishIban,
  isValidTurkishMobile,
  toCanonicalTurkishIban,
  toTurkishMobileE164,
} from '../src/shared/validation/profileValidation.js';
import { formatMoneyEdit, formatMoneyInput, parseMoneyInput } from '../src/shared/format/money.js';
import { normalizeExpenseCategoryKey } from '../src/constants/ExpenseEnums.js';
import { getTokenUserId, isTokenExpired, normalizeAuthUser } from '../src/shared/auth/session.js';
import { nextReviewState } from '../src/utils/storeReviewRules.js';
import { getPaymentOutcome } from '../src/shared/finance/paymentOutcome.js';
import { extractDetectedTotalFromRawText, getReceiptQuantityHint, getReceiptQuantityIssues, normalizeReceiptItems, receiptTotalsMatch, resolveReceiptItems } from '../src/utils/receiptParser.js';
import {
  buildReceiptAssignment,
  getReceiptItemParticipantIds,
  getReceiptParticipantSummary,
  toggleReceiptParticipant,
} from '../src/utils/receiptAssignments.js';
import { getContainedImageMetrics, getContainedOverlayStyle } from '../src/utils/receiptLayout.js';
import { selectParticipant } from '../src/utils/participantSelection.js';
import { attachReceiptDates, buildExpenseFeed, getAddedDate, getTimelineDate, sortExpensesByTimeline } from '../src/utils/expenseTimeline.js';
import { normalizeExpense } from '../src/utils/expenseClassifier.js';
import {
  applyPreset,
  buildLocks,
  cuisineOf,
  slugify,
  waitLabel,
  countMeals,
  DAY_PRESETS,
  defaultPreferences,
  LEFTOVER,
  mergeWeek,
  mondayOf,
  PROVINCES,
  scaleAmount,
  searchProvinces,
  shoppingListText,
  toggleMeal,
  weekRangeLabel,
} from '../src/utils/mealPlan.js';
import { deduplicateMonthlyPlans, getInstallmentPlans } from '../src/utils/expenseHelpers.js';
import { getReadableReceiptItemName, getReceiptStoreName, getReceiptTitle } from '../src/utils/receiptPresentation.js';
import { allocateShareUnits, hasCustomShareUnits, normalizeShareUnits, shareUnitsSummary } from '../src/utils/shareUnits.js';
import { ANYONE, matchesPeople, normalizeParticipants, shownAmount } from '../src/utils/expensePeopleFilter.js';
import { getLocale, setActiveLanguage, translate } from '../src/shared/i18n/runtime.js';
import { compareVersions, getRequiredUpdate } from '../src/shared/version/requiredUpdate.js';
import { parseApiDate } from '../src/shared/format/date.js';
import { buildInviteMessage, formatInviteCode, isInviteCode, normalizeInviteCode } from '../src/utils/inviteLink.js';

setActiveLanguage('tr');

// Davet kodu: boşluklu, tireli ve link olarak yapıştırılmış hali aynı koda çıkar
assert.equal(normalizeInviteCode(' abcd-2345 '), 'ABCD2345');
assert.equal(normalizeInviteCode('https://roomora.takosware.com/davet/ABCD2345?x=1'), 'ABCD2345');
assert.equal(normalizeInviteCode('roomora://davetiye-kabul?token=ABCD2345&houseId=3'), 'ABCD2345');
assert.equal(formatInviteCode('ABCD2345'), 'ABCD 2345');
assert.equal(isInviteCode('ABCD 2345'), true);
assert.equal(isInviteCode('ABC'), false);
assert.equal(isInviteCode('0123456789ABCDEF'), true);
const inviteMessage = buildInviteMessage({ link: 'https://roomora.takosware.com/davet/ABCD2345', code: 'ABCD2345', groupName: 'Kadıköy Evi' });
assert.ok(inviteMessage.includes('"Kadıköy Evi" grubumuza') && inviteMessage.includes('/davet/ABCD2345') && inviteMessage.includes('ABCD 2345'));
assert.ok(inviteMessage.includes('Kira, fatura'));
// Gezi davetinde ev giderlerinden söz edilmez
const tripMessage = buildInviteMessage({ link: 'x', code: 'ABCD2345', groupName: 'Kaş', groupType: 'Trip' });
assert.ok(tripMessage.includes('Gezi harcamalarını') && !tripMessage.includes('Kira'));

assert.equal(compareVersions('1.0.1', '1.0.2'), -1);
assert.equal(compareVersions('1.0.2', '1.0.2'), 0);
assert.equal(compareVersions('1.1.0', '1.0.9'), 1);
assert.equal(compareVersions('invalid', '1.0.2'), null);
assert.equal(getRequiredUpdate({ ios: { minimumVersion: '1.0.2' } }, 'ios', '1.0.1')?.minimumVersion, '1.0.2');
assert.equal(getRequiredUpdate({ ios: { minimumVersion: '1.0.1' } }, 'ios', '1.0.1'), null);
assert.equal(getRequiredUpdate({ android: { minimumVersion: '1.0.2', storeUrl: 'https://example.com' } }, 'android', '1.0.1')?.storeUrl, 'https://play.google.com/store/apps/details?id=com.taopato.roomora');

const chickenUnits = normalizeShareUnits([
  { userId: 1, units: 1 }, { userId: 2, units: 2, forLabel: 'bir arkadaşın için' }, { userId: 3, units: 1 },
], [1, 2, 3]);
assert.equal(hasCustomShareUnits(chickenUnits), true);
assert.deepEqual(allocateShareUnits(400, chickenUnits), [
  { userId: 1, amount: 100 }, { userId: 2, amount: 200 }, { userId: 3, amount: 100 },
]);
assert.deepEqual(allocateShareUnits(400, normalizeShareUnits([], [1, 2, 3])), [
  { userId: 1, amount: 133.34 }, { userId: 2, amount: 133.33 }, { userId: 3, amount: 133.33 },
]);
assert.deepEqual(allocateShareUnits(400, normalizeShareUnits([{ userId: 2, units: 3 }], [1, 2, 3])), [
  { userId: 1, amount: 80 }, { userId: 2, amount: 240 }, { userId: 3, amount: 80 },
]);
assert.equal(allocateShareUnits(99.99, chickenUnits).reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0), 9999);
assert.equal(normalizeShareUnits(chickenUnits, [1, 3]).length, 2);
assert.equal(normalizeShareUnits([], [1, 2, 3]).every((entry) => entry.units === 1), true);
assert.match(shareUnitsSummary(chickenUnits, [{ id: 1, fullName: 'Tarık' }, { id: 2, fullName: 'Tuğfan' }, { id: 3, fullName: 'Berdan' }]), /Ek pay: Tuğfan/);

assert.equal(getReceiptStoreName({ storeName: 'e-Arşiv Fatura', rawOcrText: 'A101 YENİ MAĞAZACILIK A.Ş.\nTarih: 08/10/2026' }), 'A101');
assert.equal(getReceiptTitle({ rawOcrText: 'MİGROS TİCARET A.Ş.\nFiş No: 4' }), 'Migros Fişi');
assert.equal(getReceiptTitle({ rawOcrText: 'MİGROS TİCARET A.Ş.' }, 'en-US'), 'Migros Receipt');
assert.equal(getReceiptTitle({ storeName: '08/10/2026' }), 'Fiş');
assert.equal(getReceiptTitle({ storeName: 'Yıldız Market' }), 'Yıldız Market Fişi');
assert.equal(getReceiptTitle({ storeName: 'e-Arşiv Fatura' }), 'Fiş');
assert.equal(attachReceiptDates([{ id: 30, title: 'e-Arşiv Fatura Fişi' }], [
  { convertedExpenseId: 30, rawOcrText: 'A101 YENİ MAĞAZACILIK', createdAt: '2026-10-29T12:00:00Z' },
])[0].receiptStoreName, 'A101');
assert.equal(getReadableReceiptItemName('PIZZAKING600GSF'), 'Pizza King 600 G');
assert.equal(getReadableReceiptItemName('K. PILIC BONFILE'), 'K. Piliç Bonfile');
assert.equal(getReadableReceiptItemName('Pizza King 600 g'), 'Pizza King 600 g');

const timelineExpenses = attachReceiptDates([
  { id: 10, date: '2026-10-28T12:00:00Z', _raw: { kayitTarihi: '2026-10-28T12:00:00Z' } },
  { id: 11, date: '2026-09-01T12:00:00Z', _raw: { kayitTarihi: '2026-09-01T12:00:00Z' } },
], [{ convertedExpenseId: 11, receiptDate: '2026-09-01T12:00:00Z', createdAt: '2026-10-29T12:00:00Z' }]);
assert.equal(sortExpensesByTimeline(timelineExpenses)[0].id, 11);
assert.equal(parseApiDate('2026-11-17T22:00:00').toISOString(), '2026-11-17T22:00:00.000Z');
assert.equal(parseApiDate('2026-11-17T22:00:00.1234567').toISOString(), '2026-11-17T22:00:00.123Z');
assert.equal(parseApiDate('2026-11-17T22:00:00+03:00').toISOString(), '2026-11-17T19:00:00.000Z');
assert.equal(getTimelineDate({ _raw: { kayitTarihi: '2026-11-17T22:00:00' } }).toISOString(), '2026-11-17T22:00:00.000Z');
assert.equal(sortExpensesByTimeline(timelineExpenses, 'expense')[0].id, 10);
assert.equal(getTimelineDate(timelineExpenses[1], 'added').toISOString(), '2026-10-29T12:00:00.000Z');
assert.equal(getTimelineDate(timelineExpenses[1], 'expense').toISOString(), '2026-09-01T12:00:00.000Z');
const installmentExpenses = [
  { id: 1520, _raw: { installmentCount: 6, parentExpenseId: null, postDate: '2026-12-01T00:00:00Z' } },
  { id: 1521, _raw: { installmentCount: 6, parentExpenseId: 1520, installmentIndex: 1, postDate: '2026-11-26T00:00:00Z' } },
];
assert.deepEqual(getInstallmentPlans(installmentExpenses).map((item) => item.id), [1520]);
assert.deepEqual(deduplicateMonthlyPlans(installmentExpenses).map((item) => item.id), [1521]);
const singleInstallmentExpenses = [
  { id: 1530, _raw: { installmentCount: 1, parentExpenseId: null, dueDay: 1 } },
  { id: 1531, _raw: { installmentCount: 1, parentExpenseId: 1530, installmentIndex: 1 } },
];
assert.deepEqual(getInstallmentPlans(singleInstallmentExpenses).map((item) => item.id), [1530]);
// Geçmiş tarihli fatura (30 Kasım) 2 Aralık'ta girildiyse "eklenme" sıralamasında en üstte olmalı
const addedOrder = sortExpensesByTimeline([
  { id: 1551, _raw: { kayitTarihi: '2026-12-01T20:46:00Z', recordedAt: '2026-12-01T20:46:01Z' } },
  { id: 1552, _raw: { kayitTarihi: '2026-11-30T12:00:00Z', postDate: '2026-11-30T12:00:00Z', recordedAt: '2026-12-02T13:49:54Z' } },
]);
assert.equal(addedOrder[0].id, 1552);
assert.equal(sortExpensesByTimeline(addedOrder, 'expense')[0].id, 1551);
// Plan taksiti paylaşılmaya başladığı gün listeye "yeni" olarak düşer
assert.equal(getAddedDate({ _raw: { parentExpenseId: 1504, recordedAt: '2026-11-14T17:29:00Z', postDate: '2026-12-27T00:00:00Z' } }).toISOString(), '2026-12-27T00:00:00.000Z');
const feedNow = new Date('2026-12-10T08:00:00Z');
const feed = buildExpenseFeed([
  { id: 1573, date: '2026-12-10T12:00:00Z', _raw: { postDate: '2026-12-10T12:00:00Z', recordedAt: '2026-12-10T07:48:22Z' } },
  { id: 1506, date: '2026-12-27T00:00:00Z', _raw: { parentExpenseId: 1504, postDate: '2026-12-27T00:00:00Z', recordedAt: '2026-11-14T17:29:00Z' } },
], [{ id: 1504, amount: 6000, _raw: { installmentCount: 6, recordedAt: '2026-11-14T17:29:00Z' } }], feedNow);
// Bugünün 12:00'sine tarihli fatura gizlenmez, ileri taksit gizlenir, plan satırı görünür
assert.deepEqual(feed.map((item) => item.id), [1573, 1504]);
assert.equal(feed[1].isPlan, true);
assert.equal(feed[1].monthlyAmount, 1000);
assert.equal(getTimelineDate(feed[1], 'expense').toISOString(), '2026-11-14T17:29:00.000Z');
// Başlıkta "su" geçmesi market alışverişini faturaya çevirmez
assert.equal(normalizeExpense({ id: 1, tur: 'Su ekmek', category: 4 }).kind, 'other');
assert.equal(normalizeExpense({ id: 2, tur: 'Su Faturası', category: 3 }).kind, 'bill');
assert.equal(normalizeExpense({ id: 3, tur: 'Süpürge', category: 99, parentExpenseId: 1504, installmentCount: 6 }).kind, 'bill');
assert.equal(translate('Faturalar'), 'Faturalar');
assert.equal(getLocale(), 'tr-TR');
setActiveLanguage('en');
assert.equal(translate('Faturalar'), 'Bills');
assert.equal(translate('Eklenme tarihi'), 'Date added');
assert.equal(translate('Harcama tarihi'), 'Expense date');
assert.equal(translate('Fişi görüntüle'), 'View receipt');
assert.equal(translate('Ayşe ödedi · 09.10.2026'), 'Ayşe paid · 09.10.2026');
assert.equal(getLocale(), 'en-US');
setActiveLanguage('tr');

assert.equal(getTurkishMobileDigits('0554 361 75 75'), '5543617575');
assert.equal(getTurkishMobileDigits('+90 (554) 361 75 75'), '5543617575');
assert.equal(formatTurkishMobile('5543617575'), '(554) 361 75 75');
assert.equal(toTurkishMobileE164('05543617575'), '+905543617575');
assert.equal(isValidTurkishMobile('5543617575'), true);
assert.equal(isValidTurkishMobile('4543617575'), false);

const validIban = 'TR330006100519786457841326';
assert.equal(toCanonicalTurkishIban(validIban), validIban);
assert.equal(formatTurkishIbanDigits(validIban), '33 0006 1005 1978 6457 8413 26');
assert.equal(isValidTurkishIban(validIban), true);
assert.equal(isValidTurkishIban('TR330006100519786457841327'), false);

assert.equal(formatMoneyInput('1234567,89'), '1.234.567,89');
assert.equal(formatMoneyInput('1.234.567,89'), '1.234.567,89');
assert.equal(parseMoneyInput('1.234.567,89'), 1234567.89);
assert.equal(parseMoneyInput('850'), 850);

const typeMoney = (keys, start = '') => [...keys].reduce((value, key) => formatMoneyEdit(value + key, value), start);
assert.equal(typeMoney('12500'), '12.500');
assert.equal(formatMoneyEdit('12.50', '12.500'), '1.250');
assert.equal(parseMoneyInput(formatMoneyInput('12,50')), 12.5);
assert.equal(parseMoneyInput(formatMoneyInput('1.234,56')), 1234.56);
setActiveLanguage('en');
assert.equal(typeMoney('12500'), '12,500');
assert.equal(formatMoneyEdit('1,25', '1,250'), '125');
assert.equal(parseMoneyInput(formatMoneyInput('12.50')), 12.5);
assert.equal(formatMoneyInput('12,5'), '12.5');
setActiveLanguage('tr');

assert.equal(normalizeExpenseCategoryKey('Electricity'), 'Electricity');
assert.equal(normalizeExpenseCategoryKey(2), 'Electricity');
assert.equal(normalizeExpenseCategoryKey('6'), 'Gas');
assert.equal(normalizeExpenseCategoryKey('unknown'), null);

const makeToken = (payload) => {
  const part = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `header.${part}.signature`;
};
const validToken = makeToken({
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': '25',
  exp: Math.floor(Date.now() / 1000) + 3600,
});
assert.equal(getTokenUserId(validToken), 25);
assert.deepEqual(normalizeAuthUser({ email: 'test@example.com' }, validToken), {
  email: 'test@example.com',
  id: 25,
});
assert.equal(normalizeAuthUser({ id: 7 }, validToken).id, 7);
assert.equal(isTokenExpired(validToken), false);
assert.equal(isTokenExpired(makeToken({ exp: 1 })), true);

assert.deepEqual(getPaymentOutcome(3000, 2500), {
  remainingDebt: 500,
  resultingCredit: 0,
  closesDebt: false,
});
assert.deepEqual(getPaymentOutcome(3000, 3000), {
  remainingDebt: 0,
  resultingCredit: 0,
  closesDebt: true,
});
assert.deepEqual(getPaymentOutcome(3000, 3500), {
  remainingDebt: 0,
  resultingCredit: 500,
  closesDebt: true,
});
assert.deepEqual(getPaymentOutcome(0, 500), {
  remainingDebt: 0,
  resultingCredit: 500,
  closesDebt: false,
});

const discountedReceipt = `
SLEEPY YUZTEM100LU %20.0 *119,00
BEYPAZARI 200 ML %1.0 *240,00
DANA KANGAL SUCUK %1.0 *419,00
URUN INDIRIMLERI:
BEYPAZARI 200 ML %1.00 *-6,00
BEYPAZARI 200 ML %1.00 *-6,00
BEYPAZARI 200 ML %1.00 *-6,00
DANA KANGAL SUCUK %1.00 *-119,50
SLEEPY YUZTEM100LU %20.0 *-41,50
MAL/HIZMET TOPLAM TUTARI *1.381,13
TOPKDV *29,87
ODENECEK TUTAR *1.411,00
`;
const discountedItems = resolveReceiptItems([], discountedReceipt, 1411);
const discountedByName = Object.fromEntries(discountedItems.map((item) => [item.name.toUpperCase(), item]));
assert.equal(discountedByName.BEYPAZARI.lineTotal, 222);
assert.equal(discountedByName.BEYPAZARI.discountAmount, 18);
assert.equal(discountedByName['DANA KANGAL SUCUK'].lineTotal, 299.5);
assert.equal(discountedByName['SLEEPY YUZTEM100LU'].lineTotal, 77.5);
assert.equal(extractDetectedTotalFromRawText(discountedReceipt), 1411);

const subtotalReceipt = `AKIM KORUMALI PRIZ *299,00\nARA TOP. *299,00\nTOPLAM *299,00`;
assert.deepEqual(resolveReceiptItems([], subtotalReceipt, 299).map((item) => item.name), ['AKIM KORUMALI PRIZ']);
assert.equal(extractDetectedTotalFromRawText(subtotalReceipt), 299);
assert.equal(extractDetectedTotalFromRawText('TOPKDV TOPLAM *481,90 *3,48'), 481.9);
assert.equal(receiptTotalsMatch(481.9, [{ lineTotal: 91.45 }, { lineTotal: 390.45 }]), true);
assert.equal(receiptTotalsMatch(481.9, [{ lineTotal: 91.45 }]), false);
assert.equal(receiptTotalsMatch(0, [{ lineTotal: 91.45 }]), false);
assert.equal(receiptTotalsMatch(100, [{ name: 'Fiş Toplamı', lineTotal: 100 }]), false);
assert.deepEqual(normalizeReceiptItems([null, { name: 'Ekmek', price: 20, quantity: 1, lineTotal: 20 }]).map((item) => item.name), ['Ekmek']);
assert.deepEqual(normalizeReceiptItems(null), []);
assert.equal(normalizeReceiptItems([{ name: 'Ekmek', quantity: null }])[0].quantity, 1);
assert.equal(getReceiptQuantityHint(null), null);
assert.equal(getReceiptQuantityHint({ quantity: null }), null);
assert.equal(getReceiptQuantityHint({ quantity: 1 }), null);
assert.equal(getReceiptQuantityHint({ quantity: 2 }), 2);
const quantityReceiptText = 'DAYCARE %20 *54.50\n2 ad X 43.25\nSUT %1 *86.50\n2 ad X 1.00\nALISVERIS POSETI %20 *2.00\nTOPLAM KDV *26.14\nODENECEK KDV DAHIL TUTAR *143.00';
const wrongQuantities = [{ name: 'DAYCARE', quantity: 1, lineTotal: 54.5 }, { name: 'SUT', quantity: 1, lineTotal: 86.5 }, { name: 'ALISVERIS POSETI', quantity: 1, lineTotal: 2 }];
assert.equal(receiptTotalsMatch(143, wrongQuantities), true);
assert.equal(getReceiptQuantityIssues(quantityReceiptText, wrongQuantities).length, 2);
assert.equal(getReceiptQuantityIssues(quantityReceiptText, wrongQuantities.map((item, index) => ({ ...item, quantity: index === 0 ? 1 : 2 }))).length, 0);
assert.deepEqual(resolveReceiptItems([null, { name: 'Ekmek', price: 20, quantity: 1, lineTotal: 20 }], '', 20).map((item) => item.name), ['Ekmek']);

const receiptMembers = [{ id: 38 }, { id: 39 }, { id: 40 }];
assert.deepEqual(
  getReceiptItemParticipantIds({ isShared: true, participantUserIds: [] }, receiptMembers),
  [38, 39, 40]
);
assert.deepEqual(
  toggleReceiptParticipant({ isShared: true }, 38, receiptMembers),
  {
    isAssigned: true,
    isShared: false,
    personalUserId: 38,
    participantUserIds: [38],
  }
);
assert.deepEqual(selectParticipant(['38', '39', '40'], 38, [38, 39, 40]), ['38']);
assert.deepEqual(selectParticipant(['38'], 40, [38, 39, 40]), ['38', '40']);
assert.deepEqual(selectParticipant(['38', '40'], 38, [38, 39, 40]), ['40']);
assert.deepEqual(selectParticipant(['38'], 38, [38, 39, 40]), ['38']);
assert.deepEqual(
  buildReceiptAssignment([38, 40], receiptMembers),
  {
    isAssigned: true,
    isShared: false,
    personalUserId: null,
    participantUserIds: [38, 40],
  }
);
assert.deepEqual(
  buildReceiptAssignment([39], receiptMembers),
  {
    isAssigned: true,
    isShared: false,
    personalUserId: 39,
    participantUserIds: [39],
  }
);
assert.equal(getReceiptParticipantSummary([38, 39, 40], receiptMembers), 'Tüm ev');
assert.equal(getReceiptParticipantSummary([38, 40], receiptMembers), '2 kişi');
assert.equal(
  getReceiptParticipantSummary([39], [{ id: 38, fullName: 'Tarik' }, { id: 39, fullName: 'Tufan' }]),
  'Tufan'
);
assert.equal(getReceiptParticipantSummary([], receiptMembers), 'Kişi seçilmedi');

const receiptMetrics = getContainedImageMetrics(
  { width: 335, height: 260 },
  { width: 2200, height: 2934 }
);
assert.ok(receiptMetrics.offsetX > 69 && receiptMetrics.offsetX < 71);
const sleepyMarkerLeft = receiptMetrics.offsetX + (1303 * receiptMetrics.scale);
assert.ok(sleepyMarkerLeft > receiptMetrics.offsetX);
assert.ok(sleepyMarkerLeft < receiptMetrics.offsetX + receiptMetrics.renderedWidth);
const sleepyOverlay = getContainedOverlayStyle({
  boxLeft: 1303,
  boxTop: 675,
  boxWidth: 213,
  boxHeight: 67,
}, receiptMetrics);
assert.ok(sleepyOverlay.left >= receiptMetrics.offsetX);
assert.ok(sleepyOverlay.top >= receiptMetrics.offsetY);
assert.ok(sleepyOverlay.left + sleepyOverlay.width <= receiptMetrics.offsetX + receiptMetrics.renderedWidth);
assert.ok(sleepyOverlay.top + sleepyOverlay.height <= receiptMetrics.offsetY + receiptMetrics.renderedHeight);

const rightEdgeOverlay = getContainedOverlayStyle({
  boxLeft: 2190,
  boxTop: 2920,
  boxWidth: 300,
  boxHeight: 100,
}, receiptMetrics);
assert.ok(rightEdgeOverlay.left + rightEdgeOverlay.width <= receiptMetrics.offsetX + receiptMetrics.renderedWidth);
assert.ok(rightEdgeOverlay.top + rightEdgeOverlay.height <= receiptMetrics.offsetY + receiptMetrics.renderedHeight);

const peopleExpenses = [
  { id: 1, amount: 90, payerId: 1, participants: normalizeParticipants([{ userId: 1, amount: 30 }, { userId: 2, amount: 30 }, { userId: 3, amount: 30 }]) },
  { id: 2, amount: 50, payerId: 1, participants: normalizeParticipants([{ UserId: 1, Amount: 50 }]) },
  { id: 3, amount: 40, payerId: 2, participants: normalizeParticipants([{ userId: 1, amount: 20 }, { userId: 2, amount: 20 }, { userId: 3, amount: 0 }]) },
];
assert.deepEqual(peopleExpenses.filter((item) => matchesPeople(item, 1, 2)).map((item) => item.id), [1]);
assert.deepEqual(peopleExpenses.filter((item) => matchesPeople(item, ANYONE, 3)).map((item) => item.id), [1]);
assert.deepEqual(peopleExpenses.filter((item) => matchesPeople(item, 2, ANYONE)).map((item) => item.id), [3]);
assert.equal(peopleExpenses.filter((item) => matchesPeople(item)).length, 3);
assert.equal(shownAmount(peopleExpenses[0], 2), 30);
assert.equal(shownAmount(peopleExpenses[0], ANYONE), 90);
assert.equal(peopleExpenses[2].participants.length, 2);

// Aylık fatura listesi: bu ay tarihli fatura ✓, geçen aya ait ✗, planlı ödeme ✓ (planlı)
{
  const now = new Date('2026-12-10T09:00:00Z');
  const items = [
    { id: 1, description: 'Doğalgaz Faturası', tutar: 2900, category: 6, createdDate: '2026-12-10T12:00:00', postDate: '2026-12-10T12:00:00' },
    { id: 2, description: 'İnternet Faturası', tutar: 840, category: 1, createdDate: '2026-12-10T12:00:00', postDate: '2026-12-10T12:00:00' },
    { id: 3, description: 'Elektrik', tutar: 900, category: 2, createdDate: '2026-11-20T12:00:00', postDate: '2026-11-20T12:00:00' },
    { id: 4, description: 'Market', tutar: 100, category: 4, createdDate: '2026-12-05T12:00:00', postDate: '2026-12-05T12:00:00' },
  ].map(normalizeForChecklist);
  const list = buildMonthlyBillChecklist(items, [{ id: 9, type: 0, isActive: true }], now);
  const byKey = Object.fromEntries(list.map((item) => [item.key, item.status]));
  assert.deepEqual(byKey, { Rent: 'planned', Gas: 'entered', Electricity: 'missing', Water: 'missing', Internet: 'entered' });
  assert.equal(list.find((item) => item.key === 'Gas').amount, 2900);
  // Kira ayın 15'inden önce eksik sayılmaz; 15'i ve sonrasında eksik
  assert.deepEqual(buildMonthlyBillChecklist([], [], now).map((item) => item.status), ['pending', 'missing', 'missing', 'missing', 'missing']);
  assert.equal(buildMonthlyBillChecklist([], [], new Date('2026-12-15T09:00:00Z'))[0].status, 'missing');
}


assert.equal(suggestExpenseCategory('Pizza'), 'Food');
assert.equal(suggestExpenseCategory('Yemek+tatlı+kestane'), 'Food');
assert.equal(suggestExpenseCategory('Migros alışverişi'), 'Market');
assert.equal(suggestExpenseCategory('Sigara'), null);
assert.equal(suggestExpenseCategory(''), null);

// Eksik fatura hatırlatması: 20'sinden önce → 20'si 19:00; sonrasında → aynı gün/ertesi gün 19:00; ay sonunda yok
assert.deepEqual(getMissingBillReminderDate(new Date(2026, 11, 10, 9, 0)), new Date(2026, 11, 20, 19, 0));
assert.deepEqual(getMissingBillReminderDate(new Date(2026, 11, 22, 9, 0)), new Date(2026, 11, 22, 19, 0));
assert.deepEqual(getMissingBillReminderDate(new Date(2026, 11, 22, 21, 0)), new Date(2026, 11, 23, 19, 0));
assert.equal(getMissingBillReminderDate(new Date(2026, 11, 31, 21, 0)), null);
assert.deepEqual(buildMissingBillReminderText(['Kira', 'Su'], 'aralık'), { title: 'Eksik fatura var', body: 'Aralık: Kira ve Su henüz girilmedi.' });
assert.equal(buildMissingBillReminderText([], 'aralık'), null);

{
  const forOther = { payerId: 39, participants: [{ userId: 40, amount: 130 }] };
  const mine = { payerId: 38, participants: [{ userId: 38, amount: 50 }] };
  const shared = { payerId: 38, participants: [{ userId: 38, amount: 10 }, { userId: 39, amount: 10 }] };
  assert.equal(isPersonalExpense(forOther), false);
  assert.equal(isPersonalExpense(mine), true);
  assert.deepEqual([forOther, mine, shared].map((e) => matchesScope(e, 'single')), [true, true, false]);
  assert.deepEqual([forOther, mine, shared].map((e) => matchesScope(e, 'shared')), [false, false, true]);
  assert.equal(matchesScope({ isPlan: true, participants: [] }, 'shared'), true);
}

// Taksit planı kalan borç: 3 kişilik, ödeyen 40; ilk taksitte 38 kendi payını ödemiş
{
  const parts = [{ userId: 38, amount: 333.34 }, { userId: 39, amount: 333.33 }, { userId: 40, amount: 333.33 }];
  const installments = [1, 2, 3].map((id) => ({ id, participants: parts }));
  const paid = { 1: paidFromLedgerLines([{ fromUserId: 38, paidAmount: 333.34 }, { fromUserId: 39, paidAmount: 0 }]) };
  const summary = summarizeInstallmentDebt({ installments, payerId: 40, currentUserId: 38, paidByInstallment: paid });
  assert.equal(summary.remaining, 1666.67 + 333.33 - 333.33 + 0);
  assert.equal(summary.myRemaining, 666.68);
  assert.equal(summary.openCount, 3);
}

// Haftalık menü: tarih, öğün ızgarası, kilitler, birleştirme, liste ve porsiyon
{
  assert.equal(mondayOf(new Date(2026, 11, 16)), '2026-12-14');
  assert.equal(mondayOf(new Date(2026, 11, 20)), '2026-12-14');
  assert.equal(mondayOf(new Date(2026, 11, 21)), '2026-12-21');
  assert.equal(mondayOf(new Date(2026, 11, 30), 1), '2027-01-04');
  assert.equal(weekRangeLabel('2026-12-14', 'tr-TR'), '14–20 Ara');
  assert.match(weekRangeLabel('2026-12-28', 'tr-TR'), /^28 Ara – 3 Oca$/);

  let days = applyPreset(DAY_PRESETS[0]);
  assert.equal(countMeals(days), 5);
  days = toggleMeal(days, 2, 'ogle');
  assert.deepEqual(days.find((entry) => entry.day === 2).meals, ['ogle', 'aksam']);
  days = toggleMeal(toggleMeal(days, 4, 'aksam'), 6, 'kahvalti');
  assert.deepEqual(days.map((entry) => entry.day), [0, 1, 2, 3, 6]);
  assert.equal(countMeals(days), 6);
  assert.equal(countMeals(defaultPreferences().days), 5);

  const slots = [
    { key: '0-aksam', day: 0, meal: 'aksam', recipeId: 'kuru-fasulye', sideId: 'pilav', leftover: false, cookUserId: 2 },
    { key: '1-ogle', day: 1, meal: 'ogle', recipeId: 'kuru-fasulye', leftover: true },
    { key: '1-aksam', day: 1, meal: 'aksam', recipeId: 'tavuk-sote', leftover: false },
  ];
  assert.deepEqual(buildLocks(slots), { '0-aksam': 'kuru-fasulye', '1-ogle': LEFTOVER, '1-aksam': 'tavuk-sote' });
  assert.deepEqual(buildLocks(slots, '1-aksam'), { '0-aksam': 'kuru-fasulye', '1-ogle': LEFTOVER });

  const recipes = {
    'kuru-fasulye': { id: 'kuru-fasulye', name: 'Kuru fasulye' },
    pilav: { id: 'pilav', name: 'Pirinç pilavı' },
    'tavuk-sote': { id: 'tavuk-sote', name: 'Tavuk sote' },
    menemen: { id: 'menemen', name: 'Menemen' },
  };
  const house = { id: 10, participants: [{ userId: 2, name: 'Ali Kaya' }], plan: { servings: 3, slots: slots.slice(0, 2), recipes } };
  const personal = { id: 11, participants: [{ userId: 1, name: 'Ben' }], plan: { servings: 1, slots: [slots[2], { key: '0-kahvalti', day: 0, meal: 'kahvalti', recipeId: 'menemen' }], recipes } };
  const week = mergeWeek(personal, house, true);
  assert.deepEqual(week.map((group) => group.name), ['Pazartesi', 'Salı']);
  assert.deepEqual(week[0].meals.map((row) => `${row.meal}:${row.source}`), ['kahvalti:personal', 'aksam:house']);
  assert.equal(week[0].meals[1].side.name, 'Pirinç pilavı');
  assert.equal(week[0].meals[1].cookName, 'Ali Kaya');
  assert.equal(week[0].meals[1].servings, 3);
  assert.equal(week[1].meals[0].leftover, true);
  assert.equal(mergeWeek(personal, house, false).flatMap((group) => group.meals).some((row) => row.source === 'house'), false);
  assert.deepEqual(mergeWeek(null, null, true), []);

  const plan = {
    shopping: [
      { ingredientId: 'fasulye', name: 'Kuru fasulye', aisle: 'Bakliyat', buy: '1 kg', staple: false },
      { ingredientId: 'pirinc', name: 'Pirinç', aisle: 'Bakliyat', buy: '1 kg', staple: false },
      { ingredientId: 'tavuk', name: 'Tavuk göğsü', aisle: 'Et ve tavuk', buy: '500 g', staple: false },
      { ingredientId: 'tuz', name: 'Tuz', aisle: 'Temel', buy: '', staple: true },
    ],
    bestSplit: { assignment: { tavuk: 'migros' } },
    bestMarket: { label: 'BİM' },
    estimatedTotal: 412.6,
  };
  const text = shoppingListText(plan, 'Menü');
  assert.equal(text.split('\n').filter((line) => line.startsWith('— ')).length, 2);
  assert.match(text, /• Tavuk göğsü: 500 g \(Migros\)/);
  assert.match(text, /Evde yoksa: Tuz/);
  assert.match(text, /Tahmini toplam: 413 TL \(BİM\)/);
  assert.doesNotMatch(text, /• Tuz/);

  assert.equal(scaleAmount({ grams: 120, amount: '120 g' }, 1), '120 g');
  assert.equal(scaleAmount({ grams: 120, amount: '120 g' }, 3), '360 g');
  assert.equal(scaleAmount({ grams: 400, amount: '400 g' }, 3), '1,2 kg');
  assert.equal(scaleAmount({ grams: 250, amount: '250 ml' }, 4), '1 L');
  assert.equal(scaleAmount({ grams: 50, amount: '1 adet' }, 2), '2 adet');
  assert.equal(scaleAmount({ amount: 'bir tutam' }, 4), 'bir tutam');
  assert.equal(scaleAmount({ grams: 30, amount: '30 g', gramsPerUnit: 55 }, 3), '1,5 adet');
  assert.equal(scaleAmount({ grams: 30, amount: '30 g', gramsPerUnit: 55 }, 1), '30 g');
  assert.equal(scaleAmount({ grams: 10, amount: '10 g', gramsPerUnit: 55 }, 2), '20 g');
  assert.equal(scaleAmount({ grams: 55, amount: '1 adet', gramsPerUnit: 55 }, 4), '4 adet');

  assert.equal(PROVINCES.length, 81);
  assert.equal(new Set(PROVINCES.map((item) => item.name)).size, 81);
  assert.ok(PROVINCES.every((item) => item.latitude > 35.8 && item.latitude < 42.2 && item.longitude > 25.6 && item.longitude < 44.9));
  assert.deepEqual(searchProvinces('izm').map((item) => item.name), ['İzmir']);
  assert.ok(searchProvinces('ISTANBUL').length === 0 || searchProvinces('İSTANBUL')[0].name === 'İstanbul');
  assert.equal(searchProvinces('').length, 81);
}

// Yemek planı: tarif kimliği, bekleme süresi, tatlının gün içindeki sırası, mutfak bilgisi.
{
  assert.equal(slugify('Fırında Tavuk Şiş'), 'firinda-tavuk-sis');
  assert.equal(slugify('  Çilekli Magnolia (kup) '), 'cilekli-magnolia-kup');
  assert.equal(slugify('İrmik helvası'), 'irmik-helvasi');
  assert.equal(waitLabel(0), null);
  assert.equal(waitLabel(0.5), '30 dk bekletme');
  assert.equal(waitLabel(2), '2 saat bekletme');
  assert.equal(cuisineOf('meksika').emoji, '🌮');
  assert.equal(cuisineOf('bilinmeyen').id, 'turk');
  const plan = { id: 1, plan: { servings: 2, recipes: { a: { name: 'A' }, t: { name: 'T' } }, slots: [
    { key: '5-tatli', day: 5, meal: 'tatli', recipeId: 't' },
    { key: '5-aksam', day: 5, meal: 'aksam', recipeId: 'a' },
  ] } };
  const week = mergeWeek(plan, null, true);
  assert.deepEqual(week[0].meals.map((row) => row.meal), ['aksam', 'tatli']);
  assert.equal(defaultPreferences().dessertsPerWeek, 0);
}

// Mağaza puanı: yeni kullanıcıya sorulmaz, kullanana bir kez sorulur, 120 gün boyunca tekrar sorulmaz.
{
  const day = 24 * 60 * 60 * 1000;
  const start = Date.UTC(2026, 11, 23);
  let state = {};
  for (let i = 0; i < 10; i += 1) {
    const step = nextReviewState(state, start + i * 1000);
    assert.equal(step.shouldAsk, false);
    state = step.state;
  }
  const asked = nextReviewState(state, start + 4 * day);
  assert.equal(asked.shouldAsk, true);
  state = asked.state;
  for (let i = 0; i < 20; i += 1) {
    const step = nextReviewState(state, start + (5 + i) * day);
    assert.equal(step.shouldAsk, false);
    state = step.state;
  }
  assert.equal(nextReviewState(state, start + 125 * day).shouldAsk, true);
  assert.equal(nextReviewState({ firstAt: start, count: 1 }, start + 30 * day).shouldAsk, false);
  assert.equal(nextReviewState(null, start).shouldAsk, false);
}

console.log('Roomora domain tests passed.');
