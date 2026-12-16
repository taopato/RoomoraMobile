// Cihaz konumu ve adres çözümleme (expo-location).
// expo-location yerel bir modüldür: bu modülü içermeyen eski uygulama derlemeleri OTA ile
// yeni JavaScript'i alsa bile çökmesin diye modül korumalı yüklenir. Yoksa il listesi kullanılır.
import { Platform } from 'react-native';

let Location = null;
try {
  // eslint-disable-next-line global-require
  Location = require('expo-location');
  if (typeof Location?.getCurrentPositionAsync !== 'function') Location = null;
} catch {
  Location = null;
}

export const canUseDeviceLocation = () => Location !== null;

// Web'de adres çözümleme bir harita API anahtarı ister; orada il listesini kullanıyoruz.
export const canGeocodeText = () => Location !== null && Platform.OS !== 'web';

const labelFromAddress = (address) => {
  if (!address) return null;
  const parts = [address.district || address.subregion || address.name, address.city || address.region]
    .filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index);
  return parts.length ? parts.join(', ') : null;
};

const ensurePermission = async () => {
  const current = await Location.getForegroundPermissionsAsync();
  if (current?.granted) return true;
  const asked = await Location.requestForegroundPermissionsAsync();
  return Boolean(asked?.granted);
};

/** GPS konumu. İzin verilmezse { denied: true } döner. */
export async function getCurrentLocation() {
  if (!Location) return { unavailable: true };
  if (!(await ensurePermission())) return { denied: true };
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy?.Balanced ?? 3 });
  const latitude = position?.coords?.latitude;
  const longitude = position?.coords?.longitude;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return { unavailable: true };

  let label = null;
  if (Platform.OS !== 'web') {
    try {
      const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
      label = labelFromAddress(address);
    } catch {
      label = null;
    }
  }
  return { latitude, longitude, label: label || 'Konumum' };
}

/** "Moda, Kadıköy" gibi bir metni koordinata çevirir (telefonun kendi adres servisiyle). */
export async function geocodePlace(text) {
  const query = String(text || '').trim();
  if (!query || !canGeocodeText()) return null;
  if (Platform.OS === 'android' && !(await ensurePermission())) return { denied: true };
  const results = await Location.geocodeAsync(/türkiye|turkey/i.test(query) ? query : `${query}, Türkiye`);
  const first = results?.find((item) => item.latitude >= 35 && item.latitude <= 43 && item.longitude >= 25 && item.longitude <= 45);
  if (!first) return null;
  return { latitude: first.latitude, longitude: first.longitude, label: query };
}
