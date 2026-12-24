import React, { useEffect, useRef, useState } from 'react';
import { api, setToken, getToken, uploadFile, User, Post } from './api';
import { PostCard, Composer, Avatar, Empty, toast, errMsg, FbSheet, SkeletonPosts, relTime } from './components';
import { FbComposer } from './fbcomposer';
import { PrivacySheet, ConfirmSheet, UploadProgressCard } from './fbsheets';
import { ProModeBenefits, ProDashboard } from './prodash';
import { AccountPanel, StoriesExtra, WatchExtra, MessengerExtra, MessageActions, FriendsExtra, GroupExtra, PageExtra,
  MarketExtra, ProductActions, EventExtra, GamesExtra, CreatorExtra, AdsExtra, FeedAds, BusinessExtra,
  SavedExtra, AdminExtra, SupportExtra, ADMIN_ROLES, PeoplePicker } from './phase3';
import { ExploreView, LiveView, FundraisersView, FavoritesView, ContactsRail, ShopView, OrdersView,
  SecurityPanel, RecoverForm, StoryComposer4, StoryCard4, WatchTrending, MessengerTools, MessageBody4,
  MessageForward, MessageRequests, MarketLocationFilter, ProductCard4, AdFields4, AdsPacingInvoice,
  CreatorPhase4, BusinessInsights, RecommendationsSection, InstallButton, useKeyboardShortcuts,
  ShortcutsHelp, FavoriteButton } from './phase4';

import { NewsView, ServicesView, CallProvider, CallHistoryView, CallStartButtons,
  AccessibilityPanel, SafetyPanel, CreatorPanel5, BusinessPanel5, ShareCard,
  AdminPanel5, initAccessibility, isDataSaver } from './phase5';
import { AudioView, TvRadioView, BookhouseView, EpaperView, TipsView, ReporterView,
  EditorView, QaForumView, InfoView, CalendarNotesView, QuizView } from './phase6';
import { JagoChatView, SebagharView, IslamicView, EducationView, HelpLocalView,
  NearbyView, MoneyView, FactcheckView, TranslateButton } from './phase7';
import { ToolsView, SportsView, MosqueView, EmergencyView, PropertyView, BiodataView,
  TideTravelView, OrgView, PointsView, ContestView, MusicView } from './phase8';
import { Business9View, SchoolExamView, TournamentGamesView, WatchPartyView,
  Creative9View, HealthVaultView, FamilyVillageView } from './phase9';
import { Calendar10View, CardsScan10View, Tools10View, Life10View, Accounts10View,
  Bazaar10View, PlayRead10View, More10View } from './phase10';
import { Studio11View, Design11View, Docs11View, Deen11View, Qurbani11View,
  FoodHealth11View, SosIssues11View, Fish11View, MusicVoice11View, Work11View,
  Access11View } from './phase11';
import { t, LANG_DIR, I18nKey, initialLanguage, accountLanguage } from './i18n';
import { LanguageScreen } from './language';
import { ReelCreator } from './reelcreate';
import { Icon, FbSwitch } from './icons';
import { initNav, navigate, useBackClose } from './nav';

type View = string;
const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD');
export type Platform = { site_name?: string; tagline?: string; registration_open?: boolean;
  maintenance_mode?: boolean; announcement?: string };

const KNOWN_VIEWS = new Set(('access11 accounts10 admin ads ai audio auth bazaar10 biodata blood '
  + 'bookhouse business business9 calendar calendar10 callhistory cards10 contest creative9 creator '
  + 'deen11 design11 directory docs11 editor education emergency epaper events explore factcheck '
  + 'familyvillage favorites feed findfriends fish11 foodhealth11 forum friends fundraisers games groups '
  + 'healthvault helplocal home info islamic jagochat jobs language life10 live market memories menu '
  + 'messenger money more10 mosque music musicvoice11 nearby news notes notifications orders org pages '
  + 'photos playread10 podcasts points post prodash profile profilesettings property qa quiz qurbani11 reels reporter '
  + 'saved schoolexam search sebaghar services settings shop sos11 sports stories studio11 support '
  + 'tidetravel tips tools tools10 tournament tvradio watch watchparty work11').split(' '));
const AUTH_VIEWS = new Set(('accounts10 admin ads ai audio biodata business business9 calendar '
  + 'callhistory creator editor favorites findfriends friends groups life10 memories messenger notes '
  + 'notifications orders pages podcasts points prodash profilesettings quiz reporter saved schoolexam settings '
  + 'support watchparty work11').split(' '));

