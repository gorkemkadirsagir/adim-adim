# Adım Adım

Özel eğitim öğrencileri için günlük yaşam becerileri uygulaması (Android). Öğrenci mahallede bir yer seçer, beceriyi adım adım sesli öğrenir, kısa testle pekiştirir ve pul toplar. Öğretmen gelişimi karneden izler.

<p>
  <img src="docs/ders.png" width="180" alt="Ders adımı">
  <img src="docs/test.png" width="180" alt="Test sorusu">
  <img src="docs/sonuc.png" width="180" alt="Test sonucu">
  <img src="docs/pul-albumu.png" width="180" alt="Pul albümü">
  <img src="docs/karne.png" width="180" alt="Öğrenci karnesi">
</p>

## Özellikler

- 12 mekân, 25 ders, resimli adımlar ve testler
- Telefonun Türkçe sesiyle sesli okuma
- Öğrenci, öğretmen ve yönetici rolleri
- Öğretmen karnesi ve gelişim grafiği
- Telefonlar arasında canlı eşitleme, internetsiz kullanım
- Yeni telefonu tek kullanımlık katılım koduyla okula bağlama

## Teknolojiler

Java, Android WebView, HTML/CSS/JavaScript, Firebase Authentication, Cloud Firestore

## Kurulum

Gerekenler: Android Studio, JDK 17 veya 21, kendi Firebase projeniz.

1. Firebase konsolunda bir proje ve web uygulaması oluşturun.
2. **Authentication › Sign-in method** altında Email/Password ve Anonymous yöntemlerini açın.
3. `firestore.rules` içeriğini **Firestore › Kurallar** bölümünde yayınlayın. Bunu uygulamayı kullanmadan önce yapın.
4. `app/src/main/assets/index.html` içindeki `CFG` satırına kendi Firebase yapılandırmanızı yazın.
5. Derleyin:

```powershell
.\gradlew.bat assembleDebug
```

Depodaki Firebase bilgileri yer tutucudur; kendi projenizi bağlamadan uygulama veri kaydetmez.

## Testler

```powershell
node testler/veri_kontrol.js app/src/main/assets/index.html
```

`cihaz_test.mjs` ve `firebase_test.mjs` USB ile bağlı bir telefonda çalışır. Önce `ADB_SERIAL` ortam değişkenine `adb devices` çıktısındaki numarayı verin. `firebase_test.mjs` bağlı Firebase projesine geçici kayıt yazar, sonra siler.
