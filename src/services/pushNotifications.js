import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { pushDevicesApi } from './api';
import { getActiveLanguage, translate } from '../shared/i18n/runtime';

const TOKEN_KEY = 'roomora:expo-push-token';
const BILL_REMINDERS_KEY = 'roomora:bill-reminder-ids';
const INACTIVITY_REMINDER_KEY = 'roomora:inactivity-reminder-id';
const PREFERENCES_KEY = 'notification_preferences';
const DEFAULT_PREFERENCES = { payment: true, bill: true, house: true, inactivity: false };
let reminderSync = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Kayıt sonucu: granted | denied | undetermined | unsupported | error
let pushStatus = { state: 'unknown', canAskAgain: true, error: '' };
const statusListeners = new Set();
const setPushStatus = (next) => {
  pushStatus = { ...pushStatus, ...next };
  statusListeners.forEach((listener) => listener(pushStatus));
};
export const getPushStatus = () => pushStatus;
export function subscribeToPushStatus(listener) {
  statusListeners.add(listener);
  listener(pushStatus);
  return () => statusListeners.delete(listener);
}

const LAST_REGISTER_KEY = 'roomora:push-registered-at';
const REGISTER_REFRESH_MS = 6 * 60 * 60 * 1000;

// Uygulama her öne geldiğinde çağrılır: izin sonradan açıldıysa veya token değiştiyse cihaz yeniden kaydolur
export async function ensurePushRegistration({ force = false } = {}) {
  if (Platform.OS === 'web' || !Device.isDevice) {
    setPushStatus({ state: 'unsupported' });
    return null;
  }
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    setPushStatus({ state: permission.status, canAskAgain: permission.canAskAgain !== false });
    // İlk açılışta izin hiç sorulmadıysa sor; reddedildiyse ekranda uyarı gösterilir
    if (permission.status !== 'undetermined') return null;
  }
  const lastRegistered = Number(await AsyncStorage.getItem(LAST_REGISTER_KEY)) || 0;
  if (!force && permission.status === 'granted' && Date.now() - lastRegistered < REGISTER_REFRESH_MS) {
    setPushStatus({ state: 'granted', error: '' });
    return AsyncStorage.getItem(TOKEN_KEY);
  }
  return registerPushNotifications();
}

// Ana ekrandaki "Bildirimleri aç" düğmesi: sorulabiliyorsa izin ister, sorulamıyorsa sistem ayarlarını açar
export async function requestPushPermissionFromUser() {
  if (Platform.OS === 'web' || !Device.isDevice) return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.status !== 'granted' && current.canAskAgain === false) {
    await Linking.openSettings().catch(() => {});
    return false;
  }
  const token = await registerPushNotifications().catch(() => null);
  return Boolean(token);
}

export async function registerPushNotifications(preferences = {}) {
  try {
    return await registerPushNotificationsNow(preferences);
  } catch (error) {
    // Android'de Firebase yapılandırması yoksa token alınamaz; hata sessizce kaybolmasın
    setPushStatus({ state: 'error', error: String(error?.message || error || '').slice(0, 200) });
    throw error;
  }
}

async function registerPushNotificationsNow(preferences = {}) {
  if (Platform.OS === 'web' || !Device.isDevice) {
    setPushStatus({ state: 'unsupported' });
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Roomora',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const current = await Notifications.getPermissionsAsync();
  const permission = current.status === 'granted'
    ? current
    : await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') {
    setPushStatus({ state: permission.status, canAskAgain: permission.canAskAgain !== false });
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId
    || Constants.easConfig?.projectId;
  if (!projectId) {
    setPushStatus({ state: 'error', error: 'projectId' });
    return null;
  }

  let storedPreferences = {};
  try {
    storedPreferences = JSON.parse(await AsyncStorage.getItem(PREFERENCES_KEY)) || {};
  } catch {
    storedPreferences = {};
  }
  const resolvedPreferences = { ...DEFAULT_PREFERENCES, ...storedPreferences, ...preferences };
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await AsyncStorage.setItem(TOKEN_KEY, token);
  await pushDevicesApi.register({
    expoPushToken: token,
    platform: Platform.OS,
    languageCode: getActiveLanguage(),
    deviceName: Device.deviceName || Device.modelName || undefined,
    paymentEnabled: resolvedPreferences.payment !== false,
    billEnabled: resolvedPreferences.bill !== false,
    groupEnabled: resolvedPreferences.house !== false,
  });
  await AsyncStorage.setItem(LAST_REGISTER_KEY, String(Date.now()));
  setPushStatus({ state: 'granted', canAskAgain: true, error: '' });
  await syncInactivityReminder(resolvedPreferences.inactivity === true);
  return token;
}

// Ayarlardaki deneme: izin, cihaz kaydı ve Expo/Apple teslim sonucunu tek mesajda anlatır
export async function testPushNotifications() {
  if (Platform.OS === 'web' || !Device.isDevice) return { ok: false, reason: 'device' };
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.status !== 'granted') return { ok: false, reason: 'permission' };
  }
  try {
    const token = await registerPushNotifications();
    if (!token) return { ok: false, reason: 'token' };
  } catch (error) {
    return { ok: false, reason: 'register', detail: error?.response?.status || error?.message || '' };
  }
  const response = await pushDevicesApi.test();
  const devices = Array.isArray(response?.data?.devices) ? response.data.devices : [];
  if (devices.length === 0) return { ok: false, reason: 'noDevice' };
  const current = devices.find((device) => device.platform === Platform.OS) || devices[0];
  if (current.status === 'error') return { ok: false, reason: 'expo', detail: current.error || '' };
  return { ok: true, status: current.status, devices: devices.length };
}

