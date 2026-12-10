// Kullanıcının son 30 günde yüklediği, henüz harcamaya dönüştürülmemiş fiş taslakları
const PENDING_RECEIPT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const getPendingReceipts = (receipts, userId, now = Date.now()) => (receipts || []).filter((receipt) => {
  const status = receipt?.status ?? receipt?.Status;
  const converted = String(status).toLowerCase() === 'converted' || Number(status) === 3
    || (receipt?.convertedExpenseId ?? receipt?.ConvertedExpenseId) != null;
  if (converted) return false;
  if (Number(receipt?.uploadedByUserId ?? receipt?.UploadedByUserId) !== Number(userId)) return false;
  const created = new Date(receipt?.createdAt ?? receipt?.CreatedAt ?? 0).getTime();
  return Number.isFinite(created) && now - created <= PENDING_RECEIPT_WINDOW_MS;
});
