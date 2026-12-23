// Phase 5 i18n: main UI strings in Bengali (default), English, Arabic.
// t(lang, key) falls back to Bengali, then to the key itself — never blank.
export type Lang = 'bn' | 'en' | 'ar';

const bn = {
  home: 'হোম', news: 'খবর', reels: 'রিলস', watch: 'ভিডিও', photos: 'ছবি',
  stories: 'স্টোরি', friends: 'বন্ধু', messenger: 'মেসেঞ্জার', groups: 'গ্রুপ',
  pages: 'পেজ', market: 'মার্কেটপ্লেস', events: 'ইভেন্ট', games: 'গেম',
  creator: 'ক্রিয়েটর ও আয়', ads: 'বিজ্ঞাপন', business: 'বিজনেস',
  explore: 'এক্সপ্লোর', live: 'লাইভ', favorites: 'পছন্দের',
  fundraisers: 'তহবিল সংগ্রহ', orders: 'আমার অর্ডার', saved: 'সেভ করা',
  memories: 'স্মৃতি', search: 'খুঁজুন', ai: 'জাগো সীমান্ত AI',
  support: 'সাপোর্ট', settings: 'সেটিংস', menu: 'মেনু', profile: 'প্রোফাইল',
  login: 'লগইন', logout: 'লগআউট', notifications: 'নোটিফিকেশন',
  services: 'সেবা ও তথ্য', jobs: 'চাকরি', blood: 'রক্তদাতা',
  directory: 'ব্যবসা ডিরেক্টরি', calls: 'কল', callHistory: 'কলের ইতিহাস',
  darkMode: 'ডার্ক মোড', lightMode: 'লাইট মোড', admin: 'অ্যাডমিন প্যানেল',
  language: 'ভাষা', upload: 'আপলোড', share: 'শেয়ার', comment: 'মন্তব্য',
  like: 'রিঅ্যাকশন', save: 'সেভ', follow: 'ফলো করুন', publish: 'প্রকাশ করুন',
  close: 'বন্ধ করুন', send: 'পাঠান', loading: 'লোড হচ্ছে…',
} as const;

export type I18nKey = keyof typeof bn;

const en: Record<I18nKey, string> = {
  home: 'Home', news: 'News', reels: 'Reels', watch: 'Watch', photos: 'Photos',
  stories: 'Stories', friends: 'Friends', messenger: 'Messenger', groups: 'Groups',
  pages: 'Pages', market: 'Marketplace', events: 'Events', games: 'Games',
  creator: 'Creator & earnings', ads: 'Ads', business: 'Business',
  explore: 'Explore', live: 'Live', favorites: 'Favorites',
  fundraisers: 'Fundraisers', orders: 'My orders', saved: 'Saved',
  memories: 'Memories', search: 'Search', ai: 'Jago Simanta AI',
  support: 'Support', settings: 'Settings', menu: 'Menu', profile: 'Profile',
  login: 'Log in', logout: 'Log out', notifications: 'Notifications',
  services: 'Services & info', jobs: 'Jobs', blood: 'Blood donors',
  directory: 'Business directory', calls: 'Calls', callHistory: 'Call history',
  darkMode: 'Dark mode', lightMode: 'Light mode', admin: 'Admin panel',
  language: 'Language', upload: 'Upload', share: 'Share', comment: 'Comment',
  like: 'React', save: 'Save', follow: 'Follow', publish: 'Publish',
  close: 'Close', send: 'Send', loading: 'Loading…',
};

const ar: Record<I18nKey, string> = {
  home: 'الرئيسية', news: 'الأخبار', reels: 'ريلز', watch: 'فيديو', photos: 'الصور',
  stories: 'القصص', friends: 'الأصدقاء', messenger: 'المراسلة', groups: 'المجموعات',
  pages: 'الصفحات', market: 'السوق', events: 'الفعاليات', games: 'الألعاب',
  creator: 'المبدع والأرباح', ads: 'الإعلانات', business: 'الأعمال',
  explore: 'استكشاف', live: 'مباشر', favorites: 'المفضلة',
  fundraisers: 'جمع التبرعات', orders: 'طلباتي', saved: 'المحفوظة',
  memories: 'الذكريات', search: 'بحث', ai: 'مساعد جاغو سيمانتا',
  support: 'الدعم', settings: 'الإعدادات', menu: 'القائمة', profile: 'الملف الشخصي',
  login: 'تسجيل الدخول', logout: 'تسجيل الخروج', notifications: 'الإشعارات',
  services: 'الخدمات والمعلومات', jobs: 'الوظائف', blood: 'المتبرعون بالدم',
  directory: 'دليل الأعمال', calls: 'المكالمات', callHistory: 'سجل المكالمات',
  darkMode: 'الوضع الليلي', lightMode: 'الوضع النهاري', admin: 'لوحة الإدارة',
  language: 'اللغة', upload: 'رفع', share: 'مشاركة', comment: 'تعليق',
  like: 'تفاعل', save: 'حفظ', follow: 'متابعة', publish: 'نشر',
  close: 'إغلاق', send: 'إرسال', loading: 'جارٍ التحميل…',
};

export const DICTS: Record<Lang, Record<I18nKey, string>> = { bn, en, ar };
export const LANG_DIR: Record<string, string> = { bn: 'ltr', en: 'ltr', ar: 'rtl' };

export function t(lang: string, key: I18nKey): string {
  const dict = (DICTS as any)[lang] as Record<string, string> | undefined;
  return dict?.[key] || bn[key] || key;
}
export const i18nKeyCount = Object.keys(bn).length;