export async function unregisterPushNotifications() {
  await clearLocalReminders();
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) await pushDevicesApi.unregister(token).catch(() => {});
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(LAST_REGISTER_KEY);
}

// Oturum kapanınca önceki kullanıcının yerel hatırlatmaları kalmasın
export async function clearLocalReminders() {
  // Aynı telefonda başka bir hesap açılırsa cihaz o hesaba hemen yeniden kaydolsun
  await AsyncStorage.removeItem(LAST_REGISTER_KEY).catch(() => {});
  await syncInactivityReminder(false).catch(() => {});
  await syncBillReminders([], false).catch(() => {});
  await syncMissingBillReminder().catch(() => {});
}

export function syncInactivityReminder(enabled) {
  reminderSync = reminderSync.catch(() => {}).then(async () => {
    if (Platform.OS === 'web') return;
    const previousId = await AsyncStorage.getItem(INACTIVITY_REMINDER_KEY);
    if (previousId) {
      await Notifications.cancelScheduledNotificationAsync(previousId).catch(() => {});
      await AsyncStorage.removeItem(INACTIVITY_REMINDER_KEY);
    }
    if (!enabled) return;

    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: translate('Roomora seni bekliyor'),
        body: translate('Son harcamalarını eklemeyi unutma.'),
        data: { route: 'MainTabs' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 48 * 60 * 60,
      },
    });
    await AsyncStorage.setItem(INACTIVITY_REMINDER_KEY, id);
  });
  return reminderSync;
}

export async function refreshInactivityReminder() {
  let preferences = {};
  try {
    preferences = JSON.parse(await AsyncStorage.getItem(PREFERENCES_KEY)) || {};
  } catch {
    preferences = {};
  }
  await syncInactivityReminder(preferences.inactivity === true);
}

export function subscribeToNotificationNavigation(onOpen) {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response?.notification?.request?.content?.data || {};
    onOpen?.(data);
  });
  return () => subscription.remove();
}

let billReminderSync = Promise.resolve();

// Eşzamanlı çağrılar sırayla çalışsın; aksi halde iptal edilemeyen kopya hatırlatmalar kalır
export function syncBillReminders(plans = [], enabled = true) {
  billReminderSync = billReminderSync.catch(() => {}).then(() => syncBillRemindersNow(plans, enabled));
  return billReminderSync;
}

async function syncBillRemindersNow(plans, enabled) {
  if (Platform.OS === 'web') return;
  let preferences = {};
  try {
    preferences = JSON.parse(await AsyncStorage.getItem(PREFERENCES_KEY)) || {};
  } catch {
    preferences = {};
  }
  if (preferences.bill === false) enabled = false;
  const previousRaw = await AsyncStorage.getItem(BILL_REMINDERS_KEY);
  let previous = [];
  try { previous = previousRaw ? JSON.parse(previousRaw) : []; } catch { previous = []; }
  await Promise.all(previous.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  if (!enabled) {
    await AsyncStorage.setItem(BILL_REMINDERS_KEY, '[]');
    return;
  }

  const now = new Date();
  const identifiers = [];
  for (const plan of plans) {
    const dueDay = Number(plan?.dueDay);
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28 || plan?.amountMode === 'Variable') continue;
    const trigger = new Date(now.getFullYear(), now.getMonth(), Math.max(1, dueDay - 1), 10, 0, 0, 0);
    if (trigger <= now) trigger.setMonth(trigger.getMonth() + 1);
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: translate('Yaklaşan fatura'),
        body: translate(`${plan?.title || 'Fatura'} için ödeme zamanı yaklaşıyor.`),
        data: { route: 'Faturalar', houseId: plan?.houseId },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: trigger },
    });
    identifiers.push(id);
  }
  await AsyncStorage.setItem(BILL_REMINDERS_KEY, JSON.stringify(identifiers));
}

const MISSING_BILL_REMINDER_KEY = 'roomora:missing-bill-reminder-id';
let missingBillReminderSync = Promise.resolve();

// Bu ay girilmemiş temel faturalar için tek bir yerel hatırlatma (fatura bildirim tercihine bağlı)
export function syncMissingBillReminder({ title, body, date, houseId } = {}) {
  missingBillReminderSync = missingBillReminderSync.catch(() => {}).then(async () => {
    if (Platform.OS === 'web') return;
    const previousId = await AsyncStorage.getItem(MISSING_BILL_REMINDER_KEY);
    if (previousId) {
      await Notifications.cancelScheduledNotificationAsync(previousId).catch(() => {});
      await AsyncStorage.removeItem(MISSING_BILL_REMINDER_KEY);
    }
    if (!title || !body || !(date instanceof Date) || date <= new Date()) return;
    let preferences = {};
    try { preferences = JSON.parse(await AsyncStorage.getItem(PREFERENCES_KEY)) || {}; } catch { preferences = {}; }
    if (preferences.bill === false) return;
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: translate(title), body: translate(body), data: { route: 'Faturalar', houseId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    });
    await AsyncStorage.setItem(MISSING_BILL_REMINDER_KEY, id);
  });
  return missingBillReminderSync;
}
