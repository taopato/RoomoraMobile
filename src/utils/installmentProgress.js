// Taksit planında kalan borç: her taksitte ödeyen dışındaki kişilerin payı, ödenen kısım düşülerek.
// Henüz borç satırı oluşmamış (vadesi gelmemiş) taksitlerin tamamı kalan sayılır.
const num = (value) => Number(value || 0);

export const summarizeInstallmentDebt = ({ installments = [], payerId, currentUserId, paidByInstallment = {} }) => {
  let remaining = 0;
  let myRemaining = 0;
  let openCount = 0;
  for (const item of installments) {
    const others = (item?.participants || []).filter((part) => Number(part.userId) !== Number(payerId));
    const owed = others.reduce((sum, part) => sum + num(part.amount), 0);
    const paid = paidByInstallment[item.id] || { total: 0, byUser: {} };
    const left = Math.max(0, owed - num(paid.total));
    remaining += left;
    if (left > 0.009) openCount += 1;
    const mine = others.find((part) => Number(part.userId) === Number(currentUserId));
    if (mine) myRemaining += Math.max(0, num(mine.amount) - num(paid.byUser?.[currentUserId]));
  }
  const round = (value) => Math.round(value * 100) / 100;
  return { remaining: round(remaining), myRemaining: round(myRemaining), openCount, count: installments.length };
};

export const paidFromLedgerLines = (lines = []) => lines.reduce((acc, line) => {
  const paid = num(line.paidAmount ?? line.PaidAmount);
  const from = Number(line.fromUserId ?? line.FromUserId);
  acc.total += paid;
  acc.byUser[from] = num(acc.byUser[from]) + paid;
  return acc;
}, { total: 0, byUser: {} });