const cachedMe = (): User | null => {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem('js_me_cache');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

export default function App() {
  // Cached profile renders instantly on refresh (no signed-out/empty
  // flash); /me still verifies in the background and clears it if stale.
  const [me, setMe] = useState<User | null>(cachedMe);
  const [authLoading, setAuthLoading] = useState<boolean>(!!getToken() && !cachedMe());
  const [view, setView] = useState<View>('home');
  const [viewId, setViewId] = useState<number | undefined>();
  const [viewSub, setViewSub] = useState<string | undefined>();
  const [toastMsg, setToastMsg] = useState('');
  const [unread, setUnread] = useState(0);
  const [lang, setLang] = useState(() => initialLanguage(localStorage.getItem('js_lang')));
  const [theme, setTheme] = useState(localStorage.getItem('js_theme') || 'light');
  const L = { dir: LANG_DIR[lang] || 'ltr', home: t(lang, 'home'), news: t(lang, 'news'), reels: t(lang, 'reels'), watch: t(lang, 'watch'), menu: t(lang, 'menu') };
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [msgUnread, setMsgUnread] = useState(0);
  const [friendReq, setFriendReq] = useState(0);
  const [createKind, setCreateKind] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [headerQ, setHeaderQ] = useState('');
  const [headerSearchOpen, setHeaderSearchOpen] = useState(false);
  const [headerRecent, setHeaderRecent] = useState<string[]>([]);
  const [menuMore, setMenuMore] = useState(false);
  const [menuPages, setMenuPages] = useState<any[]>([]);
  const closeCreate = useBackClose(createKind === 'news', () => setCreateKind(null));
  const closeHelp = useBackClose(helpOpen, () => setHelpOpen(false));

  useEffect(() => {
    const h = (e: any) => { setToastMsg(e.detail); setTimeout(() => setToastMsg(''), 3200); };
    window.addEventListener('js-toast', h);
    if (getToken()) api('/me')
      .then((r) => { setMe(r.user); setAuthLoading(false); })
      .catch((e: any) => { setAuthLoading(false);
        // Session must not drop quickly: only a real 401 ends it.
        // Network/429/5xx (free server waking) keeps token + cached user.
        if (e?.status === 401) { setToken(''); setMe(null);
          try { localStorage.removeItem('js_me_cache'); } catch {} } });
    else setAuthLoading(false);
    api('/platform').then(setPlatform).catch(() => setPlatform(null));
    initAccessibility(null);
    initNav((v, id, sub) => { setView(v); setViewId(id); setViewSub(sub); });
    // Deep links (/posts/:id, /users/:id, /menu, /settings, /#post-<id>)
    // are restored by initNav from the real URL.
    const um = window.location.pathname.match(/^\/@(.+)$/);
    if (um) api('/users/by-username/' + encodeURIComponent(decodeURIComponent(um[1])))
      .then((r) => navigate('profile', r.user.id,
        (v, id, sub) => { setView(v); setViewId(id); setViewSub(sub); })).catch(() => {});
    return () => window.removeEventListener('js-toast', h);
  }, []);
  useEffect(() => {
    document.documentElement.dir = L.dir;
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    localStorage.setItem('js_lang', lang); localStorage.setItem('js_theme', theme);
    const fs = localStorage.getItem('js_font_size');
    document.documentElement.style.fontSize = fs === 'large' ? '18px' : fs === 'small' ? '14px' : '16px';
  }, [lang, theme]);
  useEffect(() => { if (me) initAccessibility(me); }, [me]);
  // Per-page browser titles (Facebook-style): "<page> | Jago Simanta",
  // home is just the brand; unread count prefixes like Facebook.
  useEffect(() => {
    const titles: Record<string, string> = {
      home: '', feed: 'ফিড', auth: 'লগইন', news: 'খবর', watch: 'ভিডিও', photos: 'ছবি',
      reels: t(lang, 'reels'), stories: 'স্টোরি', profile: 'প্রোফাইল', post: 'পোস্ট',
      friends: 'বন্ধু', findfriends: 'বন্ধু খুঁজুন', messenger: t(lang, 'messages'),
      groups: 'গ্রুপ', pages: 'পেজ', market: 'মার্কেটপ্লেস', events: 'ইভেন্ট',
      games: 'গেম', search: t(lang, 'search'), notifications: t(lang, 'notifications'),
      menu: t(lang, 'menu'), settings: t(lang, 'settingsPrivacy'), language: 'ভাষা',
      bookhouse: 'বইঘর', sebaghar: 'সেবা ঘর', live: 'লাইভ', saved: 'সেভ করা',
      memories: 'স্মৃতি', admin: 'অ্যাডমিন প্যানেল', support: 'সাপোর্ট',
      explore: 'এক্সপ্লোর', creator: 'ক্রিয়েটর', prodash: 'প্রফেশনাল ড্যাশবোর্ড', profilesettings: 'প্রোফাইল সেটিংস',
    };
    const label = titles[view];
    const base = label ? label + ' | Jago Simanta' : 'Jago Simanta';
    document.title = unread > 0 && view !== 'notifications' ? `(${unread}) ` + base : base;
  }, [view, lang, unread]);
  useEffect(() => {
    try {
      if (me) localStorage.setItem('js_me_cache', JSON.stringify(me));
      else if (!authLoading) localStorage.removeItem('js_me_cache');
    } catch {}
  }, [me, authLoading]);
  // Language: tap applies immediately, persisted on this phone and on the
  // profile (server) so it follows the account. No save button.
  const applyLanguage = (code: string) => {
    setLang(code);
    try { localStorage.setItem('js_lang', code); localStorage.setItem('js_lang_set', '1'); } catch {}
    if (me) {
      setMe({ ...me, language: code });
      api('/profile', 'PUT', { language: code }).catch(() => {});
    }
  };
  // Login restores the account's saved language (overrides this phone's
  // local choice); with none saved, keep local/phone language. Logout
  // deliberately does NOT clear js_lang, so the chosen language stays.
  useEffect(() => {
    if (!me) return;
    const next = accountLanguage(me.language, localStorage.getItem('js_lang'));
    if (next !== lang) setLang(next);
    try { localStorage.setItem('js_lang', next); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, me?.language]);
  useEffect(() => {
    if (!me) return;
    const load = () => { api('/notifications').then((r) => setUnread(view === 'notifications' ? 0 : r.unread)).catch(() => {});
      api('/conversations').then((r) => setMsgUnread(r.unread_total ?? (r.conversations || []).reduce((a: number, c: any) => a + (c.unread_count || 0), 0))).catch(() => {});
      api('/friends').then((r) => setFriendReq(view === 'friends' ? 0 : (r.requests || []).length)).catch(() => {}); };
    load(); const t = setInterval(load, 30000); return () => clearInterval(t);
  }, [me, view]);

  // Menu "Your shortcuts" tiles: the owner's own/followed Pages, like the
  // Facebook menu screenshot (page tiles with a small flag badge).
  useEffect(() => {
    if (view !== 'menu' || !me) return;
    api('/pages').then((r) => setMenuPages((r.pages || [])
      .filter((p: any) => p.owner_id === me.id || p.following))).catch(() => {});
  }, [view, me?.id]);

  const go = (v: View, id?: number, sub?: string) =>
    navigate(v, id, (nv, nid, nsub) => { setView(nv); setViewId(nid); setViewSub(nsub); }, sub);
  useKeyboardShortcuts(go, () => setHelpOpen(true));
  const needLogin = (v: View) => { if (!me) { go('auth'); toast('আগে লগইন করুন'); } else go(v); };

  // Menu shortcuts = Facebook-style ONLY (owner 2026-12-24, screenshot):
  // Friends, Memories, Saved, Groups, Video, Marketplace, Feeds, Events,
  // Pages, Reels, Find friends, Ads Manager, Gaming. Every extra service
  // lives inside the two tools 📚 বইঘর / 🛎 সেবা ঘর (see SebagharView).
  const menuDefs: [string, string, string, I18nKey][] = [
    ['messenger', 'chat', '#0d2a54', 'messages'], ['groups', 'friends', '#b8860b', 'groups'],
    ['market', 'store', '#0a9d8f', 'market'], ['friends', 'friends', '#0d2a54', 'friends'],
    ['reels', 'reels', '#e1306c', 'reels'], ['pages', 'flag', '#f5533d', 'pages'],
    ['saved', 'bookmark', '#a033ff', 'saved'], ['memories', 'clock', '#f02849', 'memories'],
    ['events', 'calendar', '#f02849', 'events'], ['games', 'game', '#7b3fe4', 'games'],
    ['ads', 'megaphone', '#b8860b', 'adsManager'], ['feed', 'news', '#0d2a54', 'feeds'],
    ['watch', 'video', '#0d2a54', 'watch'], ['findfriends', 'search', '#0d2a54', 'findFriends'],
  ];
  const menu: [string, string, string, string][] = menuDefs.map(([v, ic, color, k]) => [v, ic, color, t(lang, k)]);
  // Owner rule (2026-12-24): extra services live ONLY inside the two Menu
  // tools — 📚 বইঘর and 🛎 সেবা ঘর (all other extras grouped inside
  // সেবা ঘর categories, see SebagharView). No scattered extra entries in
  // menu/sidebar/home/header. News section + composer news stay as before.
  if (me && (me.role !== 'user' || me.admin_role)) menu.push(['admin', 'shield', '#0a7d3b', t(lang, 'admin')]);
  // Views anyone can open without login (money needs login — personal data).
  const PUBLIC_VIEWS = ['home', 'feed', 'news', 'reels', 'watch', 'photos', 'stories', 'search', 'games',
    'explore', 'live', 'fundraisers', 'market', 'services', 'blood', 'jobs', 'directory',
    'tvradio', 'bookhouse', 'epaper', 'tips', 'qa', 'forum', 'info',
    'jagochat', 'sebaghar', 'islamic', 'education', 'helplocal', 'nearby', 'factcheck',
    'tools', 'sports', 'mosque', 'emergency', 'property', 'tidetravel', 'org', 'contest', 'music',
    'tournament', 'creative9', 'healthvault', 'familyvillage',
    'calendar10', 'cards10', 'tools10', 'bazaar10', 'playread10', 'more10',
    'studio11', 'design11', 'docs11', 'deen11', 'qurbani11', 'foodhealth11',
    'sos11', 'fish11', 'musicvoice11', 'access11', 'language'];

  if (authLoading) return (
    <div className="app-splash" role="status" aria-label="লোড হচ্ছে">
      <img src="/logo.jpg?v=js2" alt="" />
      <b data-no-i18n>Jago Simanta</b>
      <span className="muted">লোড হচ্ছে…</span>
    </div>);
  const needsAuthCard = AUTH_VIEWS.has(view) && !me;
  // Facebook full-screen screens carry their own back row — no white
  // top header / tab bar on Search, Language, Settings or Reels.
  const hideChrome = ['search', 'language', 'settings', 'profilesettings', 'post'].includes(view);
  // Desktop keeps the fixed Facebook header on Friends / Find friends /
  // Settings too (phone keeps its own back/title row — CSS hides this
  // header there via .fb-topbar-desktoponly).
  const desktopHeaderView = ['friends', 'findfriends', 'settings', 'reels'].includes(view);
  const hideTopbar = (hideChrome || ['menu', 'friends', 'findfriends', 'reels'].includes(view)) && !desktopHeaderView;
  const unknownCard = !KNOWN_VIEWS.has(view)
    || ((view === 'post' || view === 'profile') && !viewId);

  return (
    <div>
      {!hideTopbar && <header className={'topbar fb-topbar' + (desktopHeaderView ? ' fb-topbar-desktoponly' : '')}>
        <img className="logo fb-header-logo" src="/logo.jpg?v=js2" alt="Jago Simanta" onClick={() => go('home')} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div className="brandwrap" onClick={() => go('home')} style={{ cursor: 'pointer' }}>
          <div className="brand" data-no-i18n>Jago Simanta</div>
          <div className="tagline desktop-only">{platform?.tagline || 'সত্যের সন্ধানে, মানুষের পাশে।'}</div>
        </div>
        <span className="fb-header-searchwrap desktop-only">
        <form className="fb-header-search desktop-only" role="search"
          onSubmit={(e) => { e.preventDefault(); setHeaderSearchOpen(false);
            try { localStorage.setItem('js_search_seed', headerQ.trim()); } catch {}
            go('search'); }}>
          <Icon name="search" size={18} />
          <input value={headerQ} onChange={(e) => setHeaderQ(e.target.value)}
            onFocus={() => { try { const raw = JSON.parse(localStorage.getItem('js_recent_search') || '[]');
              setHeaderRecent((Array.isArray(raw) ? raw : []).filter(Boolean).slice(0, 8)); } catch { setHeaderRecent([]); }
              setHeaderSearchOpen(true); }}
            onBlur={() => setTimeout(() => setHeaderSearchOpen(false), 150)}
            placeholder="Jago Simanta-এ খুঁজুন" aria-label="Jago Simanta-এ খুঁজুন" />
        </form>
        {headerSearchOpen && headerRecent.length > 0 && <div className="fb-header-searchdrop" role="listbox" aria-label="সাম্প্রতিক অনুসন্ধান">
          <div className="fb-header-searchdrop-head"><b>সাম্প্রতিক</b>
            <button type="button" className="linkbtn" onMouseDown={(e) => { e.preventDefault();
              setHeaderRecent([]); try { localStorage.removeItem('js_recent_search'); } catch {} }}>সব মুছুন</button></div>
          {headerRecent.map((term) => (
            <div key={term} className="fb-header-searchdrop-row">
              <button type="button" className="fb-header-searchdrop-main" onMouseDown={(e) => { e.preventDefault();
                setHeaderSearchOpen(false);
                try { localStorage.setItem('js_search_seed', term); } catch {}
                go('search'); }}>
                <Icon name="clock" size={20} /><b>{term}</b></button>
              <button type="button" className="fb-search-clear" aria-label="মুছুন" onMouseDown={(e) => { e.preventDefault();
                const next = headerRecent.filter((x) => x !== term); setHeaderRecent(next);
                try { localStorage.setItem('js_recent_search', JSON.stringify(next)); } catch {} }}>✕</button>
            </div>))}
        </div>}
        </span>
        {/* Desktop centre tabs (Facebook): Home / Friends / Video /
            Marketplace / Groups. Messenger + Notifications live in the
            right cluster below; phone keeps its bottom nav untouched. */}
        <nav className="centernav desktop-only">
          {([['home','home',t(lang,'home')],['friends','friends',t(lang,'friends')],['watch','video',t(lang,'watch')],['market','store',t(lang,'market')],['groups','groups',t(lang,'groups')]] as const).map(([v,ic,label])=>(
            <button key={v} title={label} aria-label={label} className={'iconbtn'+(view===v?' active':'')} onClick={()=>['home','watch','market'].includes(v)?go(v):needLogin(v)}><span className="naviconwrap"><Icon name={ic} size={24} filled={view===v} /></span></button>))}
        </nav>
        <div className="spacer" />
        {/* Desktop right cluster (Facebook): Menu grid / Messenger /
            Notifications / Profile. Language, dark mode and Create stay
            reachable inside the profile menu below. */}
        <button className={'topicon desktop-only fb-header-right' + (view==='menu' ? ' active' : '')} title={L.menu} aria-label={L.menu} onClick={() => go('menu')}><Icon name="grid" size={24} filled={view==='menu'} /></button>
        <button className={'topicon desktop-only fb-header-right' + (view==='messenger' ? ' active' : '')} title={t(lang, 'messages')} aria-label={t(lang, 'messages')} onClick={() => needLogin('messenger')}><Icon name="chat" size={24} filled={view==='messenger'} />{me && msgUnread>0 && <span className="badge">{msgUnread>9?'9+':msgUnread}</span>}</button>
        <button className={'topicon desktop-only fb-header-right' + (view==='notifications' ? ' active' : '')} title={t(lang, 'notifications')} aria-label={t(lang, 'notifications')} onClick={() => needLogin('notifications')}><Icon name="bell" size={24} filled={view==='notifications'} />{me && unread>0 && <span className="badge">{unread>9?'9+':unread}</span>}</button>
        <button className="topicon fb-header-circle fb-header-plain mobile-only" title={t(lang, 'search')} aria-label={t(lang, 'search')} onClick={() => go('search')}><Icon name="search" size={24} /></button>
        <button className="topicon fb-header-circle fb-header-menu fb-header-plain" title={L.menu} aria-label={L.menu} onClick={() => go('menu')}><Icon name="menu" size={24} /></button>
        {me ? <span className="fb-acctwrap desktop-only">
          <button className="fb-acctbtn" aria-haspopup="menu" aria-expanded={acctOpen} title={t(lang, 'profile')}
            onClick={() => setAcctOpen(!acctOpen)}><Avatar user={me} size={38} /></button>
          {acctOpen && <><div className="fb-sheet-backdrop clear" onClick={() => setAcctOpen(false)} />
          <div className="fb-acctmenu" role="menu">
            <button className="fb-accthead" onClick={() => { setAcctOpen(false); go('profile', me.id); }}>
              <Avatar user={me} size={44} /><span><b>{me.name}</b><span className="muted">আপনার প্রোফাইল দেখুন</span></span></button>
            <button onClick={() => { setAcctOpen(false); setCreateMenuOpen(true); }}><Icon name="plusSquare" size={22} />{t(lang, 'create')}</button>
            <button onClick={() => { setAcctOpen(false); go('settings'); }}><Icon name="gear" size={22} />{t(lang, 'settingsPrivacy')}</button>
            <button onClick={() => { setAcctOpen(false); go('language'); }}><Icon name="globe" size={22} />{t(lang, 'languageRegion')}</button>
            <button onClick={() => { setAcctOpen(false); go('support'); }}><Icon name="help" size={22} />{t(lang, 'helpSupport')}</button>
            <button onClick={() => { setAcctOpen(false); go('settings', undefined, 'darkmode'); }}><Icon name="moon" size={22} />ডিসপ্লে ও অ্যাক্সেসিবিলিটি</button>
            <button onClick={() => { setAcctOpen(false); go('support'); }}><Icon name="flag" size={22} />মতামত দিন</button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={22} />{theme === 'dark' ? t(lang, 'lightMode') : t(lang, 'darkMode')}</button>
            <button onClick={async () => { setAcctOpen(false); try { await api('/auth/logout', 'POST', {}); } catch {} setToken(''); setMe(null); go('home'); toast('আল্লাহ হাফেজ 👋'); }}><Icon name="back" size={22} />{t(lang, 'logout')}</button>
          </div></>}
        </span> : <button className="btn small" onClick={() => go('auth')}>{t(lang, 'login')}</button>}
      </header>}
      {!hideChrome && <nav className="fb-tabbar fb-bottomnav" aria-label="প্রধান ট্যাব">
        {([['home','home',L.home,0],['reels','reels',L.reels,0],
          ['friends','friends',t(lang,'friends'),friendReq],
          ['groups','groups',t(lang,'groups'),0],
          ['notifications','bell',t(lang,'notifications'),unread]] as const).map(([v,ic,label,badge]) => (
          <button key={v} title={label} aria-label={label} className={view===v?'active':''}
            onClick={() => ['home','reels'].includes(v) ? go(v) : needLogin(v)}>
            <span className="naviconwrap"><Icon name={ic} size={24} filled={view===v} />
            {!!me && badge>0 && <span className="badge">{badge>9?'9+':badge}</span>}</span></button>))}
        <button title={t(lang,'profile')} aria-label={t(lang,'profile')}
          className={'fb-bottom-profile' + (view==='profile' ? ' active' : '')}
          onClick={() => me ? go('profile', me.id) : go('auth')}>
          {me ? <Avatar user={me} size={28} /> : <Icon name="user" size={24} />}</button>
      </nav>}
      {platform?.announcement && <div className="announcebar" role="status">📣 {platform.announcement}</div>}
      {platform?.maintenance_mode && me?.role !== 'admin' &&
        <div className="maintainbar" role="alert">🔧 সাইটে মেরামতের কাজ চলছে — কিছু সুবিধা এখন কাজ নাও করতে পারে। একটু পরে আবার আসুন।</div>}

      <div className={'layout' + (hideChrome ? ' layout-full' : '')}>
        <aside className="leftcol">
          <nav className="menu">
            {me && <button onClick={() => go('profile', me.id)}><Avatar user={me} size={30} /> {me.name}</button>}
            {(menuMore || menu.findIndex(([v]) => v === view) >= 8 ? menu : menu.slice(0, 8)).map(([v, ic, color, label]) => (
              <button key={v} className={view === v ? 'active' : ''} onClick={() => PUBLIC_VIEWS.includes(v) ? go(v) : needLogin(v)}>
                <span className="menu-ic" style={{ color }}><Icon name={ic} size={28} filled /></span> {label}
              </button>
            ))}
            {menu.length > 8 && <button className="fb-rail-seemore" aria-expanded={menuMore}
              onClick={() => setMenuMore(!menuMore)}>
              <span className="menu-ic fb-rail-seemore-ic"><Icon name="chevronDown" size={22} /></span>
              {menuMore ? 'কম দেখুন' : 'আরও দেখুন'}
            </button>}
            <a href="https://www.facebook.com/JagoSimanto" target="_blank" rel="noreferrer"><span className="menu-ic" style={{ color: '#0d2a54' }}><Icon name="flag" size={28} filled /></span> ফেসবুকে ফলো করুন</a>
          </nav>
        </aside>

        <main>
          {view === 'auth' && <Auth platform={platform} lang={lang} onLogin={(u) => { setMe(u); go('home'); }} />}
          {view === 'home' && <Home me={me} go={go} lang={lang} />}
          {view === 'feed' && <FeedView me={me} go={go} />}
          {view === 'post' && viewId && <SinglePost me={me} go={go} postId={viewId} />}
          {view === 'news' && <NewsView me={me} go={go} />}
          {view === 'services' && <ServicesView me={me} go={go} initialTab="info" />}
          {view === 'blood' && <ServicesView me={me} go={go} initialTab="blood" />}
          {view === 'jobs' && <ServicesView me={me} go={go} initialTab="jobs" />}
          {view === 'directory' && <ServicesView me={me} go={go} initialTab="directory" />}
          {view === 'callhistory' && me && <CallHistoryView />}
          {view === 'watch' && <Section me={me} go={go} type="video" title="ভিডিও" empty="এখনো কোনো ভিডিও আপলোড হয়নি।" composer="video" />}
          {view === 'photos' && <Section me={me} go={go} type="photo" title="ছবি" empty="এখনো কোনো ছবি আপলোড হয়নি।" composer="photo" />}
          {view === 'reels' && <Reels me={me} go={go} lang={lang} />}
          {view === 'stories' && <Stories me={me} go={go} />}
          {view === 'profile' && viewId && <Profile me={me} userId={viewId} go={go} setMe={setMe} />}
          {view === 'friends' && me && <Friends go={go} me={me} />}
          {view === 'findfriends' && me && <Friends go={go} me={me} />}
          {view === 'messenger' && me && <Messenger me={me} initialUser={viewId} />}
          {view === 'groups' && me && <Groups me={me} go={go} groupId={viewId} />}
          {view === 'pages' && me && <Pages me={me} go={go} pageId={viewId} />}
          {view === 'market' && <Market me={me} go={go} />}
          {view === 'events' && <Events me={me} />}
          {view === 'games' && <Games me={me} />}
          {view === 'creator' && me && <Creator go={go} />}
          {view === 'prodash' && me && <ProDashboard me={me} go={go} pageId={viewId} />}
          {view === 'ads' && me && <Ads />}
          {view === 'business' && me && <Business go={go} />}
          {view === 'saved' && me && <PostList me={me} go={go} path="/saved" title="সেভ করা" empty="কিছু সেভ করা নেই।" />}
          {view === 'memories' && me && <PostList me={me} go={go} path="/memories" title="স্মৃতি" empty="এখনো পুরনো পোস্ট নেই।" />}
          {view === 'search' && <Search me={me} go={go} />}
          {view === 'notifications' && me && <Notifications go={go} onViewed={() => setUnread(0)} />}
          {view === 'ai' && me && <AiAssistant />}
          {view === 'support' && me && <Support me={me} />}
          {view === 'profilesettings' && me && <ProfileSettings me={me} setMe={setMe} go={go} />}
          {view === 'settings' && me && <Settings key={viewSub || 'main'} initialSub={viewSub} me={me} setMe={setMe} go={go} lang={lang} setLang={applyLanguage} theme={theme} setTheme={setTheme} />}
          {view === 'language' && <LanguageScreen lang={lang} onPick={applyLanguage} onBack={() => window.history.back()} />}
          {view === 'admin' && me && <Admin me={me} />}
          {view === 'explore' && <ExploreView me={me} go={go} />}
          {view === 'live' && <LiveView me={me} go={go} />}
          {view === 'favorites' && me && <FavoritesView me={me} go={go} />}
          {view === 'fundraisers' && <FundraisersView me={me} go={go} />}
          {view === 'shop' && <ShopView me={me} go={go} sellerId={viewId} />}
          {view === 'orders' && me && <OrdersView me={me} go={go} />}
          {view === 'audio' && me && <AudioView me={me} go={go} />}
          {view === 'podcasts' && me && <AudioView me={me} go={go} initialTab="podcasts" />}
          {view === 'tvradio' && <TvRadioView me={me} go={go} />}
          {view === 'bookhouse' && <BookhouseView me={me} go={go} sub={viewSub} />}
          {view === 'epaper' && <EpaperView me={me} go={go} />}
          {view === 'tips' && <TipsView me={me} go={go} />}
          {view === 'reporter' && me && <ReporterView me={me} go={go} />}
          {view === 'editor' && me && <EditorView me={me} go={go} />}
          {view === 'qa' && <QaForumView me={me} go={go} />}
          {view === 'forum' && <QaForumView me={me} go={go} initialTab="forum" />}
          {view === 'info' && <InfoView me={me} go={go} />}
          {view === 'calendar' && me && <CalendarNotesView me={me} go={go} />}
          {view === 'notes' && me && <CalendarNotesView me={me} go={go} initialTab="notes" />}
          {view === 'quiz' && me && <QuizView me={me} go={go} />}
          {view === 'jagochat' && <JagoChatView me={me} go={go} />}
          {view === 'sebaghar' && <SebagharView me={me} go={go} sub={viewSub} />}
          {view === 'islamic' && <IslamicView me={me} go={go} />}
          {view === 'education' && <EducationView me={me} go={go} />}
          {view === 'helplocal' && <HelpLocalView me={me} go={go} />}
          {view === 'nearby' && <NearbyView me={me} go={go} />}
          {view === 'money' && <MoneyView me={me} go={go} />}
          {view === 'factcheck' && <FactcheckView me={me} go={go} />}
          {view === 'tools' && <ToolsView me={me} go={go} />}
          {view === 'sports' && <SportsView me={me} go={go} />}
          {view === 'mosque' && <MosqueView me={me} go={go} />}
          {view === 'emergency' && <EmergencyView me={me} go={go} />}
          {view === 'property' && <PropertyView me={me} go={go} />}
          {view === 'biodata' && me && <BiodataView me={me} go={go} />}
          {view === 'tidetravel' && <TideTravelView me={me} go={go} />}
          {view === 'org' && <OrgView me={me} go={go} />}
          {view === 'points' && me && <PointsView me={me} go={go} />}
          {view === 'contest' && <ContestView me={me} go={go} />}
          {view === 'music' && <MusicView me={me} go={go} />}
          {view === 'business9' && me && <Business9View me={me} go={go} />}
          {view === 'schoolexam' && me && <SchoolExamView me={me} go={go} />}
          {view === 'tournament' && <TournamentGamesView me={me} go={go} />}
          {view === 'watchparty' && me && <WatchPartyView me={me} go={go} />}
          {view === 'creative9' && <Creative9View me={me} go={go} />}
          {view === 'healthvault' && <HealthVaultView me={me} go={go} />}
          {view === 'familyvillage' && <FamilyVillageView me={me} go={go} />}
          {view === 'calendar10' && <Calendar10View me={me} go={go} />}
          {view === 'cards10' && <CardsScan10View me={me} go={go} />}
          {view === 'tools10' && <Tools10View me={me} go={go} />}
          {view === 'life10' && me && <Life10View me={me} go={go} />}
          {view === 'accounts10' && me && <Accounts10View me={me} go={go} />}
          {view === 'bazaar10' && <Bazaar10View me={me} go={go} />}
          {view === 'playread10' && <PlayRead10View me={me} go={go} />}
          {view === 'more10' && <More10View me={me} go={go} />}
          {view === 'studio11' && <Studio11View me={me} go={go} />}
          {view === 'design11' && <Design11View me={me} go={go} />}
          {view === 'docs11' && <Docs11View me={me} go={go} />}
          {view === 'deen11' && <Deen11View me={me} go={go} />}
          {view === 'qurbani11' && <Qurbani11View me={me} go={go} />}
          {view === 'foodhealth11' && <FoodHealth11View me={me} go={go} />}
          {view === 'sos11' && <SosIssues11View me={me} go={go} />}
          {view === 'fish11' && <Fish11View me={me} go={go} />}
          {view === 'musicvoice11' && <MusicVoice11View me={me} go={go} />}
          {view === 'work11' && me && <Work11View me={me} go={go} />}
          {view === 'access11' && <Access11View me={me} go={go} />}
          {view === 'menu' && <div className="fb-menu">
            <div className="fb-menu-topbar"><button className="fb-menu-back" aria-label="ফিরে যান" onClick={() => window.history.back()}><Icon name="back" size={26} /></button><h2>{L.menu}</h2><button className="fb-menu-search" aria-label={t(lang,'search')} onClick={() => go('search')}><Icon name="search" size={26} /></button></div>
            {/* Owner screenshot 2026-12-24: Facebook menu exactly — profile
                card top, Your shortcuts page tiles, outline-icon list rows
                (Saved/Memories/Marketplace/Groups/Games), See more grey
                pill, then Help/Settings/Subscriptions/Also-from accordions.
                Only colour difference: our navy/gold. Two tools stay as the
                first shortcut tiles. */}
            {me ? <button className="fb-menu-profilecard" onClick={() => go('profile', me.id)}>
              <Avatar user={me} size={44} />
              <span className="fb-menu-profilename">{me.name}
                <span className="fb-menu-seeprofile">আপনার প্রোফাইল দেখুন</span></span>
              <span className="fb-menu-profilechev"><Icon name="chevronDown" size={20} /></span>
            </button> : <button className="fb-menu-profilecard fb-menu-guestcard" onClick={() => go('auth')}>
              <img className="fb-menu-guestlogo" src="/logo.jpg?v=js2" alt="" />
              <span className="fb-menu-profilename"><span data-no-i18n>Jago Simanta</span>
                <span className="fb-menu-seeprofile">{t(lang, 'login')}</span></span>
              <span className="fb-menu-profilechev"><Icon name="chevronDown" size={20} /></span>
            </button>}
            <div className="fb-menu-tiles">
              {menu.map(([v, ic, color, label]) => (
                <button key={v} className="fb-menu-tile2"
                  onClick={() => PUBLIC_VIEWS.includes(v) ? go(v) : needLogin(v)}>
                  <span className="fb-menu-tile2-ic" style={{ color }}><Icon name={ic} size={30} filled /></span>
                  <span>{label}</span></button>))}
              <button className="fb-menu-tile2" onClick={() => go('bookhouse')}>
                <span className="fb-menu-tile2-ic tool">📚</span><span>বইঘর</span></button>
              <button className="fb-menu-tile2" onClick={() => go('sebaghar')}>
                <span className="fb-menu-tile2-ic tool">🛎</span><span>সেবা ঘর</span></button>
              {menuPages.map((p: any) => (
                <button key={'page'+p.id} className="fb-menu-tile2" onClick={() => go('pages', p.id)}>
                  <span className="fb-menu-tile2-ic">{p.cover_url
                    ? <img src={p.cover_url} alt="" /> : <Icon name="flag" size={30} filled />}</span>
                  <span>{p.name}</span></button>))}
              <a className="fb-menu-tile2" href="https://www.facebook.com/JagoSimanto" target="_blank" rel="noreferrer">
                <span className="fb-menu-tile2-ic"><Icon name="like" size={30} filled /></span><span>ফেসবুকে ফলো করুন</span></a>
            </div>
            <div className="fb-menu-accordions">
              <details className="fb-menu-accordion" open>
                <summary><Icon name="help" size={24} /><span>{t(lang, 'helpSupport')}</span>
                  <span className="fb-menu-acc-chev"><Icon name="chevronDown" size={20} /></span></summary>
                <button className="fb-menu-row sub" onClick={() => needLogin('support')}>
                  <Icon name="help" size={24} /><span>{t(lang, 'helpSupport')}</span></button>
                <button className="fb-menu-row sub" onClick={() => needLogin('support')}>
                  <Icon name="shield" size={24} /><span>অ্যাকাউন্টের অবস্থা</span></button>
                <button className="fb-menu-row sub" onClick={() => needLogin('support')}>
                  <Icon name="chat" size={24} /><span>সাপোর্ট ইনবক্স</span></button>
                <button className="fb-menu-row sub" onClick={() => me ? go('settings', undefined, 'about') : go('auth')}>
                  <Icon name="help" size={24} /><span>সম্পর্কে</span></button>
                <button className="fb-menu-row sub" onClick={() => needLogin('support')}>
                  <Icon name="flag" size={24} /><span>সমস্যা রিপোর্ট করুন</span></button>
                <button className="fb-menu-row sub" onClick={() => setHelpOpen(true)}>
                  <Icon name="keyboard" size={24} /><span>কিবোর্ড শর্টকাট (?)</span></button>
              </details>
              <details className="fb-menu-accordion" open>
                <summary><Icon name="gear" size={24} /><span>{t(lang, 'settingsPrivacy')}</span>
                  <span className="fb-menu-acc-chev"><Icon name="chevronDown" size={20} /></span></summary>
                {([['userGear', 'সেটিংস', null], ['tag', 'অর্ডার ও পেমেন্ট', 'orderspayments'],
                  ['lock', 'প্রাইভেসি সেন্টার', 'privacycentre'],
                  ['clock', 'সময় ব্যবস্থাপনা', 'timemanagement'], ['homeKey', 'ডিভাইস অনুরোধ', 'devicerequests'],
                  ['monitor', 'আপনার বিজ্ঞাপন কার্যকলাপ', 'adactivity'],
                  ['link', 'লিংক ইতিহাস', 'linkhistory']] as const).map(([ic, label, subKey]) => (
                  <button key={label} className="fb-menu-row sub"
                    onClick={() => me ? go('settings', undefined, subKey || undefined)
                      : (go('auth'), toast('আগে লগইন করুন'))}>
                    <Icon name={ic} size={24} /><span>{label}</span></button>))}
                <div className="fb-menu-row sub">
                  <Icon name="moon" size={24} />
                  <span style={{ flex: 1, minWidth: 0 }}>{t(lang, 'darkMode')}</span>
                  <FbSwitch on={theme === 'dark'} label={t(lang, 'darkMode')}
                    onChange={(v) => setTheme(v ? 'dark' : 'light')} /></div>
                <button className="fb-menu-row sub" onClick={() => go('language')}>
                  <Icon name="globe" size={24} /><span>ভাষা</span></button>
                {([['appicon', 'অ্যাপ আইকন', 'appicon'], ['phone', 'মোবাইল ডেটা ব্যবহার', 'mobiledata']] as const)
                  .map(([ic, label, subKey]) => (
                  <button key={label} className="fb-menu-row sub"
                    onClick={() => me ? go('settings', undefined, subKey)
                      : (go('auth'), toast('আগে লগইন করুন'))}>
                    <Icon name={ic} size={24} /><span>{label}</span></button>))}
              </details>
              <details className="fb-menu-accordion">
                <summary><Icon name="dollar" size={24} /><span>সাবস্ক্রিপশন</span>
                  <span className="fb-menu-acc-chev"><Icon name="chevronDown" size={20} /></span></summary>
                <button className="fb-menu-row sub" onClick={() => needLogin('creator')}>
                  <Icon name="diamond" size={24} /><span>ক্রিয়েটর সাবস্ক্রিপশন</span></button>
                <button className="fb-menu-row sub" onClick={() => needLogin('prodash')}>
                  <Icon name="dollar" size={24} /><span>প্রফেশনাল ড্যাশবোর্ড</span></button>
              </details>
              <details className="fb-menu-accordion">
                <summary><Icon name="grid" size={24} /><span>Jago Simanta থেকে আরও</span>
                  <span className="fb-menu-acc-chev"><Icon name="chevronDown" size={20} /></span></summary>
                <a className="fb-menu-row sub" href="https://www.facebook.com/JagoSimanto"
                  target="_blank" rel="noreferrer">
                  <Icon name="flag" size={24} /><span>ফেসবুক পেজ</span></a>
                <a className="fb-menu-row sub" href="https://jago-simanto.web.app"
                  target="_blank" rel="noreferrer">
                  <Icon name="globe" size={24} /><span>ওয়েবসাইট</span></a>
                <a className="fb-menu-row sub" href="https://jago-simanto-app.pages.dev/jago-simanto.apk"
                  target="_blank" rel="noreferrer">
                  <Icon name="home" size={24} /><span>অ্যাপ ডাউনলোড</span></a>
                <div style={{ padding: '10px 16px' }}><InstallButton /></div>
              </details>
              {me && <button className="fb-logout" onClick={async () => {
                try { await api('/auth/logout', 'POST', {}); } catch {}
                setToken(''); setMe(null); go('home'); toast('আল্লাহ হাফেজ 👋');
              }}>{t(lang, 'logout')}</button>}
            </div>
          </div>}
          {needsAuthCard && <div className="card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36 }}>🔒</div>
            <h2>আগে লগইন করুন</h2>
            <p className="muted">এই পর্দা দেখতে আপনার অ্যাকাউন্টে লগইন করতে হবে।</p>
            <button className="btn" onClick={() => go('auth')}>লগইন করুন</button>
          </div>}
          {unknownCard && <div className="card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36 }}>🧭</div>
            <h2>এই পর্দা পাওয়া যায়নি</h2>
            <p className="muted">লিংকটি ঠিক নাও হতে পারে। হোম বা মেনু থেকে আবার যান।</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={() => go('home')}>হোমে যান</button>
              <button className="btn grey" onClick={() => go('menu')}>মেনু</button>
            </div>
          </div>}
        </main>

        <aside className="rightcol">
          <ContactsRail me={me} go={go} />
          <RightRail me={me} go={go} />
        </aside>
      </div>

      {createMenuOpen && me && (
        <FbSheet title="তৈরি করুন" onClose={() => setCreateMenuOpen(false)}>
          <div className="create-menu">
            {([['post', 'pencil', 'পোস্ট', () => setCreateKind('post')],
              ['story', 'storiesPlus', 'স্টোরি', () => setCreateKind('story')],
              ['reel', 'reels', 'রিল', () => setCreateKind('reel')],
              ['live', 'video', 'লাইভ', () => go('live')],
              ['event', 'calendar', 'ইভেন্ট', () => go('events')],
              ['page', 'flag', 'পেজ', () => go('pages')],
              ['group', 'friends', 'গ্রুপ', () => go('groups')]] as const).map(([k, ic, label, fn]) => (
              <button key={k} className="create-menu-row" onClick={() => { setCreateMenuOpen(false); fn(); }}>
                <span className="create-menu-ic"><Icon name={ic} size={26} /></span><b>{label}</b><span className="fb-chev">›</span>
              </button>))}
          </div>
        </FbSheet>)}
      {createKind === 'reel' && me && (
        <ReelCreator me={me} onClose={() => setCreateKind(null)}
          onDone={() => { setCreateKind(null); go('reels'); }} />)}
      {createKind && me && createKind !== 'news' && createKind !== 'reel' && (
        <FbComposer me={me} initial={createKind as any}
          onClose={() => setCreateKind(null)}
          onNews={() => setCreateKind('news')}
          onLive={() => { setCreateKind(null); go('live'); }}
          onDone={(k) => { setCreateKind(null);
            go(k === 'reel' ? 'reels' : k === 'video' ? 'watch' : k === 'photo' ? 'photos'
              : k === 'story' ? 'stories' : 'home'); }} />)}
      {createKind === 'news' && me && <div className="modalback" onClick={closeCreate}>
        <div className="modalbox sheetbox" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="খবর আপলোড">
          <div className="sheethead"><b>খবর আপলোড</b>
            <button className="topicon" aria-label="বন্ধ করুন" onClick={closeCreate}><Icon name="close" size={22} /></button></div>
          <Composer kind="news" onDone={() => { closeCreate(); go('news'); }} />
        </div></div>}
      {me && <CallProvider me={me} />}
      {helpOpen && <ShortcutsHelp onClose={closeHelp} />}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}

function usePosts(path: string) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const load = () => { let done = false;
    const timer = setTimeout(() => { if (!done) setPosts((p) => p ?? []); }, 12000);
    api(path).then((r) => { done = true; clearTimeout(timer); setPosts(r.posts); })
      .catch((e) => { done = true; clearTimeout(timer); errMsg(e); setPosts([]); }); };
  useEffect(() => { load(); }, [path]);
  return { posts, load };
}

function Auth({ onLogin, platform, lang }: { onLogin: (u: User) => void; platform?: Platform | null; lang?: string }) {
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [f, setF] = useState({ name: '', email: '', password: '', totp_code: '' });
  const registrationClosed = platform?.registration_open === false;
  const submit = async () => {
    try {
      const res = await fetch('/api/auth/' + mode, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'register' ? { ...f, language: lang || localStorage.getItem('js_lang') || '' } : f),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'সমস্যা হয়েছে');
      setToken(r.token);
      toast(mode === 'register' ? 'অ্যাকাউন্ট তৈরি হয়েছে 🎉' : 'স্বাগতম 🌸');
      if (r.first_user_admin) toast('আপনি প্রথম ব্যবহারকারী — আপনি অ্যাডমিন 👑');
      onLogin(r.user);
    } catch (e) { errMsg(e); }
  };
  return <div className="authwrap"><div className="card" style={{ textAlign: 'center' }}>
    <img src="/logo.jpg?v=js2" alt="Jago Simanta" style={{ width: 90, height: 90, borderRadius: '50%', objectFit: 'cover' }} />
    <h2 data-no-i18n>Jago <span style={{ color: 'var(--accent)' }}>Simanta</span></h2>
    <p className="muted">সত্যের সন্ধানে, মানুষের পাশে।</p>
    {mode === 'recover' && <RecoverForm onDone={() => setMode('login')} />}
    {mode !== 'recover' && <>
    {mode === 'register' && <input placeholder="আপনার নাম" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
    <input placeholder="ইমেইল" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
    <input placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" type="password" value={f.password}
      onChange={(e) => setF({ ...f, password: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && submit()} />
    {mode === 'login' && <input placeholder="দুই ধাপ যাচাই কোড (2FA চালু থাকলে)" inputMode="numeric" value={f.totp_code}
      onChange={(e) => setF({ ...f, totp_code: e.target.value })} />}
    {registrationClosed && mode === 'register' &&
      <p className="muted">🔒 এখন নতুন অ্যাকাউন্ট খোলা বন্ধ আছে। যাদের অ্যাকাউন্ট আছে, তারা লগইন করতে পারবেন।</p>}
    <button className="btn" style={{ width: '100%', marginTop: 8 }} disabled={mode === 'register' && registrationClosed}
      onClick={submit}>{mode === 'login' ? 'লগইন করুন' : 'অ্যাকাউন্ট খুলুন'}</button>
    <p className="muted">ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।</p>
    </>}
    {mode === 'login' && <p><a href="#" onClick={(e) => { e.preventDefault(); setMode('recover'); }}>🔑 পাসওয়ার্ড ভুলে গেছেন?</a></p>}
    <p className="muted">{mode === 'login' ? 'অ্যাকাউন্ট নেই?' : 'অ্যাকাউন্ট আছে?'}{' '}
      <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); }}>
        {mode === 'login' ? 'নতুন অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}</a></p>
  </div></div>;
}


function SinglePost({ me, go, postId }: any) {
  const [post, setPost] = useState<any>(null);
  const [err, setErr] = useState('');
  const load = () => api('/posts/' + postId).then((r) => setPost(r.post)).catch((e) => setErr(e.message || 'পোস্ট পাওয়া যায়নি'));
  useEffect(() => { load(); }, [postId]);
  const authorName = post?.page_name || post?.author?.name || 'Jago Simanta';
  return <div className="fb-post-page">
    <div className="fb-postpage-topbar">
      <button className="fb-postpage-back" aria-label="ফিরে যান" onClick={() => window.history.back()}>
        <Icon name="back" size={26} /></button>
      <b className="fb-postpage-title">{authorName}-এর পোস্ট</b>
      <button className="fb-postpage-search" aria-label="খুঁজুন" onClick={() => go('search')}>
        <Icon name="search" size={24} /></button>
    </div>
    {err ? <Empty text={err} /> : !post ? <SkeletonPosts n={1} />
      : <PostCard post={post} me={me} go={go} onChange={load} detail />}
  </div>;
}

function Home({ me, go, lang = 'bn' }: { me: User | null; go: any; lang?: string }) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerPanel, setComposerPanel] = useState<'feeling' | null>(null);
  const [thoughtEdit, setThoughtEdit] = useState(false);
  const [thoughtText, setThoughtText] = useState('');
  const [composerNews, setComposerNews] = useState(false);
  const closeComposerNews = useBackClose(composerNews, () => setComposerNews(false));
  // Facebook home has no feed-filter chips row (owner 2026-12-24): composer,
  // stories, then posts — the feed itself stays the default all/latest feed.
  const { posts, load } = usePosts('/feed?tab=all');
  const [stories, setStories] = useState<any[]>([]);
  const [reels, setReels] = useState<any[]>([]);
  useEffect(() => { api('/stories').then((r) => setStories(r.stories)).catch(() => {});
    api('/feed?type=reel').then((r) => setReels((r.posts || []).slice(0, 10))).catch(() => {}); }, []);
  useEffect(() => {
    const h = () => load();
    window.addEventListener('js-feed-reload', h);
    return () => window.removeEventListener('js-feed-reload', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openComposer = () => me ? setComposerOpen(true) : go('auth');
  return <div className="fb-feed">
    <UploadProgressCard />
    <div className="fb-composer">
      <div className="fb-composer-row">
        <span onClick={() => me ? go('profile', me.id) : go('auth')} style={{ cursor: 'pointer', flex: '0 0 auto' }}>
          {me ? (me.avatar_url ? <span className="avatar-wrap" style={{width:40,height:40}}><img className="fb-composer-avatar" src={me.avatar_url} alt={me.name} /><span className="avatar-dot" aria-label="অনলাইন" /></span> : <Avatar user={me} size={40} online />) : <span className="fb-composer-guestavatar"><Icon name="user" size={24} /></span>}</span>
        <button className="fb-composer-pill" onClick={openComposer}>{t(lang, 'whatsOnMind')}</button>
        <button className="fb-composer-photo" title={t(lang, 'addMedia')} aria-label={t(lang, 'addMedia')} onClick={openComposer}>
          <span className="fb-photo-multi" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="3" fill="#0d2a54"/><circle cx="8.6" cy="9.4" r="1.9" fill="#e6c65c"/><path d="M3 17.5l5.4-4.8 3.8 3.3 3.1-2.7L21 18.2v1.3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#c9a227" opacity=".92"/><path d="M3 17.5l5.4-4.8 3.8 3.3-2.7 2.4H3z" fill="#040a28" opacity=".85"/></svg></span><span>ফটো</span></button>
      </div>
      {/* Desktop composer card (Facebook): divider, then Live video /
          Photo-video / Feeling-activity. Phone keeps pill + ফটো only. */}
      <div className="fb-composer-actions desktop-only">
        <button className="fb-composer-act" onClick={() => me ? go('live') : go('auth')}>
          <span className="fb-composer-act-ic fb-live-dot" aria-hidden="true">🔴</span><span>লাইভ ভিডিও</span></button>
        <button className="fb-composer-act" onClick={openComposer}>
          <Icon name="photo" size={24} /><span>{t(lang, 'addMedia')}</span></button>
        <button className="fb-composer-act" onClick={() => me ? (setComposerPanel('feeling'), setComposerOpen(true)) : go('auth')}>
          <span className="fb-composer-act-ic" aria-hidden="true">😊</span><span>অনুভূতি/কাজ</span></button>
      </div>
    </div>
    <div className="fb-stories" aria-label="স্টোরি">
      <button className="fb-story fb-story-create" onClick={() => me ? go('stories') : go('auth')}>
        <span className="fb-story-create-photo">
          {me?.avatar_url ? <img src={me.avatar_url} alt="" />
            : me ? <span className="fb-story-create-initial">{(me.name || 'J').slice(0, 1)}</span>
            : <img className="fb-story-create-logo" src="/logo.jpg?v=js2" alt="" />}
        </span>
        <span className="fb-story-plus">+</span>
        <span className="fb-story-create-label">স্টোরি তৈরি করুন</span>
      </button>
      {stories.map((st) => (
        <button key={st.id} className="fb-story" onClick={() => go('stories')}
          style={st.bg_color ? { background: st.bg_color } : undefined}>
          {st.media_url && (String(st.media_url).match(/\.(mp4|webm|mov)$/)
            ? <video src={st.media_url} muted playsInline preload="metadata" />
            : <img loading="lazy" src={st.media_url} alt="" />)}
          {!st.media_url && <span className="fb-story-text">{st.body}</span>}
          <span className={'fb-story-avatar' + ((st as any).unseen || (st as any).author_has_story ? ' unseen' : '')}>{st.author_avatar
            ? <img src={st.author_avatar} alt="" />
            : <span>{(st.author_name || '?').slice(0, 1)}</span>}</span>
          <span className="fb-story-name">{st.author_name}</span>
        </button>))}
    </div>
    {reels.length > 0 && <div className="fb-reels-shelf">
      <div className="row" style={{ justifyContent: 'space-between', padding: '10px 12px 4px' }}>
        <b>রিলস</b>
        <button className="linkbtn" style={{ color: 'var(--brand)' }} onClick={() => go('reels')}>সব রিলস দেখুন</button>
      </div>
      <div className="fb-reels-shelf-row">
        {reels.map((r) => (
          <button key={r.id} className="fb-reel-card" onClick={() => go('reels')}>
            <video src={r.media_url} muted playsInline preload="metadata" />
            <span className="fb-reel-card-name">{r.author?.name}{r.title ? ' · ' + r.title : ''}</span>
          </button>))}
      </div>
    </div>}
    {composerOpen && me && (
      <FbComposer me={me} initial="post" initialPanel={composerPanel}
        onClose={() => { setComposerOpen(false); setComposerPanel(null); }}
        onNews={() => { setComposerOpen(false); setComposerPanel(null); setComposerNews(true); }}
        onLive={() => { setComposerOpen(false); go('live'); }}
        onDone={() => { setComposerOpen(false); load(); }} />)}
    {composerNews && me && <div className="modalback" onClick={closeComposerNews}>
      <div className="modalbox sheetbox" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="খবর আপলোড">
        <div className="sheethead"><b>খবর আপলোড</b>
          <button className="topicon" aria-label="বন্ধ করুন" onClick={closeComposerNews}><Icon name="close" size={22} /></button></div>
        <Composer kind="news" onDone={() => { closeComposerNews(); go('news'); }} />
      </div></div>}
    {posts === null && <SkeletonPosts />}
    {posts?.length === 0 && <Empty text="এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন!" />}
    {posts?.map((post) => <React.Fragment key={post.id}>
      <PostCard post={post} me={me} go={go} onChange={load} />
    </React.Fragment>)}
    <FeedAds />
    {me && <RecommendationsSection go={go} />}
  </div>;
}

function FeedView({ me, go }: any) {
  // Facebook Feeds: dedicated chronological (latest first) view, not Home.
  const { posts, load } = usePosts('/feed?tab=latest');
  return <div className="fb-feed">
    <div className="card fb-section-head"><h2>ফিড</h2><span className="muted">সর্বশেষ আগে</span></div>
    {posts === null && <SkeletonPosts />}
    {posts?.length === 0 && <Empty text="এখনো কোনো পোস্ট নেই।" />}
    {posts?.map((post: Post) => <PostCard key={post.id} post={post} me={me} go={go} onChange={load} />)}
  </div>;
}

function Section({ me, go, type, title, empty, composer }: any) {
  const { posts, load } = usePosts('/feed?type=' + type);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const shown = (posts || []).filter((p: Post) => !q || JSON.stringify([p.headline, p.title, p.body, p.description, p.hashtags, p.category, p.place, p.author?.name]).toLowerCase().includes(q.toLowerCase()));
  const [searchOpen, setSearchOpen] = useState(false);
  return <div><div className="card fb-section-head"><h2>{title.replace(/^\S+\s/, '')}</h2>
    <span className="row" style={{ gap: 8 }}>
      <button className="topicon" title="এই বিভাগে খুঁজুন" aria-label="এই বিভাগে খুঁজুন" onClick={() => setSearchOpen(!searchOpen)}><Icon name="search" size={22} /></button>
      <button className="topicon" title="আপলোড" aria-label="আপলোড" onClick={() => me ? setOpen(!open) : go('auth')}><Icon name="plusSquare" size={22} /></button>
    </span></div>
    {searchOpen && <div className="card" style={{ padding: '8px 12px' }}>
      <input className="fbsearch-pill" autoFocus placeholder="এই বিভাগে খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
    {open && me && <FbComposer me={me} initial={composer} onClose={() => setOpen(false)}
      onDone={() => { setOpen(false); load(); }} />}
    {posts === null && <SkeletonPosts />}
    {posts?.length === 0 && <Empty text={empty} />}
    {posts && posts.length > 0 && shown.length === 0 && <Empty text="এই বিভাগে খুঁজে কিছু পাওয়া যায়নি।" />}
    {type === 'video' && <WatchTrending me={me} go={go} />}
    {type === 'video' && me && <WatchExtra me={me} />}
    {shown.map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} onChange={load} />)}
  </div>;
}

function Reels({ me, go, lang = 'bn' }: any) {
  const { posts, load } = usePosts('/feed?type=reel');
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [prog, setProg] = useState<Record<number, number>>({});
  const shown = (posts || []).filter((p: Post) => !q || JSON.stringify([p.title, p.description, p.hashtags, p.author?.name]).toLowerCase().includes(q.toLowerCase()));
  const railBtn = (p: Post) => <>
    <button className="fb-reel-railbtn" aria-label="লাইক" onClick={async () => {
      if (!me) return go('auth');
      try { await api('/posts/' + p.id + '/react', 'POST', { type: 'like' }); load(); } catch (e) { errMsg(e); }
    }}><span className="fb-reel-railic"><Icon name="like" size={28} filled /></span><span>{p.reaction_total || ''}</span></button>
    <button className="fb-reel-railbtn" aria-label="মন্তব্য" onClick={() => go('post', p.id)}>
      <span className="fb-reel-railic"><Icon name="comment" size={28} filled /></span><span>{p.comment_count || ''}</span></button>
    <button className="fb-reel-railbtn" aria-label="শেয়ার" onClick={() => go('post', p.id)}>
      <span className="fb-reel-railic"><Icon name="share" size={28} filled /></span><span>{p.share_count || ''}</span></button>
    <button className="fb-reel-railbtn" aria-label="আরও অপশন" onClick={() => go('post', p.id)}>
      <span className="fb-reel-railic"><Icon name="dots" size={28} /></span><span /></button>
  </>;
  return <div className="fb-reels-page">
    <div className="fb-reels-topbar">
      <span className="row" style={{ gap: 2 }}>
        <button className="fb-reels-topbtn" title="ফিরে যান" aria-label="ফিরে যান"
          onClick={() => window.history.back()}><Icon name="back" size={24} /></button>
        <h2>{t(lang, 'reels')}</h2>
      </span>
      <span className="fb-reels-topactions">
        <button className="fb-reels-topbtn" title="রিলসে খুঁজুন" aria-label="রিলসে খুঁজুন"
          onClick={() => setSearchOpen(!searchOpen)}><Icon name="search" size={24} /></button>
        <button className="fb-reels-topbtn" title="রিল আপলোড" aria-label="রিল আপলোড"
          onClick={() => me ? setOpen(!open) : go('auth')}><Icon name="camera" size={26} /></button>
      </span>
    </div>
    {searchOpen && <div className="fb-reels-search">
      <input autoFocus placeholder="রিলসে খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>}
    {open && me && <ReelCreator me={me} onClose={() => setOpen(false)}
      onDone={() => { setOpen(false); load(); }} />}
    {posts?.length === 0 && <div className="fb-reels-empty">
      <div className="fb-reel-rail fb-reel-rail-empty" aria-hidden>
        {['like','comment','share','bookmark','dots'].map((ic) => (
          <span key={ic} className="fb-reel-railbtn"><span className="fb-reel-railic"><Icon name={ic} size={28} filled={ic !== 'dots'} /></span><span /></span>))}
      </div>
      <div>এখনো কোনো রিল আপলোড হয়নি।</div>
      <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
        <button className="btn" onClick={() => me ? setOpen(true) : go('auth')}>➕ রিল তৈরি করুন</button>
        <button className="btn grey" onClick={() => window.history.back()}>⬅ ফিরে যান</button>
      </div></div>}
    {posts && posts.length > 0 && shown.length === 0 && <div className="fb-reels-empty">রিলসে খুঁজে কিছু পাওয়া যায়নি।</div>}
    <div className="reel-wrap">{shown.map((p) => (
      <div key={p.id} className="reel">
        <video src={p.media_url} playsInline loop muted autoPlay preload={isDataSaver() ? 'none' : 'metadata'}
          onClick={(e: any) => { const v = e.currentTarget; if (v.paused) { v.muted = false; v.play(); } else v.pause(); }}
          onTimeUpdate={(e: any) => { const v = e.target;
            if (v.duration) setProg((prev) => ({ ...prev, [p.id]: v.currentTime / v.duration }));
            if (me && v.duration) api('/watch/progress', 'POST', { post_id: p.id, progress: v.currentTime / v.duration }).catch(() => {}); }} />
        <div className="fb-reel-rail">{railBtn(p)}</div>
        <div className="overlay fb-reel-overlay">
          <div className="row" style={{ alignItems: 'center' }}>
            <span onClick={() => go('profile', p.author_id)} style={{ cursor: 'pointer' }}>
              <Avatar user={p.author} size={36} /></span>
            <b style={{ cursor: 'pointer' }} onClick={() => go('profile', p.author_id)}>{p.author?.name}</b>
            {me && p.author_id !== me.id && <button className="fb-reel-follow" onClick={async () => {
              try { const r = await api('/follow', 'POST', { user_id: p.author_id }); toast(r.following ? 'ফলো করেছেন ✅' : 'আনফলো'); } catch (err) { errMsg(err); }
            }}>ফলো করুন</button>}
          </div>
          {p.title && <div style={{ marginTop: 6 }}>{p.title}</div>}
          {p.description && <div>{p.description}</div>}
          {p.captions && <div className="fb-reel-overlaytext">{p.captions}</div>}
          <div>{p.hashtags}</div>
        </div>
        <div className="fb-reel-progress"><span style={{ width: ((prog[p.id] || 0) * 100) + '%' }} /></div>
      </div>))}</div>
  </div>;
}

function Stories({ me, go }: any) {
  const [stories, setStories] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [media, setMedia] = useState('');
  const [aud, setAud] = useState('public');
  const load = () => api('/stories').then((r) => setStories(r.stories)).catch(errMsg);
  useEffect(() => { load(); }, []);
  const pick = async (file?: File) => { if (file) { try { setMedia((await uploadFile(file)).url); toast('আপলোড হয়েছে'); } catch (e) { errMsg(e); } } };
  const submit = async () => {
    try { await api('/stories', 'POST', { body, media_url: media, audience: aud }); setBody(''); setMedia(''); toast('স্টোরি দেওয়া হয়েছে (২৪ ঘণ্টা থাকবে)'); load(); }
    catch (e) { errMsg(e); }
  };
  const [open, setOpen] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [reply, setReply] = useState('');
  useEffect(() => {
    if (viewer === null) return;
    const t = setTimeout(() => setViewer((v) => (v !== null && v + 1 < stories.length ? v + 1 : null)), 5000);
    return () => clearTimeout(t);
  }, [viewer, stories.length]);
  const cur = viewer !== null ? stories[viewer] : null;
  return <div>
    {cur && <div className="fb-story-viewer" role="dialog" aria-label="স্টোরি">
      <div className="fb-story-progress">
        {stories.map((st, i) => <span key={st.id} className={i < (viewer || 0) ? 'done' : i === viewer ? 'now' : ''}><i /></span>)}
      </div>
      <div className="fb-story-viewer-head">
        <Avatar user={{ name: cur.author_name, avatar_url: cur.author_avatar }} size={38} />
        <b>{cur.author_name}</b>
        <span className="muted">{new Date(cur.created_at + 'Z').toLocaleString('bn-BD')}</span>
        <button className="fb-story-viewer-x" aria-label="বন্ধ করুন" onClick={() => setViewer(null)}><Icon name="close" size={24} /></button>
      </div>
      <button className="fb-story-nav prev" aria-label="আগের স্টোরি"
        onClick={() => setViewer(Math.max(0, (viewer || 0) - 1))} />
      <button className="fb-story-nav next" aria-label="পরের স্টোরি"
        onClick={() => setViewer((viewer || 0) + 1 < stories.length ? (viewer || 0) + 1 : null)} />
      <div className="fb-story-viewer-body" style={cur.bg_color ? { background: cur.bg_color } : undefined}>
        {cur.media_url && (cur.media_url.match(/\.(mp4|webm|mov)$/)
          ? <video src={cur.media_url} autoPlay playsInline controls />
          : <img src={cur.media_url} alt="" />)}
        {cur.body && <p>{cur.body}</p>}
      </div>
      {me && cur.author_id !== me.id && <div className="fb-story-reply">
        <input data-no-i18n placeholder={cur.author_name + '-কে উত্তর দিন…'} value={reply}
          onChange={(e) => setReply(e.target.value)} aria-label="স্টোরির উত্তর" />
        <button aria-label="ভালোবাসা পাঠান" onClick={async () => {
          try { const c = await api('/conversations', 'POST', { user_id: cur.author_id });
            await api(`/conversations/${c.conversation_id}/messages`, 'POST', { body: '❤️ আপনার স্টোরি ভালো লেগেছে' });
            toast('পাঠানো হয়েছে ❤️'); } catch (e) { errMsg(e); } }}>❤️</button>
        <button className="btn small" disabled={!reply.trim()} onClick={async () => {
          try { const c = await api('/conversations', 'POST', { user_id: cur.author_id });
            await api(`/conversations/${c.conversation_id}/messages`, 'POST', { body: reply.trim() });
            setReply(''); toast('উত্তর পাঠানো হয়েছে ✅'); } catch (e) { errMsg(e); } }}>পাঠান</button>
      </div>}
    </div>}
    <div className="card"><h2>স্টোরি</h2><p className="muted">স্টোরি ২৪ ঘণ্টা পর নিজে থেকে মুছে যায়।</p>
    {me && <button className="btn" onClick={() => setOpen(!open)}>{open ? '✖ বন্ধ করুন' : '➕ স্টোরি দিন'}</button>}
    {open && me && <><input placeholder="স্টোরিতে লিখুন…" value={body} onChange={(e) => setBody(e.target.value)} />
      <select value={aud} onChange={(e) => setAud(e.target.value)}>
        <option value="public">🌍 সবার জন্য</option><option value="friends">👥 বন্ধুদের জন্য</option><option value="close">💚 ঘনিষ্ঠ বন্ধু (Close friends)</option></select>
      <div className="row"><label className="btn grey">🖼 ছবি/ভিডিও<input type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
      <button className="btn" onClick={submit}>স্টোরি দিন</button></div></>}
  </div>
    {me && <StoryComposer4 me={me} reload={load} />}
    {stories.length === 0 && <Empty text="এখন কোনো স্টোরি নেই।" />}
    {me && <StoriesExtra me={me} go={() => {}} />}
    <div className="grid2">{stories.map((s, idx) => <div key={s.id} className="card" onClick={() => { setViewer(idx); if (me) api(`/stories/${s.id}/view`, 'POST', {}).catch(() => {}); }}>
      <b>{s.author_name}</b><div className="muted">{new Date(s.created_at + 'Z').toLocaleString('bn-BD')}</div>
      {s.media_url && (s.media_url.match(/\.(mp4|webm|mov)$/) ? <video className="post-media" src={s.media_url} controls /> : <img className="post-media" loading="lazy" src={s.media_url} alt="" />)}
      {!s.bg_color && <p>{s.body}</p>}
      <StoryCard4 story={s} me={me} reload={load} /></div>)}</div>
  </div>;
}

function PostList({ me, go, path, title, empty }: any) {
  const { posts, load } = usePosts(path);
  const [q, setQ] = useState('');
  const shown = (posts || []).filter((p: Post) => !q || JSON.stringify([p.headline, p.title, p.body, p.author?.name]).toLowerCase().includes(q.toLowerCase()));
  return <div><div className="card fb-section-head"><h2>{title}</h2></div>
    <div className="card" style={{ padding: '8px 12px' }}>
      <input className="fbsearch-pill" placeholder={title + ' খুঁজুন…'} value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {me && path === '/saved' && <SavedExtra me={me} go={go} />}
    {posts === null && <SkeletonPosts />}
    {posts?.length === 0 && <Empty text={empty} />}
    {posts && posts.length > 0 && shown.length === 0 && <Empty text="খুঁজে কিছু পাওয়া যায়নি।" />}
    {shown.map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} onChange={load} />)}</div>;
}

function Profile({ me, userId, go, setMe }: any) {
  const [data, setData] = useState<any>(null);
  const [edit, setEdit] = useState(false);
  const [tab, setTab] = useState('posts');
  const [filter, setFilter] = useState('all');
  const [moreOpen, setMoreOpen] = useState(false);
  const [proOpen, setProOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerPanel, setComposerPanel] = useState<'feeling' | null>(null);
  const [thoughtEdit, setThoughtEdit] = useState(false);
  const [thoughtText, setThoughtText] = useState('');
  const [f, setF] = useState<any>({});
  const [loadError, setLoadError] = useState(false);
  const load = () => { setLoadError(false);
    return api('/users/' + userId).then((r) => { setData(r); setF(r.user); })
      .catch((e) => { setLoadError(true); errMsg(e); }); };
  useEffect(() => { setData(null); load();
    const t = setTimeout(() => setData((d: any) => { if (!d) setLoadError(true); return d; }), 12000);
    return () => clearTimeout(t); }, [userId]);
  if (!data) return loadError
    ? <div className="card empty"><p>প্রোফাইল লোড হয়নি।</p>
        <button className="btn" onClick={() => load()}>আবার চেষ্টা করুন</button></div>
    : <Empty text="লোড হচ্ছে…" />;
  const u: User = data.user; const rel = data.relation || {};
  const own = me && me.id === u.id;
  const act = async (fn: () => Promise<any>, msg?: string) => { try { const r = await fn(); if (msg) toast(msg); load(); return r; } catch (e) { errMsg(e); } };
  const pick = async (field: string, file?: File) => {
    if (!file) return;
    try { const r = await uploadFile(file); await api('/profile', 'PUT', { [field]: r.url }); toast('ছবি বদল হয়েছে ✅'); load(); if (own) setMe({ ...me, [field]: r.url }); }
    catch (e) { errMsg(e); }
  };
  const save = async () => {
    try { const r = await api('/profile', 'PUT', f); setMe(r.user); setEdit(false); toast('সেভ হয়েছে ✅'); load(); }
    catch (e) { errMsg(e); }
  };
  const friendsList: any[] = data.friends_list || [];
  const photoPosts = data.posts.filter((p: Post) => p.type === 'photo' || (p.media_url && p.media_kind === 'image'));
  const shownPosts = data.posts.filter((p: Post) => filter === 'all' || p.type === filter);
  const details: [string, string][] = [
    ...(u.workplace ? [['💼', u.workplace] as [string, string]] : []),
    ...(u.education ? [['🎓', u.education] as [string, string]] : []),
    ...(u.city ? [['🏙', 'বর্তমান শহর: ' + u.city] as [string, string]] : []),
    ...(u.hometown ? [['🏡', 'নিজের এলাকা: ' + u.hometown] as [string, string]] : []),
    ...(u.location ? [['📍', u.location] as [string, string]] : []),
    ...(u.website ? [['🔗', u.website] as [string, string]] : []),
    ...((u as any).dob ? [['🎂', 'জন্মতারিখ: ' + new Date((u as any).dob).toLocaleDateString('bn-BD')] as [string, string]] : []),
    ...(u.username ? [['@', u.username + ' · ' + u.profile_url] as [string, string]] : []),
  ];
  return <div className="fb-profile">
    <div className="card fb-profile-card">
      <div className="fb-coverwrap">
        {u.cover_url ? <img loading="lazy" className="cover" src={u.cover_url} alt="" /> : <div className="cover" />}
        {/* Owner screenshot 2026-12-24: Facebook profile header — white
            outline icons over the cover: hamburger left; edit pencil,
            search, three-dot circle right. Brand navy/gold is the only
            colour difference (gold ring on the dots circle). */}
        <div className="fb-cover-icons">
          <button className="fb-cover-icon" aria-label="মেনু" title="মেনু" onClick={() => go('menu')}><Icon name="menu" size={24} /></button>
          <span className="fb-cover-icons-right">
            {own && <button className="fb-cover-icon" aria-label="প্রোফাইল এডিট করুন" title="প্রোফাইল এডিট করুন"
              onClick={() => setEdit(true)}><Icon name="pencil" size={23} /></button>}
            <button className="fb-cover-icon" aria-label="খুঁজুন" title="খুঁজুন" onClick={() => go('search')}><Icon name="search" size={23} /></button>
            <button className="fb-cover-icon fb-cover-dots" aria-label="আরও অপশন" title="আরও অপশন"
              onClick={() => own ? go('profilesettings') : setMoreOpen(!moreOpen)}><Icon name="dots" size={23} /></button>
          </span>
        </div>
        {own && <label className="fb-cover-cam" title="কভার ছবি বদলান"><Icon name="camera" size={20} />
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick('cover_url', e.target.files?.[0])} /></label>}
      </div>
      <div className="fb-profile-main">
        <div className="fb-avatarwrap">
          {/* Thought bubble above the avatar (owner screenshot): white
              rounded bubble with a small tail dot; own profile tap to
              edit, saved on the server (profiles.thought). */}
          {(u.thought || own) && !thoughtEdit && <button type="button" className="fb-thought"
            data-no-i18n aria-label={own ? 'ভাবনা লিখুন' : undefined}
            onClick={() => { if (own) { setThoughtText(u.thought || ''); setThoughtEdit(true); } }}>
            <span>{u.thought || 'কী ভাবছেন?…'}</span><i aria-hidden />
          </button>}
          {own && thoughtEdit && <span className="fb-thought fb-thought-edit">
            <input data-no-i18n autoFocus maxLength={60} value={thoughtText}
              placeholder="কী ভাবছেন?…" aria-label="ভাবনা লিখুন"
              onChange={(e) => setThoughtText(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Escape') setThoughtEdit(false);
                if (e.key === 'Enter') {
                  try {
                    const r = await api('/profile', 'PUT', { thought: thoughtText.trim() });
                    setMe(r.user); setThoughtEdit(false); toast('সেভ হয়েছে ✅'); load();
                  } catch (err) { errMsg(err); }
                }
              }} />
            <button type="button" aria-label="সেভ করুন" onClick={async () => {
              try {
                const r = await api('/profile', 'PUT', { thought: thoughtText.trim() });
                setMe(r.user); setThoughtEdit(false); toast('সেভ হয়েছে ✅'); load();
              } catch (err) { errMsg(err); }
            }}>✓</button><i aria-hidden />
          </span>}
          {u.avatar_url ? <img loading="lazy" className="bigavatar" src={u.avatar_url} alt="" /> : <span className="bigavatar avatar" style={{ fontSize: 44 }}>{u.name.slice(0, 1)}</span>}
          {own && <label className="fb-avatar-cam" title="প্রোফাইল ছবি বদলান"><Icon name="camera" size={20} />
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick('avatar_url', e.target.files?.[0])} /></label>}
        </div>
        <h2 className="fb-profile-name">{u.name} {u.verified && <span title="যাচাই করা">✔️</span>} {u.role === 'admin' && '👑'}{u.role === 'moderator' && '🛡'}</h2>
        <div className="muted">{u.friends} বন্ধু · {u.followers} ফলোয়ার · {u.following} ফলো করছেন</div>
        {u.bio && <p style={{ margin: '8px 0 0' }}>{u.bio}</p>}
        <div className="fb-profile-actions">
          {own && <>
            <button className="fb-pillbtn primary" onClick={() => go('stories')}><Icon name="storiesPlus" size={20} /> স্টোরিতে যোগ করুন</button>
            <button className="fb-pillbtn" onClick={() => setEdit(!edit)}><Icon name="pencil" size={20} /> প্রোফাইল এডিট করুন</button>
            <button className="fb-pillbtn icon" aria-label="আরও অপশন" onClick={() => go('profilesettings')}><Icon name="dots" size={22} /></button>
          </>}
          {me && !own && <>
            <button className="fb-pillbtn primary" onClick={() => go('messenger', u.id)}>💬 বার্তা পাঠান</button>
            {!rel.is_friend && !rel.request_sent && !rel.request_received &&
              <button className="fb-pillbtn" onClick={() => act(() => api('/friends/request', 'POST', { user_id: u.id }), 'বন্ধু অনুরোধ পাঠানো হয়েছে')}>➕ বন্ধু হোন</button>}
            {rel.request_sent && <span className="fb-pillbtn" style={{ textAlign: 'center' }}>অনুরোধ পাঠানো হয়েছে</span>}
            {rel.is_friend && <span className="fb-pillbtn" style={{ textAlign: 'center' }}>✅ বন্ধু</span>}
            <button className="fb-pillbtn icon" aria-label="আরও অপশন" onClick={() => setMoreOpen(!moreOpen)}>…</button>
          </>}
          {!me && <button className="fb-pillbtn primary" onClick={() => go('auth')}>লগইন করুন</button>}
        </div>
        {moreOpen && <div className="fb-post-menu" style={{ margin: '10px 0 0' }}>
          {own && <>
            {!u.pro_mode
              ? <button onClick={() => { setMoreOpen(false); setProOpen(true); }}>⭐ প্রফেশনাল মোড চালু করুন </button>
              : <>
                  <button onClick={() => go('prodash')}>📊 প্রফেশনাল ড্যাশবোর্ড</button>
                  <button onClick={async () => {
                    try {
                      const r = await api('/pro-mode', 'POST', { on: false });
                      toast(r.note); setMoreOpen(false); setMe({ ...me, pro_mode: false }); load();
                    } catch (e) { errMsg(e); }
                  }}>⭐ প্রফেশনাল মোড বন্ধ করুন</button>
                </>}
            <button onClick={() => go('settings')}>⚙️ সেটিংস ও প্রাইভেসি</button>
            <button onClick={() => go('saved')}>🔖 সেভ করা পোস্ট</button>
            <button onClick={() => go('memories')}>🕰 স্মৃতি</button>
          </>}
          {me && !own && <>
            <button onClick={() => act(() => api('/follow', 'POST', { user_id: u.id }))}>{rel.following ? 'আনফলো করুন' : 'ফলো করুন'}</button>
            <div style={{ padding: '6px 10px' }}><CallStartButtons user={{ id: u.id, name: u.name }} /></div>
            <div style={{ padding: '6px 10px' }}><FavoriteButton type="user" refId={u.id} /></div>
            <button onClick={() => act(() => api('/block', 'POST', { user_id: u.id }))}>{rel.blocked ? 'ব্লক খুলুন' : '🚫 ব্লক করুন'}</button>
            <button onClick={() => { const r = prompt('রিপোর্টের কারণ'); if (r) act(() => api('/reports', 'POST', { target_type: 'user', target_id: u.id, reason: r }), 'রিপোর্ট পাঠানো হয়েছে'); }}>🚩 রিপোর্ট করুন</button>
          </>}
        </div>}
      </div>
      {edit && own && <div style={{ marginTop: 12 }}>
        <input placeholder="নাম" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input placeholder="ইউজারনেম" value={f.username || ''} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <input placeholder="ভাবনা (ছবির ওপরের বাবল)" maxLength={60} value={f.thought || ''} onChange={(e) => setF({ ...f, thought: e.target.value })} />
        <textarea placeholder="নিজের সম্পর্কে" value={f.bio || ''} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        <input placeholder="এলাকা/ঠিকানা" value={f.location || ''} onChange={(e) => setF({ ...f, location: e.target.value })} />
        <input placeholder="ওয়েবসাইট" value={f.website || ''} onChange={(e) => setF({ ...f, website: e.target.value })} />
        <div className="grid2">
          <input placeholder="শিক্ষা" value={f.education || ''} onChange={(e) => setF({ ...f, education: e.target.value })} />
          <input placeholder="কর্মস্থল" value={f.workplace || ''} onChange={(e) => setF({ ...f, workplace: e.target.value })} />
          <input placeholder="বর্তমান শহর" value={f.city || ''} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <input placeholder="নিজের এলাকা" value={f.hometown || ''} onChange={(e) => setF({ ...f, hometown: e.target.value })} />
        </div>
        <div className="grid2">
          <label className="muted">🎂 জন্মতারিখ<input type="date" value={f.dob || ''} onChange={(e) => setF({ ...f, dob: e.target.value })} /></label>
          <label className="muted">লিঙ্গ<select value={f.gender || ''} onChange={(e) => setF({ ...f, gender: e.target.value })}>
            <option value="">বেছে নিন (ঐচ্ছিক)</option><option value="male">পুরুষ</option>
            <option value="female">মহিলা</option><option value="other">অন্যান্য</option>
            <option value="prefer_not_say">বলতে চাই না</option></select></label>
        </div>
        <button className="btn" onClick={save}>সেভ করুন</button>
      </div>}
    </div>
    {proOpen && own && <ProModeBenefits me={me} go={go} onClose={() => setProOpen(false)}
      onChanged={() => { setMe({ ...me, pro_mode: true }); load(); }} />}
    {own && u.pro_mode && <button className="card" onClick={() => go('prodash')} style={{
      display: 'flex', alignItems: 'center', gap: 13, width: '100%', textAlign: 'left',
      cursor: 'pointer', color: 'var(--text)', fontSize: 16,
    }}>
      <span style={{ width: 44, height: 44, borderRadius: '50%', background: '#0d2a54', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flex: 'none' }}>📊</span>
      <span style={{ flex: 1 }}><b style={{ display: 'block' }}>ক্রিয়েটর ড্যাশবোর্ড</b>
        <span className="muted" style={{ fontSize: 13.5 }}>ইনসাইট, আর্নিং, কনটেন্ট, দর্শক, কমিউনিটি</span></span>
      <span aria-hidden style={{ fontSize: 22, color: 'var(--muted)' }}>›</span>
    </button>}
    <div className="card fb-profile-tabs-card">
      <div className="fb-profile-tabs" role="tablist" aria-label="প্রোফাইল">
        {([['posts', 'সব'], ['photos', 'ছবি'], ['reels', 'রিলস'], ['about', 'বিবরণ'], ['friends', 'বন্ধু']] as const).map(([tb, label]) => (
          <button key={tb} role="tab" aria-selected={tab === tb} className={tab === tb ? 'active' : ''} onClick={() => setTab(tb)}>{label}</button>))}
      </div>
    </div>
    {tab === 'about' && <div className="card fb-details">
      <h3>বিবরণ</h3>
      {details.length === 0 && <p className="muted">এখনো বিস্তারিত তথ্য দেওয়া হয়নি।</p>}
      {details.map(([ic, text], i) => <div key={i} className="fb-detail-row"><span className="fb-detail-ic">{ic}</span><span>{text}</span></div>)}
      {u.bio && <p>{u.bio}</p>}
      <ShareCard userId={u.id} />
    </div>}
    {tab === 'friends' && <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>বন্ধু</h3>
        {own && <button className="linkbtn" style={{ color: 'var(--brand)' }} onClick={() => go('friends')}>সব বন্ধু দেখুন</button>}</div>
      <div className="muted" style={{ marginBottom: 10 }}>{u.friends} জন বন্ধু</div>
      {friendsList.length === 0 && <p className="muted">বন্ধু তালিকা দেখানো যাচ্ছে না বা এখনো বন্ধু নেই।</p>}
      <div className="fb-friends-grid">
        {friendsList.slice(0, 9).map((fr: any) => (
          <button key={fr.id} className="fb-friend-tile" onClick={() => go('profile', fr.id)}>
            {fr.avatar_url ? <img loading="lazy" src={fr.avatar_url} alt="" /> : <span className="fb-friend-ph">{(fr.name || '?').slice(0, 1)}</span>}
            <b>{fr.name}</b>
          </button>))}
      </div>
    </div>}
    {tab === 'photos' && <div className="card">
      <h3>ছবি</h3>
      {photoPosts.length === 0 && <p className="muted">এখনো কোনো ছবি নেই।</p>}
      <div className="fb-photos-grid">
        {photoPosts.map((p: Post) => (
          <button key={p.id} className="fb-photo-tile" onClick={() => go('post', p.id)}>
            <img loading="lazy" src={p.media_url} alt="" /></button>))}
      </div>
    </div>}
    {tab === 'reels' && <div className="card">
      <h3>রিলস</h3>
      {data.posts.filter((p: Post) => p.type === 'reel').length === 0 && <p className="muted">এখনো কোনো রিল নেই।</p>}
      <div className="fb-photos-grid">
        {data.posts.filter((p: Post) => p.type === 'reel').map((p: Post) => (
          <button key={p.id} className="fb-photo-tile" onClick={() => go('post', p.id)}>
            <video src={p.media_url} muted playsInline preload="metadata" /></button>))}
      </div>
    </div>}
    {tab === 'posts' && <>
      <div className="card fb-details">
        <h3>বিবরণ</h3>
        {details.length === 0 && <p className="muted">এখনো বিস্তারিত তথ্য দেওয়া হয়নি।</p>}
        {details.slice(0, 5).map(([ic, text], i) => <div key={i} className="fb-detail-row"><span className="fb-detail-ic">{ic}</span><span>{text}</span></div>)}
      </div>
      {friendsList.length > 0 && <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>বন্ধু</h3>
          <button className="linkbtn" style={{ color: 'var(--brand)' }} onClick={() => setTab('friends')}>সব বন্ধু দেখুন</button></div>
        <div className="muted" style={{ marginBottom: 10 }}>{u.friends} জন বন্ধু</div>
        <div className="fb-friends-grid">
          {friendsList.slice(0, 6).map((fr: any) => (
            <button key={fr.id} className="fb-friend-tile" onClick={() => go('profile', fr.id)}>
              {fr.avatar_url ? <img loading="lazy" src={fr.avatar_url} alt="" /> : <span className="fb-friend-ph">{(fr.name || '?').slice(0, 1)}</span>}
              <b>{fr.name}</b>
            </button>))}
        </div>
      </div>}
      {own && <div className="card">
        <div className="fb-composer fb-composer-inset">
          <div className="fb-composer-row">
            <Avatar user={me} size={40} online />
            <button className="fb-composer-pill" onClick={() => setComposerOpen(true)}>একটি স্ট্যাটাস আপডেট পোস্ট করুন</button>
            <button className="fb-composer-photo" title="ছবি দিন" aria-label="ছবি দিন" onClick={() => setComposerOpen(true)}>
              <span className="fb-photo-multi" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="3" fill="#0d2a54"/><circle cx="8.6" cy="9.4" r="1.9" fill="#e6c65c"/><path d="M3 17.5l5.4-4.8 3.8 3.3 3.1-2.7L21 18.2v1.3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#c9a227" opacity=".92"/><path d="M3 17.5l5.4-4.8 3.8 3.3-2.7 2.4H3z" fill="#040a28" opacity=".85"/></svg></span><span>ফটো</span></button>
          </div>
        </div>
        {composerOpen && <FbComposer me={me} initial="post" initialPanel={composerPanel} onClose={() => { setComposerOpen(false); setComposerPanel(null); }}
          onNews={() => { setComposerOpen(false); go('news'); }}
          onLive={() => { setComposerOpen(false); go('live'); }}
          onDone={() => { setComposerOpen(false); load(); }} />}
      </div>}
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>পোস্ট</h3>
          <div className="row">
            <button className="fb-pillbtn small" onClick={() => setFilter('all')}>পোস্ট সামলান</button>
            <select aria-label="ফিল্টার" style={{ width: 130 }} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">ফিল্টার: সব</option><option value="photo">ছবি</option>
              <option value="reel">রিলস</option><option value="video">ভিডিও</option><option value="news">খবর</option>
            </select>
          </div></div>
      </div>
      {shownPosts.length === 0 &&
        <Empty text={filter === 'all' ? 'এখনো কোনো পোস্ট নেই।' : 'এই বিভাগে এখনো কিছু নেই।'} />}
      {shownPosts.map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} onChange={load} />)}
    </>}
  </div>;
}

