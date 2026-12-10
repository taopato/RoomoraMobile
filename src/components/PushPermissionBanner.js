import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../shared/theme/ThemeProvider';
import { requestPushPermissionFromUser, subscribeToPushStatus } from '../services/pushNotifications';

import { Text, TouchableOpacity } from '../shared/i18n';

// Telefon bildirim izni kapalıysa ana ekranda görünür; ev arkadaşları harcama eklediğinde haber alınamayacağını anlatır
export default function PushPermissionBanner() {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [status, setStatus] = useState({ state: 'unknown', canAskAgain: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeToPushStatus(setStatus), []);

  if (status.state !== 'denied') return null;

  const enable = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await requestPushPermissionFromUser();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card} testID="push-permission-banner">
      <Ionicons name="notifications-off-outline" size={22} color={theme.colors.warning[700]} />
      <View style={styles.copy}>
        <Text style={styles.title}>Telefon bildirimleri kapalı</Text>
        <Text style={styles.body}>Ev arkadaşların seni ilgilendiren bir harcama veya fatura eklediğinde haberin olmaz.</Text>
      </View>
      <TouchableOpacity style={styles.button} onPress={enable} disabled={busy} accessibilityLabel="Bildirimleri aç">
        <Text style={styles.buttonText}>{status.canAskAgain ? 'Aç' : 'Ayarlar'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.warning[200],
    backgroundColor: theme.colors.warning[50],
    padding: 14,
    marginTop: 14,
  },
  copy: { flex: 1 },
  title: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 14 },
  body: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, marginTop: 2 },
  button: {
    minHeight: 36,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: theme.colors.primary[600],
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: theme.colors.text.onPrimary, fontFamily: theme.typography.bold, fontSize: 13 },
});
