# 🚀 دليل نشر موعدي على المتاجر

## ملخص سريع

| الخطوة | الوقت المقدر |
|--------|-------------|
| بناء Android APK/AAB | 5 دقائق |
| رفع على Google Play | 15 دقيقة |
| بناء iOS | 30 دقيقة (يحتاج Mac) |
| رفع على App Store | 30 دقيقة |

---

## أولاً: تجهيز القواعد

### 1. حسابات مطلوبة

- **Google Play Developer**: $25 (دفعة واحدة) — https://play.google.com/console
- **Apple Developer**: $99/سنة — https://developer.apple.com
- **Convex**: المشروعة تعمل عليه بالفعل
- **Twilio**: للـ OTP (اختياري — يعمل بدونه بـ demo mode)

### 2. بيانات البناء

```
App Name: موعدي
Package: com.maw3idi.app
Version: 1.0.0
Min SDK: 23 (Android 6.0)
Target SDK: 35
```

---

## ثانياً: بناء Android (Google Play)

### من جهازك المحلي:

```bash
# 1. بناء الويب
bun run build

# 2. مزامنة مع Android
bunx cap sync android

# 3. فتح Android Studio
bunx cap open android
```

### في Android Studio:

1. **Build → Generate Signed Bundle / APK**
2. اختر **Android App Bundle** (مطلوب من Google Play)
3. أنشئ KeyStore جديد:
   - Password: __________
   - Key alias: maw3idi
   - Validity: 25 سنة
4. اختر **release** build variant
5. اضغط **Create** → يُبنى AAB

### رفع على Google Play:

1. افتح https://play.google.com/console
2. أنشئ تطبيق جديد → **App name: موعدي**
3. اختر **.setDefault language: Arabic**
4. أضف:
   - **Title**: موعدي — حجز المواعيد الطبية
   - **Short description**: حجز مواعيد طبية سهل وسريع في الموصل
   - **Full description**: (انظر أدناه)
5. أضف **Screenshots** (7-8 صور من التطبيق)
6. أضف **Feature graphic** (1024x500)
7. حدد **Category: Medical**
8. ارفع **AAB** من الخطوة السابقة
9. اختر **Production** → **Review**

### وصف المتجر:

```
موعدي — منصة حجز المواعيد الطبية الأولى في الموصل، العراق.

✅ ابحث عن طبيب حسب التخصص والموقع
✅ حجز موعد في ثوانٍ
✅ تأكيد فوري ورقم حجز
✅ إشعارات وتذكيرات بالموعد
✅ تقييم الأطباء
✅ عربي / إنجليزي / كردي

احجز موعدك الطبي... صار أسهل.

🏥 أكثر من 8 أطباء موثقين
📍 في الموصل — قربك
⏰ حجز 24/7
```

---

## ثالثاً: بناء iOS (Apple App Store)

### متطلبات:

- Mac مع Xcode 15+
- Apple Developer Account ($99/سنة)
- Certificate + Provisioning Profile

### من Mac:

```bash
# 1. بناء الويب
bun run build

# 2. مزامنة مع iOS
bunx cap sync ios

# 3. فتح Xcode
bunx cap open ios
```

### في Xcode:

1. افتح **App** → **Signing & Capabilities**
2. اختر **Team** (حساب Apple Developer)
3. عدّل **Bundle Identifier**: `com.maw3idi.app`
4. **Product → Archive**
5. اختر **Distribute App → App Store Connect**
6. اتبع الخطوات

### رفع على App Store:

1. افتح https://appstoreconnect.apple.com
2. أنشئ تطبيق جديد
3. أضف:
   - **Name**: موعدي
   - **Subtitle**: حجز المواعيد الطبية
   - **Description**: (نفس الوصف أعلاه)
4. أضف **Screenshots** لكل حجم شاشة
5. حدد **Category: Medical**
6. ارفع الـ **Build** من Xcode
7. اختر **Release → Manual Release** أو **Automatic**

---

## رابعاً: معلومات المتجر

### Screenshots المطلوبة:

| المنصة | الأحجام |
|--------|---------|
| Android Phone | 16:9, 18:9, 20:9 |
| Android Tablet | 7" و 10" |
| iPhone | 6.7", 6.5", 5.5" |
| iPad | 12.9" |

### محتوى المتجر:

```
Icon: 512x512 PNG
Feature Graphic: 1024x500 PNG
Screenshots: 2-8 صور من كل حجم شاشة
```

---

## خامساً: بعد النشر

### Domain & URL:

```
Production URL: https://maw3idi.com
Capacitor server.url في capacitor.config.ts
```

### Convex Production:

```bash
# نشر على Convex Production
bunx convex deploy --prod
```

### Twilio:

1. سجّل في twilio.com
2. اشترِ رقم عراقي
3. أضف Keys في Convex Environment Variables
4. غيّر القناة من "demo" إلى "sms"

---

## ملاحظات مهمة

1. **iOS**: لا يسمح Apple بعرض "demo" في المتجر — تأكد من إزالة أي demo indicators
2. **Android**: يحتاج KeyStore للـ signing — احتفظ بالملف بأمان
3. **Screenshots**: صور حقيقية من التطبيق (ليس placeholder)
4. **Privacy Policy**: مطلوب من Google Play و Apple
5. **Content Rating**: Medical app → Everyone
6. **Permissions**: لا تطلب أذونات غير ضرورية
