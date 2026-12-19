import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Alert, Text, TouchableOpacity } from '../shared/i18n';
import { GOOGLE_CLIENT_IDS } from '../shared/config/env';
import { authApi } from '../services/api';

WebBrowser.maybeCompleteAuthSession();

const SOCIAL_BUTTON_HEIGHT = 48;
const SOCIAL_BUTTON_RADIUS = 12;

function GoogleButton({ disabled, onPress, register }) {
  const label = register ? 'Google ile hesap oluştur' : 'Google ile giriş yap';

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      activeOpacity={0.85}
      disabled={disabled}
      onPress={onPress}
      style={[styles.googleButton, disabled && styles.googleDisabled]}
    >
      <Image
        accessible={false}
        source={require('../assets/google-g.png')}
        resizeMode="contain"
        style={styles.googleIcon}
      />
      <Text style={styles.googleText}>{label}</Text>
    </TouchableOpacity>
  );
}

function WebGoogleButton({ disabled, run, onSuccess, register }) {
  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: GOOGLE_CLIENT_IDS.web,
    redirectUri: AuthSession.makeRedirectUri({ scheme: 'roomora', path: 'oauthredirect' }),
    scopes: ['openid', 'profile', 'email'],
  });

  return (
    <GoogleButton
      register={register}
      onPress={() => run('google', async () => {
        const response = await promptAsync();
        if (response.type === 'cancel' || response.type === 'dismiss') return;
        if (response.type !== 'success') throw new Error('İşlem tamamlanamadı.');
        const idToken = response.params?.id_token || response.authentication?.idToken;
        if (!idToken) throw new Error('Google kimlik belirteci alınamadı.');
        await onSuccess(idToken);
      })}
      disabled={!request || disabled}
    />
  );
}

function NativeGoogleButton({ disabled, run, onSuccess, register }) {
  return (
    <GoogleButton
      register={register}
      disabled={disabled}
      onPress={() => run('google', async () => {
        const { GoogleSignin } = require('@react-native-google-signin/google-signin');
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

  const GoogleSignIn = isWeb ? WebGoogleButton : NativeGoogleButton;
  return (
    <View>
      {googleReady && (
        <GoogleSignIn disabled={disabled || busy} run={run} onSuccess={handleGoogle} register={register} />
      )}
      {Platform.OS === 'ios' && appleAvailable && (
        <View pointerEvents={disabled || busy ? 'none' : 'auto'} style={styles.apple}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={register
              ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
              : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={SOCIAL_BUTTON_RADIUS}
            style={styles.appleButton}
            onPress={handleApple}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  apple: { marginTop: 12 },
  appleButton: { height: SOCIAL_BUTTON_HEIGHT, width: '100%' },
  googleButton: {
    width: '100%',
    minHeight: SOCIAL_BUTTON_HEIGHT,
    marginTop: 12,
    paddingHorizontal: Platform.OS === 'ios' ? 16 : 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#747775',
    borderRadius: SOCIAL_BUTTON_RADIUS,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Platform.OS === 'ios' ? 12 : 10,
  },
  googleDisabled: { opacity: 0.55 },
  googleIcon: { width: 18, height: 18 },
  googleText: {
    color: '#1F1F1F',
    fontFamily: 'GoogleSans_500Medium',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    flexShrink: 1,
  },
});
