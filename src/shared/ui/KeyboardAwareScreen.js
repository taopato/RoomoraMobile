import React, { forwardRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const KeyboardAwareScreen = forwardRef(function KeyboardAwareScreen({
  children,
  contentContainerStyle,
  style,
  bottomOffset = 32,
  ...props
}, ref) {
  const insets = useSafeAreaInsets();
  // Tek nesne olmalı: kütüphane Android'de paddingBottom'ı buradan okur, dizi verilirse 0 sayar
  // ve alttaki düğmeler telefonun gezinme düğmelerinin altında kalır.
  const content = StyleSheet.flatten([styles.content, contentContainerStyle]);
  if (typeof content.paddingBottom === 'number') {
    content.paddingBottom = Math.max(content.paddingBottom, insets.bottom + 16);
  }

  return (
    <KeyboardAwareScrollView
      ref={ref}
      style={[styles.screen, style]}
      contentContainerStyle={content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false}
      enableAutomaticScroll
      enableOnAndroid
      extraHeight={bottomOffset}
      extraScrollHeight={bottomOffset}
      keyboardOpeningTime={0}
      {...props}
    >
      {children}
    </KeyboardAwareScrollView>
  );
});

export default KeyboardAwareScreen;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1 },
});