function Friends({ go, me }: any) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'requests' | 'suggestions' | 'your' | 'online'>('requests');
  const [showAll, setShowAll] = useState(false);
  const [fq, setFq] = useState('');
  const load = () => api('/friends').then(setData).catch(errMsg);
  useEffect(() => { load(); }, []);
  if (!data) return <Empty text="লোড হচ্ছে…" />;
  const onlineCount = data.online_count ?? (data.friends || []).filter((u: User) => u.online).length;
  const ago = (d?: string) => {
    if (!d) return '';
    const mins = Math.max(1, Math.floor((Date.now() - new Date(d.replace(' ', 'T') + 'Z').getTime()) / 60000));
    if (mins < 60) return bnNum(mins) + ' মিনিট';
    const h = Math.floor(mins / 60); if (h < 24) return bnNum(h) + ' ঘণ্টা';
    const days = Math.floor(h / 24); if (days < 7) return bnNum(days) + ' দিন';
    return bnNum(Math.floor(days / 7)) + ' সপ্তাহ';
  };
  const personRow = (u: any, actions: React.ReactNode) => (
    <div key={u.id} className="fb-friend-row">
      <span className="fb-friend-photo" onClick={() => go('profile', u.id)}><Avatar user={u} size={76} /></span>
      <div className="fb-friend-main">
        <b onClick={() => go('profile', u.id)}>{u.name}</b>
        <span className="fb-friend-mutual">
          {(u.mutual_avatars || []).slice(0, 2).map((a: any, i: number) => a.avatar_url
            ? <img key={i} src={a.avatar_url} alt="" /> : <span key={i} className="fb-friend-mutual-ph">{(a.name || '?').slice(0, 1)}</span>)}
          {(u.mutual_count || 0) > 0 ? `${bnNum(u.mutual_count)} জন অভিন্ন বন্ধু` : (u.online ? 'অনলাইন' : '')}
          {u.requested_at ? ` · ${ago(u.requested_at)}` : ''}</span>
        <span className="fb-friend-actions">{actions}</span>
      </div>
    </div>);
  const respond = async (id: number, action: string) => { try { await api('/friends/respond', 'POST', { user_id: id, action }); load(); } catch (e) { errMsg(e); } };
  const request = async (id: number) => { try { await api('/friends/request', 'POST', { user_id: id }); toast('অনুরোধ পাঠানো হয়েছে'); load(); } catch (e) { errMsg(e); } };
  const cleanRequests=(data.requests||[]).filter((u:any)=>u.id!==me?.id); const requests = showAll ? cleanRequests : cleanRequests.slice(0, 10);
  const cleanFriends=(data.friends||[]).filter((u:any)=>u.id!==me?.id); const yourList = tab === 'online' ? cleanFriends.filter((u: User) => u.online) : cleanFriends;
  return <div className="fb-friends-page">
    <div className="fb-friends-topbar">
      <button className="fb-friends-burger" aria-label="মেনু" onClick={() => go('menu')}><Icon name="menu" size={28} /></button>
      <h2>বন্ধু</h2>
      <button className="fb-friends-search" aria-label="খুঁজুন" onClick={() => go('search')}><Icon name="search" size={28} /></button>
    </div>
    <div className="fb-friends-pills">
      <button className={'fb-friends-pill' + (tab === 'online' ? ' active' : '')} onClick={() => setTab('online')}>
        <span className="fb-online-dot" />{bnNum(onlineCount)} অনলাইন</button>
      <button className={'fb-friends-pill' + (tab === 'suggestions' ? ' active' : '')} onClick={() => setTab('suggestions')}>প্রস্তাবিত</button>
      <button className={'fb-friends-pill' + (tab === 'your' ? ' active' : '')} onClick={() => setTab('your')}>আপনার বন্ধু</button>
    </div>
    <div className="fb-friends-searchbox"><input className="fbsearch-pill" placeholder="বন্ধু খুঁজুন" aria-label="বন্ধু খুঁজুন" value={fq} onChange={(e) => setFq(e.target.value)} /></div>
    {fq.trim() && <div className="fb-friends-section"><div className="fb-friends-head"><h3>খুঁজে পাওয়া</h3></div>
      {[...cleanFriends, ...(data.suggestions || []).filter((u: User) => u.id !== me?.id)]
        .filter((u: any, i: number, a: any[]) => a.findIndex((x) => x.id === u.id) === i)
        .filter((u: any) => (u.name || '').toLowerCase().includes(fq.trim().toLowerCase()))
        .map((u: User) => personRow(u, cleanFriends.some((f: any) => f.id === u.id)
          ? <button className="fb-friend-delete" onClick={() => go('messenger', u.id)}>বার্তা</button>
          : <button className="fb-friend-confirm" onClick={() => request(u.id)}>বন্ধু যোগ করুন</button>))}
      {![...cleanFriends, ...(data.suggestions || [])].some((u: any) => (u.name || '').toLowerCase().includes(fq.trim().toLowerCase()))
        && <p className="muted">কাউকে পাওয়া যায়নি।</p>}
    </div>}
    {tab === 'requests' && <div className="fb-friends-section">
      <div className="fb-friends-head"><h3>বন্ধুর অনুরোধ <span className="fb-friends-count">{bnNum(cleanRequests.length)}</span></h3>
        <button className="fb-friends-seeall" onClick={() => setShowAll(!showAll)}>{showAll ? 'কম দেখুন' : 'সব দেখুন'}</button></div>
      {cleanRequests.length === 0 && <p className="muted">কোনো অনুরোধ নেই।</p>}
      {requests.map((u: User) => personRow(u, <>
        <button className="fb-friend-confirm" onClick={() => respond(u.id, 'accept')}>নিশ্চিত করুন</button>
        <button className="fb-friend-delete" onClick={() => respond(u.id, 'reject')}>মুছুন</button></>))}
    </div>}
    {tab === 'requests' && (data.suggestions || []).filter((u: User) => u.id !== me?.id).length > 0 && <div className="fb-friends-section">
      <div className="fb-friends-head"><h3>আপনি যাদের চেনেন</h3></div>
      {(data.suggestions || []).filter((u: User) => u.id !== me?.id).slice(0, 10).map((u: User) => personRow(u,
        <button className="fb-friend-confirm" onClick={() => request(u.id)}>বন্ধু যোগ করুন</button>))}
    </div>}
    {tab === 'suggestions' && <div className="fb-friends-section">
      <div className="fb-friends-head"><h3>আপনি যাদের চেনেন</h3></div>
      {data.suggestions.filter((u: User) => u.id !== me?.id).length === 0 && <p className="muted">নতুন কেউ নেই এখন।</p>}
      {data.suggestions.filter((u: User) => u.id !== me?.id).map((u: User) => personRow(u,
        <button className="fb-friend-confirm" onClick={() => request(u.id)}>বন্ধু যোগ করুন</button>))}
    </div>}
    {tab === 'suggestions' && <FriendsExtra go={go} me={me} section="suggestions" />}
    {(tab === 'your' || tab === 'online') && <div className="fb-friends-section">
      <div className="fb-friends-head"><h3>{tab === 'online' ? 'অনলাইন বন্ধু' : 'আপনার বন্ধু'} ({bnNum(yourList.length)})</h3></div>
      {yourList.length === 0 && <p className="muted">{tab === 'online' ? 'এখন কোনো বন্ধু অনলাইন নেই।' : 'এখনো বন্ধু নেই।'}</p>}
      {yourList.map((u: User) => personRow(u, <>
        <button className="fb-friend-delete" onClick={() => go('messenger', u.id)}>বার্তা</button>
        <button className="fb-friend-delete" onClick={async () => { if (confirm('বন্ধু তালিকা থেকে সরাবেন?')) { await api('/friends/unfriend', 'POST', { user_id: u.id }); load(); } }}>আনফ্রেন্ড</button></>))}
    </div>}
    {(tab === 'your' || tab === 'online') && <FriendsExtra go={go} me={me} section="restricted" />}
  </div>;
}

