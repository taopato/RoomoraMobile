import { useAuth, favoriteHouseStorageKey } from '../context/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { houseApi } from '../services/api';
import { Alert } from '../shared/i18n';

export function useCompleteAuth(route) {
  const { login, setDefaultHouseId } = useAuth();

  return async ({ user, token, refreshToken }) => {
    if (!user || !token) {
      throw new Error('Oturum yanıtı eksik.');
    }

    await login(user, token, refreshToken);

    const invitationToken = route?.params?.invitationToken;
    // Davet geçersizse giriş yine geçerlidir; kullanıcıya yalnız davetin sonucu söylenir
    if (invitationToken) try {
      const response = await houseApi.acceptInvitation(invitationToken);
      const joinedHouseId = Number(
        response?.data?.houseId ||
        response?.data?.data?.houseId ||
        route?.params?.invitationHouseId ||
        0
      );

      if (joinedHouseId) {
        try {
          const houseResponse = await houseApi.getById(joinedHouseId);
          const house = houseResponse?.data?.data ?? houseResponse?.data;
          await setDefaultHouseId(joinedHouseId, house?.name, house?.groupType || 'Home');
        } catch {
          await setDefaultHouseId(joinedHouseId);
        }
      }
    } catch (error) {
      Alert.alert('Gruba katılamadın', error?.response?.data?.message || 'Davet linkine tekrar dokunmayı dene.');
    }

    const userId = Number(user?.id ?? user?.userId ?? 0);
    if (!userId || await AsyncStorage.getItem(favoriteHouseStorageKey(userId)).catch(() => null)) {
      return;
    }

    try {
      const response = await houseApi.getUserHouses(userId);
      const raw = response?.data?.data ?? response?.data ?? [];
      const houses = Array.isArray(raw) ? raw : raw ? [raw] : [];
      const firstHouse = houses[0];
      const houseId = firstHouse?.id ?? firstHouse?.Id;
      if (houseId) {
        await setDefaultHouseId(
          houseId,
          firstHouse?.name ?? firstHouse?.Name,
          firstHouse?.groupType ?? firstHouse?.GroupType ?? 'Home'
        );
      }
    } catch (error) {
      console.error('Varsayilan ev secilemedi:', error?.response?.data || error?.message || error);
    }
  };
}
