const { withAppBuildGradle } = require('expo/config-plugins');

// Android mağaza derlemesinde R8: kullanılmayan kod atılır, sınıf adları kısaltılır, kod optimize edilir.
// Hata yalnız release derlemesinde görünür; yeni yerel modül eklenince emülatörde release olarak dene.
// Modüllerin çoğu kendi kuralını getirir. Buradakiler, adıyla aranan ama kuralı olmayan sınıflar içindir.
const PROGUARD_RULES = `
# Expo hata kodunu (ERR_...) sınıf adından üretir; ad kısalırsa JS'e anlamsız kod gider.
-keepnames class * extends expo.modules.kotlin.exception.CodedException

# expo-image-picker, kırpma ekranının (allowsEditing) gizli alan ve metoduna adıyla erişir.
-keepclassmembers class com.canhub.cropper.CropImageActivity {
  *** cropImageOptions;
  void setCustomizations();
}

# Çökme raporunda satır numarası kalsın; dosya adı gizlenir.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
`;

// Expo şablonundaki proguard-android.txt optimizasyonu kapatır (-dontoptimize).
const DEFAULT_RULES = 'getDefaultProguardFile("proguard-android.txt")';
const OPTIMIZED_RULES = 'getDefaultProguardFile("proguard-android-optimize.txt")';

const withAndroidR8 = (expoConfig) => withAppBuildGradle(expoConfig, (mod) => {
  const { contents } = mod.modResults;
  if (contents.includes(OPTIMIZED_RULES)) return mod;
  if (!contents.includes(DEFAULT_RULES)) {
    throw new Error('withAndroidR8: app/build.gradle içinde proguard-android.txt satırı bulunamadı; Expo şablonu değişmiş olabilir.');
  }
  mod.modResults.contents = contents.replace(DEFAULT_RULES, OPTIMIZED_RULES);
  return mod;
});

module.exports = withAndroidR8;
module.exports.PROGUARD_RULES = PROGUARD_RULES;