function Messenger({ me, initialUser }: { me: User; initialUser?: number }) {
  const [convs, setConvs] = useState<any[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState('');
  const [cq, setCq] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const loadConvs = () => api('/conversations').then((r) => setConvs(r.conversations)).catch(errMsg);
  const loadMsgs = (cid: number) => api(`/conversations/${cid}/messages`).then((r) => setMsgs(r.messages)).catch(errMsg);
  useEffect(() => { loadConvs(); }, []);
  useEffect(() => {
    if (initialUser) api('/conversations', 'POST', { user_id: initialUser })
      .then((r) => { setActive(r.conversation_id); loadConvs(); }).catch(errMsg);
  }, [initialUser]);
  useEffect(() => { if (active) loadMsgs(active); }, [active]);
  useEffect(() => { boxRef.current?.scrollTo(0, 999999); }, [msgs]);
  useEffect(() => {
    const es = new EventSource('/api/messages/stream?token=' + encodeURIComponent(localStorage.getItem('js_token') || ''));
    es.addEventListener('message', (e: any) => {
      const m = JSON.parse(e.data);
      setMsgs((prev) => (m.conversation_id === active ? [...prev, m] : prev));
      loadConvs();
    });
    es.addEventListener('typing', (e: any) => {
      const t = JSON.parse(e.data);
      if (t.conversation_id === active) { setTyping(t.name + ' লিখছেন…'); setTimeout(() => setTyping(''), 2500); }
    });
    return () => es.close();
  }, [active]);
  const send = async () => {
    if (!text.trim() || !active) return;
    try { const r = await api(`/conversations/${active}/messages`, 'POST', { body: text }); setMsgs([...msgs, r.message]); setText(''); loadConvs(); }
    catch (e) { errMsg(e); }
  };
  const pickImg = async (file?: File) => {
    if (!file || !active) return;
    try { const up = await uploadFile(file);
      const r = await api(`/conversations/${active}/messages`, 'POST', { body: '', media_url: up.url, kind: 'image' });
      setMsgs([...msgs, r.message]); loadConvs();
    } catch (e) { errMsg(e); }
  };
  const shownConvs = convs.filter((c) => !cq || (c.other_name || c.title || '').toLowerCase().includes(cq.toLowerCase()));
  return <div className={'fb-messenger' + (active ? ' chat-open' : '')}><div className="card fb-msg-list"><div className="fb-section-head" style={{ padding: 0 }}><h2>চ্যাট</h2></div>
    <input className="fbsearch-pill" placeholder="মেসেঞ্জারে খুঁজুন…" value={cq} onChange={(e) => setCq(e.target.value)} style={{ margin: '8px 0' }} />
    <MessageRequests reload={loadConvs} />
    {convs.length === 0 && <p className="muted">কোনো কথোপকথন নেই। কারো প্রোফাইল থেকে "বার্তা" চাপুন।</p>}
    {shownConvs.map((c) => <div key={c.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
      onClick={() => setActive(c.id)}>
      {c.is_group ? <span className="avatar">👨‍👩‍👧</span> : <Avatar user={{ name: c.other_name, avatar_url: c.other_avatar }} size={44} />}
      <div style={{ flex: 1, minWidth: 0 }}><b>{c.is_group ? '👨‍👩‍👧 ' + (c.title || 'গ্রুপ চ্যাট') : c.other_name}</b>
        {c.archived ? <span className="pill">আর্কাইভ</span> : null}{c.muted ? <span className="pill">🔇 মিউট</span> : null}
        <div className="muted">{c.last_body || 'কথা শুরু করুন'}
        {!c.is_group && c.other_last_active ? ' · শেষ সক্রিয়: ' + new Date(c.other_last_active).toLocaleString('bn-BD') : ''}</div></div>
      {active === c.id && <span className="pill">খোলা আছে</span>}
    </div>)}
    <MessengerExtra me={me} active={active} setActive={setActive} reload={loadConvs} />
  </div>
    {active && <div className="card fb-msg-chat">
      <button className="fb-msg-back" onClick={() => setActive(null)}><Icon name="back" size={22} /> চ্যাট</button>
      {(() => { const c = convs.find((x) => x.id === active);
        return c && !c.is_group && c.other_id ? <div className="row" style={{ marginBottom: 8 }}>
          <b style={{ flex: 1, minWidth: 0 }}>{c.other_name}</b>
          <CallStartButtons user={{ id: c.other_id, name: c.other_name || 'ব্যবহারকারী' }} />
        </div> : null; })()}
      <div className="chatbox" ref={boxRef}>
        {msgs.length === 0 && <div className="empty">বার্তা পাঠিয়ে কথা শুরু করুন</div>}
        {msgs.map((m) => <div key={m.id} className={'msg' + (m.sender_id === me.id ? ' mine' : '')}>
          {m.reply_to_id ? <div className="muted">↩ উত্তরে</div> : null}
          <MessageBody4 m={m} />
          {m.reactions?.length ? <div>{m.reactions.map((r: any) => r.type + ' ' + r.c).join(' ')}</div> : null}
          <div className="muted" style={{ color: 'inherit', opacity: .75 }}>{m.sender_name} · {new Date(m.created_at + 'Z').toLocaleTimeString('bn-BD')}{m.edited ? ' · বদলানো' : ''}</div>
          <MessageActions msg={m} me={me} reload={() => active && loadMsgs(active)} />{' '}
          <MessageForward msg={m} convs={convs} /></div>)}
      </div>
      {typing && <div className="muted">{typing}</div>}
      <div className="row"><input placeholder="বার্তা লিখুন…" value={text}
        onChange={(e) => { setText(e.target.value); api(`/conversations/${active}/typing`, 'POST', {}).catch(() => {}); }}
        onKeyDown={(e) => e.key === 'Enter' && send()} />
        <label className="btn grey" title="ছবি পাঠান">🖼<input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickImg(e.target.files?.[0])} /></label>
        <button className="btn" onClick={send}>পাঠান</button></div>
      <MessengerTools active={active} onSent={(m: any) => { setMsgs((prev) => [...prev, m]); loadConvs(); }} />
      <p className="muted">বার্তা সাথে সাথে পৌঁছায় (real-time)। ভয়েস, স্টিকার, GIF, ফাইল ও গোপন বার্তা উপরের বোতামে। উপরে 📞/🎥 বোতামে অডিও/ভিডিও কল করা যায় — কিছু নেটওয়ার্কে কল নাও চলতে পারে (TURN সার্ভার লাগবে)।</p>
    </div>}
  </div>;
}

function GroupPageComposer({ me, groupId, pageId, label, onDone }: any) {
  const [open, setOpen] = useState(false);
  return <div className="card">
    <button className="btn" style={{ width: '100%' }} onClick={() => setOpen(true)}>{label}</button>
    {open && <FbComposer me={me} initial="post" groupId={groupId} pageId={pageId}
      onClose={() => setOpen(false)} onDone={() => { setOpen(false); onDone(); }} />}
  </div>;
}

function Groups({ me, go, groupId }: any) {
  const [groups, setGroups] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [gtab, setGtab] = useState<'yours' | 'discover' | 'invites' | 'create'>('yours');
  const [dismissed, setDismissed] = useState<number[]>([]);
  const [f, setF] = useState<any>({ name: '', description: '', privacy: 'public', privacy_level: 'public', rules: '', approval_required: false });
  const [privacySheet, setPrivacySheet] = useState(false);
  const [inviteIds, setInviteIds] = useState<number[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  useEffect(() => { if (me) api('/friends').then((r) => setFriends(r.friends || [])).catch(() => {}); }, []);
  const load = () => api('/groups').then((r) => setGroups(r.groups)).catch(errMsg);
  const open = (id: number) => api('/groups/' + id).then(setDetail).catch(errMsg);
  useEffect(() => { load(); if (groupId) open(groupId); }, []);
  const create = async () => { try { await api('/groups', 'POST', { ...f, invite_user_ids: inviteIds }); toast('গ্রুপ তৈরি হয়েছে ✅' + (inviteIds.length ? ' আমন্ত্রণ পাঠানো হয়েছে' : '')); setF({ name: '', description: '', privacy: 'public', privacy_level: 'public', rules: '', approval_required: false }); setInviteIds([]); setGtab('yours'); load(); } catch (e) { errMsg(e); } };
  const join = async (id: number) => { try { const r = await api(`/groups/${id}/join`, 'POST', {}); toast(r.joined ? 'যোগ দিয়েছেন ✅' : 'গ্রুপ ছেড়েছেন'); load(); if (detail) open(id); } catch (e) { errMsg(e); } };
  if (detail) return <div>
    <button className="btn small grey" onClick={() => setDetail(null)}>⬅ সব গ্রুপ</button>
    <div className="card" style={{ marginTop: 10 }}><h2>{detail.group.name}</h2>
      <p>{detail.group.description}</p>
      <div className="muted">মালিক: {detail.group.owner_name} · {detail.members.length} সদস্য · {detail.group.privacy === 'public' ? 'সবার জন্য' : 'ব্যক্তিগত'}</div>
      <button className="btn small" style={{ marginTop: 8 }} onClick={() => join(detail.group.id)}>{detail.group.joined ? 'গ্রুপ ছাড়ুন' : 'যোগ দিন'}</button>
      <div style={{ marginTop: 10 }}>{detail.members.map((m: any) => <span key={m.id} className="pill" style={{ marginRight: 4 }}>{m.name}{m.member_role && m.member_role !== 'member' ? ' (' + m.member_role + ')' : ''}</span>)}</div>
      {detail.group.rules && <p className="muted">📜 নিয়ম: {detail.group.rules}</p>}
      {detail.group.announcement && <p>📣 {detail.group.announcement}</p>}
    </div>
    <GroupExtra group={detail.group} me={me} reload={() => open(detail.group.id)} />
    {detail.group.joined && <GroupPageComposer me={me} groupId={detail.group.id}
      label="✍️ গ্রুপে পোস্ট করুন" onDone={() => open(detail.group.id)} />}
    {detail.posts.length === 0 && <Empty text="গ্রুপে এখনো পোস্ট নেই।" />}
    {detail.posts.map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} onChange={() => open(detail.group.id)} />)}
  </div>;
  const visibleGroups = groups.filter((g) => !dismissed.includes(g.id)
    && (gtab === 'discover' ? true : gtab === 'yours' ? g.joined : gtab === 'invites' ? g.invited : false));
  return <div className="fb-groups">
    <div className="card fb-groups-head">
      <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>গ্রুপ</h2>
        <span className="row" style={{ gap: 8 }}>
          <button className="topicon" aria-label="নতুন গ্রুপ তৈরি করুন" title="নতুন গ্রুপ তৈরি করুন" onClick={() => setGtab('create')}><Icon name="plusSquare" size={24} /></button>
          <button className="topicon" aria-label="খুঁজুন" onClick={() => go('search')}><Icon name="search" size={22} /></button>
          <button className="topicon" aria-label="সেটিংস" onClick={() => go('settings')}><Icon name="gear" size={22} /></button>
        </span></div>
      <div className="fb-profile-tabs fb-groups-tabs" role="tablist" aria-label="গ্রুপ" style={{ marginTop: 8 }}>
        {([['yours', 'আপনার গ্রুপ'], ['discover', 'খুঁজে নিন'], ['invites', 'আমন্ত্রণ']] as const).map(([tb, label]) => (
          <button key={tb} role="tab" aria-selected={gtab === tb} className={gtab === tb ? 'active' : ''} onClick={() => setGtab(tb)}>{label}</button>))}
      </div></div>
    {gtab === 'create' && <div className="card"><h3>নতুন গ্রুপ তৈরি করুন</h3>
      <label className="fb-fieldlabel">গ্রুপের নাম</label>
      <input placeholder="নতুন গ্রুপের নাম" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <button className="fb-privacyrow" onClick={() => setPrivacySheet(true)}>
        <span className="fbradio-ic">{f.privacy_level === 'public' ? '🌍' : f.privacy_level === 'hidden' ? '🙈' : '🔒'}</span>
        <span className="fbradio-main"><b>প্রাইভেসি বাছুন</b>
          <span className="muted">{f.privacy_level === 'public' ? 'সবার জন্য — সবাই দেখতে ও যোগ দিতে পারবেন'
            : f.privacy_level === 'hidden' ? 'লুকানো (Hidden) — শুধু সদস্যরা দেখতে পাবেন'
            : 'ব্যক্তিগত (Private) — যোগ দিতে অনুমোদন লাগবে'}</span></span>
        <span className="fbcomp-rowarrow">›</span>
      </button>
      {privacySheet && <PrivacySheet title="গ্রুপের প্রাইভেসি" value={f.privacy_level}
        options={[
          ['public', '🌍', 'সবার জন্য', 'সবাই গ্রুপ, সদস্য ও পোস্ট দেখতে পারবেন'],
          ['private', '🔒', 'ব্যক্তিগত (Private)', 'গ্রুপ খুঁজে পাওয়া যাবে, পোস্ট শুধু সদস্যরা দেখবেন'],
          ['hidden', '🙈', 'লুকানো (Hidden)', 'শুধু সদস্যরাই গ্রুপটি দেখতে পাবেন'],
        ]}
        onClose={() => setPrivacySheet(false)}
        onDone={(v) => { setF({ ...f, privacy_level: v, privacy: v }); setPrivacySheet(false); }} />}
      <label className="fb-fieldlabel">সদস্য ডাকুন (ঐচ্ছিক)</label>
      {friends.length === 0 && <p className="muted">ডাকার মতো বন্ধু নেই — পরে গ্রুপ থেকেও ডাকতে পারবেন।</p>}
      {friends.map((u) => (
        <label key={u.id} className="fbcomp-pickrow">
          <Avatar user={u} size={40} />
          <span style={{ flex: 1, minWidth: 0 }}><b>{u.name}</b></span>
          <input type="checkbox" style={{ width: 24, height: 24 }} checked={inviteIds.includes(u.id)}
            onChange={() => setInviteIds(inviteIds.includes(u.id)
              ? inviteIds.filter((x) => x !== u.id) : [...inviteIds, u.id])} />
        </label>))}
      <label className="fb-fieldlabel">গ্রুপ সম্পর্কে</label>
      <textarea placeholder="গ্রুপ সম্পর্কে" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <textarea placeholder="গ্রুপের নিয়ম (Rules)" value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} />
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.approval_required}
        onChange={(e) => setF({ ...f, approval_required: e.target.checked })} /> পোস্ট অনুমোদন লাগবে (content approval)</label>
      <button className="fb-bigblue" disabled={f.name.trim().length < 2} onClick={create}>গ্রুপ তৈরি করুন (Create)</button></div>}
    {gtab !== 'create' && visibleGroups.length === 0 &&
      <Empty text={gtab === 'yours' ? 'আপনি এখনো কোনো গ্রুপে যোগ দেননি।' : gtab === 'invites' ? 'কোনো গ্রুপ আমন্ত্রণ নেই।' : 'এখনো কোনো গ্রুপ নেই।'} />}
    {gtab !== 'create' && visibleGroups.map((g) => (
      <div key={g.id} className="card fb-group-card">
        {g.cover_url
          ? <img loading="lazy" className="fb-group-cover" src={g.cover_url} alt="" onClick={() => open(g.id)} />
          : <div className="fb-group-cover fb-group-cover-ph" onClick={() => open(g.id)}>👨‍👩‍👧</div>}
        <div className="fb-group-main">
          <h3 style={{ cursor: 'pointer', margin: '0 0 4px' }} onClick={() => open(g.id)}>{g.name}</h3>
          <p className="muted" style={{ margin: 0 }}>
            {g.privacy === 'public' ? '🌍 সবার জন্য' : '🔒 ব্যক্তিগত'} · {g.member_count} সদস্য
            {g.description ? ' · ' + g.description : ''}</p>
          <div className="fb-profile-actions" style={{ marginTop: 10 }}>
            <button className={'fb-pillbtn' + (g.joined ? '' : ' primary')} onClick={() => join(g.id)}>
              {g.joined ? 'যোগ দিয়েছেন ✓' : 'যোগ দিন'}</button>
            {!g.joined && <button className="fb-pillbtn" onClick={() => setDismissed([...dismissed, g.id])}>সরান</button>}
            {g.joined && <button className="fb-pillbtn" onClick={() => open(g.id)}>গ্রুপে যান</button>}
          </div>
        </div>
      </div>))}
  </div>;
}

function Pages({ me, go, pageId }: any) {
  const [pages, setPages] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [f, setF] = useState({ name: '', category: '', description: '', username: '' });
  const [step, setStep] = useState(0);
  const load = () => api('/pages').then((r) => setPages(r.pages)).catch(errMsg);
  const open = (id: number) => api('/pages/' + id).then(setDetail).catch(errMsg);
  useEffect(() => { load(); if (pageId) open(pageId); }, []);
  const create = async () => { try { const r = await api('/pages', 'POST', f); toast('পেজ তৈরি হয়েছে ✅'); setF({ name: '', category: '', description: '', username: '' }); setStep(0); load(); if (r.page?.id) open(r.page.id); } catch (e) { errMsg(e); } };
  const follow = async (id: number) => { try { const r = await api(`/pages/${id}/follow`, 'POST', {}); toast(r.following ? 'ফলো করেছেন ✅' : 'আনফলো'); load(); if (detail) open(id); } catch (e) { errMsg(e); } };
  if (detail) return <div>
    <button className="btn small grey" onClick={() => setDetail(null)}>⬅ সব পেজ</button>
    <div className="card" style={{ marginTop: 10 }}><h2>{detail.page.name}</h2>
      <p>{detail.page.description}</p>
      <div className="muted">{detail.page.category} · {detail.page.follower_count} ফলোয়ার · মালিক: {detail.page.owner_name}</div>
      <button className="btn small green" style={{ marginTop: 8 }} onClick={() => follow(detail.page.id)}>{detail.page.following ? 'আনফলো' : 'ফলো করুন'}</button>
      {detail.page.owner_id === me.id && <button className="btn small" style={{ marginTop: 8, marginLeft: 8 }}
        onClick={() => go('prodash', detail.page.id)}>📊 প্রফেশনাল ড্যাশবোর্ড</button>}
      {detail.page.username && <div className="muted">@{detail.page.username}</div>}
    </div>
    <PageExtra page={detail.page} me={me} reload={() => open(detail.page.id)} />
    {detail.page.owner_id === me.id && <GroupPageComposer me={me} pageId={detail.page.id}
      label="✍️ পেজে পোস্ট করুন" onDone={() => open(detail.page.id)} />}
    {detail.posts.length === 0 && <Empty text="পেজে এখনো পোস্ট নেই।" />}
    {detail.posts.map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} onChange={() => open(detail.page.id)} />)}
  </div>;
  return <div><div className="card"><h2>পেজ</h2>
    <div className="fb-steps" aria-hidden>{[0, 1, 2].map((i) =>
      <span key={i} className={step >= i ? 'on' : ''} />)}</div>
    {step === 0 && <div style={{ textAlign: 'center', padding: '10px 4px' }}>
      <div style={{ fontSize: 44 }}>🚩</div>
      <h3>নিজের পেজ বানান</h3>
      <p className="muted">ব্যবসা, সংবাদ, সংগঠন বা নিজের কাজের জন্য পেজ বানান — মানুষ ফলো করে আপনার পোস্ট পাবেন।</p>
      <button className="fb-bigblue" onClick={() => setStep(1)}>শুরু করুন (Get started)</button>
    </div>}
    {step === 1 && <div>
      <label className="fb-fieldlabel">পেজের নাম কী হবে?</label>
      <input placeholder="নতুন পেজের নাম" value={f.name} autoFocus
        onChange={(e) => setF({ ...f, name: e.target.value })} />
      <p className="muted">মানুষ এই নামেই পেজটি খুঁজে পাবেন।</p>
      <button className="fb-bigblue" disabled={f.name.trim().length < 2}
        onClick={() => setStep(2)}>পরের</button>
      <button className="fbconfirm-cancel" onClick={() => setStep(0)}>ফিরে যান</button>
    </div>}
    {step === 2 && <div>
      <label className="fb-fieldlabel">ক্যাটাগরি</label>
      <input placeholder="ক্যাটাগরি (যেমন: সংবাদ, ব্যবসা)" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
      <label className="fb-fieldlabel">পেজ ইউজারনেম (ঐচ্ছিক)</label>
      <input placeholder="পেজ ইউজারনেম (ঐচ্ছিক)" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
      <label className="fb-fieldlabel">পেজ সম্পর্কে</label>
      <textarea placeholder="পেজ সম্পর্কে" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <button className="fb-bigblue" disabled={f.name.trim().length < 2} onClick={create}>পেজ তৈরি করুন</button>
      <button className="fbconfirm-cancel" onClick={() => setStep(1)}>ফিরে যান</button>
    </div>}
    </div>
    {pages.length === 0 && <Empty text="এখনো কোনো পেজ নেই।" />}
    {pages.map((p) => <div key={p.id} className="card"><h3 style={{ cursor: 'pointer' }} onClick={() => open(p.id)}>{p.name}</h3>
      <p className="muted">{p.category} · {p.follower_count} ফলোয়ার</p>
      <div className="row"><button className="btn small grey" onClick={() => open(p.id)}>দেখুন</button>
      <button className="btn small green" onClick={() => follow(p.id)}>{p.following ? 'আনফলো' : 'ফলো করুন'}</button></div></div>)}
  </div>;
}

