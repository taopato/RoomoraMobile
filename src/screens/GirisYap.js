import React, { useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCompleteAuth } from '../context/useCompleteAuth';
import { authApi } from '../services/api';
import SocialAuthButtons from '../components/SocialAuthButtons';
import { useCommonStyles } from '../shared/ui/CommonStyles';
import { useTheme } from '../shared/theme/ThemeProvider';
import { TextInput as ThemedTextInput } from '../shared/ui/TextInput';
import KeyboardAwareScreen from '../shared/ui/KeyboardAwareScreen';
import { Button as ThemedButton } from '../shared/ui/Button';
import { isValidEmail, normalizeEmail } from '../shared/validation/authValidation';
import { shadow } from '../shared/ui/shadow';
import LanguageToggle from '../components/LanguageToggle';

import { Text, Alert } from '../shared/i18n';

import { TouchableOpacity } from '../shared/i18n';

const GirisYap = ({ navigation, route }) => {
  const completeAuth = useCompleteAuth(route);
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const CommonStyles = useCommonStyles();
  const invitationEmail = route?.params?.invitationEmail || '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !password.trim()) {
      Alert.alert('Hata', 'Lütfen e-posta ve şifrenizi girin.');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      Alert.alert('Hata', 'Lütfen geçerli bir e-posta adresi girin.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.login({
        email: normalizedEmail,
        password,
      });
      const raw = response?.data || {};
      const data = raw?.data ?? raw ?? {};

      const getDeep = (obj, predicate) => {
        const stack = [obj];
        while (stack.length) {
          const current = stack.pop();
          if (!current || typeof current !== 'object') continue;
          if (predicate(current)) return current;
          for (const key of Object.keys(current)) {
            const value = current[key];
            if (value && typeof value === 'object') stack.push(value);
          }
        }
        return null;
      };

      const findValueByKeyList = (obj, keys) => {
        const lowered = keys.map((key) => key.toLowerCase());
        const node = getDeep(obj, (candidate) =>
          Object.keys(candidate).some((key) => lowered.includes(key.toLowerCase()))
        );

        if (!node) return undefined;
        for (const key of Object.keys(node)) {
          if (lowered.includes(key.toLowerCase())) return node[key];
        }
        return undefined;
      };

      const token = findValueByKeyList(data, ['token', 'accessToken', 'jwt', 'jwtToken']);
      const refreshToken = findValueByKeyList(data, ['refreshToken']);
      let user = findValueByKeyList(data, ['user', 'userDto', 'account', 'profile', 'userInfo']);

      if (!user) {
        const userId = findValueByKeyList(data, ['userId', 'id']);
        const fullName = findValueByKeyList(data, ['fullName', 'name']);
        const emailFromApi = findValueByKeyList(data, ['email', 'mail']);
        if (userId || fullName || emailFromApi) {
          user = {
            id: userId ?? 0,
            fullName: fullName ?? normalizedEmail,
            email: emailFromApi ?? normalizedEmail,
          };
        }
      }

      if (token && user) {
        await completeAuth({ user, token, refreshToken });
        return;
      }

      Alert.alert('Giriş başarısız', raw?.message || 'Lütfen bilgilerinizi kontrol edin.');
    } catch (error) {
      const status = error?.response?.status;
      const raw =
        error?.response?.data?.message || error?.response?.data || error?.message || '';
      const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
      const lower = text.toLowerCase();

      let message = 'Giriş başarısız. Lütfen bilgilerinizi kontrol edin.';
      if (status === 401 && (lower.includes('kayitli bir kullanici bulunamadi') || lower.includes('uye olun'))) {
        message = 'Bu e-posta ile kayıtlı bir hesap bulunamadı. Lütfen önce üye olun.';
      } else if (status === 401 && (lower.includes('sifreniz yanlis') || lower.includes('wrong password'))) {
        message = 'Şifreniz yanlış. Lütfen tekrar deneyin.';
      } else if (status === 401) {
        message = 'E-posta veya şifre hatalı.';
      } else if (text) {
        message = text;
      }

      Alert.alert('Giriş başarısız', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[CommonStyles.container, { backgroundColor: theme.colors.background }]}>
      <KeyboardAwareScreen
        contentContainerStyle={styles.scrollContent}
        bottomOffset={48}
      >
        <View
          style={[
            CommonStyles.content,
            styles.content,
            { backgroundColor: theme.colors.background, paddingTop: insets.top + 12 },
          ]}
        >
          <LanguageToggle />
          <View style={styles.hero}>
            <View style={[styles.logoTile, shadow(3, 'rgba(23,40,57,0.28)')]}>
              <Image source={require('../assets/icon.png')} style={styles.logoImage} resizeMode="contain" />
            </View>
            <Text style={[styles.heading, { color: theme.colors.text.primary }]}>
              Roomora
            </Text>
            {!!invitationEmail && (
              <Text style={[styles.inviteNote, { color: theme.colors.success[700], backgroundColor: theme.colors.success[50] }]}>
                Davet: {invitationEmail}
              </Text>
            )}
            {!invitationEmail && !!route?.params?.invitationToken && (
              <Text style={[styles.inviteNote, { color: theme.colors.success[700], backgroundColor: theme.colors.success[50] }]}>
                Giriş yapınca gruba katılacaksın
              </Text>
            )}
          </View>

          <View
            style={[
              CommonStyles.card,
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.neutral[200],
              },
            ]}
          >
            <Text style={[styles.fieldLabel, { color: theme.colors.text.primary }]}>E-posta adresi</Text>
            <ThemedTextInput
              style={{ marginBottom: 12 }}
              placeholder="ornek@email.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="next"
            />
            <View style={styles.passwordLabelRow}>
              <Text style={[styles.fieldLabel, { color: theme.colors.text.primary }]}>Şifre</Text>
              <TouchableOpacity onPress={() => navigation.navigate('ForgotPasswordScreen')}>
                <Text style={[styles.forgotLink, { color: theme.colors.primary[700] }]}>Şifremi unuttum</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.passwordField}>
              <ThemedTextInput
                style={styles.passwordInput}
                placeholder="Şifreni gir"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                textContentType="password"
                autoComplete="current-password"
                returnKeyType="done"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                accessibilityLabel={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                style={styles.passwordToggle}
                onPress={() => setShowPassword((current) => !current)}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={21}
                  color={theme.colors.text.secondary}
                />
              </TouchableOpacity>
            </View>

            <ThemedButton title="Giriş Yap" onPress={handleLogin} loading={loading} />

            <SocialAuthButtons onAuthenticated={completeAuth} disabled={loading} />

            <TouchableOpacity onPress={() => navigation.navigate('SignupScreen', route?.params)}>
              <Text style={[styles.link, { color: theme.colors.primary[600] }]}>
                Hesabın yok mu? Kayıt ol
              </Text>
            </TouchableOpacity>
            {!route?.params?.invitationToken && (
              <TouchableOpacity onPress={() => navigation.navigate('DavetiyeKabul')}>
                <Text style={[styles.link, { color: theme.colors.primary[600] }]}>Davet kodum var</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAwareScreen>
    </View>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    justifyContent: 'center',
    paddingVertical: 24,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoTile: {
    width: 124,
    height: 124,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    overflow: 'hidden',
  },
  logoImage: { width: 124, height: 124 },
  heading: {
    fontSize: 30,
    fontWeight: '900',
    marginBottom: 6,
  },
  subheading: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
  },
  inviteNote: {
    borderRadius: 999,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 14,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  card: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 7,
  },
  passwordLabelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 7,
  },
  passwordField: {
    marginBottom: 12,
    position: 'relative',
  },
  passwordInput: {
    marginBottom: 0,
    paddingRight: 48,
  },
  passwordToggle: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    position: 'absolute',
    right: 6,
    top: 5,
    width: 44,
  },
  helper: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  link: {
    marginTop: 14,
    textAlign: 'center',
  },
});

export default GirisYap;
