import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { houseApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../shared/theme/ThemeProvider';
import { shadow } from '../shared/ui/shadow';
import KeyboardAwareScreen from '../shared/ui/KeyboardAwareScreen';

import { buildInviteMessage, formatInviteCode } from '../utils/inviteLink';
import { Alert, getActiveLanguage, getLocale, Text, TextInput } from '../shared/i18n';

import { TouchableOpacity } from '../shared/i18n';

export default function DavetEt({ navigation, route }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const houseId = Number(route?.params?.houseId || user?.defaultHouseId || 0);
  const houseName = route?.params?.houseName || user?.defaultHouseName || 'Aktif Ev';
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [invite, setInvite] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(true);
  const [inviteError, setInviteError] = useState('');

  const loadInvite = useCallback(async (renew = false) => {
    if (!houseId) {
      setInviteError('Önce bir grup seç.');
      setInviteLoading(false);
      return;
    }
    setInviteLoading(true);
    setInviteError('');
    try {
      const response = await houseApi.createInviteLink(houseId, renew);
      setInvite(response?.data ?? null);
    } catch (error) {
      setInviteError(error?.response?.data?.message || 'Davet linki hazırlanamadı. Bağlantını kontrol et.');
    } finally {
      setInviteLoading(false);
    }
  }, [houseId]);

  useEffect(() => { loadInvite(); }, [loadInvite]);

  const inviteMessage = () => buildInviteMessage({
    link: invite.link,
    code: invite.code,
    groupName: route?.params?.houseName || user?.defaultHouseName,
    groupType: route?.params?.groupType ?? (houseId === Number(user?.defaultHouseId) ? user?.defaultHouseType : undefined),
    language: getActiveLanguage(),
  });

  const shareAnywhere = () => Share.share({ message: inviteMessage() }).catch(() => {});

  const shareOnWhatsApp = async () => {
    const text = encodeURIComponent(inviteMessage());
    try {
      await Linking.openURL(Platform.OS === 'web' ? `https://wa.me/?text=${text}` : `whatsapp://send?text=${text}`);
    } catch {
      // WhatsApp yüklü değilse telefonun paylaşım menüsü açılır
      shareAnywhere();
    }
  };

  const confirmRenew = () => {
    Alert.alert('Linki yenile', 'Daha önce paylaştığın link ve kod artık çalışmaz. Yenisi oluşturulsun mu?', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Yenile', style: 'destructive', onPress: () => loadInvite(true) },
    ]);
  };

  const sendInvite = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!houseId || !cleanEmail) {
      Alert.alert('Eksik bilgi', 'Ev ve e-posta zorunludur.');
      return;
    }

    setLoading(true);
    try {
      await houseApi.sendInvitation(houseId, cleanEmail);
      Alert.alert('Başarılı', 'Davet gönderildi.', [{ text: 'Tamam', onPress: () => navigation.goBack() }]);
    } catch (error) {
      Alert.alert('Hata', error?.response?.data?.message || error?.message || 'Davet gönderilemedi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAwareScreen contentContainerStyle={styles.content} bottomOffset={44}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} activeOpacity={0.82}>
            <Ionicons name="chevron-back" size={26} color={theme.colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Arkadaş Davet Et</Text>
          <View style={styles.avatar}>
            <Ionicons name="person-add" size={20} color={theme.colors.primary[700]} />
          </View>
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{houseName}</Text>
          <Text style={styles.title}>Gruba yeni kişi ekle</Text>
          <Text style={styles.subtitle}>
            Linki arkadaşlarına gönder. Dokunan herkes bu gruba katılabilir.
          </Text>
        </View>

        <View style={[styles.card, styles.linkCard]}>
          {inviteLoading ? (
            <ActivityIndicator color={theme.colors.primary[600]} style={styles.linkLoading} />
          ) : inviteError ? (
            <>
              <Text style={styles.linkHint}>{inviteError}</Text>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => loadInvite()} activeOpacity={0.86}>
                <Text style={styles.secondaryText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </>
          ) : invite ? (
            <>
              <TouchableOpacity style={styles.whatsappButton} onPress={shareOnWhatsApp} activeOpacity={0.86}>
                <Ionicons name="logo-whatsapp" size={22} color="#ffffff" />
                <Text style={styles.primaryText}>WhatsApp'tan gönder</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryButton} onPress={shareAnywhere} activeOpacity={0.86}>
                <Text style={styles.secondaryText}>Başka uygulamayla paylaş</Text>
              </TouchableOpacity>
              <View style={styles.codeRow}>
                <Text style={styles.linkHint}>Davet kodu</Text>
                <Text style={styles.codeText} selectable>{formatInviteCode(invite.code)}</Text>
              </View>
              <View style={styles.codeFooter}>
                <Text style={styles.linkHint}>
                  {'Son gün: '}{new Date(invite.expiresAt).toLocaleDateString(getLocale(), { day: 'numeric', month: 'long' })}
                </Text>
                <TouchableOpacity onPress={confirmRenew} style={styles.renewButton} activeOpacity={0.7}>
                  <Text style={styles.renewText}>Linki yenile</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>E-postayla davet et</Text>
          <TextInput
            style={styles.input}
            placeholder="ornek@email.com"
            placeholderTextColor={theme.colors.text.disabled}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TouchableOpacity style={styles.secondaryButton} onPress={sendInvite} disabled={loading} activeOpacity={0.86}>
            <Text style={styles.secondaryText}>{loading ? 'Gönderiliyor...' : 'Daveti Gönder'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAwareScreen>
    </View>
  );
}

const makeStyles = (theme, insets) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    content: {
      padding: 18,
      paddingTop: insets.top + 14,
      paddingBottom: 36,
    },
    topBar: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 22,
    },
    backButton: {
      alignItems: 'center',
      height: 44,
      justifyContent: 'center',
      width: 44,
    },
    topTitle: {
      color: theme.colors.text.primary,
      fontSize: 22,
      fontWeight: '900',
    },
    avatar: {
      alignItems: 'center',
      backgroundColor: theme.colors.primary[50],
      borderRadius: 22,
      height: 44,
      justifyContent: 'center',
      width: 44,
    },
    avatarText: {
      color: theme.colors.success[700],
      fontSize: 24,
      fontWeight: '900',
    },
    heroCard: {
      backgroundColor: theme.colors.primary[50],
      borderColor: theme.colors.primary[200],
      borderWidth: 1,
      borderRadius: 8,
      marginBottom: 18,
      padding: 18,
      ...shadow(1, 'rgba(23,40,57,0.08)'),
    },
    eyebrow: {
      color: theme.colors.primary[700],
      fontSize: 13,
      fontWeight: '800',
      marginBottom: 10,
    },
    title: {
      color: theme.colors.text.primary,
      fontSize: 24,
      fontWeight: '900',
      lineHeight: 36,
      marginBottom: 10,
    },
    subtitle: {
      color: theme.colors.text.secondary,
      fontSize: 15,
      lineHeight: 22,
    },
    card: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.neutral[200],
      borderRadius: 8,
      borderWidth: 1,
      padding: 20,
      ...shadow(1, 'rgba(23,40,57,0.08)'),
    },
    label: {
      color: theme.colors.text.primary,
      fontSize: 15,
      fontWeight: '800',
      marginBottom: 8,
    },
    input: {
      backgroundColor: theme.colors.background,
      borderColor: theme.colors.neutral[300],
      borderRadius: 8,
      borderWidth: 1,
      color: theme.colors.text.primary,
      fontSize: 16,
      marginBottom: 14,
      minHeight: 54,
      paddingHorizontal: 16,
    },
    linkCard: { marginBottom: 18 },
    linkLoading: { marginVertical: 40 },
    linkHint: { color: theme.colors.text.secondary, fontSize: 14, lineHeight: 20 },
    whatsappButton: {
      alignItems: 'center',
      backgroundColor: '#128C7E',
      borderRadius: 8,
      flexDirection: 'row',
      gap: 10,
      justifyContent: 'center',
      minHeight: 54,
      marginBottom: 12,
    },
    codeRow: {
      alignItems: 'center',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      justifyContent: 'space-between',
      marginTop: 18,
    },
    codeText: { color: theme.colors.text.primary, fontSize: 22, fontWeight: '900', letterSpacing: 2 },
    codeFooter: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    renewButton: { justifyContent: 'center', minHeight: 44 },
    renewText: { color: theme.colors.primary[700], fontSize: 14, fontWeight: '800' },
    primaryText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '900',
    },
    secondaryButton: {
      alignItems: 'center',
      backgroundColor: theme.colors.neutral[100],
      borderRadius: 8,
      justifyContent: 'center',
      minHeight: 54,
    },
    secondaryText: {
      color: theme.colors.text.primary,
      fontSize: 16,
      fontWeight: '900',
    },
  });
