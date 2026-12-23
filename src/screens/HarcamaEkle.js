import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '../context/AuthContext';
import { houseApi, expensesApi, receiptsApi, quickExpenseTemplatesApi } from '../services/api';
import { useTheme } from '../shared/theme/ThemeProvider';
import { money, PageHeader } from '../shared/ui/roomora/CanonicalUI';
import Toast from '../components/Toast';
import { toExpenseCategory } from '../constants/ExpenseEnums';
import { CATEGORY_ID_TO_KEY, suggestExpenseCategory } from '../utils/expenseClassifier';
import { formatMoneyEdit, formatMoneyInput, parseMoneyInput } from '../shared/format/money';
import { selectParticipant } from '../utils/participantSelection';
import KeyboardAwareScreen from '../shared/ui/KeyboardAwareScreen';
import MoneyInput from '../shared/ui/roomora/MoneyInput';
import ShareUnitsPicker from '../components/ShareUnitsPicker';
import { recordSuccessForReview } from '../utils/storeReview';
import { hasCustomShareUnits, normalizeShareUnits, shareUnitsSummary } from '../utils/shareUnits';

import { Alert, Text, TextInput } from '../shared/i18n';

import { TouchableOpacity } from '../shared/i18n';

const QUICK_EXPENSES = [
  { key: 'Market', label: 'Market' },
  { key: 'Food', label: 'Yemek' },
  { key: 'Other', label: 'Diğer' },
];

const mapQuickTemplate = (template) => ({
  id: Number(template?.id),
  label: String(template?.name || ''),
  category: CATEGORY_ID_TO_KEY[Number(template?.categoryId)] || 'Other',
  snapshot: {
    amount: Number(template?.amount || 0),
    category: CATEGORY_ID_TO_KEY[Number(template?.categoryId)] || 'Other',
    payerId: Number(template?.payerUserId || 0),
    participantIds: Array.isArray(template?.participantUserIds) ? template.participantUserIds.map(Number) : [],
    shareUnits: Array.isArray(template?.shareUnits) ? template.shareUnits : [],
    personal: template?.personalAmounts && typeof template.personalAmounts === 'object'
      ? template.personalAmounts
      : {},
  },
});

const getApiErrorMessage = (error, fallback) => {
  const payload = error?.response?.data;
  if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;
  if (typeof payload?.title === 'string' && payload.title.trim()) return payload.title;
  const validationMessage = payload?.errors && Object.values(payload.errors).flat().find(Boolean);
  return validationMessage || fallback;
};