function Market({ me, go }: any) {
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any>(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState<any>({ title: '', description: '', price: '', category: '', location: '', image_url: '' });
  const [cat, setCat] = useState('সব');
  const [loc, setLoc] = useState('');
  const load = (term = '', category = cat, location = loc) => api('/products?q=' + encodeURIComponent(term)
      + '&category=' + encodeURIComponent(category) + (location ? '&location=' + encodeURIComponent(location) : ''))
    .then((r) => setProducts(r.products)).catch(errMsg);
  useEffect(() => { load(); if (me) api('/orders').then(setOrders).catch(() => {}); }, []);
  const pick = async (file?: File) => { if (file) { try { setF({ ...f, image_url: (await uploadFile(file)).url }); toast('ছবি আপলোড হয়েছে'); } catch (e) { errMsg(e); } } };
  const create = async () => { try { await api('/products', 'POST', { ...f, price: Number(f.price), quantity: f.quantity === '' || f.quantity == null ? undefined : Number(f.quantity) }); toast('পণ্য দেওয়া হয়েছে ✅'); load(); } catch (e) { errMsg(e); } };
  const order = async (id: number) => {
    const note = prompt('বিক্রেতাকে বার্তা (ঐচ্ছিক)') || '';
    try { const r = await api(`/products/${id}/order`, 'POST', { note }); toast(r.note); } catch (e) { errMsg(e); }
  };
  return <div className="fb-market"><div className="card fb-market-head"><h2>মার্কেটপ্লেস</h2>
    <div className="row"><input placeholder="পণ্য খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn small" onClick={() => load(q)}>খুঁজুন</button></div>
    <p className="muted">এখানে অর্ডার মানে বিক্রেতার কাছে জিজ্ঞাসা/অর্ডার রেকর্ড — কোনো টাকা কাটা হয় না। কথা বলে, দেখে-শুনে কিনুন।</p>
    <MarketLocationFilter me={me} onLocation={(l: string) => { setLoc(l); load(q, cat, l); }} />
    {me && <button className="btn small grey" style={{ marginTop: 8 }} onClick={() => go('orders')}>📦 আমার অর্ডার দেখুন</button>}</div>
    {me && <div className="fb-market-extra"><MarketExtra me={me} go={go} onCategory={(c: string) => { setCat(c); load(q, c); }} /></div>}
    {me && <div className="card fb-market-sell"><h3>পণ্য বিক্রি করুন</h3>
      <input placeholder="পণ্যের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="grid2"><input placeholder="দাম (টাকা) *" type="number" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
      <input placeholder="ক্যাটাগরি" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
      <input placeholder="এলাকা" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
      <div className="grid2">
        <input placeholder="🏪 দোকানের নাম (Shop name)" value={f.shop_name || ''} onChange={(e) => setF({ ...f, shop_name: e.target.value })} />
        <input placeholder="মজুত সংখ্যা (Quantity)" type="number" min="0" value={f.quantity ?? ''} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
      </div>
      <textarea placeholder="বিবরণ" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="row"><label className="btn grey">🖼 ছবি<input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
      <label className="btn grey">🎥 পণ্যের ভিডিও<input type="file" accept="video/*" style={{ display: 'none' }}
        onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return;
          try { setF({ ...f, video_url: (await uploadFile(file)).url }); toast('ভিডিও আপলোড হয়েছে'); } catch (err) { errMsg(err); } }} /></label>
      {f.video_url && <span className="pill">🎥 ভিডিও যুক্ত ✅</span>}
      <button className="btn" onClick={create}>পণ্য দিন</button></div></div>}
    {products.length === 0 && <div className="fb-market-empty"><Empty text={loc ? 'এই এলাকায় এখনো কোনো পণ্য নেই।' : 'এখনো কোনো পণ্য নেই।'} /></div>}
    <div className="grid2 fb-market-listings">{products.map((p) => (
      <ProductCard4 key={p.id} p={p} me={me} go={go}>
        {me && <ProductActions product={p} me={me} />}
      </ProductCard4>))}</div>
    {orders && (orders.mine.length > 0 || orders.received.length > 0) && <div className="card fb-market-orders"><h3>আমার অর্ডার</h3>
      {orders.mine.map((o: any) => <div key={o.id}>{o.product_title} — ৳{o.price} — অবস্থা: {o.status}</div>)}
      <h3>আমার কাছে আসা অর্ডার</h3>
      {orders.received.map((o: any) => <div key={o.id} className="row">{o.product_title} — {o.buyer_name} — {o.status}
        <button className="btn small green" onClick={async () => { await api('/orders/' + o.id, 'PATCH', { status: 'confirmed' }); toast('নিশ্চিত করা হয়েছে'); }}>নিশ্চিত করুন</button>
        <button className="btn small grey" onClick={async () => { await api('/orders/' + o.id, 'PATCH', { status: 'cancelled' }); toast('বাতিল'); }}>বাতিল</button></div>)}
    </div>}
  </div>;
}

function Events({ me }: any) {
  const [events, setEvents] = useState<any[]>([]);
  const empty = { title: '', description: '', location: '', date: '', time: '', endDate: '', endTime: '', cover_url: '', privacy: 'public' };
  const [f, setF] = useState<any>(empty);
  const [creating, setCreating] = useState(false);
  const [privacySheet, setPrivacySheet] = useState(false);
  const [discardSheet, setDiscardSheet] = useState(false);
  const load = () => api('/events').then((r) => setEvents(r.events)).catch(errMsg);
  useEffect(() => { load(); }, []);
  const dirty = !!(f.title || f.description || f.location || f.date || f.cover_url);
  const closeForm = () => { if (dirty) setDiscardSheet(true); else setCreating(false); };
  const create = async () => {
    try {
      await api('/events', 'POST', {
        title: f.title, description: f.description, location: f.location,
        starts_at: f.date + (f.time ? 'T' + f.time : 'T00:00'),
        ends_at: f.endDate ? f.endDate + (f.endTime ? 'T' + f.endTime : 'T23:59') : '',
        cover_url: f.cover_url, privacy: f.privacy,
      });
      toast('ইভেন্ট তৈরি হয়েছে ✅'); setF(empty); setCreating(false); load();
    } catch (e) { errMsg(e); }
  };
  const pickCover = async (file?: File) => {
    if (!file) return;
    try { const r = await uploadFile(file); setF({ ...f, cover_url: r.url }); toast('কভার ছবি যোগ হয়েছে ✅'); }
    catch (e) { errMsg(e); }
  };
  const rsvp = async (id: number, status: string) => { try { await api(`/events/${id}/rsvp`, 'POST', { status }); load(); } catch (e) { errMsg(e); } };
  const privacyLabel: Record<string, string> = {
    public: '🌍 সবার জন্য', friends: '👥 বন্ধুদের জন্য', private: '🔒 শুধু আমি' };
  return <div><div className="card"><h2>ইভেন্ট</h2>
    {me && !creating && <button className="fb-bigblue" onClick={() => setCreating(true)}>➕ ইভেন্ট তৈরি করুন</button>}
    {me && creating && <div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>নতুন ইভেন্ট</h3>
        <button className="fbsheet-x" aria-label="বন্ধ করুন" onClick={closeForm}>✕</button>
      </div>
      <label className="fb-create-cover" style={{ marginTop: 12 }}>
        {f.cover_url ? <img src={f.cover_url} alt="" />
          : <><span style={{ fontSize: 34 }}>🖼</span><span>কভার ছবি দিন</span></>}
        <input type="file" accept="image/*" style={{ display: 'none' }}
          onChange={(e) => { pickCover(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <label className="fb-fieldlabel">ইভেন্টের নাম *</label>
      <input placeholder="ইভেন্টের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="grid2">
        <div><label className="fb-fieldlabel">শুরুর তারিখ *</label>
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="fb-fieldlabel">শুরুর সময়</label>
          <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
        <div><label className="fb-fieldlabel">শেষের তারিখ</label>
          <input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></div>
        <div><label className="fb-fieldlabel">শেষের সময়</label>
          <input type="time" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></div>
      </div>
      <label className="fb-fieldlabel">জায়গা</label>
      <input placeholder="জায়গা" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
      <label className="fb-fieldlabel">বিবরণ</label>
      <textarea placeholder="বিবরণ" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <button className="fb-privacyrow" onClick={() => setPrivacySheet(true)}>
        <span className="fbradio-ic">👁</span>
        <span className="fbradio-main"><b>কে দেখতে পারবে?</b>
          <span className="muted">{privacyLabel[f.privacy]}</span></span>
        <span className="fbcomp-rowarrow">›</span>
      </button>
      {privacySheet && <PrivacySheet title="ইভেন্টের প্রাইভেসি" value={f.privacy}
        options={[
          ['public', '🌍', 'সবার জন্য', 'সবাই ইভেন্টটি দেখতে পাবেন'],
          ['friends', '👥', 'বন্ধুদের জন্য', 'শুধু বন্ধুরা দেখতে পাবেন'],
          ['private', '🔒', 'শুধু আমি', 'শুধু আপনি দেখতে পাবেন'],
        ]}
        onClose={() => setPrivacySheet(false)}
        onDone={(v) => { setF({ ...f, privacy: v }); setPrivacySheet(false); }} />}
      {discardSheet && <ConfirmSheet title="ড্রাফট ফেলে দেবেন?"
        body="লেখা তথ্য সেভ হয়নি — ফেলে দিলে আবার নতুন করে লিখতে হবে।"
        confirmLabel="ড্রাফট ফেলে দিন" cancelLabel="লেখা চালিয়ে যান"
        onClose={() => setDiscardSheet(false)}
        onConfirm={() => { setDiscardSheet(false); setF(empty); setCreating(false); }} />}
      <button className="fb-bigblue" disabled={f.title.trim().length < 2 || !f.date}
        onClick={create}>ইভেন্ট তৈরি করুন (Create)</button>
    </div>}
  </div>
    {events.length === 0 && <Empty text="এখনো কোনো ইভেন্ট নেই।" />}
    {events.map((e) => <div key={e.id} className="card">
      {e.cover_url && <img loading="lazy" src={e.cover_url} alt=""
        style={{ width: '100%', aspectRatio: '2.2/1', objectFit: 'cover', borderRadius: 12 }} />}
      <h3>{e.title}</h3>
      <div className="muted">🕐 {new Date(e.starts_at).toLocaleString('bn-BD')}
        {e.ends_at ? ' — ' + new Date(e.ends_at).toLocaleString('bn-BD') : ''}
        {e.location && ' · 📍' + e.location} · আয়োজক: {e.owner_name} · {e.going_count} জন যাচ্ছেন
        {e.privacy && e.privacy !== 'public' ? ' · ' + privacyLabel[e.privacy] : ''}</div>
      <p>{e.description}</p>
      {me && <div className="row">
        <button className={'btn small ' + (e.my_rsvp === 'going' ? 'green' : 'grey')} onClick={() => rsvp(e.id, 'going')}>✅ যাব</button>
        <button className={'btn small ' + (e.my_rsvp === 'interested' ? 'green' : 'grey')} onClick={() => rsvp(e.id, 'interested')}>⭐ আগ্রহী</button>
        <button className="btn small grey" onClick={() => rsvp(e.id, 'declined')}>যাব না</button>
      </div>}
      <div className="muted">⭐ {e.interested_count || 0} জন আগ্রহী</div>
      {me && <EventExtra event={e} me={me} reload={load} />}
    </div>)}
  </div>;
}

function Games({ me }: any) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [scores, setScores] = useState<any[]>([]);
  const state = useRef<any>(null);
  const loadScores = () => api('/games/scores').then((r) => setScores(r.scores)).catch(() => {});
  useEffect(() => { loadScores(); }, []);
  const start = () => {
    const cv = canvasRef.current!; const ctx = cv.getContext('2d')!;
    const cell = 16, n = 20;
    state.current = { snake: [[10, 10]], dir: [1, 0], food: [5, 5], score: 0, alive: true };
    setScore(0);
    const place = () => { state.current.food = [Math.floor(Math.random() * n), Math.floor(Math.random() * n)]; };
    const tick = () => {
      const s = state.current; if (!s?.alive) return;
      const head = [s.snake[0][0] + s.dir[0], s.snake[0][1] + s.dir[1]];
      if (head[0] < 0 || head[1] < 0 || head[0] >= n || head[1] >= n || s.snake.some((p: number[]) => p[0] === head[0] && p[1] === head[1])) {
        s.alive = false;
        toast('খেলা শেষ! স্কোর: ' + s.score);
        if (me) api('/games/scores', 'POST', { game: 'snake', score: s.score }).then(loadScores).catch(() => {});
        return;
      }
      s.snake.unshift(head);
      if (head[0] === s.food[0] && head[1] === s.food[1]) { s.score += 10; setScore(s.score); place(); }
      else s.snake.pop();
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 320, 320);
      ctx.fillStyle = '#e33'; ctx.fillRect(s.food[0] * cell, s.food[1] * cell, cell - 2, cell - 2);
      ctx.fillStyle = '#2c5'; s.snake.forEach((p: number[]) => ctx.fillRect(p[0] * cell, p[1] * cell, cell - 2, cell - 2));
      setTimeout(tick, 140);
    };
    tick();
  };
  const turn = (x: number, y: number) => { const s = state.current; if (s && !(s.dir[0] === -x && s.dir[1] === -y)) s.dir = [x, y]; };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') turn(0, -1); if (e.key === 'ArrowDown') turn(0, 1);
      if (e.key === 'ArrowLeft') turn(-1, 0); if (e.key === 'ArrowRight') turn(1, 0);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  return <div><div className="card"><h2>গেম — সাপ খেলা (Snake)</h2>
    <p className="muted">লাল খাবার খান, দেয়ালে বা নিজের গায়ে লাগলে শেষ। মোবাইলে নিচের বোতাম, কম্পিউটারে তীর চিহ্ন (arrow keys)।</p>
    <canvas ref={canvasRef} className="game" width={320} height={320} />
    <div className="row" style={{ marginTop: 8 }}><button className="btn" onClick={start}>▶ খেলা শুরু</button><b>স্কোর: {score}</b></div>
    <div style={{ textAlign: 'center', marginTop: 10 }}>
      <button className="btn grey" onClick={() => turn(0, -1)}>⬆</button><br />
      <button className="btn grey" onClick={() => turn(-1, 0)}>⬅</button>{' '}
      <button className="btn grey" onClick={() => turn(0, 1)}>⬇</button>{' '}
      <button className="btn grey" onClick={() => turn(1, 0)}>➡</button>
    </div></div>
    <div className="card"><h3>🏆 সেরা স্কোর</h3>
      {scores.length === 0 && <p className="muted">এখনো কেউ খেলেনি।</p>}
      {scores.map((s, i) => <div key={s.id}>{i + 1}. {s.user_name} — {s.score}</div>)}
    </div>
    <GamesExtra me={me} /></div>;
}

function Creator({ go }: any) {
  const [data, setData] = useState<any>(null);
  const [f, setF] = useState({ payout_method: '', payout_details: '' });
  const [amount, setAmount] = useState('');
  const load = () => api('/creator').then(setData).catch(errMsg);
  useEffect(() => { load(); }, []);
  if (!data) return <Empty text="লোড হচ্ছে…" />;
  const apply = async () => { try { const r = await api('/creator/apply', 'POST', f); toast(r.note); load(); } catch (e) { errMsg(e); } };
  const payout = async () => { try { const r = await api('/creator/payout', 'POST', { amount: Number(amount) }); toast(r.note); load(); } catch (e) { errMsg(e); } };
  return <div><div className="card"><h2>ক্রিয়েটর ড্যাশবোর্ড</h2>
    <button className="fb-bigblue" style={{ borderRadius: 999, marginTop: 0 }}
      onClick={() => go('prodash')}>📊 প্রফেশনাল ড্যাশবোর্ড (ইনসাইট ও আর্নিং)</button>
    <div className="grid2">
      <div>📝 পোস্ট: <b>{data.stats.posts}</b></div><div>🎥 ভিডিও/রিল: <b>{data.stats.videos}</b></div>
      <div>👁 মোট দেখা (views): <b>{data.stats.views}</b></div><div>❤️ রিঅ্যাকশন: <b>{data.stats.reactions}</b></div>
      <div>💬 মন্তব্য: <b>{data.stats.comments}</b></div><div>👥 ফলোয়ার: <b>{data.stats.followers}</b></div>
    </div></div>
    <div className="card"><h3>💰 আয় (মনিটাইজেশন)</h3>
      <p>যাচাই করা মোট আয়: <b>৳{data.verified_total}</b> · তোলার মতো ব্যালেন্স: <b>৳{data.balance}</b></p>
      <p className="muted">আয় শুধু যাচাই করা আসল রেকর্ড (বিজ্ঞাপন/পেমেন্টের প্রমাণ) থেকে যোগ হয় — শুরুতে ০। কোনো ভুয়া আয় দেখানো হয় না।</p>
      <h4>যোগ্যতার তালিকা</h4>
      {data.eligibility.map((e: any) => <div key={e.label}>{e.ok ? '✅' : '⬜'} {e.label} <span className="muted">({String(e.value)})</span></div>)}
      <h4>ক্রিয়েটর আবেদন / পেমেন্ট মাধ্যম</h4>
      {data.account && <p className="muted">অবস্থা: {data.account.status === 'approved' ? '✅ অনুমোদিত' : data.account.status === 'rejected' ? '❌ বাতিল' : '⏳ অপেক্ষায়'}</p>}
      <select value={f.payout_method} onChange={(e) => setF({ ...f, payout_method: e.target.value })}>
        <option value="">পেমেন্ট মাধ্যম বেছে নিন</option><option>বিকাশ (bKash)</option><option>নগদ (Nagad)</option><option>ব্যাংক অ্যাকাউন্ট</option></select>
      <input placeholder="নম্বর / অ্যাকাউন্ট তথ্য" value={f.payout_details} onChange={(e) => setF({ ...f, payout_details: e.target.value })} />
      <button className="btn" onClick={apply}>আবেদন জমা দিন</button>
      <h4>টাকা তোলার অনুরোধ</h4>
      <div className="row"><input placeholder="পরিমাণ (টাকা)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button className="btn green" onClick={payout}>অনুরোধ করুন</button></div>
      {data.payouts.map((p: any) => <div key={p.id}>৳{p.amount} — {p.status} — {new Date(p.created_at + 'Z').toLocaleDateString('bn-BD')}</div>)}
      <CreatorExtra />
      <CreatorPhase4 />
      <CreatorPanel5 />
      {data.earnings.length > 0 && <><h4>আয়ের রেকর্ড</h4>
        {data.earnings.map((e: any) => <div key={e.id}>৳{e.amount} — {e.source} — {e.verified ? '✅ যাচাই করা' : 'যাচাই হয়নি'}</div>)}</>}
    </div></div>;
}

function Ads() {
  const [data, setData] = useState<any>(null);
  const [f, setF] = useState({ name: '', objective: '', budget: '' });
  const [adF, setAdF] = useState<Record<number, any>>({});
  const load = () => api('/ads').then(setData).catch(errMsg);
  useEffect(() => { load(); }, []);
  if (!data) return <Empty text="লোড হচ্ছে…" />;
  const create = async () => { try { await api('/ads/campaigns', 'POST', { ...f, budget: Number(f.budget) }); toast('ক্যাম্পেইন তৈরি হয়েছে (খসড়া)'); load(); } catch (e) { errMsg(e); } };
  const setStatus = async (id: number, status: string) => { try { await api(`/ads/campaigns/${id}/status`, 'PATCH', { status }); load(); } catch (e) { errMsg(e); } };
  const addAd = async (id: number) => { try { await api(`/ads/campaigns/${id}/ads`, 'POST', adF[id] || {}); toast('বিজ্ঞাপন যোগ হয়েছে'); load(); } catch (e) { errMsg(e); } };
  return <div><div className="card"><h2>বিজ্ঞাপন</h2><p className="muted">{data.note}</p>
    <input placeholder="ক্যাম্পেইনের নাম" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
    <input placeholder="উদ্দেশ্য (যেমন: পেজে ফলোয়ার বাড়ানো)" value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })} />
    <input placeholder="বাজেট (টাকা)" type="number" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} />
    <button className="btn" onClick={create}>ক্যাম্পেইন তৈরি করুন</button></div>
    {data.campaigns.length === 0 && <Empty text="কোনো ক্যাম্পেইন নেই।" />}
    {data.campaigns.map((c: any) => <div key={c.id} className="card"><h3>{c.name}</h3>
      <div className="muted">{c.objective} · বাজেট ৳{c.budget} · অবস্থা: {c.status}</div>
      <div className="row" style={{ margin: '8px 0' }}>
        <button className="btn small green" onClick={() => setStatus(c.id, 'active')}>চালু করুন</button>
        <button className="btn small grey" onClick={() => setStatus(c.id, 'paused')}>বন্ধ রাখুন</button>
        <button className="btn small grey" onClick={() => setStatus(c.id, 'ended')}>শেষ করুন</button></div>
      {c.ads.map((a: any) => <div key={a.id} className="pill" style={{ marginRight: 4 }}>{a.headline}</div>)}
      <AdsExtra campaign={c} />
      <input placeholder="বিজ্ঞাপনের শিরোনাম" onChange={(e) => setAdF({ ...adF, [c.id]: { ...adF[c.id], headline: e.target.value } })} />
      <input placeholder="লিংক (ঐচ্ছিক)" onChange={(e) => setAdF({ ...adF, [c.id]: { ...adF[c.id], link_url: e.target.value } })} />
      <AdFields4 value={adF[c.id]} onChange={(v: any) => setAdF({ ...adF, [c.id]: v })} />
      <button className="btn small" onClick={() => addAd(c.id)}>বিজ্ঞাপন যোগ করুন</button>
      <AdsPacingInvoice campaign={c} />
    </div>)}
  </div>;
}

function Business({ go }: any) {
  const [data, setData] = useState<any>(null);
  const [name, setName] = useState('');
  const [pay, setPay] = useState<any>(null);
  const load = () => { api('/business').then(setData).catch(errMsg); api('/payments').then(setPay).catch(() => {}); };
  useEffect(() => { load(); }, []);
  if (!data) return <Empty text="লোড হচ্ছে…" />;
  const create = async () => { try { await api('/business', 'POST', { name }); toast('ব্যবসা তৈরি হয়েছে ✅'); load(); } catch (e) { errMsg(e); } };
  const testPay = async () => {
    try { const r = await api('/payments/intent', 'POST', { provider: 'bkash', amount: 100, purpose: 'test' }); toast(r.note); load(); }
    catch (e) { errMsg(e); }
  };
  return <div><div className="card"><h2>বিজনেস স্যুট</h2>
    <div className="row"><input placeholder="ব্যবসার নাম" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn" onClick={create}>তৈরি করুন</button></div>
    {data.businesses.map((b: any) => <div key={b.id}>🏢 {b.name}</div>)}
    <h3>আমার পেজ ({data.pages.length})</h3>
    {data.pages.map((p: any) => <div key={p.id} className="row">🚩 {p.name}
      <button className="btn small grey" onClick={() => go('pages', p.id)}>খুলুন</button></div>)}
    <h3>আমার পণ্য ({data.products.length})</h3>
    {data.products.map((p: any) => <div key={p.id}>🛒 {p.title} — ৳{p.price}</div>)}
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn small" onClick={() => go('ads')}>📣 বিজ্ঞাপন পরিচালনা</button>
      <button className="btn small grey" onClick={() => go('market')}>🛒 মার্কেটপ্লেস</button>
    </div></div>
    <BusinessInsights />
    <BusinessExtra go={go} />
    <BusinessPanel5 />
    {pay && <div className="card"><h3>💳 পেমেন্ট</h3><p className="muted">{pay.note}</p>
      <div>Stripe: {pay.configured.stripe ? '✅ যুক্ত' : '⬜ যুক্ত নেই (config required)'}</div>
      <div>bKash: {pay.configured.bkash ? '✅ যুক্ত' : '⬜ যুক্ত নেই (config required)'}</div>
      <button className="btn small grey" style={{ marginTop: 8 }} onClick={testPay}>পেমেন্ট পরীক্ষা করুন (টাকা কাটবে না)</button>
      {pay.transactions.map((t: any) => <div key={t.id} className="muted">{t.provider} ৳{t.amount} — {t.status}</div>)}
    </div>}
  </div>;
}

