import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Text, TouchableOpacity } from '../shared/i18n';
import { cuisineOf, METHOD_LABELS } from '../utils/mealPlan';

const TYPE_LABELS = { ana: 'Ana yemek', corba: 'Çorba', kahvalti: 'Kahvaltı', tatli: 'Tatlı' };

/** Damak zevki testi: yemekleri tek tek "sever misin?" diye sorar; cevaplar planlara yansır. */
export default function TatTesti({ navigation }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const [recipes, setRecipes] = useState([]);
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState({ liked: 0, disliked: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await mealPlansApi.quiz(12);
      setRecipes(response.data.recipes || []);
      setCounts({ liked: response.data.liked || 0, disliked: response.data.disliked || 0 });
      setIndex(0);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const answer = async (value) => {
    const current = recipes[index];
    if (!current || saving) return;
    setIndex(index + 1);
    if (value === 'skip') return;
    setSaving(true);
    try {
      const response = await mealPlansApi.answerQuiz({ [current.summary.id]: value });
      setCounts({ liked: response.data.liked, disliked: response.data.disliked });
    } catch {
      // Cevap kaydedilemezse soruyu geri getir.
      setIndex((value2) => Math.max(0, value2 - 1));
    } finally {
      setSaving(false);
    }
  };

  const current = recipes[index];
  const done = !loading && !error && !current;

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <PageHeader title="Damak zevki testi" subtitle={recipes.length && !done ? `${Math.min(index + 1, recipes.length)}/${recipes.length}` : undefined} onBack={() => navigation.goBack()} />

        {loading ? <LoadingState label="Yemekler hazırlanıyor..." /> : error ? <ErrorState onRetry={load} /> : done ? (
          <View style={styles.doneBox}>
            <Ionicons name="sparkles-outline" size={40} color={theme.colors.primary[600]} />
            <Text style={styles.doneTitle}>Teşekkürler!</Text>
            <Text style={styles.doneText}>
              {`Şu ana kadar ${counts.liked} yemeği sevdiğini, ${counts.disliked} yemeği sevmediğini biliyoruz. Sevdiklerin planlarda daha sık çıkacak, sevmediklerin hiç çıkmayacak.`}
            </Text>
            <View style={styles.doneActions}>
              <PrimaryButton label="Birkaç yemek daha" icon="refresh" onPress={load} />
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.linkButton}>
                <Text style={styles.linkText}>Bitir</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <Text style={styles.question}>Bunu sever misin?</Text>
            <QuizCard styles={styles} item={current} />
            <View style={styles.answers}>
              <AnswerButton styles={styles} theme={theme} icon="thumbs-down" label="Sevmem" tone="no" onPress={() => answer('dislike')} />
              <AnswerButton styles={styles} theme={theme} icon="help" label="Bilmiyorum" tone="skip" onPress={() => answer('skip')} />
              <AnswerButton styles={styles} theme={theme} icon="heart" label="Severim" tone="yes" onPress={() => answer('like')} />
            </View>
            <Text style={styles.hint}>Hiç yemediysen "Bilmiyorum" de; plan yine de deneyebileceğin yeni tatlar önerebilir.</Text>
          </>
        )}
      </View>
    </View>
  );
}

function QuizCard({ styles, item }) {
  const summary = item.summary;
  const cuisine = cuisineOf(summary.cuisine);
  return (
    <View style={styles.quizCard}>
      <View style={[styles.quizArt, { backgroundColor: `${cuisine.color}1A` }]}>
        <Text style={styles.quizEmoji}>{cuisine.emoji}</Text>
        <Text style={[styles.quizCuisine, { color: cuisine.color }]}>{item.cuisineLabel || cuisine.label}</Text>
      </View>
      <View style={styles.quizBody}>
        <Text style={styles.quizName}>{summary.name}</Text>
        <Text style={styles.quizMeta}>
          {[TYPE_LABELS[summary.type], `${summary.minutes} dk`, (summary.methods || []).filter((m) => m !== 'ocak').map((m) => METHOD_LABELS[m]).join(', ')].filter(Boolean).join(' · ')}
        </Text>
        {(item.ingredients || []).length ? (
          <Text style={styles.quizIngredients} numberOfLines={2}>{`İçinde: ${item.ingredients.join(', ')}`}</Text>
        ) : null}
      </View>
    </View>
  );
}

function AnswerButton({ styles, theme, icon, label, tone, onPress }) {
  const color = tone === 'yes' ? theme.colors.primary[600] : tone === 'no' ? theme.colors.neutral[600] : theme.colors.neutral[500];
  return (
    <TouchableOpacity style={styles.answer} onPress={onPress} activeOpacity={0.8} accessibilityLabel={label}>
      <View style={[styles.answerCircle, { borderColor: color, backgroundColor: tone === 'yes' ? color : theme.colors.surface }]}>
        <Ionicons name={icon} size={24} color={tone === 'yes' ? theme.colors.text.onPrimary : color} />
      </View>
      <Text style={styles.answerLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flex: 1, paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 16 },
  question: { marginTop: 14, marginBottom: 12, color: theme.colors.text.primary, fontFamily: theme.typography.extrabold, fontSize: 22 },
  quizCard: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200], overflow: 'hidden' },
  quizArt: { height: 170, alignItems: 'center', justifyContent: 'center', gap: 6 },
  quizEmoji: { fontSize: 72 },
  quizCuisine: { fontFamily: theme.typography.bold, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 },
  quizBody: { padding: 16, gap: 4 },
  quizName: { color: theme.colors.text.primary, fontFamily: theme.typography.extrabold, fontSize: 20 },
  quizMeta: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 13 },
  quizIngredients: { marginTop: 4, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 13, lineHeight: 18 },
  answers: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 22 },
  answer: { alignItems: 'center', gap: 6, minWidth: 80 },
  answerCircle: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  answerLabel: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 13 },
  hint: { marginTop: 18, textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  doneBox: { alignItems: 'center', gap: 10, marginTop: 40, paddingHorizontal: 8 },
  doneTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.extrabold, fontSize: 22 },
  doneText: { textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 14, lineHeight: 20 },
  doneActions: { alignSelf: 'stretch', marginTop: 12, gap: 6 },
  linkButton: { alignItems: 'center', paddingVertical: 12 },
  linkText: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 15 },
});