export default function AddExpenseScreen({ navigation, route }) {
  const { user } = useAuth();
  const activeHouseId = Number(route?.params?.houseId || user?.defaultHouseId || 0);
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const scrollRef = useRef(null);
  const noteWrapRef = useRef(null);

  const scrollToNoteField = () => {
    requestAnimationFrame(() => {
      noteWrapRef.current?.measureLayout(
        scrollRef.current?.getInnerViewNode?.() ?? scrollRef.current,
        (x, y) => scrollRef.current?.scrollTo({ y: y - 24, animated: true }),
        () => {}
      );
    });
  };

  const [amount, setAmount] = useState('');
  const [categoryKey, setCategoryKey] = useState('');
  const categoryTouchedRef = useRef(false);
  const [note, setNote] = useState('');
  const [members, setMembers] = useState([]);
  const [payerId, setPayerId] = useState('');
  const [participantIds, setParticipantIds] = useState([]);
  const [shareUnits, setShareUnits] = useState([]);
  const [shareDraft, setShareDraft] = useState([]);
  const [shareEditorVisible, setShareEditorVisible] = useState(false);
  const [expandedSelection, setExpandedSelection] = useState(null);
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const [showPersonal, setShowPersonal] = useState(false);
  const [personal, setPersonal] = useState({});
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [twoPartReceipt, setTwoPartReceipt] = useState(false);
  const [receiptParts, setReceiptParts] = useState([null, null]);
  const [scanStage, setScanStage] = useState('preparing');
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [quickChoices, setQuickChoices] = useState([]);
  const [quickModalVisible, setQuickModalVisible] = useState(false);
  const [quickLabel, setQuickLabel] = useState('');
  const [selectedQuickChoiceId, setSelectedQuickChoiceId] = useState('');
  const [savingQuickChoice, setSavingQuickChoice] = useState(false);

  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });
  const hideToast = () => setToast((prev) => ({ ...prev, visible: false }));

  const applyQuickSnapshot = (snapshot) => {
    if (!snapshot) return;
    if (Number(snapshot.amount) > 0) setAmount(formatMoneyInput(String(snapshot.amount)));
    if (snapshot.category) setCategoryKey(snapshot.category);
    if (snapshot.payerId) setPayerId(String(snapshot.payerId));

    const activeMemberIds = new Set(members.map((member) => String(member.id)));
    const savedParticipants = (Array.isArray(snapshot.participantIds) ? snapshot.participantIds : [])
      .map(String)
      .filter((id) => activeMemberIds.has(id));
    if (savedParticipants.length) setParticipantIds(savedParticipants);
    setShareUnits(normalizeShareUnits(snapshot.shareUnits, savedParticipants));

    const savedPersonal = snapshot.personal && typeof snapshot.personal === 'object'
      ? Object.fromEntries(
        Object.entries(snapshot.personal)
          .filter(([id]) => activeMemberIds.has(String(id)))
          .map(([id, value]) => [String(id), formatMoneyInput(String(value))])
      )
      : {};
    setPersonal(savedPersonal);
    setShowPersonal(Object.values(savedPersonal).some((value) => (parseMoneyInput(value) || 0) > 0));
  };

  const selectQuickChoice = (choice) => {
    setSelectedQuickChoiceId(String(choice.id));
    setNote(choice.label);
    categoryTouchedRef.current = true;
    setCategoryKey(choice.category);
    applyQuickSnapshot(choice.snapshot);
  };

  const addQuickChoice = async () => {
    if (savingQuickChoice) return;
    const label = quickLabel.trim();
    if (!label) return;
    const numericAmount = parseMoneyInput(amount) || 0;
    if (numericAmount <= 0 || !categoryKey || !payerId || !participantIds.length) {
      Alert.alert('Eksik bilgi', 'Önce tutarı, kategoriyi, ödeyeni ve paylaşılacak kişileri seç.');
      return;
    }
    const personalAmounts = Object.fromEntries(
      Object.entries(personal)
        .filter(([id, value]) => participantIds.includes(String(id)) && (parseMoneyInput(value) || 0) > 0)
        .map(([id, value]) => [Number(id), parseMoneyInput(value)])
    );
    try {
      setSavingQuickChoice(true);
      const response = await quickExpenseTemplatesApi.create({
        houseId: activeHouseId,
        name: label,
        amount: numericAmount,
        categoryId: toExpenseCategory(categoryKey),
        description: note.trim() || label,
        payerUserId: Number(payerId),
        participantUserIds: participantIds.map(Number),
        shareUnits: hasCustomShareUnits(shareUnits) ? normalizeShareUnits(shareUnits, participantIds) : [],
        personalAmounts,
      });
      const saved = response?.data?.data ?? response?.data;
      const mapped = mapQuickTemplate(saved);
      setQuickChoices((current) => [mapped, ...current.filter((item) => item.id !== mapped.id)]);
      setQuickLabel('');
      setQuickModalVisible(false);
      showToast('Hızlı harcama kaydedildi.');
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Hızlı harcama kaydedilemedi.'), 'error');
    } finally {
      setSavingQuickChoice(false);
    }
  };

  const removeQuickChoice = async (id) => {
    try {
      await quickExpenseTemplatesApi.remove(id);
      if (String(id) === selectedQuickChoiceId) setSelectedQuickChoiceId('');
      setQuickChoices((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      showToast(error?.response?.data?.message || 'Hızlı harcama kaldırılamadı.', 'error');
    }
  };

  useEffect(() => {
    if (!activeHouseId) {
      Alert.alert('Hata', 'Aktif bir ev grubu bulunamadı.');
      navigation.navigate('GrupListesi');
      return;
    }
    fetchMembers();
  }, [activeHouseId]);

  useEffect(() => {
    let active = true;
    if (!activeHouseId) return () => { active = false; };
    quickExpenseTemplatesApi.list(activeHouseId)
      .then((response) => {
        if (!active) return;
        const raw = response?.data?.data ?? response?.data ?? [];
        setQuickChoices((Array.isArray(raw) ? raw : []).map(mapQuickTemplate).filter((item) => item.id && item.label));
      })
      .catch(() => {
        if (active) showToast('Hızlı harcamalar yüklenemedi.', 'error');
      });
    return () => { active = false; };
  }, [activeHouseId]);

  const fetchMembers = async () => {
    try {
      setLoading(true);
      const res = await houseApi.getMembers(activeHouseId);
      const raw = res?.data?.data || res?.data || [];
      const list = (Array.isArray(raw) ? raw : [])
        .map((member) => ({
          id: Number(member.userId ?? member.user?.id ?? member.id),
          fullName: member.fullName ?? member.name ?? member.user?.fullName ?? 'Uye',
        }))
        .filter((member) => Number.isFinite(member.id));

      setMembers(list);
      setParticipantIds(list.map((member) => String(member.id)));
      setShareUnits([]);
      const me = list.find((item) => item.id === Number(user?.id));
      if (me) setPayerId(String(me.id));

      const initialPersonal = {};
      list.forEach((member) => {
        initialPersonal[member.id] = '';
      });
      setPersonal(initialPersonal);
    } catch (error) {
      console.error('Üyeler alınamadı:', error?.response?.data || error?.message);
      setMembers([]);
    } finally {
      setLoading(false);
    }
  };

  const amountNum = parseMoneyInput(amount) || 0;
  const personalTotalForSummary = Object.entries(personal).reduce((total, [userId, value]) => (
    participantIds.includes(String(userId))
      ? total + (parseMoneyInput(value) || 0)
      : total
  ), 0);
  const sharedAmountForSummary = Math.max(0, amountNum - personalTotalForSummary);
  const allSelected = members.length > 0 && participantIds.length === members.length;

  const toggleParticipant = (memberId) => {
    const id = String(memberId);
    const next = selectParticipant(participantIds, id, members.map((member) => member.id));
    setParticipantIds(next);
    setShareUnits((units) => normalizeShareUnits(units, next));
    if (participantIds.includes(id) && !next.includes(id)) {
      setPersonal((previous) => {
        const nextPersonal = { ...previous };
        delete nextPersonal[id];
        return nextPersonal;
      });
    }
  };

  const myId = String(user?.id ?? '');
  const onlyMe = participantIds.length === 1 && participantIds[0] === myId;
  // Kişisel harcama: yalnızca ben katılırım ve ben öderim; kimseye borç yazılmaz
  const selectOnlyMe = () => {
    if (!myId) return;
    setParticipantIds([myId]);
    setPayerId(myId);
    setShareUnits([]);
    setPersonal({});
    setShowPersonal(false);
  };

  const selectAllParticipants = () => {
    const ids = members.map((member) => String(member.id));
    setParticipantIds(ids);
    setShareUnits((units) => normalizeShareUnits(units, ids));
  };

  const openShareEditor = () => {
    setShareDraft(normalizeShareUnits(shareUnits, participantIds));
    setShareEditorVisible(true);
  };

  const applyShareEditor = () => {
    if (!shareDraft.length) return;
    setParticipantIds(shareDraft.map((entry) => String(entry.userId)));
    setShareUnits(hasCustomShareUnits(shareDraft) ? shareDraft : []);
    setShareEditorVisible(false);
  };

  const save = async () => {
    if (!amountNum || amountNum <= 0) {
      Alert.alert('Hata', 'Geçerli bir tutar girin.');
      return;
    }
    if (!categoryKey) {
      Alert.alert('Hata', 'Bir kategori seçin.');
      return;
    }
    if (!payerId) {
      Alert.alert('Hata', 'Ödemeyi yapan kişiyi seçin.');
      return;
    }
    if (!participantIds.length) {
      Alert.alert('Hata', 'En az bir katılımcı seçin.');
      return;
    }

    let personalTotal = 0;
    const personalItems = [];

    Object.entries(personal).forEach(([userId, value]) => {
      if (!participantIds.includes(String(userId))) return;
      const numeric = parseMoneyInput(value) || 0;
      if (numeric > 0) {
        personalTotal += numeric;
        personalItems.push({ userId: Number(userId), tutar: numeric });
      }
    });

    if (personalTotal > amountNum) {
      Alert.alert('Hata', 'Kişisel toplam, genel toplamdan büyük olamaz.');
      return;
    }

    const sharedAmount = Number((amountNum - personalTotal).toFixed(2));
    const categoryId = toExpenseCategory(categoryKey);
    const expenseTitle = note.trim()
      || QUICK_EXPENSES.find((item) => item.key === categoryKey)?.label
      || 'Harcama';

    const payload = {
      tur: expenseTitle,
      Tur: expenseTitle,
      categoryId,
      CategoryId: categoryId,
      tutar: amountNum,
      houseId: activeHouseId,
      odeyenUserId: Number(payerId),
      kaydedenUserId: Number(user?.id),
      date: new Date().toISOString(),
      postDate: new Date().toISOString(),
      note,
      Aciklama: note,
      aciklama: note,
      description: note,
      Description: note,
      ortakHarcamaTutari: sharedAmount,
      sahsiHarcamalar: personalItems,
      participants: participantIds.map(Number),
      shareUnits: hasCustomShareUnits(shareUnits) ? normalizeShareUnits(shareUnits, participantIds) : [],
    };

    // Çift dokunuşta aynı harcama iki kez kaydedilmesin
    if (savingRef.current) return;
    savingRef.current = true;
    let saved = false;
    try {
      setLoading(true);
      await expensesApi.create(payload);
      saved = true;
      try {
        const bus = (await import('../shared/events/bus')).default;
        bus.emit('expenses:updated', { houseId: activeHouseId });
      } catch {}
      showToast('Harcama kaydedildi.', 'success');
      setTimeout(() => {
        navigation.goBack();
        recordSuccessForReview();
      }, 800);
    } catch (error) {
      console.error('Harcama kaydi hatasi:', error?.response?.data || error?.message);
      showToast('Kayıt sırasında bir hata oluştu.', 'error');
    } finally {
      // Başarıda ekrandan çıkılana kadar buton kapalı kalsın
      if (!saved) {
        savingRef.current = false;
        setLoading(false);
      }
    }
  };

  const uploadReceipt = async (asset, secondAsset = null) => {
    if (!asset?.uri) return;

    try {
      setScanningReceipt(true);
      setScanStage('preparing');
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const prepareImage = async (source, part) => {
        let prepared = source;
        if (Platform.OS !== 'web') {
          const actions = Number(source.width) > 2200 ? [{ resize: { width: 2200 } }] : [];
          const processed = await ImageManipulator.manipulateAsync(
            source.uri, actions, { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
          );
          prepared = { ...source, ...processed, fileName: `fis-${Date.now()}-${part}.jpg`, mimeType: 'image/jpeg' };
        }
        const fileName = prepared.fileName || prepared.uri.split('/').pop() || `fis-${part}.jpg`;
        const mimeType = prepared.mimeType || 'image/jpeg';
        return Platform.OS === 'web'
          ? new File([await (await fetch(prepared.uri)).blob()], fileName, { type: mimeType })
          : { uri: prepared.uri, name: fileName, type: mimeType };
      };
      const image = await prepareImage(asset, 1);
      const image2 = secondAsset ? await prepareImage(secondAsset, 2) : null;

      setScanStage('reading');
      const response = await receiptsApi.scan({
        houseId: activeHouseId,
        image,
        image2,
      });

      const receipt = response?.data;
      if (receipt?.id) {
        setScanningReceipt(false);
        navigation.navigate('FisDetayi', { receiptId: receipt.id, houseId: activeHouseId, initialReceipt: receipt });
      } else {
        showToast('Fiş yüklendi ama detay açılamadı.', 'error');
      }
    } catch (error) {
      console.error('Fis yukleme hatasi:', error?.response?.data || error?.message);
      const serverMessage = error?.response?.data?.message;
      const message = typeof serverMessage === 'string' && serverMessage.length < 180
        ? serverMessage
        : error?.code === 'ECONNABORTED'
          ? 'Fiş okuma zaman aşımına uğradı. Bağlantını kontrol edip tekrar dene.'
          : error?.response?.status >= 500
            ? 'Fiş okuma servisine ulaşılamadı. Biraz sonra tekrar dene.'
            : 'Fiş yüklenemedi. Bağlantını kontrol edip tekrar dene.';
      showToast(message, 'error');
    } finally {
      setScanningReceipt(false);
    }
  };

  const chooseReceiptImage = async (source, partIndex = null) => {
    const camera = source === 'camera';
    const { status } = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('İzin gerekli', camera ? 'Kamera izni vermelisin.' : 'Galeri izni vermelisin.');
      return;
    }
    const picker = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const result = await picker({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
      ...(camera ? {} : { selectionLimit: 1 }),
    });
    const asset = result.canceled ? null : result.assets?.[0];
    if (asset?.uri) {
      if (partIndex == null) await uploadReceipt(asset);
      else setReceiptParts((current) => current.map((part, index) => index === partIndex ? asset : part));
    }
  };

  const openGallery = () => chooseReceiptImage('gallery');
  const openCamera = () => chooseReceiptImage('camera');

  return (
    <View style={styles.screen}>
      <KeyboardAwareScreen
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 4 }]}
        contentInsetAdjustmentBehavior="never"
        bottomOffset={44}
      >
        <PageHeader title="Harcama Ekle" onBack={() => navigation.goBack()} />

        <MoneyInput label="HARCAMA TUTARI" value={amount} onChangeText={(text) => setAmount(formatMoneyInput(text))} />

        <View style={styles.quickSection}>
          <View style={styles.quickHeader}>
            <Text style={styles.label}>Hızlı seçimler</Text>
          </View>
          {quickChoices.length === 0 ? (
            <Text style={styles.quickEmpty}>Kaydettiğin hızlı harcamalar burada görünür.</Text>
          ) : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickList}>
            {quickChoices.map((choice) => (
              <View
                key={choice.id}
                style={[
                  styles.quickChoice,
                  String(choice.id) === selectedQuickChoiceId && styles.quickChoiceActive,
                ]}
              >
                <TouchableOpacity
                  style={styles.quickChoiceSelect}
                  onPress={() => selectQuickChoice(choice)}
                  onLongPress={() => removeQuickChoice(choice.id)}
                  delayLongPress={500}
                >
                  <Text style={[
                    styles.quickChoiceText,
                    String(choice.id) === selectedQuickChoiceId && styles.quickChoiceTextActive,
                  ]}>{choice.label}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityLabel={`${choice.label} hızlı seçimini kaldır`}
                  hitSlop={8}
                  onPress={() => removeQuickChoice(choice.id)}
                >
                  <Ionicons name="close" size={15} color={theme.colors.text.secondary} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>}
        </View>

        <View style={styles.fieldBlock} ref={noteWrapRef}>
          <Text style={styles.label}>Harcama adı</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn. Ekmek"
            placeholderTextColor={theme.colors.text.disabled}
            value={note}
            onChangeText={(value) => {
              setNote(value);
              // Kategori seçilmediyse başlıktan öner (ör. "Pizza" → Yemek); seçim yapıldıysa dokunma
              if (!categoryTouchedRef.current) {
                const suggested = suggestExpenseCategory(value);
                if (suggested) setCategoryKey(suggested);
              }
            }}
            onFocus={scrollToNoteField}
          />
        </View>

        <View style={styles.selectionCard}>
          <TouchableOpacity style={styles.selectionHeader} onPress={() => setExpandedSelection(expandedSelection === 'category' ? null : 'category')} accessibilityLabel="Kategori seçimini aç">
            <View style={styles.selectionIcon}><Ionicons name="cart-outline" size={19} color={theme.colors.primary[700]} /></View>
            <View style={styles.selectionBody}><Text style={styles.selectionLabel}>Kategori</Text><Text style={styles.selectionValue}>{QUICK_EXPENSES.find((item) => item.key === categoryKey)?.label || 'Seç'}</Text></View>
            <Ionicons name={expandedSelection === 'category' ? 'chevron-up' : 'chevron-down'} size={19} color={theme.colors.text.secondary} />
          </TouchableOpacity>
          {expandedSelection === 'category' ? <View style={[styles.chips, styles.selectionChips]}>
            {QUICK_EXPENSES.map((option) => {
              const active = categoryKey === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => { categoryTouchedRef.current = true; setCategoryKey(option.key); setExpandedSelection(null); }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View> : null}
        </View>

        <View style={styles.selectionCard}>
          <TouchableOpacity style={styles.selectionHeader} onPress={() => setExpandedSelection(expandedSelection === 'payer' ? null : 'payer')} accessibilityLabel="Ödeyen seçimini aç">
            <View style={styles.selectionIcon}><Ionicons name="person-outline" size={19} color={theme.colors.primary[700]} /></View>
            <View style={styles.selectionBody}><Text style={styles.selectionLabel}>Ödeyen</Text><Text style={styles.selectionValue}>{members.find((member) => String(member.id) === String(payerId))?.fullName || 'Seç'}</Text></View>
            <Ionicons name={expandedSelection === 'payer' ? 'chevron-up' : 'chevron-down'} size={19} color={theme.colors.text.secondary} />
          </TouchableOpacity>
          {expandedSelection === 'payer' ? <View style={[styles.chips, styles.selectionChips]}>
            {members.map((member) => {
              const active = String(member.id) === String(payerId);
              return (
                <TouchableOpacity
                  key={String(member.id)}
                  accessibilityLabel={`${member.fullName} ödeyen kişi`}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => { setPayerId(String(member.id)); setExpandedSelection(null); }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{member.fullName}</Text>
                </TouchableOpacity>
              );
            })}
          </View> : null}
        </View>

        <View style={styles.selectionCard}>
          <TouchableOpacity style={styles.selectionHeader} onPress={() => setExpandedSelection(expandedSelection === 'participants' ? null : 'participants')} accessibilityLabel="Kimin için seçimini aç">
            <View style={styles.selectionIcon}><Ionicons name="people-outline" size={19} color={theme.colors.primary[700]} /></View>
            <View style={styles.selectionBody}>
              <Text style={styles.selectionLabel}>Kimin için?</Text>
              <Text style={styles.selectionValue}>{hasCustomShareUnits(shareUnits) ? 'Özel paylaşım' : allSelected ? 'Ortak' : onlyMe ? 'Sadece ben · Kişisel' : `${participantIds.length} kişi · Eşit`}</Text>
            </View>
            <Ionicons name={expandedSelection === 'participants' ? 'chevron-up' : 'chevron-down'} size={19} color={theme.colors.text.secondary} />
          </TouchableOpacity>
          {expandedSelection === 'participants' ? <><View style={[styles.chips, styles.selectionChips]}>
            <TouchableOpacity
              style={[styles.chip, allSelected && styles.chipActive]}
              onPress={selectAllParticipants}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipText, allSelected && styles.chipTextActive]}>Ortak</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, onlyMe && styles.chipActive]}
              onPress={selectOnlyMe}
              activeOpacity={0.8}
              accessibilityLabel="Sadece benim için, kişisel harcama"
            >
              <Text style={[styles.chipText, onlyMe && styles.chipTextActive]}>Sadece ben</Text>
            </TouchableOpacity>
            {members.map((member) => {
              const active = participantIds.includes(String(member.id));
              return (
                <TouchableOpacity
                  key={String(member.id)}
                  accessibilityLabel={`${member.fullName} katılımcı`}
                  testID={`participant-${member.id}`}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => toggleParticipant(member.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{member.fullName}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity style={styles.shareCustomize} onPress={openShareEditor} disabled={!participantIds.length}>
            <Ionicons name="options-outline" size={18} color={theme.colors.primary[700]} />
            <Text style={styles.shareCustomizeText}>
              {hasCustomShareUnits(shareUnits) ? 'Payları düzenle' : 'Payları özelleştir'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.colors.primary[700]} />
          </TouchableOpacity>
          {hasCustomShareUnits(shareUnits) ? (
            <Text style={styles.shareCustomSummary} numberOfLines={2}>
              {shareUnitsSummary(normalizeShareUnits(shareUnits, participantIds), members)}
            </Text>
          ) : null}</> : null}
        </View>

        <TouchableOpacity style={styles.toggle} onPress={() => setShowPersonal((prev) => !prev)} activeOpacity={0.8}>
          <Text style={styles.toggleText}>{showPersonal ? 'Kişisel kalemleri gizle' : 'Kişisel kalem ekle'}</Text>
        </TouchableOpacity>

        {showPersonal ? (
          <View style={styles.card}>
            <Text style={styles.label}>Kişisel Kalemler</Text>
            {members.map((member) => {
              const isParticipant = participantIds.includes(String(member.id));
              return (
                <View
                  key={String(member.id)}
                  style={[styles.personalRow, !isParticipant && styles.personalRowDisabled]}
                >
                  <Text style={[styles.personalName, !isParticipant && styles.personalNameDisabled]}>
                    {member.fullName}
                  </Text>
                  {isParticipant ? (
                    <TextInput
                      accessibilityLabel={`${member.fullName} kişisel kalem tutarı`}
                      testID={`personal-input-${member.id}`}
                      style={styles.personalInput}
                      placeholder="0"
                      keyboardType="decimal-pad"
                      value={personal[String(member.id)] || ''}
                      onChangeText={(value) => setPersonal((prev) => ({
                        ...prev,
                        [String(member.id)]: formatMoneyEdit(value, prev[String(member.id)]),
                      }))}
                    />
                  ) : (
                    <View
                      accessibilityLabel={`${member.fullName} kişisel kalem seçilemez`}
                      accessibilityState={{ disabled: true }}
                      testID={`personal-disabled-${member.id}`}
                      style={styles.personalDisabledValue}
                    >
                      <Text style={styles.personalDisabledText}>Seçilmedi</Text>
                    </View>
                  )}
                </View>
              );
            })}
            <Text style={styles.info}>Kişisel kalemler toplamdan düşülür, kalan kısım ortak paylaştırılır.</Text>
          </View>
        ) : null}

        <View style={styles.splitSummary}>
          <Text style={styles.splitSummaryText}>{hasCustomShareUnits(shareUnits) ? 'Özel paylaşım' : `${allSelected ? 'Ortak' : `${participantIds.length} kişi`} · Eşit bölüşüm`}</Text>
          <Text style={styles.splitSummaryValue}>
            {hasCustomShareUnits(shareUnits)
              ? money(sharedAmountForSummary)
              : `Kişi başı ${money(participantIds.length ? Number((sharedAmountForSummary / participantIds.length).toFixed(2)) : 0)}`}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.templateSaveButton, (!amountNum || !categoryKey || !payerId) && styles.disabledTemplateButton]}
          onPress={() => setQuickModalVisible(true)}
          disabled={!amountNum || !categoryKey || !payerId}
          activeOpacity={0.86}
        >
          <Ionicons name="bookmark-outline" size={19} color={theme.colors.primary[700]} />
          <Text style={styles.templateSaveText}>Hızlı harcama olarak kaydet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.saveButton, (!amountNum || !categoryKey || !payerId || loading) && styles.disabledButton]}
          onPress={save}
          disabled={!amountNum || !categoryKey || !payerId || loading}
          activeOpacity={0.9}
        >
          {loading ? <ActivityIndicator color={theme.colors.text.onPrimary} /> : <><Ionicons name="checkmark-circle" size={20} color={theme.colors.text.onPrimary} /><Text style={styles.saveButtonText}>Harcamayı Kaydet</Text></>}
        </TouchableOpacity>

        <View style={styles.receiptCard}>
          <View style={styles.receiptHeader}>
            <Text style={styles.receiptTitle}>Fiş ile eklemek ister misin?</Text>
            <Text style={styles.receiptSubtitle}>
              Fişi taratarak harcama bilgilerini otomatik doldurabilirsin.
            </Text>
          </View>
          {twoPartReceipt ? (
            <>
              <Text style={styles.twoPartHint}>Üst ve alt kısmı sırayla çek. Aynı ürün satırını iki kareye alma.</Text>
              {[0, 1].map((partIndex) => (
                <View key={partIndex} style={styles.receiptPartRow}>
                  {receiptParts[partIndex] ? (
                    <Image source={{ uri: receiptParts[partIndex].uri }} style={styles.receiptPartPreview} />
                  ) : <Ionicons name="image-outline" size={25} color={theme.colors.text.secondary} style={styles.receiptPartPlaceholder} />}
                  <Text style={styles.receiptPartLabel}>{partIndex === 0 ? '1. Üst kısım' : '2. Alt kısım'}</Text>
                  <TouchableOpacity onPress={() => chooseReceiptImage('camera', partIndex)} accessibilityLabel={`${partIndex + 1}. kısmı kamerayla çek`}>
                    <Ionicons name="camera-outline" size={24} color={theme.colors.primary[700]} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => chooseReceiptImage('gallery', partIndex)} accessibilityLabel={`${partIndex + 1}. kısmı galeriden seç`}>
                    <Ionicons name="images-outline" size={24} color={theme.colors.primary[700]} />
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity
                style={[styles.receiptPrimaryButton, styles.twoPartScanButton, (!receiptParts[0] || !receiptParts[1] || scanningReceipt) && styles.disabledButton]}
                onPress={() => uploadReceipt(receiptParts[0], receiptParts[1])}
                disabled={!receiptParts[0] || !receiptParts[1] || scanningReceipt}
              >
                <Text style={styles.receiptPrimaryButtonText}>İki parçayı tara</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.receiptActions}>
              <TouchableOpacity style={styles.receiptPrimaryButton} onPress={openCamera} disabled={scanningReceipt} activeOpacity={0.9}>
                <Text style={styles.receiptPrimaryButtonText}>Kamerayı Aç</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.receiptSecondaryButton} onPress={openGallery} disabled={scanningReceipt} activeOpacity={0.9}>
                <Text style={styles.receiptSecondaryButtonText}>Galeriden Seç</Text>
              </TouchableOpacity>
            </View>
          )}
          <TouchableOpacity style={styles.receiptModeButton} onPress={() => setTwoPartReceipt((value) => !value)}>
            <Ionicons name={twoPartReceipt ? 'remove-circle-outline' : 'add-circle-outline'} size={18} color={theme.colors.primary[700]} />
            <Text style={styles.receiptModeText}>{twoPartReceipt ? 'Tek fotoğrafa dön' : 'Uzun fişi iki fotoğrafla ekle'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.receiptGhostButton}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('FisGecmisi', { houseId: activeHouseId })}
          >
            <Text style={styles.receiptGhostButtonText}>Fiş Geçmişi</Text>
          </TouchableOpacity>
        </View>

        <Toast visible={toast.visible} message={toast.message} type={toast.type} onHide={hideToast} />
      </KeyboardAwareScreen>

      <Modal visible={scanningReceipt} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
        <View style={styles.scanOverlay} accessibilityViewIsModal>
          <View style={styles.scanStatus}>
            <Image source={require('../assets/mark-white.png')} style={styles.scanMark} resizeMode="contain" />
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.scanTitle}>{scanStage === 'preparing' ? 'Fotoğraf hazırlanıyor' : 'Fiş taranıyor'}</Text>
          </View>
        </View>
      </Modal>

      <Modal visible={shareEditorVisible} transparent animationType="slide" onRequestClose={() => setShareEditorVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.shareModalBackdrop, { paddingTop: insets.top + 8 }]}>
          <ShareUnitsPicker
            members={members}
            units={shareDraft}
            amount={sharedAmountForSummary}
            onChange={setShareDraft}
            onCancel={() => setShareEditorVisible(false)}
            onApply={applyShareEditor}
            theme={theme}
          />
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={quickModalVisible} transparent animationType="fade" onRequestClose={() => setQuickModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalKeyboard}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Hızlı Seçim Ekle</Text>
                <TouchableOpacity accessibilityLabel="Kapat" onPress={() => setQuickModalVisible(false)} style={styles.modalClose}>
                  <Ionicons name="close" size={22} color={theme.colors.text.primary} />
                </TouchableOpacity>
              </View>
              <Text style={styles.label}>Harcama adı</Text>
              <TextInput
                autoFocus
                value={quickLabel}
                onChangeText={setQuickLabel}
                placeholder="Örn. Sigara"
                placeholderTextColor={theme.colors.text.disabled}
                style={styles.input}
              />
              <Text style={styles.quickModalHint}>
                Ekrandaki tutar, kategori, ödeyen ve seçili kişiler bu hızlı harcamaya kaydedilir.
              </Text>
              <TouchableOpacity
                style={[styles.modalSave, (!quickLabel.trim() || savingQuickChoice) && styles.disabledButton]}
                disabled={!quickLabel.trim() || savingQuickChoice}
                onPress={addQuickChoice}
              >
                {savingQuickChoice
                  ? <ActivityIndicator color={theme.colors.text.onPrimary} />
                  : <Text style={styles.saveButtonText}>Hızlı Seçimi Kaydet</Text>}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200], padding: 16, borderRadius: 8, marginBottom: 12 },
  fieldBlock: { marginBottom: 12 },
  selectionCard: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200], padding: 10, borderRadius: 8, marginBottom: 7 },
  selectionHeader: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 10 },
  selectionIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.primary[50], alignItems: 'center', justifyContent: 'center' },
  selectionBody: { flex: 1, minWidth: 110 },
  selectionLabel: { color: theme.colors.text.secondary, fontFamily: theme.typography.medium, fontSize: 12 },
  selectionValue: { color: theme.colors.text.primary, fontFamily: theme.typography.semibold, fontSize: 15, marginTop: 2 },
  quickSection: { marginBottom: 9 },
  quickHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quickAddButton: { minHeight: 36, flexDirection: 'row', gap: 4, alignItems: 'center', paddingHorizontal: 10, borderRadius: 8, backgroundColor: theme.colors.primary[50] },
  quickAddText: { color: theme.colors.primary[700], fontFamily: theme.typography?.bold, fontSize: 13 },
  quickList: { gap: 7, paddingTop: 4, paddingBottom: 2 },
  quickChoice: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.neutral[200] },
  quickChoiceActive: { backgroundColor: theme.colors.primary[50], borderColor: theme.colors.primary[600] },
  quickChoiceSelect: { minHeight: 30, justifyContent: 'center' },
  quickChoiceText: { color: theme.colors.text.primary, fontFamily: theme.typography?.semibold, fontSize: 12 },
  quickChoiceTextActive: { color: theme.colors.primary[700] },
  quickEmpty: { color: theme.colors.text.secondary, fontFamily: theme.typography?.regular, fontSize: 12, marginTop: 4, marginBottom: 3 },
  templateSaveButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.primary[300], marginBottom: 10 },
  disabledTemplateButton: { opacity: 0.45 },
  templateSaveText: { color: theme.colors.primary[700], fontFamily: theme.typography?.bold, fontSize: 14 },
  receiptCard: {
    backgroundColor: theme.colors.surface,
    padding: 16,
    borderRadius: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  receiptHeader: { marginBottom: 14 },
  receiptTitle: { fontFamily: theme.typography?.bold, fontSize: 17, color: theme.colors.text.primary },
  receiptSubtitle: { fontFamily: theme.typography?.regular, fontSize: 13, color: theme.colors.text.secondary, marginTop: 4, lineHeight: 18 },
  receiptModeButton: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, marginBottom: 8 },
  receiptModeText: { color: theme.colors.primary[700], fontSize: 13, fontWeight: '700' },
  twoPartHint: { color: theme.colors.text.secondary, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  receiptPartRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 70, borderWidth: 1, borderColor: theme.colors.neutral[200], borderRadius: 8, paddingHorizontal: 10, marginBottom: 8 },
  receiptPartPreview: { width: 42, height: 56, borderRadius: 4 },
  receiptPartPlaceholder: { width: 42, textAlign: 'center' },
  receiptPartLabel: { flex: 1, color: theme.colors.text.primary, fontSize: 13, fontWeight: '700' },
  twoPartScanButton: { flex: 0, marginBottom: 8 },
  receiptActions: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  receiptPrimaryButton: {
    flex: 1,
    backgroundColor: theme.colors.primary[600],
    borderRadius: 8,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  receiptPrimaryButtonText: { color: theme.colors.text.onPrimary, fontFamily: theme.typography?.bold },
  receiptSecondaryButton: {
    flex: 1,
    backgroundColor: theme.colors.primary[50],
    borderWidth: 1,
    borderColor: theme.colors.primary[200],
    borderRadius: 8,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  receiptSecondaryButtonText: { color: theme.colors.primary[700], fontWeight: '800' },
  receiptGhostButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
  },
  receiptGhostButtonText: { color: theme.colors.text.primary, fontWeight: '700' },
  scanOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(9, 20, 30, 0.72)' },
  scanStatus: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  scanMark: { width: 58, height: 58 },
  scanTitle: { color: '#fff', fontFamily: theme.typography?.semibold, fontSize: 15 },
  label: { fontFamily: theme.typography?.semibold, fontSize: 14, color: theme.colors.text.primary, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.neutral[300],
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'android' ? 9 : 11,
    textAlignVertical: 'center',
    fontSize: 16,
    backgroundColor: theme.colors.surface,
    color: theme.colors.text.primary,
  },
  noteInput: { height: 80, textAlignVertical: 'top' },
  hint: { marginTop: 6, color: theme.colors.text.secondary, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectionChips: { width: '100%', paddingTop: 10 },
  shareCustomize: { width: '100%', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 2 },
  shareCustomizeText: { flex: 1, color: theme.colors.primary[700], fontWeight: '700', fontSize: 13 },
  shareCustomSummary: { width: '100%', color: theme.colors.text.secondary, fontSize: 12, lineHeight: 18 },
  shareModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8, 25, 40, 0.45)' },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.colors.neutral[300], borderRadius: 20, backgroundColor: theme.colors.background },
  chipActive: { borderColor: theme.colors.primary[600], backgroundColor: theme.colors.primary[50] },
  chipText: { color: theme.colors.text.primary, fontWeight: '500' },
  chipTextActive: { color: theme.colors.primary[700], fontWeight: '700' },
  toggle: { backgroundColor: theme.colors.primary[50], borderColor: theme.colors.primary[200], borderWidth: 1, padding: 12, borderRadius: 8, marginBottom: 12, alignItems: 'center' },
  toggleText: { color: theme.colors.primary[800], fontWeight: '600' },
  personalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: theme.colors.neutral[200],
    backgroundColor: theme.colors.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  personalName: { fontSize: 15, color: theme.colors.text.primary, flex: 1, marginRight: 10 },
  personalInput: { width: 100, borderWidth: 1, borderColor: theme.colors.neutral[300], borderRadius: 8, padding: 8, textAlign: 'right', color: theme.colors.text.primary },
  personalRowDisabled: { opacity: 0.48, backgroundColor: theme.colors.neutral[100] },
  personalNameDisabled: { color: theme.colors.text.disabled },
  personalDisabledValue: {
    width: 100,
    minHeight: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.neutral[100],
  },
  personalDisabledText: { color: theme.colors.text.disabled, fontSize: 12 },
  splitSummary: { minHeight: 42, borderRadius: 8, backgroundColor: theme.colors.primary[50], paddingHorizontal: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  splitSummaryText: { color: theme.colors.primary[700], fontFamily: theme.typography.medium, fontSize: 12 },
  splitSummaryValue: { color: theme.colors.primary[800], fontFamily: theme.typography.bold, fontSize: 12 },
  saveButton: { flexDirection: 'row', gap: 8, backgroundColor: theme.colors.primary[600], minHeight: 52, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  disabledButton: { opacity: 0.5 },
  saveButtonText: { color: theme.colors.text.onPrimary, fontFamily: theme.typography?.bold, fontSize: 15 },
  info: { marginTop: 8, color: theme.colors.text.secondary, fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10,29,45,0.38)', justifyContent: 'flex-end' },
  modalKeyboard: { width: '100%' },
  modalCard: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: Platform.OS === 'ios' ? 34 : 22 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  modalTitle: { color: theme.colors.text.primary, fontFamily: theme.typography?.bold, fontSize: 19 },
  quickModalHint: { color: theme.colors.text.secondary, fontFamily: theme.typography?.regular, fontSize: 12, lineHeight: 18, marginTop: 14 },
  modalClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalSave: { minHeight: 52, marginTop: 22, borderRadius: 12, backgroundColor: theme.colors.primary[600], alignItems: 'center', justifyContent: 'center' },
});