function Search({ me, go }: any) {
  const [q, setQ] = useState(() => {
    try { const seed = localStorage.getItem('js_search_seed') || '';
      localStorage.removeItem('js_search_seed'); return seed; } catch { return ''; }
  });
  const [type, setType] = useState('posts');
  const [editRecent, setEditRecent] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [suggested, setSuggested] = useState<any[]>([]);
  useEffect(() => { if (me) api('/friends').then((r) => setSuggested((r.suggestions || []).filter((u:any)=>u.id!==me.id).slice(0, 8))).catch(() => {}); }, [me]);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('js_recent_search') || '[]');
      const seen = new Set<string>();
      return (Array.isArray(raw) ? raw : []).filter((x: any) => {
        const k = String(x || '').trim().toLowerCase();
        if (!k || seen.has(k)) return false; seen.add(k); return true;
      }).slice(0, 10);
    } catch { return []; }
  });
  useEffect(() => {
    if (me) api('/search/history').then((r: any) => {
      const terms = (r.history || []).map((h: any) => h.term || h.query || h.q).filter(Boolean) as string[];
      setRecent((prev) => {
        const seen = new Set<string>(); const merged: string[] = [];
        for (const t of [...terms, ...prev]) {
          const k = t.trim().toLowerCase();
          if (k && !seen.has(k)) { seen.add(k); merged.push(t.trim()); }
        }
        return merged.slice(0, 10);
      });
    }).catch(() => {});
  }, [me]);
  const run = async (term?: string, typeOverride?: string) => {
    const t = (term ?? q).trim(); if (!t) return;
    setQ(t);
    const next = [t, ...recent.filter((x) => x.trim().toLowerCase() !== t.toLowerCase())].slice(0, 10);
    setRecent(next);
    try { localStorage.setItem('js_recent_search', JSON.stringify(next)); } catch {}
    try { setRes(await api(`/search?q=${encodeURIComponent(t)}&type=${typeOverride ?? type}`)); } catch (e) { errMsg(e); }
  };
  useEffect(() => { if (q.trim()) run(q); /* header search seed, once */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Filter tabs: our site first, external clearly labelled last.
  const chips: [string, string][] = [['posts', 'পোস্ট'], ['users', 'মানুষ'], ['reel', 'রিলস'],
    ['groups', 'গ্রুপ'], ['pages', 'পেজ'], ['groupposts', 'গ্রুপ পোস্ট'], ['events', 'ইভেন্ট'],
    ['all', 'সব'], ['photo', 'ছবি'], ['video', 'ভিডিও'], ['news', 'খবর'],
    ['services', '🛎 সেবা/বই'], ['external', '🌐 বাইরে']];
  return <div className="fb-search">
    <div className="fb-search-head">
      <button className="fb-search-back" aria-label="ফিরে যান" onClick={() => window.history.back()}>
        <Icon name="back" size={26} /></button>
      <form className="fb-search-field" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <Icon name="search" size={20} />
        <input autoFocus placeholder="Jago Simanta-এ খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()} aria-label="Jago Simanta-এ খুঁজুন" />
        {q && <button type="button" className="fb-search-clear" aria-label="মুছুন"
          onClick={() => { setQ(''); setRes(null); }}>✕</button>}
      </form>
    </div>
    {res && <div className="fb-search-chips fb-search-underline" role="tablist" aria-label="খোঁজের ধরন">
      {chips.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={type === v}
          className={'fb-chip' + (type === v ? ' active' : '')}
          onClick={() => { setType(v); if (q.trim()) run(q, v); }}>{label}</button>))}
    </div>}
    {!res && recent.length > 0 && <div className="fb-search-recent">
      <div className="row" style={{ justifyContent: 'space-between', padding: '4px 2px' }}>
        <b>সাম্প্রতিক</b>
        {editRecent
          ? <button className="linkbtn fb-search-edit" onClick={() => { setRecent([]); setEditRecent(false);
              try { localStorage.removeItem('js_recent_search'); } catch {}
              if (me) api('/search/history/clear', 'POST', {}).catch(() => {}); }}>সব মুছুন</button>
          : <button className="linkbtn fb-search-edit" onClick={() => setEditRecent(true)}>সম্পাদনা করুন</button>}</div>
      {recent.map((t) => (
        <div key={t} className="fb-search-recent-row">
          <button className="fb-search-recent-main" onClick={() => run(t)}>
            <span className="fb-search-recent-ic"><Icon name="clock" size={20} /></span>
            <b>{t}</b></button>
          <button className="fb-search-clear" aria-label="মুছুন" onClick={() => {
            const next = recent.filter((x) => x !== t); setRecent(next);
            try { localStorage.setItem('js_recent_search', JSON.stringify(next)); } catch {}
          }}>✕</button>
        </div>))}
    </div>}
    {!res && suggested.length > 0 && <div className="fb-search-suggested">
      <b style={{ display: 'block', padding: '10px 2px 6px' }}>যাদেরকে আপনি চিনতে পারেন</b>
      {suggested.filter((u:any)=>u.id!==me?.id).map((u: any) => (
        <div key={u.id} className="fb-search-person-wrap">
        <button className="fb-search-person" onClick={() => go('profile', u.id)}>
          <Avatar user={u} size={44} />
          <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}><b>{u.name}</b>
            {u.username && <span className="muted" style={{ display: 'block' }}>@{u.username}</span>}</span>
          </button>
        <button className="fb-friend-confirm fb-search-addfriend" onClick={async () => {
          try { await api('/friends/request', 'POST', { user_id: u.id }); toast('অনুরোধ পাঠানো হয়েছে');
            setSuggested((prev:any[])=>prev.filter((x:any)=>x.id!==u.id)); } catch (e) { errMsg(e); } }}>বন্ধু যোগ করুন</button>
        <button className="fb-search-suggest-clear" aria-label="প্রস্তাবিত থেকে সরান"
          onClick={() => setSuggested((prev:any[])=>prev.filter((x:any)=>x.id!==u.id))}>✕</button></div>))}
    </div>}
    {res && <>
      {(() => { const total = (res.users?.length || 0) + (res.posts?.length || 0) + (res.groups?.length || 0)
        + (res.pages?.length || 0) + (res.products?.length || 0) + (res.services?.length || 0)
        + (res.books?.length || 0) + (res.external_news?.length || 0) + (res.web_results?.length || 0)
        + (res.youtube_videos?.length || 0);
        return total === 0 && !res.fb_embed
          ? <Empty text="কিছু পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজুন।" /> : null; })()}
      {res.users?.length > 0 && <h3 className="fb-search-sechead">মানুষ</h3>}
      {(res.users || []).map((u: User) => <div key={'u' + u.id} className="card row"><Avatar user={u} />
        <b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('profile', u.id)}>{u.name}</b>
        <span className="muted">{u.followers} ফলোয়ার</span></div>)}
      {res.posts?.length > 0 && <h3 className="fb-search-sechead">পোস্ট ও খবর</h3>}
      {(res.posts || []).map((p: Post) => <PostCard key={p.id} post={p} me={me} go={go} />)}
      {res.groups?.length > 0 && <h3 className="fb-search-sechead">গ্রুপ</h3>}
      {(res.groups || []).map((g: any) => <div key={'g' + g.id} className="card">👨‍👩‍👧 <b style={{ cursor: 'pointer' }} onClick={() => go('groups', g.id)}>{g.name}</b>
        <div className="muted">{g.description}</div></div>)}
      {res.pages?.length > 0 && <h3 className="fb-search-sechead">পেজ</h3>}
      {(res.pages || []).map((p: any) => <div key={'p' + p.id} className="card">🚩 <b style={{ cursor: 'pointer' }} onClick={() => go('pages', p.id)}>{p.name}</b>
        <div className="muted">{p.category}</div></div>)}
      {res.events?.length > 0 && <h3 className="fb-search-sechead">ইভেন্ট</h3>}
      {(res.events || []).map((ev: any) => <div key={'ev' + ev.id} className="card">📅 <b style={{ cursor: 'pointer' }} onClick={() => go('events')}>{ev.title}</b>
        <div className="muted">{ev.location || ''} {ev.starts_at || ''}</div></div>)}
      {(res.products || []).map((p: any) => <div key={'pr' + p.id} className="card">🛒 <b>{p.title}</b> — ৳{p.price}
        <div className="muted">বিক্রেতা: {p.seller_name}</div></div>)}
      {(res.services?.length > 0 || res.tools?.length > 0) && <div className="card">
        <h3>🛎 সেবা ({res.services.length}টি)</h3>
        {(res.tools || []).map((t: any, i: number) => <button key={'t' + i} className="btn small grey"
          style={{ margin: '0 6px 6px 0' }} onClick={() => go(t.view || 'sebaghar')}>
          {t.icon} {t.name} ({t.count}টি)</button>)}
        {res.services.map((s: any) => <div key={'sv' + s.id} className="linkcard" style={{ marginBottom: 8 }}>
          <span style={{ fontSize: 26 }}>{s.icon}</span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <b style={{ cursor: 'pointer' }} onClick={() => go('sebaghar')}>{s.name}</b>
            <span className="muted" style={{ display: 'block' }}>{s.cat} · {s.badge}</span>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              {s.has_direct
                ? <a className="btn small green" href={s.direct_url} target="_blank" rel="noreferrer">🔗 সরাসরি সাইটে যান</a>
                : <span className="muted">সরাসরি অফিসিয়াল সাইট নেই — অ্যাপের ভেতরে সেবাটা খুলুন</span>}
              <button className="btn small" onClick={() => go('sebaghar')}>সেবা খুলুন</button>
              <a className="btn small grey" href={s.google_url} target="_blank" rel="noreferrer">🔎 গুগলে খুঁজুন</a>
            </span>
          </span></div>)}
      </div>}
      {res.books?.length > 0 && <div className="card"><h3>📚 বইঘরের বই ({res.books.length}টি)</h3>
        {res.books.map((b: any) => <div key={'bk' + b.id} className="linkcard" style={{ marginBottom: 8, cursor: 'pointer' }}
          onClick={() => go('bookhouse')}>
          <span style={{ fontSize: 26 }}>{b.icon || '📚'}</span>
          <span style={{ minWidth: 0 }}><b>{b.title}</b>
            <span className="muted" style={{ display: 'block' }}>{b.cat} · {b.chapters} অধ্যায়</span>
            <span className="muted" style={{ display: 'block' }}>{b.desc}</span></span></div>)}
      </div>}
      {(res.youtube_videos?.length > 0 || res.external_news?.length > 0 || res.web_results?.length > 0 || res.fb_embed) && <h3 style={{ margin: '16px 4px 4px' }}>🌐 বাইরে থেকে (লেবেলসহ)</h3>}
      {res.fb_embed && <div className="card"><span className="pill">📘 ফেসবুক থেকে</span>
        <iframe title="ফেসবুক ভিডিও/পোস্ট" src={res.fb_embed.embed_url} loading="lazy" allowFullScreen
          style={{ width: '100%', minHeight: res.fb_embed.kind === 'video' ? 300 : 420, border: 0, borderRadius: 10, marginTop: 6 }} />
        <a className="linkbtn" href={res.fb_embed.url} target="_blank" rel="noreferrer">ফেসবুকে খুলুন ↗</a></div>}
      {res.youtube_videos?.length > 0 && <div className="card"><h3>📺 ইউটিউব ভিডিও ({res.youtube_videos.length}টি)</h3>
        {res.youtube_videos.map((v: any) => <a key={v.video_id} className="linkcard" href={v.link}
          target="_blank" rel="noreferrer" style={{ marginBottom: 8 }}>
          {v.image && <img loading="lazy" src={v.image} alt="" />}
          <span style={{ minWidth: 0 }}><b>{v.title}</b>
            <span className="muted" style={{ display: 'block' }}>{v.channel}{v.duration ? ' · ' + v.duration : ''}{v.published ? ' · ' + v.published : ''}</span>
          </span></a>)}
        <p className="muted">ইউটিউবের ভিডিও — চাপ দিলে ইউটিউবে খুলবে। ফেসবুকের সবার ভিডিও সার্চ করা যায় না; আমাদের পেজের ভিডিও ভিডিও বিভাগে আসে।</p></div>}
      {res.external_news?.length > 0 && <div className="card"><h3>🌐 বাইরের খবর ({res.external_news.length}টি)</h3>
        {res.external_news.map((n: any, i: number) => <a key={i} className="linkcard" href={n.link}
          target="_blank" rel="noreferrer" style={{ marginBottom: 8 }}>
          {n.image && <img loading="lazy" src={n.image} alt="" />}
          <span style={{ minWidth: 0 }}><b>{n.title}</b>
            <span className="muted" style={{ display: 'block' }}>{n.source}{n.published_at ? ' · ' + n.published_at : ''}</span>
          </span></a>)}
        <p className="muted">বাইরের ওয়েবসাইটের খবর — চাপ দিলে মূল সাইটে যাবে।</p></div>}
      {res.web_results?.length > 0 && <div className="card"><h3>🔎 ওয়েব থেকে ({res.web_results.length}টি)</h3>
        {res.web_results.map((w: any, i: number) => <a key={i} className="linkcard" href={w.link}
          target="_blank" rel="noreferrer" style={{ marginBottom: 8 }}>
          {w.image && <img loading="lazy" src={w.image} alt="" />}
          <span style={{ minWidth: 0 }}><b>{w.title}</b>
            <span className="muted" style={{ display: 'block' }}>{w.site}</span>
            {w.snippet && <span className="muted" style={{ display: 'block' }}>{w.snippet}</span>}
          </span></a>)}
        <p className="muted">বাইরের ওয়েবসাইট — চাপ দিলে সরাসরি মূল সাইটে যাবে।</p></div>}
    </>}
  </div>;
}

function Notifications({ go, onViewed }: any) {
  const [items, setItems] = useState<any[] | null>(null);
  const [chip, setChip] = useState<'all' | 'unread'>('all');
  const [q, setQ] = useState('');
  const [menuId, setMenuId] = useState<number | null>(null);
  const [hiddenIds, setHiddenIds] = useState<number[]>([]);
  const load = () => api('/notifications').then((r) => setItems(r.notifications || [])).catch((e) => { setItems([]); errMsg(e); });
  // Badge clears as soon as the page is viewed (Facebook behaviour);
  // the loaded rows keep their unread highlight for this visit.
  useEffect(() => {
    let live = true;
    api('/notifications').then(async (r) => {
      if (!live) return;
      setItems(r.notifications || []);
      if ((r.unread || 0) > 0) { try { await api('/notifications/read', 'POST', {}); } catch {} }
      onViewed?.();
    }).catch((e) => { if (live) { setItems([]); errMsg(e); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const readAll = async () => { await api('/notifications/read', 'POST', {}); onViewed?.(); load(); };
  const badgeFor = (n: any) => n.type?.includes('comment') ? '💬'
    : n.type?.includes('react') || n.type?.includes('like') ? '👍'
    : n.type?.includes('friend') ? '👥'
    : n.type?.includes('follow') ? '➕'
    : n.type?.includes('message') ? '💌' : '🔔';
  const shown = (items || []).filter((n) => !hiddenIds.includes(n.id) && (chip === 'all' || !n.is_read)
    && (!q || String(n.text || '').toLowerCase().includes(q.toLowerCase())));
  const open = async (n: any) => {
    if (!n.is_read) { try { await api('/notifications/read', 'POST', { id: n.id }); } catch {} load(); }
    if (n.ref_id) go('post', n.ref_id);
  };
  return <div className="fb-notif">
    <div className="card fb-notif-head">
      <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>নোটিফিকেশন</h2></div>
      <div className="fb-chips" style={{ padding: '10px 0 0', border: 0 }}>
        <button className={'fb-chip' + (chip === 'all' ? ' active' : '')} onClick={() => setChip('all')}>সব</button>
        <button className={'fb-chip' + (chip === 'unread' ? ' active' : '')} onClick={() => setChip('unread')}>না-পড়া</button>
        <button className="fb-chip" style={{ marginLeft: 'auto' }} onClick={readAll}>সব পড়া হয়েছে</button>
      </div>
    </div>
    {items === null && <Empty text="লোড হচ্ছে…" />}
    {items !== null && shown.length === 0 && <Empty text={q ? 'খুঁজে কোনো নোটিফিকেশন পাওয়া যায়নি।' : chip === 'unread' ? 'না-পড়া কোনো নোটিফিকেশন নেই।' : 'কোনো নোটিফিকেশন নেই।'} />}
    {shown.length > 0 && <div className="card fb-notif-list">
      {(['new', 'earlier'] as const).map((sec) => {
        const rows = shown.filter((n) => sec === 'new'
          ? (!n.is_read || Date.now() - new Date(String(n.created_at).replace(' ', 'T') + 'Z').getTime() < 86400000)
          : (n.is_read && Date.now() - new Date(String(n.created_at).replace(' ', 'T') + 'Z').getTime() >= 86400000));
        if (!rows.length) return null;
        return <div key={sec}><h3 className="fb-notif-sechead">{sec === 'new' ? 'নতুন' : 'আগের'}</h3>
      {rows.map((n) => (
        <div key={n.id} className={'fb-notif-row' + (n.is_read ? '' : ' unread')} onClick={() => open(n)}>
          <span className="fb-notif-avatar">
            {n.actor_avatar ? <img loading="lazy" src={n.actor_avatar} alt="" />
              : <span className="fb-notif-ph">{(n.actor_name || '🔔').slice(0, 1)}</span>}
            <span className="fb-notif-badge">{badgeFor(n)}</span>
          </span>
          <span className="fb-notif-main">
            <span>{n.actor_name ? <><b>{n.actor_name}</b>{' '}</> : null}{n.text}</span>
            <span className="muted" style={{ display: 'block', fontSize: 13 }}>
              {relTime(n.created_at)}</span>
          </span>
          {!n.is_read && <span className="fb-notif-dot" aria-label="না-পড়া" />}
          <button className="fb-headbtn" aria-label="আরও অপশন" aria-expanded={menuId === n.id}
            onClick={(e) => { e.stopPropagation(); setMenuId(menuId === n.id ? null : n.id); }}>
            <Icon name="dots" size={22} /></button>
          {menuId === n.id && <div className="fb-notif-menu" onClick={(e) => e.stopPropagation()}>
            <button onClick={async () => { setMenuId(null); try { await api('/notifications/read', 'POST', { id: n.id }); } catch {} load(); }}>পড়া হয়েছে বলে চিহ্ন দিন</button>
            <button onClick={() => { setMenuId(null); setHiddenIds([...hiddenIds, n.id]); toast('নোটিফিকেশন লুকানো হয়েছে'); }}>এই নোটিফিকেশন লুকান</button>
            <button onClick={() => { setMenuId(null); go('settings', undefined, 'notifications'); }}>নোটিফিকেশন সেটিংস</button>
          </div>}
        </div>))}</div>;
      })}
    </div>}
  </div>;
}

function AiAssistant() {
  const [q, setQ] = useState('');
  const [chat, setChat] = useState<{ role: string; text: string }[]>([
    { role: 'ai', text: 'আসসালামু আলাইকুম! আমি জাগো সীমান্ত সহকারী। অ্যাপ ব্যবহার, খবর, পোস্ট নিয়ে প্রশ্ন করুন।' }]);
  const ask = async () => {
    if (!q.trim()) return;
    const question = q; setQ('');
    setChat((c) => [...c, { role: 'me', text: question }]);
    try {
      const r = await api('/ai', 'POST', { question });
      setChat((c) => [...c, { role: 'ai', text: r.answer + '\n(' + r.note + ')' }]);
    } catch (e) { errMsg(e); }
  };
  return <div className="card"><h2>জাগো সীমান্ত AI</h2>
    <div className="chatbox">{chat.map((m, i) => (
      <div key={i} className={'msg' + (m.role === 'me' ? ' mine' : '')} style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>))}</div>
    <div className="row"><input placeholder="প্রশ্ন লিখুন…" value={q} onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && ask()} /><button className="btn" onClick={ask}>জিজ্ঞেস করুন</button></div>
    <p className="muted">AI উত্তর সবসময় সঠিক নাও হতে পারে — গুরুত্বপূর্ণ তথ্য যাচাই করে নিন।</p>
  </div>;
}

function Support({ me }: any) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [f, setF] = useState({ subject: '', body: '' });
  const [reply, setReply] = useState<Record<number, string>>({});
  const load = () => api('/support').then((r) => setTickets(r.tickets)).catch(errMsg);
  useEffect(() => { load(); }, []);
  const create = async () => { try { await api('/support', 'POST', f); toast('টিকিট পাঠানো হয়েছে ✅'); setF({ subject: '', body: '' }); load(); } catch (e) { errMsg(e); } };
  const sendReply = async (id: number) => { try { await api(`/support/${id}/reply`, 'POST', { body: reply[id] }); load(); } catch (e) { errMsg(e); } };
  const close = async (id: number) => { try { await api(`/support/${id}/close`, 'POST', {}); load(); } catch (e) { errMsg(e); } };
  return <div><div className="card"><h2>সাপোর্ট ও সাহায্য কেন্দ্র</h2>
    <details><summary>খবর কীভাবে আপলোড করব?</summary><p className="muted">নিচের বারে "খবর" → "➕ আপলোড" → শিরোনাম, ক্যাটাগরি, জায়গা, বিস্তারিত, ছবি দিয়ে প্রকাশ করুন।</p></details>
    <details><summary>রিলস কোথায় যাবে?</summary><p className="muted">রিল শুধু রিলস বিভাগেই দেখায়, খবরে খবরই — প্রতিটা বিভাগে শুধু সেই বিভাগের জিনিস।</p></details>
    <details><summary>আয়/টাকা কবে পাব?</summary><p className="muted">আয় শুধু যাচাই করা আসল রেকর্ড থেকে হয়। পেমেন্ট মাধ্যম যুক্ত না হওয়া পর্যন্ত টাকা লেনদেন হয় না।</p></details>
    <SupportExtra />
    <h3>টিকিট পাঠান</h3>
    <input placeholder="বিষয়" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
    <textarea placeholder="সমস্যা বিস্তারিত লিখুন…" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
    <button className="btn" onClick={create}>টিকিট পাঠান</button></div>
    {tickets.length === 0 && <Empty text="কোনো টিকিট নেই।" />}
    {tickets.map((t) => <div key={t.id} className="card"><b>{t.subject}</b>
      <span className="pill" style={{ marginLeft: 6 }}>{t.status === 'open' ? 'খোলা' : t.status === 'answered' ? 'উত্তর এসেছে' : 'বন্ধ'}</span>
      <p>{t.body}</p>
      {t.replies.map((r: any) => <div key={r.id} style={{ marginLeft: 14 }}><b>{r.author_name}:</b> {r.body}</div>)}
      {t.status !== 'closed' && <div className="row" style={{ marginTop: 8 }}>
        <input placeholder="উত্তর লিখুন…" value={reply[t.id] || ''} onChange={(e) => setReply({ ...reply, [t.id]: e.target.value })} />
        <button className="btn small" onClick={() => sendReply(t.id)}>পাঠান</button>
        <button className="btn small grey" onClick={() => close(t.id)}>বন্ধ করুন</button></div>}
    </div>)}
  </div>;
}

function RecycleBin() {
  const [posts, setPosts] = useState<any[] | null>(null);
  const load = () => api('/recycle').then((r) => setPosts(r.posts || [])).catch((e) => { errMsg(e); setPosts([]); });
  useEffect(() => { load(); }, []);
  const restore = async (id: number) => {
    try { await api('/recycle/' + id + '/restore', 'POST', {}); toast('পোস্ট ফেরত আনা হয়েছে ✅'); load(); }
    catch (e) { errMsg(e); }
  };
  if (posts === null) return <p className="muted">লোড হচ্ছে…</p>;
  if (!posts.length) return <p className="muted">রিসাইকেল বিন খালি — মুছে ফেলা পোস্ট এখানে থাকবে, ফেরত আনা যাবে।</p>;
  return <div>{posts.map((p) => (
    <div key={p.id} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
      {p.media_url && p.media_kind !== 'video' &&
        <img src={p.media_url} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 9 }} />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{p.headline || p.title || (p.body || p.description || 'পোস্ট').slice(0, 60)}</b>
        <span className="muted" style={{ display: 'block' }}>{relTimeLabel(p.created_at)}</span>
      </span>
      <button className="btn small" onClick={() => restore(p.id)}>ফেরত আনুন</button>
    </div>))}</div>;
}
const relTimeLabel = (iso: string) => {
  try { return new Date(String(iso).replace(' ', 'T') + 'Z').toLocaleString('bn-BD'); }
  catch { return iso; }
};

/* Profile settings = owner Facebook screenshots 2026-12-24 (own profile
   three-dot): back + centred "Profile settings" + own avatar top-right;
   sections Profile mode / Content / Sharing / Privacy with thin outline
   icon rows in exact order. Every row opens a real screen or an honest
   pending note; brand navy/gold is the only colour difference. */
function ProfileSettings({ me, setMe, go }: any) {
  const [sub, setSub] = useState<string | null>(null);
  const [proOpen, setProOpen] = useState(false);
  const [myPosts, setMyPosts] = useState<any[] | null>(null);
  const profileUrl = window.location.origin + '/users/' + me.id;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(profileUrl); toast('প্রোফাইলের লিংক কপি হয়েছে ✅'); }
    catch { toast(profileUrl); }
  };
  const shareProfile = async () => {
    const data = { title: me.name + ' — Jago Simanta', text: me.name + ' — Jago Simanta', url: profileUrl };
    try {
      if ((navigator as any).share) await (navigator as any).share(data);
      else await copyLink();
    } catch {}
  };
  const head = (title: string, onBack: () => void) => (
    <div className="fb-settings-topbar">
      <button className="fb-settings-back" aria-label="ফিরে যান" onClick={onBack}>
        <Icon name="back" size={24} /></button>
      <h2>{title}</h2>
      <span className="fb-profilesettings-avatar" title={me.name}><Avatar user={me} size={34} /></span>
    </div>
  );
  const subHead = (title: string) => head(title, () => setSub(null));
  const pending = (title: string, body: string) => (<>
    {subHead(title)}
    <div className="card"><p style={{ marginTop: 0 }}>{body}</p>
      <p className="muted">এই সুবিধাটি এখনো চালু হয়নি — পরে আসবে। ভুয়া কিছু দেখানো হচ্ছে না।</p>
    </div></>);
  if (sub) return <div className="fb-settings">
    {sub === 'promode' && <>{subHead('প্রফেশনাল মোড চালু করুন')}
      {me.pro_mode
        ? <div className="card"><p style={{ marginTop: 0 }}>✅ প্রফেশনাল মোড চালু আছে।</p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => go('prodash')}>প্রফেশনাল ড্যাশবোর্ডে যান</button>
              <button className="btn grey" onClick={async () => {
                try { const r = await api('/pro-mode', 'POST', { on: false });
                  toast(r.note || 'প্রফেশনাল মোড বন্ধ হয়েছে'); setMe({ ...me, pro_mode: false }); }
                catch (e) { errMsg(e); } }}>প্রফেশনাল মোড বন্ধ করুন</button>
            </div></div>
        : <div className="card"><p style={{ marginTop: 0 }}>
            প্রোফাইলটাই ক্রিয়েটর প্রোফাইল হবে — ফলো, ইনসাইট ও আর্নিংয়ের সুযোগ আসবে।</p>
            <button className="btn" onClick={() => setProOpen(true)}>চালু করুন</button></div>}
      {proOpen && <ProModeBenefits me={me} go={go} onClose={() => setProOpen(false)}
        onChanged={() => setMe({ ...me, pro_mode: true })} />}</>}
    {sub === 'verified' && (me.verified
      ? <>{subHead('আপনার প্রোফাইল যাচাই করা দেখান')}
          <div className="card"><p style={{ marginTop: 0 }}>
            ✅ আপনার প্রোফাইল যাচাই করা — নামের পাশে ✔️ ব্যাজ দেখায়।</p>
            <p><b>{me.name}</b> <span title="যাচাই করা">✔️</span></p></div></>
      : pending('আপনার প্রোফাইল যাচাই করা দেখান',
          'যাচাইকরণ ব্যাজের জন্য পরিচয় যাচাই ও পেমেন্ট ব্যবস্থা লাগবে — এখনো যুক্ত হয়নি। ব্যাজ পেলে নামের পাশে ✔️ দেখাবে।'))}
    {sub === 'status' && <>{subHead('প্রোফাইলের অবস্থা')}
      <div className="card">
        <p style={{ marginTop: 0 }}>✅ আপনার অ্যাকাউন্ট সক্রিয় আছে — কোনো সীমাবদ্ধতা নেই।</p>
        <div className="fb-detail-row"><span className="fb-detail-ic">👤</span>
          <span>{me.name}{me.username ? ' · @' + me.username : ''}</span></div>
        <div className="fb-detail-row"><span className="fb-detail-ic">⭐</span>
          <span>{me.pro_mode ? 'প্রফেশনাল মোড চালু' : 'প্রফেশনাল মোড বন্ধ'}</span></div>
        <div className="fb-detail-row"><span className="fb-detail-ic">✔️</span>
          <span>{me.verified ? 'প্রোফাইল যাচাই করা' : 'প্রোফাইল এখনো যাচাই করা নয়'}</span></div>
        <div className="fb-detail-row"><span className="fb-detail-ic">🌍</span>
          <span>{me.visibility === 'public' ? 'প্রোফাইল সবাই দেখতে পায়'
            : me.visibility === 'friends' ? 'প্রোফাইল শুধু বন্ধুরা দেখে' : 'প্রোফাইল শুধু আপনি দেখেন'}</span></div>
      </div></>}
    {sub === 'review' && <>{subHead('পোস্ট ও ট্যাগ পর্যালোচনা করুন')}
      <div className="card">
        <p style={{ marginTop: 0 }}>আপনার নিজের পোস্টগুলো দেখুন, চাইলে খুলে বদলান বা মুছুন।
          ট্যাগ করা পোস্ট কারা দেখতে পারবে তা ট্যাগিং সেটিংসে ঠিক করা যায়।</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn small" onClick={async () => {
            try { const r = await api('/users/' + me.id); setMyPosts(r.posts || []); }
            catch (e) { errMsg(e); } }}>আমার পোস্ট দেখুন</button>
          <button className="btn small grey" onClick={() => go('settings', undefined, 'tagging')}>
            প্রোফাইল ও ট্যাগিং সেটিংস</button>
        </div>
        {myPosts && (myPosts.length === 0
          ? <p className="muted">এখনো কোনো পোস্ট নেই।</p>
          : myPosts.map((p: any) => (
            <button key={p.id} className="fb-setrow" onClick={() => go('post', p.id)}>
              <Icon name="postcard" size={24} />
              <span className="fb-setrow-main">{p.headline || p.title || (p.body || 'পোস্ট').slice(0, 60)}</span>
            </button>)))}
      </div></>}
    {sub === 'shareprofile' && <>{subHead('প্রোফাইল শেয়ার করুন')}
      <div className="card">
        <p style={{ marginTop: 0, wordBreak: 'break-all' }}>{profileUrl}</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn" onClick={shareProfile}>শেয়ার করুন</button>
          <button className="btn grey" onClick={copyLink}>প্রোফাইলের লিংক কপি করুন</button>
        </div>
      </div>
      <ShareCard userId={me.id} /></>}
    {sub === 'viewas' && <>{subHead('অন্যের চোখে দেখুন')}
      <div className="card">
        <p className="muted" style={{ marginTop: 0 }}>
          অন্য মানুষ আপনার প্রোফাইলে যা দেখতে পান তার নমুনা — আপনার দৃশ্যমানতা অনুযায়ী।</p>
        <div className="row"><Avatar user={me} size={56} />
          <span><b style={{ display: 'block', fontSize: 18 }}>{me.name} {me.verified && '✔️'}</b>
            <span className="muted">{me.followers} ফলোয়ার · {me.friends} বন্ধু</span></span></div>
        {me.bio && <p>{me.bio}</p>}
        <p>{me.visibility === 'public' ? '🌍 সবাই আপনার প্রোফাইল ও পাবলিক পোস্ট দেখতে পান।'
          : me.visibility === 'friends' ? '👥 শুধু বন্ধুরাই আপনার প্রোফাইল ও পোস্ট দেখতে পান।'
          : '🔒 আপনার প্রোফাইল শুধু আপনি দেখেন — অন্যরা কিছুই দেখতে পান না।'}</p>
        <button className="btn" onClick={() => go('profile', me.id)}>প্রোফাইলে যান</button>
      </div></>}
  </div>;
  /* Exact section/row order from the owner's Facebook screenshots. */
  const sections: [string, [string, string, () => void][]][] = [
    ['প্রোফাইল মোড', [
      ['promode', 'প্রফেশনাল মোড চালু করুন', () => setSub('promode')],
      ['one', 'আপনার প্রোফাইল যাচাই করা দেখান', () => setSub('verified')],
      ['shield', 'প্রোফাইলের অবস্থা', () => setSub('status')],
    ]],
    ['কনটেন্ট', [
      ['highlight', 'হাইলাইট যোগ করুন', () => go('stories')],
      ['activity', 'কার্যকলাপের লগ', () => go('settings', undefined, 'activitylog')],
      ['archive', 'আর্কাইভ', () => go('stories')],
      ['review', 'পোস্ট ও ট্যাগ পর্যালোচনা করুন', () => setSub('review')],
      ['search', 'খুঁজুন', () => go('search')],
    ]],
    ['শেয়ারিং', [
      ['link', 'প্রোফাইলের লিংক কপি করুন', copyLink],
      ['share', 'প্রোফাইল শেয়ার করুন', () => setSub('shareprofile')],
    ]],
    ['প্রাইভেসি', [
      ['userGear', 'প্রোফাইল ও ট্যাগিং সেটিংস', () => go('settings', undefined, 'tagging')],
      ['shield', 'প্রোফাইল লক করুন', () => go('settings', undefined, 'profilelocking')],
      ['followers', 'ফলো সেটিংস', () => go('settings', undefined, 'followers')],
      ['lock', 'প্রাইভেসি সেন্টার', () => go('settings', undefined, 'privacycentre')],
      ['eye', 'অন্যের চোখে দেখুন', () => setSub('viewas')],
    ]],
  ];
  return <div className="fb-settings">
    {head('প্রোফাইল সেটিংস', () => window.history.back())}
    {sections.map(([g, rows]) => (
      <section key={g} className="fb-setsection">
        <h3 className="fb-setgroup">{g}</h3>
        {rows.map(([icon, label, onClick]) => (
          <button key={label} className="fb-setrow" onClick={onClick}>
            <Icon name={icon} size={24} />
            <span className="fb-setrow-main">{label}</span>
          </button>))}
      </section>))}
  </div>;
}


/* Notification settings: separate page, per-type Push/Email/SMS.
   Push prefs save to server; Email/SMS channels are honest local prefs
   until mail/SMS sending is configured on the server. No security items. */
