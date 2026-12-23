import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import TasteEditor from '../components/TasteEditor';
import { useAuth } from '../context/AuthContext';
import { mealPlansApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { ErrorState, LoadingState, PageHeader, Pill, PrimaryButton } from '../shared/ui/roomora/CanonicalUI';
import { Alert, Text, TextInput, TouchableOpacity } from '../shared/i18n';
import { canGeocodeText, canUseDeviceLocation, geocodePlace, getCurrentLocation } from '../shared/location/deviceLocation';
import {
  applyPreset,
  countMeals,
  DAY_PRESETS,
  DAY_SHORT,
  DIET_OPTIONS,
  DISTANCE_OPTIONS,
  defaultPreferences,
  CUISINE_OPTIONS,
  DESSERT_OPTIONS,
  EQUIPMENT_OPTIONS,
  FOCUS_OPTIONS,
  hasMeal,
  hasTasteProfile,
  tasteSummary,
  MEAL_LABELS,
  MEALS,
  MINUTE_OPTIONS,
  marketLabel,
  mondayOf,
  searchProvinces,
  STYLE_OPTIONS,
  toggleMeal,
  weekRangeLabel,
} from '../utils/mealPlan';
import FoodPhoto from '../components/FoodPhoto';

const STEPS = [
  { id: 'who', title: 'Kimin için?', subtitle: 'Kişisel plan ya da ev arkadaşlarınla ortak menü' },
  { id: 'days', title: 'Hangi günler?', subtitle: 'Yemek yapacağın gün ve öğünleri seç' },
  { id: 'style', title: 'Nasıl yemekler?', subtitle: 'Tarzını ve ağırlığı seç' },
  { id: 'time', title: 'Süre ve bütçe', subtitle: 'Mutfakta ne kadar vakit ve para ayırabilirsin?' },
  { id: 'taste', title: 'Damak zevkin', subtitle: 'Bir kez seç; kaydedilir, bir daha sormayız' },
  { id: 'market', title: 'Market ve konum', subtitle: 'Fiyatları yakınındaki marketlere göre hesaplayalım' },
];

const toggleIn = (list, value) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

export default function YemekPlaniSihirbazi({ navigation, route }) {
  const params = route?.params || {};
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme, insets), [theme, insets]);
  const houseId = params.houseId || user?.defaultHouseId || null;

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [options, setOptions] = useState(null);
  const [prefs, setPrefs] = useState(defaultPreferences());
  const [scope, setScope] = useState(params.scope === 'personal' || !houseId ? 'personal' : 'house');
  const [weekStart, setWeekStart] = useState(params.weekStart || mondayOf());
  const [members, setMembers] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [servings, setServings] = useState(1);
  const [servingsTouched, setServingsTouched] = useState(false);
  const [budgetText, setBudgetText] = useState('');
  const [placeText, setPlaceText] = useState('');
  const [provinceQuery, setProvinceQuery] = useState('');
  const [showProvinces, setShowProvinces] = useState(false);
  const [locating, setLocating] = useState(false);
  const [branches, setBranches] = useState([]);
  const [generating, setGenerating] = useState(false);
  // Tercihler daha önce kaydedildiyse "Damak zevkin" adımı atlanır; özet ve "Düzenle" gösterilir.
  const [tasteKnown, setTasteKnown] = useState(false);
  const loadedOnce = useRef(false);
  const steps = useMemo(() => (tasteKnown ? STEPS.filter((item) => item.id !== 'taste') : STEPS), [tasteKnown]);

  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [optionsResponse, prefsResponse, membersResponse] = await Promise.all([
        mealPlansApi.options(),
        mealPlansApi.getPreferences(),
        houseId ? mealPlansApi.houseMembers(houseId) : Promise.resolve({ data: [] }),
      ]);
      setOptions(optionsResponse.data);
      const stored = { ...defaultPreferences(), ...(prefsResponse.data?.preferences || {}) };
      setPrefs(stored);
      setTasteKnown(hasTasteProfile(stored));
      setBudgetText(stored.weeklyBudget ? String(Math.round(stored.weeklyBudget)) : '');
      const list = Array.isArray(membersResponse.data) ? membersResponse.data : [];
      setMembers(list);
      const initial = params.participantUserIds?.length ? params.participantUserIds : list.map((member) => member.userId);
      setParticipants(initial);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "Yemek tercihlerim" ekranından dönünce yalnız damak zevki alanlarını tazele (sihirbazdaki diğer seçimler kalır).
  useFocusEffect(useCallback(() => {
    if (!loadedOnce.current) {
      loadedOnce.current = true;
      return;
    }
    mealPlansApi.getPreferences().then((response) => {
      const fresh = response.data?.preferences;
      if (!fresh) return;
      setPrefs((current) => ({
        ...current,
        favoriteProteins: fresh.favoriteProteins || [],
        favoriteBases: fresh.favoriteBases || [],
        dislikedIngredientIds: fresh.dislikedIngredientIds || [],
        allergens: fresh.allergens || [],
        diet: fresh.diet || current.diet,
        likedRecipeIds: fresh.likedRecipeIds || [],
        dislikedRecipeIds: fresh.dislikedRecipeIds || [],
      }));
    }).catch(() => {});
  }, []));

  useEffect(() => {
    if (servingsTouched) return;
    setServings(scope === 'house' ? Math.max(1, participants.length) : 1);
  }, [scope, participants.length, servingsTouched]);

  const location = prefs.location;
  useEffect(() => {
    if (!location) {
      setBranches([]);
      return;
    }
    let active = true;
    mealPlansApi.branches(location.latitude, location.longitude, location.distanceKm || 3)
      .then((response) => { if (active) setBranches(Array.isArray(response.data) ? response.data : []); })
      .catch(() => { if (active) setBranches([]); });
    return () => { active = false; };
  }, [location?.latitude, location?.longitude, location?.distanceKm]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch) => setPrefs((current) => ({ ...current, ...patch }));
  const me = Number(user?.id);

  const setLocation = (value) => update({ location: value ? { distanceKm: location?.distanceKm || 3, ...value } : null, markets: [] });

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const result = await getCurrentLocation();
      if (result?.denied) {
        Alert.alert('Konum izni yok', 'İzin vermek istemezsen il/ilçe yazarak ya da listeden seçerek devam edebilirsin.');
      } else if (result?.unavailable || !result) {
        Alert.alert('Konum alınamadı', 'İl/ilçe yazarak ya da listeden seçerek devam edebilirsin.');
        setShowProvinces(true);
      } else {
        setLocation({ latitude: result.latitude, longitude: result.longitude, label: result.label });
      }
    } catch {
      Alert.alert('Konum alınamadı', 'İl/ilçe yazarak ya da listeden seçerek devam edebilirsin.');
    } finally {
      setLocating(false);
    }
  };

  const findPlace = async () => {
    if (!placeText.trim()) return;
    setLocating(true);
    try {
      const result = await geocodePlace(placeText);
      if (result?.latitude) setLocation(result);
      else {
        Alert.alert('Yer bulunamadı', 'Örneğin "Moda, Kadıköy" ya da "Çankaya, Ankara" yazmayı dene veya listeden il seç.');
        setShowProvinces(true);
      }
    } catch {
      setShowProvinces(true);
    } finally {
      setLocating(false);
    }
  };

  const generate = async () => {
    const budget = Number(String(budgetText).replace(/[^\d]/g, ''));
    const preferences = { ...prefs, weeklyBudget: budget > 0 ? budget : null, tasteSaved: true };
    if (countMeals(preferences.days) === 0) {
      setStep(steps.findIndex((item) => item.id === 'days'));
      Alert.alert('Gün seçilmedi', 'En az bir gün ve öğün seç.');
      return;
    }
    const request = {
      scope,
      houseId: houseId || undefined,
      participantUserIds: scope === 'house' ? participants : undefined,
      servings,
      weekStart,
      preferences,
      savePreferences: true,
      linkHousePlan: true,
    };
    setGenerating(true);
    try {
      const response = await mealPlansApi.generate(request);
      navigation.replace('YemekPlaniSonuc', {
        request: { ...request, seed: response.data?.plan?.seed },
        result: response.data,
        houseName: params.houseName,
      });
    } catch (error) {
      Alert.alert('Plan oluşturulamadı', error?.response?.data?.message || 'Bağlantını kontrol edip tekrar dene.');
    } finally {
      setGenerating(false);
    }
  };

  const next = () => (step < steps.length - 1 ? setStep(step + 1) : generate());
  const back = () => (step > 0 ? setStep(step - 1) : navigation.goBack());

  if (loading) {
    return (
      <View style={styles.screen}>
        <View style={styles.headerWrap}><PageHeader title="Haftalık Menü" onBack={() => navigation.goBack()} /></View>
        <LoadingState label="Tarifler hazırlanıyor..." />
      </View>
    );
  }
  if (loadError) {
    return (
      <View style={styles.screen}>
        <View style={styles.headerWrap}><PageHeader title="Haftalık Menü" onBack={() => navigation.goBack()} /></View>
        <ErrorState onRetry={load} />
      </View>
    );
  }

  const otherMembers = members.filter((member) => member.userId !== me && participants.includes(member.userId));

  const renderStep = () => {
    switch (steps[step]?.id) {
      case 'who':
        return (
          <>
            <View style={styles.choiceRow}>
              <ChoiceCard
                styles={styles}
                theme={theme}
                icon="person-outline"
                title="Kişisel"
                text="Sadece kendin için plan ve liste"
                active={scope === 'personal'}
                onPress={() => setScope('personal')}
              />
              <ChoiceCard
                styles={styles}
                theme={theme}
                icon="people-outline"
                title="Ev menüsü"
                text="Ev arkadaşlarınla ortak yemekler"
                active={scope === 'house'}
                disabled={!houseId}
                onPress={() => setScope('house')}
              />
            </View>

            {scope === 'house' && (
              <View style={styles.card}>
                <Text style={styles.label}>Kimler yiyecek?</Text>
                {members.map((member) => {
                  const active = participants.includes(member.userId);
                  const isMe = member.userId === me;
                  const dislikes = (member.dislikes || []).map((item) => item.name).join(', ');
                  return (
                    <TouchableOpacity
                      key={member.userId}
                      style={styles.memberRow}
                      onPress={() => !isMe && setParticipants(toggleIn(participants, member.userId))}
                      activeOpacity={0.85}
                    >
                      <Ionicons
                        name={active ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={active ? theme.colors.primary[600] : theme.colors.neutral[400]}
                      />
                      <View style={styles.memberBody}>
                        <Text style={styles.memberName}>{isMe ? `${member.name} (sen)` : member.name}</Text>
                        <Text style={styles.memberHint} numberOfLines={2}>
                          {isMe
                            ? 'Senin tercihlerin bu sihirbazdan alınır.'
                            : member.hasPreferences
                              ? (dislikes ? `Sevmedikleri: ${dislikes}` : 'Sevmediği yemek girmemiş.')
                              : 'Henüz tercih girmemiş.'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
                <Text style={styles.helper}>Ev arkadaşlarının sevmedikleri ve alerjileri plana otomatik eklenir.</Text>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.label}>Kaç kişilik pişirilsin?</Text>
              <View style={styles.stepper}>
                <TouchableOpacity style={styles.stepperButton} onPress={() => { setServingsTouched(true); setServings(Math.max(1, servings - 1)); }}>
                  <Ionicons name="remove" size={20} color={theme.colors.primary[700]} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{`${servings} kişi`}</Text>
                <TouchableOpacity style={styles.stepperButton} onPress={() => { setServingsTouched(true); setServings(Math.min(12, servings + 1)); }}>
                  <Ionicons name="add" size={20} color={theme.colors.primary[700]} />
                </TouchableOpacity>
              </View>
              <Text style={styles.label}>Hangi hafta?</Text>
              <View style={styles.pills}>
                {[0, 1].map((offset) => {
                  const value = mondayOf(new Date(), offset);
                  return (
                    <Pill
                      key={value}
                      label={`${offset === 0 ? 'Bu hafta' : 'Gelecek hafta'} · ${weekRangeLabel(value)}`}
                      active={weekStart === value}
                      onPress={() => setWeekStart(value)}
                    />
                  );
                })}
              </View>
            </View>
          </>
        );
      case 'days':
        return (
          <>
            <View style={styles.pills}>
              {DAY_PRESETS.map((preset) => (
                <Pill key={preset.id} label={preset.label} onPress={() => update({ days: applyPreset(preset) })} />
              ))}
            </View>
            <View style={styles.card}>
              <View style={styles.gridRow}>
                <View style={styles.gridLabelCell} />
                {DAY_SHORT.map((day) => <Text key={day} style={styles.gridHead}>{day}</Text>)}
              </View>
              {MEALS.map((meal) => (
                <View key={meal} style={styles.gridRow}>
                  <Text style={styles.gridLabel}>{MEAL_LABELS[meal]}</Text>
                  {DAY_SHORT.map((_, day) => {
                    const active = hasMeal(prefs.days, day, meal);
                    return (
                      <TouchableOpacity
                        key={`${day}-${meal}`}
                        style={[styles.gridCell, active && styles.gridCellActive]}
                        onPress={() => update({ days: toggleMeal(prefs.days, day, meal) })}
                        accessibilityLabel={`${DAY_SHORT[day]} ${MEAL_LABELS[meal]}`}
                      >
                        {active ? <Ionicons name="checkmark" size={16} color={theme.colors.text.onPrimary} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
              <Text style={styles.helper}>{`${countMeals(prefs.days)} öğün planlanacak.`}</Text>
            </View>
            <ToggleRow
              styles={styles}
              title="Akşamdan kalanı ertesi gün öğlen ye"
              text="Uygun akşam yemekleri iki öğüne yetecek kadar pişirilir."
              value={prefs.leftovers}
              onChange={(value) => update({ leftovers: value })}
            />
          </>
        );
      case 'style':
        return (
          <>
            {tasteKnown ? (
              <TouchableOpacity style={[styles.card, styles.quizLink]} onPress={() => navigation.navigate('YemekTercihleri', { fromWizard: true })} activeOpacity={0.86}>
                <Ionicons name="restaurant-outline" size={24} color={theme.colors.primary[700]} />
                <View style={styles.toggleBody}>
                  <Text style={styles.toggleTitle}>Yemek tercihlerin kayıtlı</Text>
                  {(tasteSummary(prefs, options?.ingredients).length ? tasteSummary(prefs, options?.ingredients) : ['Sevdiğin ya da sevmediğin bir şey seçmemişsin.']).map((line) => (
                    <Text key={line} style={styles.helper} numberOfLines={2}>{line}</Text>
                  ))}
                </View>
                <Text style={styles.link}>Düzenle</Text>
              </TouchableOpacity>
            ) : null}
            <View style={styles.card}>
              <Text style={styles.label}>Ne tarz yemekler yaparsın?</Text>
              <View style={styles.pills}>
                {STYLE_OPTIONS.map((option) => (
                  <Pill key={option.id} icon={option.icon} label={option.label} active={prefs.styles.includes(option.id)} onPress={() => update({ styles: toggleIn(prefs.styles, option.id) })} />
                ))}
              </View>
              <Text style={styles.helper}>Hiçbirini seçmezsen hepsinden karışık önerilir.</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>Hangi mutfaklardan olsun?</Text>
              <Text style={styles.helper}>Seçtiğin her mutfaktan haftada en az bir yemek gelir. Boş bırakırsan çoğunlukla Türk mutfağı.</Text>
              <View style={styles.cuisineGrid}>
                {CUISINE_OPTIONS.map((option) => {
                  const active = (prefs.cuisines || []).includes(option.id);
                  const count = options?.cuisines?.find((item) => item.id === option.id)?.count;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.cuisineCard, { backgroundColor: `${option.color}14`, borderColor: active ? option.color : 'transparent' }]}
                      onPress={() => update({ cuisines: toggleIn(prefs.cuisines || [], option.id).slice(-5) })}
                      activeOpacity={0.86}
                      accessibilityLabel={option.label}
                    >
                      <FoodPhoto id={option.id} emoji={option.emoji} color={option.color} emojiSize={30} style={styles.cuisinePhoto} />
                      <Text style={styles.cuisineTitle} numberOfLines={1}>{option.label}</Text>
                      <Text style={styles.cuisineHint} numberOfLines={2}>{count ? `${count} tarif · ${option.hint}` : option.hint}</Text>
                      {active ? (
                        <View style={[styles.cuisineCheck, { backgroundColor: option.color }]}>
                          <Ionicons name="checkmark" size={13} color="#fff" />
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>Haftada kaç tatlı?</Text>
              <View style={styles.pills}>
                {DESSERT_OPTIONS.map((count) => (
                  <Pill key={count} label={count === 0 ? 'Tatlı istemem' : `${count} tatlı`} active={(prefs.dessertsPerWeek || 0) === count} onPress={() => update({ dessertsPerWeek: count })} />
                ))}
              </View>
              <Text style={styles.helper}>Sütlaç, magnolia, kek gibi kolay tatlılar; meyveleri mevsimine göre seçilir ve alışveriş listesine eklenir.</Text>
            </View>
            <TouchableOpacity style={[styles.card, styles.quizLink]} onPress={() => navigation.navigate('TatTesti')} activeOpacity={0.86}>
              <Ionicons name="heart-circle-outline" size={26} color={theme.colors.primary[700]} />
              <View style={styles.toggleBody}>
                <Text style={styles.toggleTitle}>Damak zevki testi</Text>
                <Text style={styles.helper}>
                  {(prefs.likedRecipeIds || []).length + (prefs.dislikedRecipeIds || []).length > 0
                    ? `${(prefs.likedRecipeIds || []).length} sevdiğin, ${(prefs.dislikedRecipeIds || []).length} sevmediğin yemek kayıtlı. Birkaç yemek daha oyla.`
                    : 'Birkaç yemeğe "sever misin?" cevabı ver; planlar zevkine göre şekillensin.'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.text.secondary} />
            </TouchableOpacity>
            <View style={styles.card}>
              <Text style={styles.label}>Ağırlık</Text>
              <View style={styles.pills}>
                {FOCUS_OPTIONS.map((option) => (
                  <Pill key={option.id} label={option.label} active={prefs.focus === option.id} onPress={() => update({ focus: option.id })} />
                ))}
              </View>
              <Text style={styles.label}>Beslenme</Text>
              <View style={styles.pills}>
                {DIET_OPTIONS.map((option) => (
                  <Pill key={option.id} label={option.label} active={prefs.diet === option.id} onPress={() => update({ diet: option.id })} />
                ))}
              </View>
            </View>
            <ToggleRow
              styles={styles}
              title="Yanına pilav, salata ya da cacık ekle"
              text="Ana yemeklere uygun bir yan yemek önerilir."
              value={prefs.addSides}
              onChange={(value) => update({ addSides: value })}
            />
          </>
        );
      case 'time':
        return (
          <>
            <View style={styles.card}>
              <Text style={styles.label}>Hafta içi bir yemeğe en fazla</Text>
              <View style={styles.pills}>
                {MINUTE_OPTIONS.map((minutes) => (
                  <Pill key={minutes} label={`${minutes} dk`} active={prefs.maxMinutes === minutes} onPress={() => update({ maxMinutes: minutes })} />
                ))}
              </View>
              <Text style={styles.label}>Hafta sonu</Text>
              <View style={styles.pills}>
                <Pill label="Hafta içiyle aynı" active={!prefs.weekendMaxMinutes} onPress={() => update({ weekendMaxMinutes: null })} />
                {[60, 90, 120].map((minutes) => (
                  <Pill key={minutes} label={`${minutes} dk`} active={prefs.weekendMaxMinutes === minutes} onPress={() => update({ weekendMaxMinutes: minutes })} />
                ))}
              </View>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>Haftalık market bütçesi (isteğe bağlı)</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  value={budgetText}
                  onChangeText={(value) => setBudgetText(value.replace(/[^\d]/g, ''))}
                  placeholder="Örn. 2500"
                  placeholderTextColor={theme.colors.text.disabled}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={6}
                />
                <Text style={styles.suffix}>TL</Text>
              </View>
              <Text style={styles.helper}>Bütçe girersen plan bu tutarın altında kalmaya çalışır.</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>Mutfağında neler var?</Text>
              <View style={styles.pills}>
                {EQUIPMENT_OPTIONS.map((option) => (
                  <Pill key={option.id} icon={option.icon} label={option.label} active={prefs.equipment.includes(option.id)} onPress={() => update({ equipment: toggleIn(prefs.equipment, option.id) })} />
                ))}
              </View>
              <Text style={styles.helper}>Airfryer, Thermomix ya da düdüklün varsa tarifler ona göre yazılır ve süreler kısalır.</Text>
            </View>
          </>
        );
      case 'taste':
        return (
          <TasteEditor
            prefs={prefs}
            update={update}
            ingredients={options?.ingredients || []}
            allergens={options?.allergens}
            houseNote={otherMembers.length > 0 && scope === 'house' ? 'Burada sadece kendi tercihlerini seç; ev arkadaşlarınınki zaten eklenecek.' : null}
          />
        );
      default:
        return (
          <>
            <View style={styles.card}>
              <View style={styles.locationHead}>
                <Ionicons name="location-outline" size={20} color={theme.colors.primary[700]} />
                <Text style={styles.locationText} numberOfLines={1}>{location?.label || 'Konum seçilmedi'}</Text>
                {location ? (
                  <TouchableOpacity onPress={() => setLocation(null)} accessibilityLabel="Konumu kaldır">
                    <Ionicons name="close-circle" size={20} color={theme.colors.neutral[400]} />
                  </TouchableOpacity>
                ) : null}
              </View>
              {canUseDeviceLocation() ? (
                <TouchableOpacity style={styles.outlineButton} onPress={useMyLocation} disabled={locating}>
                  {locating ? <ActivityIndicator color={theme.colors.primary[700]} /> : <Ionicons name="navigate-outline" size={18} color={theme.colors.primary[700]} />}
                  <Text style={styles.outlineButtonText}>Konumumu kullan</Text>
                </TouchableOpacity>
              ) : null}
              {canGeocodeText() ? (
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={placeText}
                    onChangeText={setPlaceText}
                    placeholder="Mahalle / ilçe, il (örn. Moda, Kadıköy)"
                    placeholderTextColor={theme.colors.text.disabled}
                    returnKeyType="search"
                    onSubmitEditing={findPlace}
                  />
                  <TouchableOpacity onPress={findPlace} accessibilityLabel="Yeri bul">
                    <Ionicons name="search" size={20} color={theme.colors.primary[700]} />
                  </TouchableOpacity>
                </View>
              ) : null}
              <TouchableOpacity style={styles.linkRow} onPress={() => setShowProvinces(!showProvinces)}>
                <Text style={styles.linkText}>{showProvinces ? 'İl listesini gizle' : 'Listeden il seç'}</Text>
                <Ionicons name={showProvinces ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.primary[700]} />
              </TouchableOpacity>
              {showProvinces ? (
                <>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={provinceQuery}
                      onChangeText={setProvinceQuery}
                      placeholder="İl ara"
                      placeholderTextColor={theme.colors.text.disabled}
                    />
                  </View>
                  <View style={styles.pills}>
                    {searchProvinces(provinceQuery).slice(0, 24).map((province) => (
                      <Pill
                        key={province.name}
                        label={province.name}
                        active={location?.label === `${province.name} merkez`}
                        onPress={() => { setLocation({ latitude: province.latitude, longitude: province.longitude, label: `${province.name} merkez` }); setShowProvinces(false); }}
                      />
                    ))}
                  </View>
                </>
              ) : null}
              <Text style={styles.label}>Ne kadar uzaktaki marketler?</Text>
              <View style={styles.pills}>
                {DISTANCE_OPTIONS.map((km) => (
                  <Pill key={km} label={`${km} km`} active={(location?.distanceKm || 3) === km} onPress={() => location && update({ location: { ...location, distanceKm: km } })} />
                ))}
              </View>
            </View>

            {location ? (
              <View style={styles.card}>
                <Text style={styles.label}>Hangi marketler?</Text>
                {branches.length === 0 ? (
                  <Text style={styles.helper}>Yakındaki şubeler aranıyor ya da bulunamadı. Yine de devam edebilirsin.</Text>
                ) : (
                  <View style={styles.pills}>
                    {branches.map((branch) => (
                      <Pill
                        key={branch.market}
                        label={`${branch.label || marketLabel(branch.market)} · ${branch.distanceMeters < 1000 ? `${branch.distanceMeters} m` : `${(branch.distanceMeters / 1000).toFixed(1)} km`}`}
                        active={prefs.markets.includes(branch.market)}
                        onPress={() => update({ markets: toggleIn(prefs.markets, branch.market) })}
                      />
                    ))}
                  </View>
                )}
                <Text style={styles.helper}>Hiçbirini seçmezsen hepsi karşılaştırılır. Tek markete gideceksen sadece onu seç.</Text>
              </View>
            ) : (
              <Text style={styles.helperBox}>Konum seçmeden de devam edebilirsin; o zaman fiyatlar tahmini olur.</Text>
            )}
          </>
        );
    }
  };

  const current = steps[Math.min(step, steps.length - 1)];
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="Haftalık Menü" subtitle={`${step + 1}/${steps.length} · ${current.title}`} onBack={back} />
        <View style={styles.progress}>
          {steps.map((item, index) => (
            <View key={item.title} style={[styles.progressDot, index <= step && styles.progressDotActive]} />
          ))}
        </View>
        <Text style={styles.stepTitle}>{current.title}</Text>
        <Text style={styles.stepSubtitle}>{current.subtitle}</Text>
        {renderStep()}
      </ScrollView>
      <View style={styles.footer}>
        {generating ? (
          <View style={styles.generating}>
            <ActivityIndicator color={theme.colors.primary[600]} />
            <Text style={styles.generatingText}>Menü ve market fiyatları hazırlanıyor...</Text>
          </View>
        ) : (
          <PrimaryButton
            label={step === steps.length - 1 ? 'Planı Oluştur' : 'Devam'}
            icon={step === steps.length - 1 ? 'restaurant-outline' : 'arrow-forward'}
            onPress={next}
          />
        )}
      </View>
    </View>
  );
}

function ChoiceCard({ styles, theme, icon, title, text, active, disabled, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.choiceCard, active && styles.choiceCardActive, disabled && { opacity: 0.45 }]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.86}
    >
      <Ionicons name={icon} size={24} color={active ? theme.colors.primary[700] : theme.colors.text.secondary} />
      <Text style={styles.choiceTitle}>{title}</Text>
      <Text style={styles.choiceText}>{text}</Text>
    </TouchableOpacity>
  );
}

function ToggleRow({ styles, title, text, value, onChange }) {
  return (
    <View style={[styles.card, styles.toggleRow]}>
      <View style={styles.toggleBody}>
        <Text style={styles.toggleTitle}>{title}</Text>
        {!!text && <Text style={styles.helper}>{text}</Text>}
      </View>
      <Switch value={!!value} onValueChange={onChange} />
    </View>
  );
}

const makeStyles = (theme, insets) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  headerWrap: { paddingTop: insets.top + 6, paddingHorizontal: 18 },
  content: { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 120 },
  progress: { flexDirection: 'row', gap: 6, marginTop: 4 },
  progressDot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: theme.colors.neutral[200] },
  progressDotActive: { backgroundColor: theme.colors.primary[600] },
  stepTitle: { marginTop: 18, color: theme.colors.text.primary, fontFamily: theme.typography.extrabold, fontSize: 22 },
  stepSubtitle: { marginTop: 4, marginBottom: 12, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 14 },
  card: {
    marginTop: 12,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    gap: 10,
  },
  label: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14, marginTop: 2 },
  helper: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 17 },
  helperBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
    color: theme.colors.primary[800],
    fontFamily: theme.typography.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cuisineGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cuisineCard: { width: '48.5%', padding: 10, borderRadius: theme.radius.md, borderWidth: 2, minHeight: 92 },
  cuisinePhoto: { width: '100%', height: 78, borderRadius: theme.radius.sm ?? 8 },
  cuisineTitle: { marginTop: 6, color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 14 },
  cuisineHint: { marginTop: 2, color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 11, lineHeight: 15 },
  cuisineCheck: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quizLink: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  choiceRow: { flexDirection: 'row', gap: 12 },
  choiceCard: {
    flex: 1,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.neutral[200],
    gap: 6,
  },
  choiceCardActive: { borderColor: theme.colors.primary[600], backgroundColor: theme.colors.primary[50] },
  choiceTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 16 },
  choiceText: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, lineHeight: 16 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  memberBody: { flex: 1 },
  memberName: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  memberHint: { color: theme.colors.text.secondary, fontFamily: theme.typography.regular, fontSize: 12, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stepperButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary[50],
  },
  stepperValue: { color: theme.colors.text.primary, fontFamily: theme.typography.bold, fontSize: 17, minWidth: 64, textAlign: 'center' },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  gridLabelCell: { width: 62 },
  gridHead: { flex: 1, textAlign: 'center', color: theme.colors.text.secondary, fontFamily: theme.typography.semibold, fontSize: 12 },
  gridLabel: { width: 62, color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 12 },
  gridCell: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 40,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    backgroundColor: theme.colors.neutral[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellActive: { backgroundColor: theme.colors.primary[600], borderColor: theme.colors.primary[600] },
  toggleRow: { flexDirection: 'row', alignItems: 'center' },
  toggleBody: { flex: 1, gap: 2 },
  toggleTitle: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 14 },
  link: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 13 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    backgroundColor: theme.colors.neutral[50],
  },
  input: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.medium, fontSize: 15, paddingVertical: 10 },
  suffix: { color: theme.colors.text.secondary, fontFamily: theme.typography.semibold, fontSize: 14 },
  locationHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  locationText: { flex: 1, color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 15 },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary[300],
    backgroundColor: theme.colors.primary[50],
  },
  outlineButtonText: { color: theme.colors.primary[700], fontFamily: theme.typography.bold, fontSize: 14 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { color: theme.colors.primary[700], fontFamily: theme.typography.semibold, fontSize: 13 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: insets.bottom + 12,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.neutral[200],
  },
  generating: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52 },
  generatingText: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 14 },
});
