import React, { useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

import { Text, TextInput } from '../../i18n';
import { getLocale } from '../../i18n/runtime';

export default function MoneyInput({
  label = 'TUTAR',
  value,
  onChangeText,
  placeholder = getLocale() === 'en-US' ? '0.00' : '0,00',
  autoFocus = false,
  inputAccessoryViewID,
  testID,
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  const handleFocus = () => {
    setFocused(true);
    // Android'de selectTextOnFocus seçimi ilk rakam yazılınca yapıyor ve ikinci rakam ilkini siliyor (2-5-0 → 50).
    // Bu yüzden orada dolu tutarı odaklanınca kendimiz seçiyoruz.
    const length = String(value ?? '').length;
    if (Platform.OS === 'android' && length > 0) inputRef.current?.setSelection(0, length);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.row, focused && styles.rowFocused]}>
        <Text style={styles.currency}>₺</Text>
        <TextInput
          ref={inputRef}
          testID={testID}
          style={[styles.input, Platform.OS === 'android' && styles.androidInput, Platform.OS === 'web' && styles.webInput]}
          value={value}
          onChangeText={(text) => {
            // Silmede binlik ayıracı ondalık sanılmasın
            const groupSeparator = getLocale() === 'en-US' ? ',' : '.';
            onChangeText?.(text.length < String(value ?? '').length ? text.split(groupSeparator).join('') : text);
          }}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.text.disabled}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoFocus={autoFocus}
          inputAccessoryViewID={inputAccessoryViewID}
          maxLength={14}
          selectTextOnFocus={Platform.OS !== 'android'}
          onFocus={handleFocus}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label.toLocaleLowerCase(getLocale())}
        />
      </View>
    </View>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: 14,
    paddingVertical: 8,
  },
  label: {
    color: theme.colors.text.secondary,
    fontFamily: theme.typography.semibold,
    fontSize: 11,
    letterSpacing: 0,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
    paddingBottom: 6,
    minWidth: 160,
  },
  rowFocused: {
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.primary[500],
  },
  currency: {
    color: theme.colors.text.secondary,
    fontFamily: theme.typography.medium,
    fontSize: 20,
    marginRight: 4,
    marginBottom: 6,
  },
  input: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 40,
    color: theme.colors.text.primary,
    fontFamily: theme.typography.extrabold,
    fontSize: 44,
    lineHeight: 52,
    textAlign: 'left',
    paddingVertical: 0,
  },
  androidInput: {
    fontFamily: undefined,
    fontWeight: '700',
    fontSize: 40,
    lineHeight: 48,
    minHeight: 60,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  webInput: {
    width: 160,
    flexGrow: 0,
    flexShrink: 0,
  },
});
