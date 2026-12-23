const DAY = 24 * 60 * 60 * 1000;

export const REVIEW_MIN_SUCCESS = 5;
export const REVIEW_MIN_AGE = 3 * DAY;
export const REVIEW_REPEAT_AFTER = 120 * DAY;

/** Uygulamayı biraz kullanmış kişiye sorulur: en az 5 başarılı işlem ve ilk işlemden sonra 3 gün. */
export const nextReviewState = (previous, now) => {
  const firstAt = Number(previous?.firstAt) || now;
  const askedAt = Number(previous?.askedAt) || 0;
  const count = (Number(previous?.count) || 0) + 1;
  const shouldAsk = count >= REVIEW_MIN_SUCCESS
    && now - firstAt >= REVIEW_MIN_AGE
    && (!askedAt || now - askedAt >= REVIEW_REPEAT_AFTER);
  return {
    shouldAsk,
    state: { firstAt, count: shouldAsk ? 0 : count, askedAt: shouldAsk ? now : askedAt },
  };
};