function NotifSettings() {
  const types: [string, string][] = [['reaction', 'রিঅ্যাকশন'], ['comment', 'মন্তব্য'],
    ['follow', 'ফলো'], ['message', 'মেসেজ'], ['friend', 'বন্ধু অনুরোধ'],
    ['event', 'ইভেন্ট'], ['order', 'অর্ডার'], ['news', 'খবর']];
  const [prefs, setPrefs] = useState<any>(null);
  const [channels, setChannels] = useState<any>(() => {
    try { return JSON.parse(localStorage.getItem('js_notif_channels') || '{}'); } catch { return {}; }
  });
  useEffect(() => { api('/account/notif-prefs').then((r: any) => setPrefs(r.prefs || r)).catch(() => setPrefs({})); }, []);
  const setCh = (k: string, ch: string, v: boolean) => {
    const next = { ...channels, [k + '_' + ch]: v }; setChannels(next);
    try { localStorage.setItem('js_notif_channels', JSON.stringify(next)); } catch {}
  };
  if (!prefs) return <Empty text="লোড হচ্ছে…" />;
  return <div className="card fb-notif-settings">
    <p className="muted" style={{ marginTop: 0 }}>কোন ধরনের নোটিফিকেশন কোথায় পাবেন বেছে নিন।
      পুশ এই অ্যাপে আসবে; ইমেইল/SMS পাঠানোর ব্যবস্থা সার্ভারে যুক্ত হলে সেই পছন্দ অনুযায়ী যাবে।</p>
    {types.map(([k, label]) => (
      <div key={k} className="fb-notif-type">
        <b>{label}</b>
        <div className="fb-switchrow"><span style={{ flex: 1 }}>পুশ (Push)</span>
          <FbSwitch on={!!prefs[k]} label={label + ' পুশ'}
            onChange={async (v) => { const next = { ...prefs, [k]: v }; setPrefs(next);
              try { await api('/account/notif-prefs', 'PUT', { prefs: next }); } catch (e) { errMsg(e); } }} /></div>
        <div className="fb-switchrow"><span style={{ flex: 1 }}>ইমেইল (Email)</span>
          <FbSwitch on={!!channels[k + '_email']} label={label + ' ইমেইল'}
            onChange={(v) => setCh(k, 'email', v)} /></div>
        <div className="fb-switchrow"><span style={{ flex: 1 }}>SMS</span>
          <FbSwitch on={!!channels[k + '_sms']} label={label + ' SMS'}
            onChange={(v) => setCh(k, 'sms', v)} /></div>
      </div>))}
  </div>;
}

function FontSizeSetting() {
  const [size, setSize] = useState(() => localStorage.getItem('js_font_size') || 'normal');
  const apply = (v: string) => {
    setSize(v);
    try { localStorage.setItem('js_font_size', v); } catch {}
    document.documentElement.style.fontSize = v === 'large' ? '18px' : v === 'small' ? '14px' : '16px';
    toast('লেখার আকার সেভ হয়েছে ✅');
  };
  return <div className="card">
    <h3 style={{ marginTop: 0 }}>লেখার আকার</h3>
    {([['small', 'ছোট'], ['normal', 'সাধারণ'], ['large', 'বড়']] as const).map(([v, label]) => (
      <button key={v} role="radio" aria-checked={size === v}
        className={'fbradio' + (size === v ? ' active' : '')} onClick={() => apply(v)}>
        <span className="fbradio-main"><b style={{ fontSize: v === 'large' ? 19 : v === 'small' ? 14 : 16 }}>{label}</b></span>
        <span className={'fbradio-dot' + (size === v ? ' on' : '')} /></button>))}
  </div>;
}

function Settings({ me, setMe, go, lang, setLang, theme, setTheme, initialSub }: any) {
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [f, setF] = useState<any>(me);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [sub, setSub] = useState<string | null>(initialSub || null);
  const [checkTopic, setCheckTopic] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<any[] | null>(null);
  const [blockPicked, setBlockPicked] = useState<number[]>([]);
  useEffect(() => { if (sub === 'blocking')
    api('/blocked').then((r: any) => setBlocked(r.blocked || [])).catch(() => setBlocked([])); }, [sub]);
  const [prefs, setPrefs] = useState<any>(() => {
    try { return JSON.parse(localStorage.getItem('js_fb_prefs') || '{}'); } catch { return {}; }
  });
  const setPref = (k: string, v: boolean) => {
    const next = { ...prefs, [k]: v }; setPrefs(next);
    try { localStorage.setItem('js_fb_prefs', JSON.stringify(next)); } catch {}
    toast('সেভ হয়েছে ✅');
  };
  const save = async () => {
    try { const r = await api('/profile', 'PUT', { ...f, language: lang }); setMe(r.user); setTheme(f.theme); toast('সেভ হয়েছে ✅'); }
    catch (e) { errMsg(e); }
  };
  const changePw = async () => {
    try { const r = await api('/settings/password', 'POST', pw); toast(r.note); setToken(''); setMe(null); go('auth'); }
    catch (e) { errMsg(e); }
  };
  const deleteAccount = async () => {
    const password = prompt('নিশ্চিত করতে আপনার পাসওয়ার্ড দিন — অ্যাকাউন্ট মুছে যাবে');
    if (!password) return;
    try { await api('/settings/delete-account', 'POST', { password }); setToken(''); setMe(null); go('home'); toast('অ্যাকাউন্ট মুছে ফেলা হয়েছে'); }
    catch (e) { errMsg(e); }
  };
  /* Owner Facebook screenshots 2026-12-24: outline icon ~28px black,
     label 17px, no coloured circle, no chevron; section heading bold
     with a grey subtitle under it. Only colour diff: navy/gold. */
  const row = (icon: string, label: string, subText: string, key: string) => (
    <button key={key} className={'fb-setrow' + (sub === key ? ' active' : '')}
      aria-current={sub === key ? 'page' : undefined} onClick={() => setSub(key)}>
      <Icon name={icon} size={24} />
      <span className="fb-setrow-main">{label}
        {subText && <span className="fb-setrow-sub">{subText}</span>}</span>
    </button>
  );
  const subHead = (title: string) => (
    <div className="fb-settings-topbar">
      <button className="fb-settings-back" aria-label="ফিরে যান" onClick={() => setSub(null)}>
        <Icon name="back" size={24} /></button>
      <h2>{title}</h2><span className="fb-settings-topspacer" />
    </div>
  );
  const pending = (title: string, body: string, actionLabel?: string, action?: () => void) => (<>
    {subHead(title)}
    <div className="card"><p style={{ marginTop: 0 }}>{body}</p>
      <p className="muted">এই সুবিধাটি এখনো চালু হয়নি — পরে আসবে। ভুয়া কিছু দেখানো হচ্ছে না।</p>
      {actionLabel && action && <button className="btn" onClick={action}>{actionLabel}</button>}
    </div></>);
  const toggleScreen = (title: string, note: string, items: [string, string, string, boolean][]) => (<>
    {subHead(title)}
    <div className="card"><p className="muted" style={{ marginTop: 0 }}>{note}</p>
      {items.map(([k, label, hint, def]) => (
        <div key={k} className="fb-switchrow">
          <span style={{ flex: 1, minWidth: 0 }}>{label}
            <span className="muted" style={{ display: 'block' }}>{hint}</span></span>
          <FbSwitch on={prefs[k] ?? def} label={label} onChange={(v) => setPref(k, v)} />
        </div>))}
    </div></>);
  const privacyForm = (note: string) => (
    <div className="card">
      <p className="muted" style={{ marginTop: 0 }}>{note}</p>
      <label>প্রোফাইল কে দেখতে পারবে</label>
      <select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
        <option value="public">🌍 সবাই</option><option value="friends">👥 বন্ধুরা</option><option value="private">🔒 শুধু আমি</option></select>
      <label>নতুন পোস্টের ডিফল্ট দর্শক</label>
      <select value={f.default_audience} onChange={(e) => setF({ ...f, default_audience: e.target.value })}>
        <option value="public">🌍 সবার জন্য</option><option value="friends">👥 বন্ধুদের জন্য</option><option value="private">🔒 শুধু আমি</option></select>
      <div>{f.visibility === 'public' ? '🌍 আপনার প্রোফাইল সবাই দেখতে পায়' : f.visibility === 'friends' ? '👥 প্রোফাইল শুধু বন্ধুরা দেখে' : '🔒 প্রোফাইল শুধু আপনি দেখেন'}</div>
      <div>{f.default_audience === 'public' ? '🌍 নতুন পোস্ট সবার জন্য যায়' : f.default_audience === 'friends' ? '👥 নতুন পোস্ট বন্ধুদের জন্য যায়' : '🔒 নতুন পোস্ট শুধু আপনার'}</div>
      <button className="btn" onClick={save}>সেভ করুন</button>
    </div>);
  const legal = (title: string, body: string) => (<>{subHead(title)}
    <div className="card"><p style={{ marginTop: 0, lineHeight: 1.65 }}>{body}</p></div></>);
  /* Exact live Facebook Settings names/order (clicked A-Z 2026-12-24).
     Extra Jago rows (subscription/tab/offline/browser/dark/camera/
     early/pro/stories/reels/device/logout) are NOT in this main list:
     dark mode is in the menu/account menu, pro mode in profile
     settings, subscription in the menu, logout in the menu. Their
     sub-screens stay reachable from there. */
  const sections: [string, string, [string, string, string, string][]][] = [
    ['আপনার অ্যাকাউন্ট', '', [
      ['infinity', 'Jago Simanta অ্যাকাউন্ট',
        'পাসওয়ার্ড, নিরাপত্তা, ব্যক্তিগত বিবরণ, বিজ্ঞাপনের পছন্দসমূহ', 'jsaccount'],
      ['user', 'ব্যক্তিগত বিবরণ', '', 'profiledetails'],
      ['lock', 'পাসওয়ার্ড ও নিরাপত্তা', '', 'jsaccount'],
      ['megaphone', 'বিজ্ঞাপনের পছন্দ', '', 'contentprefs'],
    ]],
    ['টুল এবং রিসোর্স', '', [
      ['lock', 'প্রাইভেসি চেকআপ', '', 'privacycheckup'],
      ['family', 'ফ্যামিলি সেন্টার', '', 'familycentre'],
      ['gear', 'ডিফল্ট অডিয়েন্স সেটিংস', '', 'defaultaudience'],
    ]],
    ['পছন্দ', '', [
      ['sliders', 'কনটেন্ট সংক্রান্ত পছন্দ', '', 'contentprefs'],
      ['reaction', 'প্রতিক্রিয়া সংক্রান্ত পছন্দ', '', 'reactionprefs'],
      ['bell', 'নোটিফিকেশন', '', 'notifications'],
      ['access', 'অ্যাক্সেসিবিলিটি', '', 'access'],
      ['globe', 'ভাষা ও অঞ্চল', '', 'language'],
      ['media', 'মিডিয়া', '', 'media'],
      ['clock', 'সময় পরিচালনা', '', 'timemanagement'],
      ['media', 'ফন্টের মাপ', '', 'fontsize'],
      ['globe', 'ব্রাউজার', '', 'browser'],
      ['help', 'Jago Simanta AI', '', 'aiassistant'],
    ]],
    ['অডিয়েন্স এবং ভিজিবিলিটি', '', [
      ['shield', 'প্রোফাইল লক করা', '', 'profilelocking'],
      ['user', 'প্রোফাইলের বিশদ বিবরণ', '', 'profiledetails'],
      ['findContact', 'লোকেরা আপনাকে কীভাবে খুঁজে পান এবং আপনার সাথে যোগাযোগ করেন', '', 'findcontact'],
      ['postcard', 'পোস্ট', '', 'posts'],
      ['followers', 'ফলোয়ার এবং পাবলিক কনটেন্ট', '', 'followers'],
      ['tag', 'প্রোফাইল এবং ট্যাগিং', '', 'tagging'],
      ['block', 'ব্লক করা', '', 'blocking'],
      ['active', 'অ্যাক্টিভ স্ট্যাটাস', '', 'activestatus'],
      ['postcard', 'পাবলিক পোস্ট', '', 'followers'],
      ['pin', 'অবস্থান', '', 'findcontact'],
    ]],
    ['পেমেন্ট', '', [
      ['paycard', 'বিজ্ঞাপনের পেমেন্ট', '', 'adspayments'],
    ]],
    ['আপনার অ্যাক্টিভিটি', '', [
      ['activity', 'অ্যাক্টিভিটি লগ', '', 'activitylog'],
      ['cube', 'অ্যাপ এবং ওয়েবসাইট', '', 'appswebsites'],
      ['briefcase', 'ব্যবসায়িক ইন্টিগ্রেশন', '', 'businessintegrations'],
      ['help', 'আপনার তথ্য পরিচালনা করুন', '', 'learninfo'],
      ['download', 'আপনার তথ্য ডাউনলোড করুন', '', 'learninfo'],
      ['eye', 'আপনার তথ্য দেখুন', '', 'learninfo'],
      ['gear', 'অ্যাকাউন্ট পরিচালনা', '', 'jsaccount'],
      ['block', 'নিষ্ক্রিয় বা মুছে ফেলুন', '', 'jsaccount'],
    ]],
    ['কমিউনিটি স্ট্যান্ডার্ড এবং আইনি নীতি', '', [
      ['terms', 'শর্তাবলী', '', 'terms'],
      ['lock', 'গোপনীয়তা নীতি', '', 'privacypolicy'],
      ['cookies', 'কুকিজ নীতি', '', 'cookies'],
      ['standards', 'কমিউনিটি স্ট্যান্ডার্ড', '', 'standards'],
      ['appicon', 'সম্পর্কে', '', 'about'],
    ]],
  ];
  /* Desktop-only left settings nav (Facebook desktop); phone keeps
     the single-column list exactly as before. */
  const leftNav = (
    <nav className="fb-settings-leftnav" aria-label="সেটিংস">
      {sections.map(([g, , rows]) => (
        <section key={g} className="fb-setsection">
          <h3 className="fb-setgroup">{g}</h3>
          {rows.map(([icon, label, rs, key]) => row(icon, label, rs, key))}
        </section>))}
    </nav>);
  if (sub === 'language') return (
    <LanguageScreen lang={lang}
      onPick={(code) => { setLang(code); setF({ ...f, language: code }); }}
      onBack={() => setSub(null)} />);
  if (sub) return <div className="fb-settings"><div className="fb-settings-layout">{leftNav}<div className="fb-settings-main">
    {sub === 'jsaccount' && <>{subHead('Jago Simanta অ্যাকাউন্ট')}
      <AccountPanel me={me} setMe={setMe} go={go} />
      <SecurityPanel me={me} setMe={setMe} go={go} />
      <div className="card"><h3>🔒 পাসওয়ার্ড বদলান</h3>
        <input type="password" placeholder="বর্তমান পাসওয়ার্ড" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
        <input type="password" placeholder="নতুন পাসওয়ার্ড" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
        <button className="btn" onClick={changePw}>পাসওয়ার্ড বদলান</button>
        <button className="btn" onClick={deleteAccount}>🗑 অ্যাকাউন্ট মুছুন</button></div></>}
    {sub === 'one' && pending('Jago Simanta One',
      'এক সাবস্ক্রিপশনে সব প্রিমিয়াম সুবিধা — পেমেন্ট ব্যবস্থা যুক্ত হলেই চালু হবে।',
      'ক্রিয়েটর সাবস্ক্রিপশন দেখুন', () => go('creator'))}
    {sub === 'plus' && pending('Jago Simanta Plus',
      'ভেরিফিকেশন ও বাড়তি সুরক্ষার প্যাকেজ — পেমেন্ট ব্যবস্থা যুক্ত হলেই চালু হবে।',
      'প্রফেশনাল ড্যাশবোর্ড দেখুন', () => go('prodash'))}
    {(sub === 'privacycheckup' || sub === 'privacycentre') && <>{subHead('প্রাইভেসি চেকআপ')}
      <div className="fb-checkup">
        {([['who', '👀', 'কে কী দেখতে পাবেন', 'প্রোফাইল ও পোস্ট কে দেখতে পায় যাচাই করুন'],
           ['secure', '🛡', 'অ্যাকাউন্ট সুরক্ষিত রাখুন', 'পাসওয়ার্ড, 2FA ও লগইন সেশন দেখুন'],
           ['ads', '📣', 'বিজ্ঞাপনের পছন্দ', 'কোন বিজ্ঞাপন দেখবেন তা ঠিক করুন'],
           ['data', '🗂', 'ডেটা সেটিংস', 'আপনার তথ্য ডাউনলোড বা মুছুন']] as const).map(([k, ic, title, hint]) => (
          <button key={k} className="fb-checkup-card" aria-expanded={checkTopic === k}
            onClick={() => setCheckTopic(checkTopic === k ? null : k)}>
            <span className="fb-checkup-ic" aria-hidden>{ic}</span>
            <span className="fb-checkup-main"><b>{title}</b><span className="muted">{hint}</span></span>
            <span className="fb-checkup-chev" aria-hidden>›</span></button>))}
      </div>
      {checkTopic === 'who' && privacyForm('আপনার প্রোফাইল ও পোস্ট কে দেখতে পায়, এখানে যাচাই করে বদলান।')}
      {(checkTopic === 'secure' || checkTopic === 'ads' || checkTopic === 'data') &&
        <div className="card"><p style={{ marginTop: 0 }}>
          {checkTopic === 'secure' ? 'পাসওয়ার্ড, দুই ধাপ যাচাই (2FA) ও লগইন সেশন Jago Simanta অ্যাকাউন্ট পর্দায় আছে।'
            : checkTopic === 'ads' ? 'ব্যক্তিগতকৃত বিজ্ঞাপনের পছন্দ Jago Simanta অ্যাকাউন্ট পর্দায় আছে।'
            : 'নিজের তথ্য ডাউনলোড, অ্যাকাউন্ট নিষ্ক্রিয় বা মুছে ফেলার ব্যবস্থা Jago Simanta অ্যাকাউন্ট পর্দায় আছে।'}</p>
          <button className="btn" onClick={() => setSub('jsaccount')}>Jago Simanta অ্যাকাউন্টে যান</button></div>}
    </>}
    {sub === 'familycentre' && <div className="fb-family-sheet">
      <div className="fb-family-top">
        <button className="fb-settings-back" aria-label="বন্ধ করুন" onClick={() => setSub(null)}>
          <Icon name="close" size={24} /></button>
        <h2>ফ্যামিলি সেন্টার</h2>
        <button className="fb-settings-back" aria-label="খুঁজুন" onClick={() => go('search')}>
          <Icon name="search" size={24} /></button>
      </div>
      <div className="fb-family-hero" aria-hidden>👨‍👩‍👧‍👦</div>
      <h3 className="fb-family-title">আপনার পরিবারকে সুরক্ষিত রাখুন</h3>
      <p className="fb-family-desc">পরিবারের সদস্যদের এক জায়গায় রাখুন, পারিবারিক পোস্ট ও স্মৃতি ভাগ করুন,
        আর ছোটদের অনলাইন ব্যবহারে নজর রাখুন।</p>
      <button className="fb-family-start" onClick={() => go('familyvillage')}>শুরু করুন</button>
      <h3 className="fb-setgroup" style={{ padding: '18px 20px 4px' }}>অভিভাবকীয় তত্ত্বাবধান</h3>
      <p className="muted" style={{ padding: '0 20px' }}>
        সন্তানের অ্যাকাউন্টে তত্ত্বাবধান যোগ করার ব্যবস্থা এখনো চালু হয়নি — পরে আসবে।
        এখন পরিবার গ্রামে পরিবারের সদস্যদের নিয়ে গ্রুপ করা যায়।</p>
    </div>}
    {sub === 'defaultaudience' && <>{subHead('ডিফল্ট অডিয়েন্স সেটিংস')}
      <div className="card">
        <p style={{ marginTop: 0 }}>ভবিষ্যতে আপনি যা শেয়ার করবেন তার জন্য ডিফল্ট অডিয়েন্স সেট করুন।</p>
        {([['public', '🌍 পাবলিক', 'Jago Simanta-তে থাকা বা না থাকা সবাই'],
           ['friends', '👥 বন্ধুরা', 'শুধু আপনার বন্ধুরা']] as const).map(([v, label, hint]) => (
          <button key={v} className="fb-aud-row" aria-pressed={f.default_audience === v}
            onClick={() => setF({ ...f, default_audience: v })}>
            <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}><b>{label}</b>
              <span className="muted" style={{ display: 'block' }}>{hint}</span></span>
            <span className={'fb-radio' + (f.default_audience === v ? ' on' : '')} aria-hidden /></button>))}
        <div className="fb-aud-preview">
          <Avatar user={me} size={44} />
          <span style={{ minWidth: 0 }}><b>{me.name}</b>
            <span className="muted" style={{ display: 'block' }}>
              {f.default_audience === 'public' ? '🌍 পাবলিক · সবাই দেখতে পাবেন' : '👥 বন্ধুরা · শুধু বন্ধুরা দেখতে পাবেন'}</span></span>
        </div>
        <button className="btn" style={{ width: '100%' }} onClick={save}>সংরক্ষণ করুন</button>
      </div></>}
    {sub === 'contentprefs' && toggleScreen('কনটেন্ট সংক্রান্ত পছন্দ',
      'ফিডে কী বেশি/কম দেখবেন তা ঠিক করুন। এই ডিভাইসে সেভ হয়।', [
        ['pref_snoozed', 'স্নুজ করা', 'স্নুজ করা মানুষ/পেজের পোস্ট সাময়িকভাবে কম দেখান।', true],
        ['pref_reconnect', 'পুনরায় সংযোগ করুন', 'অনেকদিন যোগাযোগ না থাকা বন্ধুদের পোস্ট আবার দেখান।', true],
        ['pref_hide_sensitive', 'সেনসিটিভ কনটেন্ট', 'আপত্তিকর হতে পারে এমন কনটেন্ট ঝাপসা/কম দেখান।', true],
        ['pref_comment_ranking', 'কমেন্ট র‌্যাঙ্কিং', 'সবচেয়ে প্রাসঙ্গিক কমেন্ট আগে দেখান।', true],
        ['pref_news_first', 'সংবাদ', 'ফিডে খবর আগে দেখান।', false],
        ['pref_ad_prefs', 'বিজ্ঞাপনের পছন্দ', 'আপনার আগ্রহ অনুযায়ী বিজ্ঞাপন দেখান।', true]])}
    {sub === 'reactionprefs' && toggleScreen('প্রতিক্রিয়া সংক্রান্ত পছন্দ',
      'রিঅ্যাকশনের সংখ্যা কাদের পোস্টে দেখবেন ঠিক করুন। এই ডিভাইসে সেভ হয়।', [
        ['pref_reaction_counts_others', 'অন্যের পোস্টে আপনার রিঅ্যাকশনের সংখ্যা', '👍 ❤️ 😂 অন্যের পোস্টে মোট রিঅ্যাকশন সংখ্যা দেখান।', true],
        ['pref_reaction_counts_mine', 'আপনার পোস্টে রিঅ্যাকশনের সংখ্যা', '👍 ❤️ 😂 আপনার পোস্টে মোট রিঅ্যাকশন সংখ্যা দেখান।', true]])}
    {sub === 'notifications' && <>{subHead('নোটিফিকেশন সেটিংস')}
      <NotifSettings /></>}
    {sub === 'fontsize' && <>{subHead('ফন্টের মাপ')}
      <FontSizeSetting /></>}
    {sub === 'access' && <>{subHead('অ্যাক্সেসিবিলিটি')}
      <FontSizeSetting />
      <div className="card"><h3>জাগো সীমান্ত AI</h3>
        <p className="muted">সহকারী — উত্তর সবসময় সঠিক নাও হতে পারে, গুরুত্বপূর্ণ তথ্য যাচাই করে নিন।</p>
        <button className="btn" onClick={() => go('ai')}>AI সহকারী খুলুন</button></div>
      <AccessibilityPanel /></>}
    {sub === 'tabbar' && toggleScreen('ট্যাব বার',
      'ট্যাব বারের ক্রম এখন হোম, রিলস, মেসেজ, নোটিফিকেশন, গ্রুপ, মেনু — এই ডিভাইসে পছন্দ সেভ হয়।', [
        ['pref_tab_labels', 'ট্যাবের নাম দেখান', 'আইকনের নিচে নাম দেখান।', false],
        ['pref_tab_badges', 'ব্যাজ সংখ্যা দেখান', 'না-পড়া সংখ্যা আইকনের উপরে দেখান।', true]])}
    {sub === 'media' && toggleScreen('মিডিয়া',
      'এই ডিভাইসে সেভ হয়।', [
        ['pref_autoplay', 'ভিডিও নিজে চলুক', 'ফিডে ভিডিও নিজে থেকে চলতে শুরু করুক।', true],
        ['pref_hd_upload', 'ভালো মানের ছবি আপলোড', 'ছবি বেশি মানে আপলোড হোক, ডেটা বেশি লাগবে।', false]])}
    {sub === 'offline' && pending('অফলাইন দেখা',
      'ভিডিও ডাউনলোড করে ইন্টারনেট ছাড়া দেখার ব্যবস্থা আসছে। এখন বইঘরের বই অফলাইনে পড়া যায়।',
      'বইঘরে যান', () => go('bookhouse'))}
    {sub === 'timemanagement' && toggleScreen('সময় পরিচালনা',
      'এই ডিভাইসে সেভ হয়। বেশিক্ষণ ব্যবহারে মনে করিয়ে দেওয়া হবে।', [
        ['pref_time_reminder', 'বিরতির মনে করিয়ে দিন', 'একটানা অনেকক্ষণ ব্যবহার করলে বিরতির কথা বলুন।', false],
        ['pref_quiet_night', 'রাতে নোটিফিকেশন কমান', 'রাতে নোটিফিকেশনের শব্দ বন্ধ রাখুন।', false]])}
    {sub === 'browser' && toggleScreen('ব্রাউজার',
      'এই ডিভাইসে সেভ হয়।', [
        ['pref_open_in_app', 'লিংক অ্যাপের ভিতরে খুলুন', 'বাইরের লিংক অ্যাপের ভিতরেই খুলুক।', true],
        ['pref_link_history', 'লিংক ইতিহাস রাখুন', 'খোলা লিংকের ইতিহাস এই ডিভাইসে থাকুক।', true]])}
    {sub === 'darkmode' && <>{subHead('ডার্ক মোড')}
      <div className="card"><div className="fb-switchrow">
        <span style={{ flex: 1, minWidth: 0 }}>ডার্ক মোড
          <span className="muted" style={{ display: 'block' }}>গাঢ় পর্দায় চোখে আরাম হবে।</span></span>
        <FbSwitch on={theme === 'dark'} label="ডার্ক মোড"
          onChange={(v) => { setTheme(v ? 'dark' : 'light'); setF({ ...f, theme: v ? 'dark' : 'light' }); }} />
      </div></div></>}
    {sub === 'aiassistant' && <>{subHead('জাগো সীমান্ত AI')}
      <div className="card"><p style={{ marginTop: 0 }}>অ্যাপ ব্যবহার, খবর ও পোস্ট নিয়ে প্রশ্ন করতে পারবেন। AI উত্তর সবসময় সঠিক নাও হতে পারে — গুরুত্বপূর্ণ তথ্য যাচাই করে নিন।</p>
        <button className="btn" onClick={() => go('ai')}>AI সহকারী খুলুন</button></div></>}
    {sub === 'cameraroll' && pending('ক্যামেরা রোল শেয়ারিং পরামর্শ',
      'ফোনের ছবি থেকে শেয়ারের পরামর্শ দিতে ফোনের অনুমতি লাগবে — অ্যাপ সংস্করণে আসবে। এখন কম্পোজার থেকে ছবি বেছে পোস্ট করুন।')}
    {sub === 'earlyaccess' && toggleScreen('নতুন সুবিধা আগে পান',
      'এই ডিভাইসে সেভ হয়। নতুন সুবিধা এলে আগে জানানো হবে।', [
        ['pref_early_access', 'আগে পেতে চাই', 'পরীক্ষামূলক নতুন সুবিধা আগে ব্যবহার করুন।', false]])}
    {sub === 'profilelocking' && <>{subHead('প্রোফাইল লক করা')}
      <div className="card fb-lockpage">
        <div className="fb-lock-ic" aria-hidden><Icon name="shield" size={44} /></div>
        <h3 style={{ margin: '8px 0' }}>আপনার প্রোফাইল লক করুন</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          প্রোফাইল লক করলে শুধু বন্ধুরাই আপনার ছবি, পোস্ট ও প্রোফাইলের তথ্য দেখতে পাবেন।</p>
        {f.visibility === 'friends' || f.visibility === 'private'
          ? <><p><b>✅ আপনার প্রোফাইল লক করা আছে।</b></p>
              <button className="btn grey" style={{ width: '100%' }} onClick={async () => {
                const next = { ...f, visibility: 'public' }; setF(next);
                try { const r = await api('/profile', 'PUT', { ...next, language: lang });
                  setMe(r.user); toast('প্রোফাইল আনলক হয়েছে'); } catch (e) { errMsg(e); } }}>
                প্রোফাইল আনলক করুন</button></>
          : <button className="btn" style={{ width: '100%' }} onClick={async () => {
              const next = { ...f, visibility: 'friends' }; setF(next);
              try { const r = await api('/profile', 'PUT', { ...next, language: lang });
                setMe(r.user); toast('প্রোফাইল লক হয়েছে 🔒'); } catch (e) { errMsg(e); } }}>
              আপনার প্রোফাইল লক করুন</button>}
        <h4 style={{ marginBottom: 6 }}>আপনার প্রোফাইল লক করা হলে কী হবে?</h4>
        {[['🖼', 'আপনার ছবি ও পোস্ট শুধু বন্ধুরা দেখতে পাবেন।'],
          ['👤', 'প্রোফাইলের তথ্য বন্ধু ছাড়া কেউ দেখতে পাবেন না।'],
          ['🔎', 'মানুষ আপনাকে খুঁজে পেলেও ভিতরের কিছু দেখতে পাবেন না।']].map(([ic, tx]) => (
          <div key={tx} className="fb-lock-row"><span aria-hidden>{ic}</span><span>{tx}</span></div>))}
      </div></>}
    {sub === 'profiledetails' && <>{subHead('প্রোফাইলের বিশদ বিবরণ')}
      <div className="card"><p style={{ marginTop: 0 }}>{me.name}{me.username ? ' · @' + me.username : ''}</p>
        <p className="muted">{me.email}</p>
        <button className="btn" onClick={() => go('profile', me.id)}>প্রোফাইলে যান</button></div>
      <AccountPanel me={me} setMe={setMe} go={go} /></>}
    {sub === 'promode' && <>{subHead('প্রফেশনাল মোড চালু করুন')}
      {me.pro_mode
        ? <div className="card"><p style={{ marginTop: 0 }}>✅ প্রফেশনাল মোড চালু আছে।</p>
            <button className="btn" onClick={() => go('prodash')}>প্রফেশনাল ড্যাশবোর্ডে যান</button></div>
        : <div className="card"><p style={{ marginTop: 0 }}>প্রোফাইলটাই ক্রিয়েটর প্রোফাইল হবে — ফলো, ইনসাইট ও আর্নিংয়ের সুযোগ আসবে।</p>
            <button className="btn" onClick={async () => {
              try { const r = await api('/pro-mode', 'POST', { on: true });
                toast(r.note || 'প্রফেশনাল মোড চালু হয়েছে ✅'); setMe({ ...me, pro_mode: true }); }
              catch (e) { errMsg(e); } }}>চালু করুন</button></div>}</>}
    {sub === 'findcontact' && <>{subHead('লোকেরা আপনাকে কীভাবে খুঁজে পান এবং আপনার সাথে যোগাযোগ করেন')}
      {privacyForm('প্রোফাইল সবাই দেখতে পেলে মানুষ নাম/ইউজারনেম দিয়ে আপনাকে খুঁজে পাবে।')}</>}
    {(sub === 'posts' || sub === 'stories' || sub === 'reels') && <>
      {subHead(sub === 'posts' ? 'পোস্ট' : sub === 'stories' ? 'স্টোরি' : 'রিলস')}
      {privacyForm('নতুন ' + (sub === 'posts' ? 'পোস্ট' : sub === 'stories' ? 'স্টোরি' : 'রিল') +
        ' কারা দেখতে পারবে তার ডিফল্ট ঠিক করুন। প্রতিটা পোস্টের সময় আলাদা দর্শকও বাছা যায়।')}</>}
    {sub === 'followers' && <>{subHead('ফলোয়ার এবং পাবলিক কনটেন্ট')}
      {privacyForm('প্রোফাইল পাবলিক থাকলে মানুষ ফলো করে আপনার পাবলিক পোস্ট পাবে।')}</>}
    {sub === 'tagging' && <>{subHead('প্রোফাইল এবং ট্যাগিং')}
      <SafetyPanel />
      {privacyForm('ট্যাগ করা পোস্ট কারা দেখতে পারবে তা প্রোফাইলের দৃশ্যমানতা দিয়ে ঠিক হয়।')}</>}
    {sub === 'blocking' && <>{subHead('ব্লক করা হচ্ছে')}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>যে লোকেদের ব্লক করা হয়েছে</h3>
        <p className="muted">ব্লক করা ব্যক্তি আপনার প্রোফাইল, পোস্ট ও কমেন্ট দেখতে, আপনাকে মেসেজ পাঠাতে
          বা বন্ধু হতে পারবেন না। ব্লক করলে তিনি আপনার বন্ধু/ফলোয়ার তালিকা থেকেও সরে যাবেন।
          অ্যাপ, গেম ও গ্রুপে এই ব্লক কাজ নাও করতে পারে।</p>
        {blocked === null ? <p className="muted">লোড হচ্ছে…</p>
          : blocked.length === 0
            ? <p className="muted">এখনও পর্যন্ত আপনি কাউকে ব্লক করেননি।</p>
            : blocked.map((u: any) => (
              <div key={u.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
                <span className="row"><Avatar user={u} size={36} /> <b>{u.name}</b></span>
                <button className="btn small grey" onClick={async () => {
                  try { await api('/block', 'POST', { user_id: u.id });
                    setBlocked(blocked.filter((x: any) => x.id !== u.id)); toast('ব্লক খোলা হয়েছে'); }
                  catch (e) { errMsg(e); } }}>ব্লক খুলুন</button>
              </div>))}
        <h4>＋ ব্লক লিস্টে যোগ করুন</h4>
        <PeoplePicker picked={blockPicked} setPicked={setBlockPicked} multi={false}
          placeholder="যাকে ব্লক করবেন তার নাম খুঁজুন…" />
        <button className="btn" disabled={!blockPicked.length} onClick={async () => {
          try { const r = await api('/block', 'POST', { user_id: blockPicked[0] });
            toast(r.blocked ? 'ব্লক করা হয়েছে 🚫' : 'ব্লক খোলা হয়েছে');
            setBlockPicked([]);
            const l = await api('/blocked'); setBlocked(l.blocked || []); }
          catch (e) { errMsg(e); } }}>ব্লক করুন</button>
      </div>
      <SafetyPanel /></>}
    {sub === 'activestatus' && toggleScreen('অ্যাক্টিভ স্ট্যাটাস',
      'এই ডিভাইসে সেভ হয়।', [
        ['pref_active_status', 'অনলাইন দেখান', 'বন্ধুরা দেখতে পাবেন আপনি এখন সক্রিয় আছেন।', true]])}
    {sub === 'adspayments' && pending('বিজ্ঞাপনের পেমেন্ট',
      'বিজ্ঞাপনের টাকা দেওয়ার ব্যবস্থা (মার্চেন্ট ও KYC) যুক্ত হলেই চালু হবে। এখন কোনো টাকা নেওয়া হয় না।',
      'অ্যাডস ম্যানেজারে যান', () => go('ads'))}
    {sub === 'activitylog' && <>{subHead('অ্যাক্টিভিটি লগ')}
      <div className="card"><p style={{ marginTop: 0 }}>আপনার পোস্ট, মন্তব্য ও লগইন কার্যকলাপ এখানে দেখুন।</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn small" onClick={() => go('profile', me.id)}>আমার পোস্ট</button>
          <button className="btn small grey" onClick={() => setSub('recycle')}>রিসাইকেল বিন</button>
        </div></div>
      <AccountPanel me={me} setMe={setMe} go={go} /></>}
    {sub === 'recycle' && <>{subHead(t(lang, 'recycleBin'))}
      <div className="card"><RecycleBin /></div></>}
    {(sub === 'devicepermissions' || sub === 'devicerequests') && <>
      {subHead(sub === 'devicepermissions' ? 'ডিভাইসের অনুমতি' : 'ডিভাইস অনুরোধ')}
      <SecurityPanel me={me} setMe={setMe} go={go} /></>}
    {sub === 'appswebsites' && pending('অ্যাপ এবং ওয়েবসাইট',
      'অন্য অ্যাপ/ওয়েবসাইট দিয়ে লগইন (Google/Apple) এখনো যুক্ত হয়নি — সার্ভার কনফিগারেশন লাগবে।')}
    {sub === 'businessintegrations' && pending('ব্যবসায়িক ইন্টিগ্রেশন',
      'ব্যবসার পেজ ও বিজ্ঞাপন অ্যাকাউন্ট সংযোগের ব্যবস্থা আসছে।',
      'ব্যবসা পর্দায় যান', () => go('business'))}
    {sub === 'learninfo' && <>{subHead('আপনার তথ্য পরিচালনা করুন')}
      <div className="card"><p style={{ marginTop: 0 }}>
        নিজের তথ্য ডাউনলোড, অ্যাকাউন্ট নিষ্ক্রিয় বা মুছে ফেলার ব্যবস্থা Jago Simanta অ্যাকাউন্ট পর্দায় আছে।</p>
        <button className="btn" onClick={() => setSub('jsaccount')}>Jago Simanta অ্যাকাউন্টে যান</button></div></>}
    {sub === 'terms' && legal('শর্তাবলী',
      'Jago Simanta ব্যবহার করে আপনি সম্মত হচ্ছেন: সত্য ও যাচাই করা তথ্য প্রকাশ করবেন, অন্যের ক্ষতি, হয়রানি, ভুয়া খবর ও অবৈধ কনটেন্ট প্রকাশ করবেন না। নিয়ম ভাঙলে পোস্ট সরানো বা অ্যাকাউন্ট সীমিত করা হতে পারে। সেবা বিনামূল্যে দেওয়া হয়; সার্ভার সমস্যায় সাময়িক বিঘ্ন ঘটতে পারে।')}
    {sub === 'privacypolicy' && legal('গোপনীয়তা নীতি',
      'আপনার নাম, ইমেইল ও প্রকাশ করা কনটেন্ট অ্যাকাউন্ট চালানোর জন্য সংরক্ষণ করা হয়। পাসওয়ার্ড হ্যাশ আকারে থাকে, কেউ দেখতে পায় না। আপনার তথ্য বিক্রি করা হয় না। নিজের তথ্য ডাউনলোড ও অ্যাকাউন্ট নিষ্ক্রিয় করার ব্যবস্থা Jago Simanta অ্যাকাউন্ট পর্দায় আছে।')}
    {sub === 'cookies' && legal('কুকিজ নীতি',
      'লগইন মনে রাখা, ভাষা ও থিমের পছন্দ রাখার জন্য এই ডিভাইসে ছোট তথ্য (কুকি/লোকাল স্টোরেজ) রাখা হয়। বিজ্ঞাপনের জন্য আপনার তথ্য বিক্রি করা হয় না। ব্রাউজারের সেটিংস থেকে এগুলো মুছে ফেলা যায়, তখন আবার লগইন করতে হবে।')}
    {sub === 'standards' && legal('কমিউনিটি স্ট্যান্ডার্ড',
      'ঘৃণামূলক বক্তব্য, সহিংসতায় উসকানি, প্রতারণা, স্প্যাম ও অন্যের ব্যক্তিগত তথ্য প্রকাশ নিষিদ্ধ। অভিযোগ এলে যাচাই করে ব্যবস্থা নেওয়া হয়; সিদ্ধান্তের বিরুদ্ধে আপিল করা যায়।')}
    {sub === 'about' && <>{subHead('সম্পর্কে')}
      <div className="card" style={{ textAlign: 'center' }}>
        <img src="/logo.jpg?v=js2" alt="Jago Simanta" style={{ width: 84, height: 84, borderRadius: '50%' }} />
        <h3 style={{ margin: '10px 0 4px' }}>Jago Simanta</h3>
        <p className="muted" style={{ margin: 0 }}>সত্যের সন্ধানে, মানুষের পাশে।</p>
        <p className="muted">খবর, ভিডিও, রিলস, স্টোরি, সেবা ঘর আর বইঘর — সব এক জায়গায়।</p>
      </div></>}
    {sub === 'adactivity' && <>{subHead('আপনার বিজ্ঞাপন কার্যকলাপ')}
      <div className="card"><p style={{ marginTop: 0 }}>আপনার চালানো বিজ্ঞাপন ও তার ফলাফল অ্যাডস ম্যানেজারে দেখুন।</p>
        <button className="btn" onClick={() => go('ads')}>অ্যাডস ম্যানেজারে যান</button></div></>}
    {sub === 'orderspayments' && <>{subHead('অর্ডার ও পেমেন্ট')}
      <div className="card"><p style={{ marginTop: 0 }}>মার্কেটপ্লেসের অর্ডার এখানে দেখুন। অনলাইন পেমেন্ট এখনো যুক্ত হয়নি।</p>
        <button className="btn" onClick={() => go('orders')}>আমার অর্ডারে যান</button></div></>}
    {sub === 'linkhistory' && toggleScreen('লিংক ইতিহাস',
      'এই ডিভাইসে সেভ হয়।', [
        ['pref_link_history', 'লিংক ইতিহাস রাখুন', 'খোলা লিংকের ইতিহাস এই ডিভাইসে থাকুক।', true]])}
    {sub === 'appicon' && <>{subHead('অ্যাপ আইকন')}
      <div className="card" style={{ textAlign: 'center' }}>
        <img src="/logo.jpg?v=js2" alt="Jago Simanta" style={{ width: 96, height: 96, borderRadius: 22 }} />
        <p className="muted">Jago Simanta-এর আইকন এটাই — ঈগল ও JS। ফোনের হোম স্ক্রিনে যোগ করলে এই আইকনই দেখাবে।</p>
        <InstallButton />
      </div></>}
    {sub === 'mobiledata' && <>{subHead('মোবাইল ডেটা ব্যবহার')}
      <AccessibilityPanel /></>}
  </div></div></div>;
  const shown = sections
    .map(([g, subText, rows]) => [g, subText, rows.filter(([, label, rs]) =>
      !q || (label + ' ' + rs + ' ' + g).toLowerCase().includes(q.toLowerCase()))] as typeof sections[number])
    .filter(([, , rows]) => rows.length > 0);
  return <div className="fb-settings"><div className="fb-settings-layout">{leftNav}<div className="fb-settings-main">
    <div className="fb-settings-topbar">
      <button className="fb-settings-back" aria-label="ফিরে যান" onClick={() => window.history.back()}>
        <Icon name="back" size={24} /></button>
      <h2>{t(lang, 'settingsPrivacy')}</h2>
      <span className="fb-settings-topspacer" />
    </div>
    {<label className="fb-search-field fb-settings-search">
      <Icon name="search" size={20} />
      <input autoFocus placeholder="সেটিংস খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)}
        aria-label="সেটিংস খুঁজুন" />
      {q && <button type="button" className="fb-search-clear" aria-label="মুছুন"
        onClick={() => setQ('')}>✕</button>}
    </label>}
    {shown.length === 0 && <Empty text="খুঁজে কোনো সেটিংস পাওয়া যায়নি।" />}
    {shown.map(([g, subText, rows]) => (
      <section key={g} className="fb-setsection">
        <h3 className="fb-setgroup">{g}</h3>
        {subText && <p className="fb-setgroup-sub">{subText}</p>}
        {rows.map(([icon, label, rs, key]) => row(icon, label, rs, key))}
      </section>))}
</div></div></div>;
}

