# জাগো সীমান্ত — Android অ্যাপ বানানোর গাইড

এই ফোল্ডারে Android অ্যাপ বানানোর তৈরি config আছে। **এখনই APK বানানো যাচ্ছে না**,
কারণ সাইটটা এখনো পাবলিক HTTPS ডোমেইনে ওঠেনি (`YOUR-DOMAIN` জায়গাটা ফাঁকা)।
অ্যাপ মূলত লাইভ ওয়েবসাইটটাই খুলবে, তাই আগে সাইট হোস্টিংয়ে তুলতে হবে।
তিনটি পথ আছে — সহজ থেকে কঠিন:

## পথ ১: PWA ইনস্টল (সবচেয়ে সহজ, এখনই সম্ভব হোস্টিংয়ের পর)

সাইটে PWA (manifest + service worker) ইতিমধ্যে আছে। সাইট HTTPS-এ উঠলে
পাঠক Chrome দিয়ে সাইট খুলে মেনু থেকে **"অ্যাপ ইনস্টল করুন"** চাপ দিলেই
ফোনের হোম স্ক্রিনে জাগো সীমান্ত অ্যাপ বসে যাবে। কোনো APK লাগবে না, Play Store-ও লাগবে না।

## পথ ২: TWA (Bubblewrap) — Play Store-এর জন্য হালকা পথ

TWA মানে ওয়েবসাইটটাই অ্যাপের মোড়কে। ধাপ:

1. সাইট HTTPS ডোমেইনে তুলুন (যেমন `https://jago-simanta.example.com`)।
2. `twa-manifest.json`-এ সব `YOUR-DOMAIN` বদলে আসল ডোমেইন বসান।
3. কম্পিউটারে চালান:
   ```
   npm i -g @bubblewrap/cli
   bubblewrap init --manifest=https://YOUR-DOMAIN/manifest.webmanifest
   bubblewrap build
   ```
4. সাইটে `/.well-known/assetlinks.json` ফাইল রাখতে হবে (Bubblewrap নিজে বানিয়ে দেয়,
   signing key-র fingerprint সহ) — না হলে অ্যাপের ওপরে ব্রাউজারের ঠিকানা বার দেখাবে।
5. তৈরি `.aab` ফাইল Play Console-এ আপলোড করুন।

## পথ ৩: Capacitor — নেটিভ ফিচার (ক্যামেরা, নোটিফিকেশন) লাগলে

1. সাইট HTTPS ডোমেইনে তুলুন।
2. `capacitor.config.json`-এ `server.url`-এর `YOUR-DOMAIN` বদলে আসল ডোমেইন বসান।
3. প্রজেক্টের মূল ফোল্ডারে চালান:
   ```
   npm i @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync
   ```
4. Android Studio দিয়ে `android/` প্রজেক্ট খুলে **Build → Build APK/AAB** করুন,
   অথবা কমান্ড লাইনে `./gradlew assembleDebug` (পরীক্ষার APK) /
   `./gradlew bundleRelease` (Play Store-এর AAB)।

## মনে রাখার কথা

- **appId / packageId:** `com.jagosimanta.app` — Play Store-এ একবার প্রকাশ হলে
  এটা আর বদলানো যাবে না।
- **Signing key** (keystore ফাইল + পাসওয়ার্ড) হারালে Play Store-এ অ্যাপ আপডেট
  দেওয়া যাবে না — নিরাপদ জায়গায় ব্যাকআপ রাখুন, কারো সঙ্গে শেয়ার করবেন না।
- বর্তমান আলাদা Android অ্যাপ (`~/workspace/jago-simanto-android`, v7.8) এর সঙ্গে
  এই config-এর কোনো সম্পর্ক নেই; ওটা আগের মতোই চলবে।
- এই মেশিনে Android SDK ও JDK আছে (`~/workspace/tools/`), কিন্তু Capacitor-এর
  npm প্যাকেজ ও Gradle ডাউনলোড ছাড়া, আর আসল ডোমেইন ছাড়া, এখান থেকে
  অর্থবহ APK বানানো যায়নি — তাই বানানো হয়নি বলে সৎভাবে জানানো হলো।
