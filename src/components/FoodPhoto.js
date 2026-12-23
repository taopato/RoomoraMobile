import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { FOOD_PHOTOS } from '../constants/foodPhotos';
import { Text } from '../shared/i18n';

export const hasFoodPhoto = (id) => Boolean(FOOD_PHOTOS[id]);

/** Yemeğin gerçek fotoğrafı; o yemeğin fotoğrafı yoksa yanlış yemek göstermek yerine emoji kalır. */
export default function FoodPhoto({ id, emoji, color = '#64748B', emojiSize = 24, style }) {
  if (FOOD_PHOTOS[id]) {
    return <Image source={FOOD_PHOTOS[id]} style={[styles.photo, style]} resizeMode="cover" accessible={false} />;
  }
  return (
    <View style={[styles.fallback, { backgroundColor: `${color}1A` }, style]}>
      <Text style={{ fontSize: emojiSize }}>{emoji}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden' },
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
