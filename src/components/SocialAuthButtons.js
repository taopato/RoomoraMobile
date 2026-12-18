import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Alert, Text, TouchableOpacity } from '../shared/i18n';
import { useTheme } from '../shared/theme/ThemeProvider';
import { GOOGLE_CLIENT_IDS } from '../shared/config/env';
import { authApi } from '../services/api';

WebBrowser.maybeCompleteAuthSession();

function WebGoogleButton({ disabled, run, onSuccess, register }) {
  const { theme } = useTheme();
  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: GOOGLE_CLIENT_IDS.web,
    redirectUri: AuthSession.makeRedirectUri({ scheme: 'roomora', path: 'oauthredirect' }),
    scopes: ['openid', 'profile', 'email'],
  });

  return (
    <TouchableOpacity
      style={[styles.webGoogle, { borderColor: theme.colors.neutral[200], backgroundColor: theme.colors.background }]}
      onPress={() => run('google', async () => {
        const response = await promptAsync();
        if (response.type === 'cancel' || response.type === 'dismiss') return;
        if (response.type !== 'success') throw new Error('İşlem tamamlanamadı.');
        const idToken = response.params?.id_token || response.authentication?.idToken;
        if (!idToken) throw new Error('Google kimlik belirteci alınamadı.');
        await onSuccess(idToken);
      })}
      disabled={!request || disabled}
      activeOpacity={0.85}
    >
      <Text style={[styles.googleIcon, { color: theme.colors.primary[600] }]}>G</Text>
      <Text style={[styles.googleText, { color: theme.colors.text.primary }]}>
        {register ? 'Google ile hesap oluştur' : 'Google ile giriş yap'}
      </Text>
    </TouchableOpacity>
  );
}

function NativeGoogleButton({ disabled, run, onSuccess }) {
  const { GoogleSignin, GoogleSigninButton } = require('@react-native-google-signin/google-signin');

  return (
    <GoogleSigninButton
      style={styles.nativeGoogle}
      size={GoogleSigninButton.Size.Wide}
      color={GoogleSigninButton.Color.Light}
      disabled={disabled}
      onPress={() => run('google', async () => {
        GoogleSignin.configure({
          webClientId: GOOGLE_CLIENT_IDS.web,
          iosClientId: GOOGLE_CLIENT_IDS.ios,
        });
        if (Platform.OS === 'android' &&
            !await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })) {
          return;
        }
        if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
        const response = await GoogleSignin.signIn();
        if (response.type === 'cancelled') return;
        const idToken = response.data?.idToken;
        if (!idToken) throw new Error('Google kimlik belirteci alınamadı.');
        await onSuccess(idToken);
      })}
    />
  );
}

export default function SocialAuthButtons({ onAuthenticated, register = false, disabled = false }) {
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const isExpoGo = Constants.executionEnvironment === 'storeClient' || Constants.appOwnership === 'expo';
  const isWeb = Platform.OS === 'web';
  const googleReady = Boolean(GOOGLE_CLIENT_IDS.web && (
    isWeb || (!isExpoGo && (
      Platform.OS === 'android' ? GOOGLE_CLIENT_IDS.android : GOOGLE_CLIENT_IDS.ios
    ))
  ));

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
  }, []);

  const run = async (provider, action) => {
    if (disabled || active.current) return;
    active.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (error?.code === 'ERR_REQUEST_CANCELED') return;
      const serverMessage = error?.response?.data?.message || error?.response?.data;
      Alert.alert(
        provider === 'google' ? 'Google girişi başarısız' : 'Apple girişi başarısız',
        (typeof serverMessage === 'string' && serverMessage) || error?.message || 'İşlem tamamlanamadı.'
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  };

  const handleGoogle = async (token) => {
    const response = await authApi.googleLogin(token);
    await onAuthenticated(response.data);
  };

  const handleApple = () => run('apple', async () => {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple kimlik belirteci alınamadı.');
    const fullName = credential.fullName
      ? [credential.fullName.givenName, credential.fullName.familyName].filter(Boolean).join(' ')
      : undefined;
    const response = await authApi.appleLogin(credential.identityToken, fullName);
    await onAuthenticated(response.data);
  });

  if (!googleReady && !appleAvailable) return null;

  const GoogleButton = isWeb ? WebGoogleButton : NativeGoogleButton;
  return (
    <View>
      {googleReady && (
        <GoogleButton disabled={disabled || busy} run={run} onSuccess={handleGoogle} register={register} />
      )}
      {Platform.OS === 'ios' && appleAvailable && (
        <View pointerEvents={disabled || busy ? 'none' : 'auto'} style={styles.apple}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={register
              ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
              : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={12}
            style={styles.appleButton}
            onPress={handleApple}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  nativeGoogle: { width: '100%', height: 52, marginTop: 10, alignSelf: 'center' },
  apple: { marginTop: 12 },
  appleButton: { height: 48, width: '100%' },
  webGoogle: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  googleIcon: { fontSize: 20, fontWeight: '900' },
  googleText: { fontSize: 15, fontWeight: '700' },
});