function Admin({ me }: any) {
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [mod, setMod] = useState<any>(null);
  const [creator, setCreator] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [fb, setFb] = useState<any>(null);
  const [social, setSocial] = useState<any>(null);
  const [earn, setEarn] = useState({ user_id: '', amount: '', source: '', reference: '' });
  const load = () => {
    api('/admin/stats').then((r) => setStats(r.stats)).catch(errMsg);
    api('/admin/users').then((r) => setUsers(r.users)).catch(() => {});
    api('/moderation').then(setMod).catch(() => {});
    api('/admin/creator').then(setCreator).catch(() => {});
    api('/admin/logs').then((r) => setLogs(r.logs)).catch(() => {});
    api('/admin/facebook').then(setFb).catch(() => {});
    api('/admin/social').then(setSocial).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const call = async (path: string, method: string, body: any, msg?: string) => {
    try { const r = await api(path, method, body); toast(msg || r.note || 'হয়েছে ✅'); load(); } catch (e) { errMsg(e); }
  };
  return <div><div className="card"><h2>অ্যাডমিন কন্ট্রোল সেন্টার</h2>
    {stats && <div className="statgrid">
      <div>👥 ব্যবহারকারী: <b>{bnNum(stats.users)}</b></div><div>📝 পোস্ট: <b>{bnNum(stats.posts)}</b></div>
      <div>💬 মন্তব্য: <b>{bnNum(stats.comments)}</b></div><div>💌 বার্তা: <b>{bnNum(stats.messages)}</b></div>
      <div>👨‍👩‍👧 গ্রুপ: <b>{bnNum(stats.groups)}</b></div><div>🚩 পেজ: <b>{bnNum(stats.pages)}</b></div>
      <div>🛒 পণ্য: <b>{bnNum(stats.products)}</b></div><div>📦 অর্ডার: <b>{bnNum(stats.orders)}</b></div>
      <div>🚩 খোলা রিপোর্ট: <b>{bnNum(stats.open_reports)}</b></div><div>🆘 খোলা টিকিট: <b>{bnNum(stats.open_tickets)}</b></div>
    </div>}</div>

    <div className="card"><h3>🚩 রিপোর্ট ও মডারেশন</h3>
      {!mod?.reports?.length && <p className="muted">কোনো রিপোর্ট নেই।</p>}
      {mod?.reports?.map((r: any) => <div key={r.id} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '7px 0' }}>
        <span style={{ flex: 1 }}><b>{r.target_type} #{r.target_id}</b> — {r.reason} <span className="muted">(রিপোর্ট: {r.reporter_name}, {r.status})</span></span>
        {r.status === 'open' && <>
          <button className="btn small" onClick={() => call('/moderation/' + r.id, 'POST', { action: 'remove_content' }, 'কনটেন্ট সরানো হয়েছে')}>সরান</button>
          <button className="btn small grey" onClick={() => call('/moderation/' + r.id, 'POST', { action: 'dismiss' }, 'বাতিল করা হয়েছে')}>বাতিল</button></>}
      </div>)}
    </div>

    <div className="card"><h3>👥 ব্যবহারকারী</h3>
      <div className="tablewrap"><table><thead><tr><th>নাম</th><th>ইমেইল</th><th>ভূমিকা</th><th>অবস্থা</th><th></th></tr></thead>
      <tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.status}</td>
        <td><div className="row">
          {me.role === 'admin' && <select style={{ width: 110 }} value={u.role}
            onChange={(e) => call(`/admin/users/${u.id}/role`, 'PATCH', { role: e.target.value }, 'ভূমিকা বদল হয়েছে')}>
            <option value="user">user</option><option value="moderator">moderator</option><option value="admin">admin</option></select>}
          {me.role === 'admin' && <select style={{ width: 130 }} value={u.admin_role || 'none'} title="অ্যাডমিন ভূমিকা"
            onChange={(e) => call(`/admin/users/${u.id}/admin-role`, 'PATCH', { admin_role: e.target.value }, 'অ্যাডমিন ভূমিকা বদল হয়েছে')}>
            {ADMIN_ROLES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>}
          <button className="btn small grey" onClick={() => call(`/admin/users/${u.id}/status`, 'PATCH',
            { status: u.status === 'suspended' ? 'active' : 'suspended' }, 'অবস্থা বদল হয়েছে')}>
            {u.status === 'suspended' ? 'চালু করুন' : 'বন্ধ করুন'}</button>
        </div></td></tr>)}</tbody></table></div>
    </div>

    <div className="card"><h3>⭐ ক্রিয়েটর আবেদন ও পেআউট</h3>
      {creator?.accounts?.map((a: any) => <div key={a.user_id} className="row">
        <span style={{ flex: 1 }}>{a.user_name} — {a.status} — {a.payout_method}</span>
        <button className="btn small green" onClick={() => call(`/admin/creator/${a.user_id}/status`, 'PATCH', { status: 'approved' }, 'অনুমোদিত')}>অনুমোদন</button>
        <button className="btn small grey" onClick={() => call(`/admin/creator/${a.user_id}/status`, 'PATCH', { status: 'rejected' }, 'বাতিল')}>বাতিল</button>
      </div>)}
      {creator?.payouts?.map((p: any) => <div key={p.id} className="row">
        <span style={{ flex: 1 }}>পেআউট: {p.user_name} ৳{bnNum(p.amount)} — {p.status}</span>
        <button className="btn small green" onClick={() => call(`/admin/payouts/${p.id}/status`, 'PATCH', { status: 'paid' })}>paid লিখুন</button>
        <button className="btn small grey" onClick={() => call(`/admin/payouts/${p.id}/status`, 'PATCH', { status: 'rejected' }, 'বাতিল')}>বাতিল</button>
      </div>)}
      <h4>যাচাই করা আয় যোগ করুন (শুধু আসল প্রমাণ থাকলে)</h4>
      <div className="grid2">
        <input placeholder="ব্যবহারকারী আইডি" value={earn.user_id} onChange={(e) => setEarn({ ...earn, user_id: e.target.value })} />
        <input placeholder="পরিমাণ (টাকা)" type="number" value={earn.amount} onChange={(e) => setEarn({ ...earn, amount: e.target.value })} />
        <input placeholder="উৎস (যেমন: বিজ্ঞাপন)" value={earn.source} onChange={(e) => setEarn({ ...earn, source: e.target.value })} />
        <input placeholder="প্রমাণ/রেফারেন্স *" value={earn.reference} onChange={(e) => setEarn({ ...earn, reference: e.target.value })} />
      </div>
      <button className="btn" onClick={() => call('/admin/earnings', 'POST',
        { user_id: Number(earn.user_id), amount: Number(earn.amount), source: earn.source, reference: earn.reference }, 'আয় যোগ হয়েছে')}>
        আয় যোগ করুন</button>
    </div>

    <div className="card"><h3>📘 ফেসবুক অটো-পোস্ট</h3>
      {!fb && <p className="muted">অবস্থা লোড হচ্ছে…</p>}
      {fb && <>
        <p>{fb.configured
          ? '✅ পেজের চাবি বসানো আছে — সুইচ চালু পোস্ট ফেসবুক পেজে যাবে।'
          : '⚠️ পেজের চাবি বসানো বাকি — পোস্ট এখানে প্রকাশ হয়েছে, ফেসবুকে যাওয়া বাকি।'}</p>
        <div className="statgrid">
          <div>⏳ অপেক্ষায়: <b>{bnNum(fb.counts.pending)}</b></div>
          <div>✅ ফেসবুকে গেছে: <b>{bnNum(fb.counts.posted)}</b></div>
          <div>❌ ব্যর্থ: <b>{bnNum(fb.counts.failed)}</b></div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small" onClick={() => call('/admin/facebook/process', 'POST', {}, 'পাঠানোর চেষ্টা হয়েছে')}>এখন পাঠান</button>
          <button className="btn small grey" onClick={() => call('/admin/facebook/import', 'POST', {}, 'পেজ থেকে আনা হয়েছে')}>📥 পেজের পোস্ট/ভিডিও আনুন</button>
          <a className="btn small grey" href={fb.page_url} target="_blank" rel="noreferrer">👍 ফেসবুক পেজ</a>
        </div>
        {!fb.configured && <p className="muted">চাবি বসানোর নিয়ম FACEBOOK-SETUP-BN.md ফাইলে আছে। চাবি কখনো চ্যাটে দেবেন না।</p>}
        {fb.items.map((it: any) => <div key={it.id} className="row"
          style={{ borderBottom: '1px solid var(--border)', padding: '7px 0' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{it.headline || it.title || (it.body || '').slice(0, 60) || ('#' + it.id)}</b>{' '}
            <span className="pill">{it.fb_source === 'page_import' ? '📘 পেজ থেকে এসেছে'
              : it.fb_status === 'posted' ? '✅ ফেসবুকে গেছে'
              : it.fb_status === 'failed' ? '❌ ব্যর্থ' : '⏳ অপেক্ষায়'}</span>
            {it.fb_error && <span className="muted" style={{ display: 'block' }}>{it.fb_error}</span>}
          </span>
          {it.fb_url && <a className="btn small grey" href={it.fb_url} target="_blank" rel="noreferrer">ফেসবুকে দেখুন ↗</a>}
          {it.fb_status === 'failed' && <button className="btn small"
            onClick={() => call('/admin/facebook/retry/' + it.id, 'POST', {}, 'আবার চেষ্টা হয়েছে')}>আবার পাঠান</button>}
        </div>)}
      </>}
    </div>
    <div className="card"><h3>🌍 বাইরে ছড়ানো — অনুমতি ও অবস্থা</h3>
      {!social && <p className="muted">অবস্থা লোড হচ্ছে…</p>}
      {social && <>
        <h4>⏳ অনুমতির অপেক্ষায় ({bnNum(social.approval_queue.length)})</h4>
        {!social.approval_queue.length && <p className="muted">কেউ অনুমতির অপেক্ষায় নেই।</p>}
        {social.approval_queue.map((it: any) => <div key={it.post_id} className="row"
          style={{ borderBottom: '1px solid var(--border)', padding: '7px 0', flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 180 }}>
            <b>{it.headline || it.title || (it.body || '').slice(0, 60) || ('#' + it.post_id)}</b>
            <span className="muted" style={{ display: 'block' }}>আপলোড করেছেন: {it.author_name} · {it.platform_labels.join(', ')}</span>
          </span>
          <button className="btn small green" onClick={() => call('/admin/social/approve/' + it.post_id, 'POST', {}, 'অনুমতি দেওয়া হয়েছে')}>✅ অনুমতি দিন</button>
          <button className="btn small grey" onClick={() => call('/admin/social/reject/' + it.post_id, 'POST', {}, 'বাতিল করা হয়েছে')}>❌ বাতিল</button>
        </div>)}
        <h4>📡 প্ল্যাটফর্ম অনুযায়ী অবস্থা</h4>
        {social.platforms.map((pl: any) => <div key={pl.id}
          style={{ borderBottom: '1px solid var(--border)', padding: '7px 0' }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: 180 }}><b>{pl.label}</b>{' '}
              <span className="pill">{pl.configured ? '✅ চাবি বসানো আছে' : '⚠️ চাবি বসানো বাকি'}</span>
              <span className="muted" style={{ display: 'block', fontSize: 13 }}>
                ⏳ অনুমতি বাকি {bnNum(pl.counts.pending_approval)} · অপেক্ষায় {bnNum(pl.counts.pending)} ·
                ✅ গেছে {bnNum(pl.counts.posted)} · ❌ ব্যর্থ {bnNum(pl.counts.failed)}</span>
              {pl.note && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{pl.note}</span>}
            </span>
            <button className="btn small" onClick={() => call('/admin/social/process', 'POST', { platform: pl.id }, 'পাঠানোর চেষ্টা হয়েছে')}>এখন পাঠান</button>
          </div>
        </div>)}
        {social.no_api.map((pl: any) => <div key={pl.id}
          style={{ borderBottom: '1px solid var(--border)', padding: '7px 0' }}>
          <b>{pl.label}</b> <span className="pill">সরাসরি পাঠানোর ব্যবস্থা নেই</span>
          <span className="muted" style={{ display: 'block', fontSize: 13 }}>{pl.reason}</span>
        </div>)}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small" onClick={() => call('/admin/social/process', 'POST', {}, 'সব প্ল্যাটফর্মে পাঠানোর চেষ্টা হয়েছে')}>🌍 সবখানে এখন পাঠান</button>
        </div>
        <h4>🧾 সাম্প্রতিক আইটেম</h4>
        {!social.items.length && <p className="muted">এখনো বাইরে ছড়ানোর আইটেম নেই।</p>}
        {social.items.slice(0, 40).map((it: any) => <div key={it.id} className="row"
          style={{ borderBottom: '1px solid var(--border)', padding: '7px 0', flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 180 }}>
            <b>{it.headline || it.title || (it.body || '').slice(0, 60) || ('#' + it.post_id)}</b>{' '}
            <span className="pill">{it.platform_label}</span>{' '}
            <span className="pill">{it.status === 'posted' ? '✅ গেছে'
              : it.status === 'failed' ? '❌ ব্যর্থ'
              : it.status === 'pending_approval' ? '⏳ অনুমতি বাকি'
              : it.status === 'rejected' ? '🚫 বাতিল' : '⏳ অপেক্ষায়'}</span>
            <span className="muted" style={{ display: 'block', fontSize: 13 }}>আপলোড করেছেন: {it.author_name}</span>
            {it.error && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{it.error}</span>}
          </span>
          {it.external_url && <a className="btn small grey" href={it.external_url} target="_blank" rel="noreferrer">দেখুন ↗</a>}
          {it.status === 'failed' && <button className="btn small"
            onClick={() => call('/admin/social/retry/' + it.post_id, 'POST', { platform: it.platform }, 'আবার চেষ্টা হয়েছে')}>আবার পাঠান</button>}
        </div>)}
        <p className="muted">চাবি বসানোর নিয়ম SOCIAL-SETUP-BN.md ফাইলে আছে। চাবি কখনো চ্যাটে দেবেন না।</p>
      </>}
    </div>
    <AdminPanel5 />
    <AdminExtra me={me} />
    <div className="card"><h3>📜 অডিট লগ</h3>
      {logs.length === 0 && <p className="muted">লগ নেই।</p>}
      {logs.slice(0, 30).map((l) => <div key={l.id} className="muted">{l.created_at} — {l.action} {l.details}</div>)}
    </div>
  </div>;
}

function RightRail({ me, go }: any) {
  const [friends, setFriends] = useState<any[]>([]);
  const [sugg, setSugg] = useState<any[]>([]);
  const [trend, setTrend] = useState<any[]>([]);
  useEffect(() => {
    api('/feed').then((r) => setTrend([...r.posts].sort((a: any, b: any) => (b.reaction_total + b.comment_count) - (a.reaction_total + a.comment_count)).slice(0, 5))).catch(() => {});
    if (me) api('/friends').then((r) => { setFriends(r.friends); setSugg((r.suggestions || []).filter((u: User) => u.id !== me.id).slice(0, 5)); }).catch(() => {});
  }, [me]);
  return <div>
    {me && (friends.length > 0 || sugg.length > 0) && <div className="card"><h3>বন্ধু ({bnNum(friends.length)})</h3>
      {friends.length === 0 && <p className="muted">এখনো বন্ধু নেই।</p>}
      {friends.slice(0, 8).map((u: User) => <div key={u.id} className="row" style={{ padding: '4px 0' }}>
        <Avatar user={u} size={30} /><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('profile', u.id)}>{u.name}</b>
        <button className="btn small grey" onClick={() => go('messenger', u.id)}>💬</button></div>)}
      {sugg.length > 0 && <><h3>পরিচিত হতে পারেন</h3>
        {sugg.map((u: User) => <div key={u.id} className="row" style={{ padding: '4px 0' }}>
          <Avatar user={u} size={30} /><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('profile', u.id)}>{u.name}</b></div>)}</>}
    </div>}
    {trend.length > 0 && <div className="card"><h3>এখন আলোচনায়</h3>
      {trend.map((p: any) => <div key={p.id} style={{ padding: '4px 0' }}>
        <b>{p.headline || p.title || (p.body || '').slice(0, 60)}</b>
        <div className="muted">❤️ {bnNum(p.reaction_total)} · 💬 {bnNum(p.comment_count)}</div></div>)}
      <p className="muted">স্পনসরড বিজ্ঞাপন শুধু আসল বিজ্ঞাপন চালু হলেই দেখাবে — ভুয়া বিজ্ঞাপন নয়।</p>
    </div>}
  </div>;
}
