import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { nextReviewState } from './storeReviewRules';

const STORAGE_KEY = 'store_review_state';

const WRITE_REVIEW_URLS = {
  ios: 'https://apps.apple.com/app/id6800784560?action=write-review',
  android: 'https://play.google.com/store/apps/details?id=com.taopato.roomora',
};

/**
 * İşi başarıyla biten kullanıcıdan mağazanın kendi puan penceresini ister.
 * Pencerenin gerçekten açılıp açılmayacağına App Store / Google Play karar verir.
 * Hata olursa sessiz kalır; asıl işlemi hiçbir zaman bozmaz.
 */
export const recordSuccessForReview = async () => {
  if (Platform.OS === 'web') return;
  try {
    const stored = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) || '{}');
    const { state, shouldAsk } = nextReviewState(stored, Date.now());
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (shouldAsk && await StoreReview.isAvailableAsync()) await StoreReview.requestReview();
  } catch {
    // Puan isteği hiçbir akışı durdurmaz
  }
};

export const openStoreReviewPage = () => Linking.openURL(WRITE_REVIEW_URLS[Platform.OS] ?? WRITE_REVIEW_URLS.android);
