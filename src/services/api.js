// src/services/api.js
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL as ENV_BASE } from '../shared/config/env';
import eventBus from '../shared/events/bus';
import { sessionStore } from '../shared/auth/sessionStore';

/**
 * ENV_BASE örn: https://localhost:7118
 * BASE_URL = `${ENV_BASE}/api`
 */
const BASE_URL = `${ENV_BASE}/api`;

// ---------- Axios instance ----------
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 45000,
  
  headers: { 'Content-Type': 'application/json' },
});

// Token
const getAuthToken = async () => {
  try {
    return await sessionStore.getAccessToken();
  } catch (err) {
    console.error('Token alınırken hata:', err);
    return null;
  }
};

// Interceptors
api.interceptors.request.use(
  async (config) => {
    const urlPath = typeof config.url === 'string' ? config.url : '';
    // Hem "/Auth/" hem "Auth/" gibi varyasyonlar için güvenli kontrol
    const isAuthRequest = urlPath.startsWith('/Auth/') || urlPath.startsWith('Auth/');
    const token = await getAuthToken();
    config.headers = config.headers || {};

    if (token && !isAuthRequest) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (isAuthRequest && config.headers?.Authorization) {
      delete config.headers.Authorization;
    } else if (!token && !isAuthRequest) {
      try {
        console.error('Auth token bulunamadi, istek tokensiz gidiyor:', {
          url: config.url,
          method: config.method,
        });
      } catch {}
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise = null;

// Oturum yalnızca sunucu yenileme anahtarını reddederse veya anahtar yoksa kapanır; ağ/5xx hatasında korunur
export const isSessionRejected = (error) => {
  const status = error?.response?.status;
  return status === 400 || status === 401 || error?.code === 'NO_REFRESH_TOKEN';
};

const refreshSession = async () => {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = await sessionStore.getRefreshToken();
      if (!refreshToken) throw Object.assign(new Error('Yenileme anahtarı bulunamadı.'), { code: 'NO_REFRESH_TOKEN' });
      const response = await axios.post(`${BASE_URL}/Auth/Refresh`, { refreshToken }, {
        timeout: 30000,
        headers: { 'Content-Type': 'application/json' },
      });
      const data = response?.data?.data ?? response?.data ?? {};
      const accessToken = data.token || data.accessToken;
      const nextRefreshToken = data.refreshToken;
      if (!accessToken || !nextRefreshToken) throw new Error('Oturum yenilenemedi.');
      await sessionStore.setTokens(accessToken, nextRefreshToken);
      const storedUserRaw = await AsyncStorage.getItem('user');
      let storedUser = {};
      try {
        storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : {};
      } catch {
        storedUser = {};
      }
      const user = {
        ...storedUser,
        id: data.id,
        email: data.email,
        fullName: data.fullName,
        phoneNumber: data.phoneNumber,
        iban: data.iban,
        profileImageUrl: data.profileImageUrl,
      };
      await AsyncStorage.setItem('user', JSON.stringify(user));
      eventBus.emit('auth:refreshed', { token: accessToken, user });
      return accessToken;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

api.interceptors.response.use(
  (res) => {
    return res;
  },
  async (error) => {
    // Ayrıntılı log (native'de CORS yok; bağlantı sorunlarını görmek için)
    try {
      console.error('🔍 API Error', {
        url: error?.config?.url,
        baseURL: error?.config?.baseURL,
        method: error?.config?.method,
        timeout: error?.config?.timeout,
        message: error?.message,
        status: error?.response?.status,
        statusText: error?.response?.statusText,
        data: error?.response?.data,
      });
    } catch {}

    if (error?.response?.status === 401) {
      const urlPath = typeof error?.config?.url === 'string' ? error.config.url : '';
      const isAuthRequest = urlPath.startsWith('/Auth/') || urlPath.startsWith('Auth/');
      if (!isAuthRequest && !error.config?._roomoraRetry) {
        try {
          const accessToken = await refreshSession();
          error.config._roomoraRetry = true;
          error.config.headers = error.config.headers || {};
          error.config.headers.Authorization = `Bearer ${accessToken}`;
          return api.request(error.config);
        } catch (refreshError) {
          if (isSessionRejected(refreshError)) {
            await sessionStore.clearTokens().catch(() => {});
            await AsyncStorage.removeItem('user').catch(() => {});
            eventBus.emit('auth:unauthorized');
          }
        }
      }
    }
    return Promise.reject(error);
  }
);

// ---------------- AUTH ----------------
export const authApi = {
  login: async (payload) => {
    try {
      const res = await api.post('/Auth/Login', payload);
      const raw = res?.data || {};
      const data = raw?.data ?? raw ?? {};

      const pickFirst = (obj, keys) => keys.map(k => obj?.[k]).find(v => v != null);
      const tokenFromBody = pickFirst(data, ['token', 'accessToken', 'jwt', 'jwtToken']) || pickFirst(raw, ['token', 'accessToken', 'jwt', 'jwtToken']);
      const authHeader = res?.headers?.authorization || res?.headers?.Authorization;
      const tokenFromHeader = typeof authHeader === 'string' ? authHeader.replace(/^[Bb]earer\s+/,'') : undefined;
      const token = tokenFromBody || tokenFromHeader;
      const refreshToken = data?.refreshToken ?? raw?.refreshToken;
      const nestedUser = pickFirst(data, ['user', 'userDto', 'account', 'profile']) || pickFirst(raw, ['user', 'userDto', 'account', 'profile']);
      const user = nestedUser || (token ? {
        id: data?.id ?? raw?.id ?? 0,
        email: data?.email ?? raw?.email,
        fullName: data?.fullName ?? raw?.fullName,
        phoneNumber: data?.phoneNumber ?? raw?.phoneNumber,
        iban: data?.iban ?? raw?.iban,
        profileImageUrl: data?.profileImageUrl ?? raw?.profileImageUrl,
      } : undefined);

      // Normalize edilmiş dönüş: LoginScreen daha kolay karar verebilsin
      return { data: { token, refreshToken, user, raw } };
    } catch (err) {
      // Sunucu yanıt verdiyse (401 vb.) gerçek hatayı göster; fetch ile tekrar deneme
      if (err?.response) throw err;
      // Axios timeout veya XHR kaynaklı sorunlarda fetch ile fallback denemesi
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        const res = await fetch(`${BASE_URL}/Auth/Login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        const raw = await res.json().catch(() => ({}));
        const data = raw?.data ?? raw ?? {};
        const token = data?.token || data?.accessToken || undefined;
        const refreshToken = data?.refreshToken || undefined;
        const user = data?.user || data?.userDto || (token ? {
          id: data?.id ?? raw?.id ?? 0,
          email: data?.email ?? raw?.email,
          fullName: data?.fullName ?? raw?.fullName,
          phoneNumber: data?.phoneNumber ?? raw?.phoneNumber,
          iban: data?.iban ?? raw?.iban,
          profileImageUrl: data?.profileImageUrl ?? raw?.profileImageUrl,
        } : undefined);
        return { data: { token, refreshToken, user, raw } };
      } catch (fallbackErr) {
        throw err;
      }
    }
  },
  googleLogin: async (idToken) => {
    const res = await api.post('/Auth/GoogleLogin', { idToken });
    const raw = res?.data || {};
    const data = raw?.data ?? raw ?? {};

    const pickFirst = (obj, keys) => keys.map(k => obj?.[k]).find(v => v != null);
    const tokenFromBody = pickFirst(data, ['token', 'accessToken', 'jwt', 'jwtToken']) || pickFirst(raw, ['token', 'accessToken', 'jwt', 'jwtToken']);
    const authHeader = res?.headers?.authorization || res?.headers?.Authorization;
    const tokenFromHeader = typeof authHeader === 'string' ? authHeader.replace(/^[Bb]earer\s+/,'') : undefined;
    const token = tokenFromBody || tokenFromHeader;
    const refreshToken = data?.refreshToken ?? raw?.refreshToken;
    const nestedUser = pickFirst(data, ['user', 'userDto', 'account', 'profile']) || pickFirst(raw, ['user', 'userDto', 'account', 'profile']);
    // Backend LoginResponseDto düz alanlar döner (id/email/fullName), iç içe user objesi yok — yoksa buradan kur.
    const user = nestedUser || (token ? {
      id: data?.id ?? raw?.id ?? 0,
      email: data?.email ?? raw?.email,
      fullName: data?.fullName ?? raw?.fullName,
      phoneNumber: data?.phoneNumber ?? raw?.phoneNumber,
      iban: data?.iban ?? raw?.iban,
      profileImageUrl: data?.profileImageUrl ?? raw?.profileImageUrl,
    } : undefined);

    return { data: { token, refreshToken, user, raw } };
  },
  appleLogin: async (identityToken, fullName) => {
    const res = await api.post('/Auth/AppleLogin', { identityToken, fullName });
    const raw = res?.data || {};
    const data = raw?.data ?? raw ?? {};

    const pickFirst = (obj, keys) => keys.map(k => obj?.[k]).find(v => v != null);
    const token = pickFirst(data, ['token', 'accessToken', 'jwt', 'jwtToken']) || pickFirst(raw, ['token', 'accessToken', 'jwt', 'jwtToken']);
    const refreshToken = data?.refreshToken ?? raw?.refreshToken;
    const user = token ? {
      id: data?.id ?? raw?.id ?? 0,
      email: data?.email ?? raw?.email,
      fullName: data?.fullName ?? raw?.fullName,
      phoneNumber: data?.phoneNumber ?? raw?.phoneNumber,
      iban: data?.iban ?? raw?.iban,
      profileImageUrl: data?.profileImageUrl ?? raw?.profileImageUrl,
    } : undefined;

    return { data: { token, refreshToken, user, raw } };
  },
  sendVerificationCode: (email, purpose = 'register') => api.post('/Auth/SendVerificationCode', { email, purpose }),
  verifyCodeAndRegister: (email, code, fullName, password, invitationToken) =>
    api.post('/Auth/VerifyCodeAndRegister', { email, code, fullName, password, invitationToken }).then((res) => {
      const raw = res?.data || {};
      const data = raw?.data ?? raw ?? {};
      const token = data?.token || data?.accessToken || raw?.token;
      const refreshToken = data?.refreshToken || raw?.refreshToken;
      const user = token
        ? {
            ...(data?.user || raw?.user || {}),
            id: data?.user?.id ?? raw?.user?.id ?? data?.id ?? raw?.id ?? 0,
            email: data?.user?.email ?? raw?.user?.email ?? data?.email ?? raw?.email ?? email,
            fullName: data?.user?.fullName ?? raw?.user?.fullName ?? data?.fullName ?? raw?.fullName ?? fullName,
          }
        : undefined;
      return { data: { token, refreshToken, user, raw } };
    }),
  refreshSession,
  logout: async () => {
    const refreshToken = await sessionStore.getRefreshToken();
    if (refreshToken) await api.post('/Auth/Logout', { refreshToken });
  },
  verifyCodeForReset: (email, code) => api.post('/Auth/VerifyCodeForReset', { email, code }),
  resetPassword: (email, code, newPassword) =>
    api.post('/Auth/ResetPassword', { email, code, newPassword }),
  updateProfile: (userId, data) => api.put(`/Users/${userId}/Profile`, data),
  uploadProfileImage: (userId, image) => {
    const formData = new FormData();
    formData.append('image', image);
    return api.post(`/Users/${userId}/ProfileImage`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
  deleteAccount: (userId) => api.delete(`/Users/${userId}/Account`),
};

// ---------------- HOUSES ----------------
export const houseApi = {
  create: (name, creatorUserId) => api.post('/Houses', { name, creatorUserId }),
  getById: (id) => api.get(`/Houses/${id}`),
  removeMember: (houseId, userId) => api.delete(`/Houses/${houseId}/members/${userId}`),
  sendInvitation: (houseId, email) => api.post(`/Houses/${houseId}/invitations`, { email }),
  // WhatsApp vb. ile paylaşılan davet; süresi dolmamışsa aynı link döner
  createInviteLink: (houseId, renew = false) => api.post(`/Houses/${houseId}/invitations/link`, { renew }),
  acceptInvitation: (userIdOrInvitationCode, invitationCode) => {
    if (invitationCode == null) {
      return api.post('/Houses/AcceptInvitation', { invitationCode: userIdOrInvitationCode });
    }
    return api.post('/Houses/AcceptInvitation', { userId: userIdOrInvitationCode, invitationCode });
  },
  getMembers: (houseId) => api.get(`/Houses/${houseId}/members`),
  uploadCoverImage: (houseId, image) => {
    const formData = new FormData();
    formData.append('image', image);
    return api.post(`/Houses/${houseId}/CoverImage`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },

  // Debts
  getUserDebts: (userId, houseId) => api.get(`/Houses/GetUserDebts/${userId}/${houseId}`),
  getUserDebtBetween: (houseId, userAId, userBId) =>
    api.get(`/Houses/GetUserDebtBetween/${houseId}?userAId=${userAId}&userBId=${userBId}`),

  getUserHouses: (userId) => api.get(`/Houses/GetUserHouses/${userId}`),
  createHouse: (houseData) => api.post('/Houses', houseData),
};

export const quickExpenseTemplatesApi = {
  list: (houseId) => api.get(`/QuickExpenseTemplates/house/${Number(houseId)}`),
  create: (body) => api.post('/QuickExpenseTemplates', body),
  update: (id, body) => api.put(`/QuickExpenseTemplates/${Number(id)}`, body),
  remove: (id) => api.delete(`/QuickExpenseTemplates/${Number(id)}`),
};

export const pushDevicesApi = {
  register: (body) => api.post('/PushDevices', body),
  unregister: (token) => api.delete('/PushDevices', { params: { token } }),
  test: () => api.post('/PushDevices/test', null, { timeout: 30000 }),
};

// ---------------- IN-APP NOTIFICATIONS ----------------
export const notificationsApi = {
  mine: (houseId, take = 50) => api.get('/Notifications/mine', { params: { houseId: houseId || undefined, take } }),
  markAllRead: () => api.post('/Notifications/mine/read-all'),
};

// ---------------- LEDGER ----------------
export const ledgerApi = {
  byExpense: (expenseId) => api.get(`/LedgerLines/ByExpense/${expenseId}`),
  byHouse: (houseId) => api.get(`/LedgerLines/ByHouse/${houseId}`),
};

// ---------------- PAYMENTS ----------------
export const paymentsApi = {
  /**
   * CreatePayment (multipart/form-data)
   * payload:
   *  {
   *    houseId, borcluUserId, alacakliUserId,
   *    tutar, paymentMethod|method, note, odemeTarihi?, chargeId?, dekontFile?
   *  }
   */
  create: async (payload) => {
    const fd = new FormData();
    fd.append('HouseId', Number(payload.houseId));
    fd.append('BorcluUserId', Number(payload.borcluUserId));
    fd.append('AlacakliUserId', Number(payload.alacakliUserId));
    fd.append('Tutar', Number(payload.tutar));
    fd.append('PaymentMethod', String(payload.paymentMethod || payload.method || 'Cash'));
    fd.append('OdemeTarihi', payload.odemeTarihi || new Date().toISOString());
    fd.append('Aciklama', payload.note || '');
    if (payload.chargeId != null) fd.append('ChargeId', Number(payload.chargeId));
    if (payload.dekontFile) fd.append('Dekont', payload.dekontFile); // File/Blob

    return api.post('/Payments/CreatePayment', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Listeleme / bekleyenler / onay-red uçları
  getByHouse: (houseId) => api.get(`/Payments/GetPayments/${houseId}`),

  // iki isim de mevcut olsun (eski çağrılar kırılmasın)
  getPendingForUser: (userId) => api.get(`/Payments/GetPendingPayments/${userId}`),
  getPendingPayments: (userId) => api.get(`/Payments/GetPendingPayments/${userId}`),

  approve: (paymentId) => api.post(`/Payments/ApprovePayment/${paymentId}`),
  approvePayment: (paymentId) => api.post(`/Payments/ApprovePayment/${paymentId}`),

  reject: (paymentId) => api.post(`/Payments/RejectPayment/${paymentId}`),
  rejectPayment: (paymentId) => api.post(`/Payments/RejectPayment/${paymentId}`),
};

// ---------------- EXPENSES ----------------
export const expensesApi = {
  // Harcama ekleme - dokümantasyona göre
  create: (body) => api.post('/Expenses', body), // Ana endpoint (mode destekli)
  createIrregular: (body) => api.post('/Expenses/CreateIrregular', body), // Kısa yol
  addExpense: (body) => api.post('/Expenses/AddExpense', body), // Alias
  
  // Harcama listeleme - dokümantasyona göre
  getExpenses: (houseId, month) => {
    const params = month ? { month } : {};
    return api.get(`/Expenses/GetExpenses/${Number(houseId)}`, { params });
  },
  getByHouse: (houseId, params) => api.get(`/Expenses/GetExpenses/${houseId}`, { params }),
  getById: (expenseId) => api.get(`/Expenses/GetExpense/${expenseId}`),
  // Yalnızca kategoriyi değiştirir (tutar/paylar aynı kalır)
  setCategory: (expenseId, category) => api.patch(`/Expenses/${expenseId}/Category`, { category }),
  
  // Harcama güncelleme/silme - dokümantasyona göre
  update: (expenseId, dto) => api.put(`/Expenses/UpdateExpense/${expenseId}`, dto),
  remove: (expenseId) => api.delete(`/Expenses/DeleteExpense/${expenseId}`),
};

// ---------------- SCHEDULED CHARGES ----------------
// Kira/aidat gibi dönemsel tahsilatlar normal borç defterinden ayrı tutulur.
export const scheduledChargesApi = {
  create: (body) => api.post('/RecurringCharges', body),
  getByHouse: (houseId) => api.get(`/RecurringCharges/house/${Number(houseId)}`),
  getMyDue: (houseId) => api.get(`/RecurringCharges/house/${Number(houseId)}/my-due`),
  setSharePaid: (cycleId, userId, isPaid) =>
    api.put(`/RecurringCharges/cycles/${Number(cycleId)}/shares/${Number(userId)}`, { isPaid: Boolean(isPaid) }),
  setExternalPaid: (cycleId, isPaid) =>
    api.put(`/RecurringCharges/cycles/${Number(cycleId)}/external-payment`, { isPaid: Boolean(isPaid) }),
  remove: (planId) => api.delete(`/RecurringCharges/${Number(planId)}`),
};

// ---------------- RECEIPTS ----------------
export const receiptsApi = {
  scan: async ({ houseId, image, image2 }) => {
    const fd = new FormData();
    fd.append('HouseId', Number(houseId));
    fd.append('Image', image);
    if (image2) fd.append('Image2', image2);

    return api.post('/Receipts/Scan', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: image2 ? 120000 : 60000,
    });
  },
  getByHouse: (houseId) => api.get(`/Receipts/ByHouse/${houseId}`),
  getById: (receiptId) => api.get(`/Receipts/${receiptId}`),
  getByExpense: (expenseId) => api.get(`/Receipts/ByExpense/${expenseId}`),
  reparse: (receiptId) => api.post(`/Receipts/${receiptId}/Reparse`),
  update: (receiptId, payload) => api.put(`/Receipts/${receiptId}`, payload),
  updateConverted: (receiptId, payload) => api.put(`/Receipts/${receiptId}/Converted`, payload),
  convertToExpense: (receiptId, payload) => api.post(`/Receipts/${receiptId}/ConvertToExpense`, payload),
  remove: (receiptId) => api.delete(`/Receipts/${receiptId}`),
};

export const houseNotesApi = {
  getBoard: (houseId) => api.get(`/HouseNotes/${houseId}`),
  createSection: (houseId, title) => api.post(`/HouseNotes/${houseId}/sections`, { title }),
  createItem: (sectionId, content) => api.post(`/HouseNotes/sections/${sectionId}/items`, { content }),
  completeItem: (itemId) => api.post(`/HouseNotes/items/${itemId}/complete`),
  deleteItem: (itemId) => api.delete(`/HouseNotes/items/${itemId}`),
  updateSection: (sectionId, title) => api.put(`/HouseNotes/sections/${sectionId}`, { title }),
  deleteSection: (sectionId) => api.delete(`/HouseNotes/sections/${sectionId}`),
};

// ---------------- Haftalık yemek planı ----------------
export const mealPlansApi = {
  options: () => api.get('/MealPlans/options'),
  getPreferences: () => api.get('/MealPlans/preferences'),
  savePreferences: (preferences) => api.put('/MealPlans/preferences', preferences),
  houseMembers: (houseId) => api.get(`/MealPlans/house/${houseId}/members`),
  branches: (latitude, longitude, distanceKm) =>
    api.get('/MealPlans/branches', { params: { latitude, longitude, distanceKm } }),
  // Plan üretmek ve fiyatları çekmek birkaç saniye sürebilir.
  generate: (request) => api.post('/MealPlans/generate', request, { timeout: 60000 }),
  save: (request) => api.post('/MealPlans', request, { timeout: 60000 }),
  week: (houseId, weekStart) => api.get('/MealPlans/week', { params: { houseId, weekStart } }),
  get: (id) => api.get(`/MealPlans/${id}`),
  remove: (id) => api.delete(`/MealPlans/${id}`),
  setCook: (id, slotKey, userId) => api.put(`/MealPlans/${id}/cook`, { slotKey, userId }),
  exportToNotes: (id) => api.post(`/MealPlans/${id}/notes`),
  // Tarifler, tat testi ve "bugün ne pişirsem"
  recipes: (params) => api.get('/MealPlans/recipes', { params }),
  recipe: (id, servings, method) => api.get(`/MealPlans/recipes/${encodeURIComponent(id)}`, { params: { servings, method } }),
  quiz: (count = 12) => api.get('/MealPlans/quiz', { params: { count } }),
  answerQuiz: (answers) => api.post('/MealPlans/quiz', { answers }),
  suggest: (request) => api.post('/MealPlans/suggest', request),
  savePantry: (pantry) => api.put('/MealPlans/pantry', pantry),
};

// ---------------- Tarif yönetimi (yalnız yöneticiler) ----------------
export const mealCatalogApi = {
  me: () => api.get('/MealCatalog/admin/me'),
  options: () => api.get('/MealCatalog/admin/options'),
  ingredients: () => api.get('/MealCatalog/admin/ingredients'),
  ingredient: (id) => api.get(`/MealCatalog/admin/ingredients/${encodeURIComponent(id)}`),
  saveIngredient: (id, body) => api.put(`/MealCatalog/admin/ingredients/${encodeURIComponent(id)}`, body),
  recipes: (query) => api.get('/MealCatalog/admin/recipes', { params: { query } }),
  recipe: (id) => api.get(`/MealCatalog/admin/recipes/${encodeURIComponent(id)}`),
  preview: (body, servings = 2, method) => api.post('/MealCatalog/admin/recipes/preview', body, { params: { servings, method } }),
  saveRecipe: (id, body) => api.put(`/MealCatalog/admin/recipes/${encodeURIComponent(id)}`, body),
  disableRecipe: (id) => api.delete(`/MealCatalog/admin/recipes/${encodeURIComponent(id)}`),
};


// ---------------- CHARGES (Planlı Giderler) - Kaldırıldı, sadece Expenses API kullanılacak ----------------
// chargesApi kaldırıldı - sadece expensesApi kullanılacak

export default api;
