import React from 'react';
// Original clean SVG line icons (no emoji, no third-party assets).
const P: Record<string, React.ReactNode> = {
  menu: <><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></>,
  plusSquare: <><rect x="4" y="4" width="16" height="16" rx="4" /><line x1="12" y1="8.5" x2="12" y2="15.5" /><line x1="8.5" y1="12" x2="15.5" y2="12" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><line x1="16" y1="16" x2="20.5" y2="20.5" /></>,
  chat: <><path d="M12 3.5c4.9 0 8.5 3.4 8.5 7.7 0 4.3-3.6 7.8-8.5 7.8-1 0-2-.15-2.9-.45L5 20l1.1-3.3C4.2 15.2 3.5 13.3 3.5 11.2 3.5 6.9 7.1 3.5 12 3.5z" /><path d="M7.6 13.6l2.7-2.9 2.1 2.1 3.4-3.7-2.7 2.9-2.1-2.1z" fill="currentColor" stroke="none" /></>,
  home: <><path d="M4 11l8-7 8 7" /><path d="M6.5 9.5V20h11V9.5" /><path d="M10 20v-5h4v5" /></>,
  news: <><rect x="4" y="5" width="13" height="14" rx="2" /><path d="M17 9h2.5a1.5 1.5 0 0 1 1.5 1.5V17a2 2 0 0 1-2 2H6" /><line x1="7.5" y1="9" x2="13.5" y2="9" /><line x1="7.5" y1="12.5" x2="13.5" y2="12.5" /><line x1="7.5" y1="16" x2="11" y2="16" /></>,
  reels: <><rect x="4" y="4.5" width="16" height="15" rx="3.5" /><path d="M4 9.5h16M8.5 4.5l2.5 5M14.5 4.5l2.5 5" /><path d="M10.2 12.3v4.4l4-2.2z" fill="currentColor" stroke="none" /></>,
  bell: <><path d="M6 16.5v-5a6 6 0 0 1 12 0v5l1.5 2.5h-15z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>,
  photo: <><rect x="4" y="5" width="16" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M4.5 17.5l4.5-4 3.5 3 3-2.6 4 3.6" /></>,
  like: <><path d="M7 21v-9H4.5v9z" /><path d="M7 12.5l3.8-7.6c1.7 0 2.7 1.1 2.5 2.8L12.7 10H19a1.8 1.8 0 0 1 1.8 2.2l-1.2 6.3A2 2 0 0 1 17.6 20H7" /></>,
  comment: <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z" />,
  share: <path d="M13.5 4.5L21 11l-7.5 6.5v-4.2c-5 0-8.3 1.7-10.5 5 .6-6.3 3.9-10.3 10.5-10.8z" />,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5S14.4 18.2 12 20.5C9.6 18.2 8.4 15.3 8.4 12S9.6 5.8 12 3.5z" /></>,
  dots: <><circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" /></>,
  close: <><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></>,
  friends: <><circle cx="9" cy="8.5" r="3.5" /><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2" /><path d="M15.5 5.4a3.5 3.5 0 0 1 0 6.2M17.8 15c1.9.7 3 2.4 3.4 5" /></>,
  store: <><path d="M4.5 9.5L6 4.5h12l1.5 5a3.4 3.4 0 0 1-6.5 1.2 3.4 3.4 0 0 1-6.5-1.2 3.4 3.4 0 0 1-2-1.2z" /><path d="M5.5 13.5V20h13v-6.5M9.5 20v-4.5h5V20" /></>,
  video: <><rect x="3.5" y="6" width="12.5" height="12" rx="2.5" /><path d="M16 10.5l4.5-3v9l-4.5-3" /></>,
  bookmark: <path d="M6.5 4h11v16l-5.5-4-5.5 4z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  back: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M18 6l-2.1 2.1M8.1 15.9L6 18" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3.2 2" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="15" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  flag: <><path d="M5.5 21V4" /><path d="M5.5 4.5c4-2 7 2 12.5 0v8c-5.5 2-8.5-2-12.5 0" /></>,
  game: <><rect x="3" y="7.5" width="18" height="10" rx="5" /><path d="M8 10.8v3.4M6.3 12.5h3.4" /><circle cx="15.8" cy="11.3" r="1" fill="currentColor" stroke="none" /><circle cx="18" cy="13.8" r="1" fill="currentColor" stroke="none" /></>,
  megaphone: <><path d="M4 10.5v3l11 4.5v-12z" /><path d="M15 8.5a4.5 4.5 0 0 1 0 7M7 14l1.2 5h3L10 14.8" /></>,
  shield: <path d="M12 3.5l7 2.5v5.5c0 4.6-3 7.6-7 9-4-1.4-7-4.4-7-9V6z" />,
  camera: <><rect x="3.5" y="7" width="17" height="13" rx="3" /><circle cx="12" cy="13.5" r="3.6" /><path d="M8.5 7l1.4-2.5h4.2L15.5 7" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-3.8 3.7-5.7 7.5-5.7s6.7 1.9 7.5 5.7" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><circle cx="12" cy="15.2" r="1.6" fill="currentColor" stroke="none" /></>,
  trash: <><path d="M4.5 6.5h15M9.5 6V4.5h5V6M6.5 6.5l1 13h9l1-13" /><path d="M10 10.5v5M14 10.5v5" /></>,
  help: <><circle cx="12" cy="12" r="8.8" /><path d="M9.6 9.4A2.6 2.6 0 1 1 12 12.6v1" /><circle cx="12" cy="16.8" r="1.2" fill="currentColor" stroke="none" /></>,
  keyboard: <><rect x="3" y="6.5" width="18" height="11" rx="2" /><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M6.5 13.5h.01M17.5 13.5h.01M9 13.5h6" /></>,
  access: <><circle cx="12" cy="5" r="2" fill="currentColor" stroke="none" /><path d="M4.5 9.5c5 1 10 1 15 0M12 10v4.5M12 14.5L9 20M12 14.5l3 5.5" /></>,
  /* Menu rows (owner screenshot 2026-12-24): thin outline icons, no fill,
     no coloured circles — Saved/Memories/Marketplace/Groups/Games and the
     Help/Settings/Subscriptions/Also-from accordions. */
  memories: <><path d="M4.6 8.2A8.6 8.6 0 1 1 3.4 13" /><path d="M3.2 4.6v4.2h4.2" /><path d="M12 7.6V12l3.1 2" /></>,
  groups: <><circle cx="8.6" cy="8.8" r="3.2" /><path d="M2.8 19.6c.5-3.2 2.8-4.9 5.8-4.9s5.3 1.7 5.8 4.9" /><circle cx="16.6" cy="9.6" r="2.7" /><path d="M16.9 14.9c2.2.4 3.8 2 4.2 4.7" /></>,
  dollar: <><circle cx="12" cy="12" r="8.8" /><path d="M12 6.2v11.6M15.3 8.6c-.7-1-1.9-1.5-3.3-1.5-1.9 0-3.3 1-3.3 2.5 0 3.4 6.7 1.7 6.7 4.7 0 1.5-1.5 2.6-3.4 2.6-1.5 0-2.8-.6-3.5-1.7" /></>,
  diamond: <><path d="M7 4.5h10l3.6 5L12 20 3.4 9.5z" /><path d="M3.4 9.5h17.2M8.6 4.5L12 9.5l3.4-5M12 9.5V20" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.6" /><rect x="13" y="4" width="7" height="7" rx="1.6" /><rect x="4" y="13" width="7" height="7" rx="1.6" /><rect x="13" y="13" width="7" height="7" rx="1.6" /></>,
  chevronDown: <path d="M5.5 9.5L12 16l6.5-6.5" />,
  book: <><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.7A1.7 1.7 0 0 0 5 19.7z" /><path d="M5 19.7V4.5M19 18H6.7A1.7 1.7 0 0 0 5 19.7" /></>,
  service: <><path d="M4 17.5h16M5.5 17.5a6.5 6.5 0 0 1 13 0" /><path d="M12 11V8.8M9.8 8.8h4.4M3 20.5h18" /></>,
  /* Settings page + menu accordion (owner Facebook screenshots
     2026-12-24): thin outline icons, black, ~28px rows. */
  infinity: <path d="M18.6 7.2a4.9 4.9 0 1 1 0 9.6c-4.6 0-8.6-9.6-13.2-9.6a4.9 4.9 0 1 0 0 9.6c4.6 0 8.6-9.6 13.2-9.6z" />,
  one: <><circle cx="12" cy="12" r="8.8" /><path d="M10.2 8.6l2.3-1.4v9.6M9.4 16.8h5" /></>,
  family: <><path d="M4 11l8-6.5L20 11M6 9.5V20h12V9.5" /><circle cx="9.6" cy="13.4" r="1.9" /><path d="M6.6 19c.4-1.9 1.6-2.9 3-2.9s2.6 1 3 2.9M15.4 12.2a1.7 1.7 0 1 1 0 3.4M16.8 16.4c1.2.4 2 1.4 2.3 2.9" /></>,
  sliders: <><path d="M4.5 7h9M17.5 7h2M4.5 12h3M11.5 12h8M4.5 17h11M19.5 17h0" /><circle cx="15.5" cy="7" r="2.2" /><circle cx="9.5" cy="12" r="2.2" /><circle cx="17.5" cy="17" r="2.2" /></>,
  reaction: <><circle cx="12" cy="12" r="8.8" /><path d="M9.8 16.8v-5.4H7.6v5.4zM9.8 12.2l2.3-4.6c1 0 1.6.7 1.5 1.7l-.3 1.5h3.9a1.1 1.1 0 0 1 1.1 1.3l-.7 3.8a1.2 1.2 0 0 1-1.2 1H9.8" /></>,
  pin: <><path d="M9 4h6l-.8 6.2 3.3 3.3H6.5l3.3-3.3z" /><path d="M12 13.5V21" /></>,
  media: <><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M10.2 9.3v5.4l4.8-2.7z" /></>,
  download: <><circle cx="12" cy="12" r="8.8" /><path d="M12 7.5v7M8.8 11.6L12 14.8l3.2-3.2M8.5 17.5h7" /></>,
  browser: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 9.5h16M7 7.3h.01M10 7.3h.01" /></>,
  flask: <><path d="M10 3.5h4M10.8 3.5v5.4L5.6 18a2 2 0 0 0 1.8 3h9.2a2 2 0 0 0 1.8-3L13.2 8.9V3.5" /><path d="M8 14.5h8" /></>,
  promode: <><circle cx="11" cy="9" r="3.6" /><path d="M4.5 20c.6-3.6 3.2-5.5 6.5-5.5 1.6 0 3 .5 4.1 1.4M15.5 20.5l1.8-1.8 3.7-3.7M17.6 12.8l3.6 3.6" /></>,
  findContact: <><circle cx="10" cy="8.4" r="3.4" /><path d="M4 20c.5-3.4 2.9-5.2 6-5.2 1.2 0 2.3.3 3.2.8" /><circle cx="16.8" cy="16.8" r="3.4" /><path d="M19.3 19.3L21.5 21.5" /></>,
  postcard: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><circle cx="8.6" cy="10" r="1.7" /><path d="M12.5 10h4M6.8 15.5h10.4" /></>,
  storiesPlus: <><circle cx="12" cy="12" r="8.6" strokeDasharray="4.5 3.4" /><path d="M12 8.5v7M8.5 12h7" /></>,
  followers: <><rect x="4" y="8" width="16" height="11" rx="2" /><path d="M8.5 8V6.5A2.5 2.5 0 0 1 11 4h2a2.5 2.5 0 0 1 2.5 2.5V8M12 12v4M10 14h4" /></>,
  tag: <><path d="M4 4h7.5L20 12.5a2 2 0 0 1 0 2.8l-4.7 4.7a2 2 0 0 1-2.8 0L4 11.5z" /><circle cx="8" cy="8" r="1.6" /></>,
  block: <><circle cx="9" cy="8.4" r="3.4" /><path d="M3.5 20c.5-3.4 2.8-5.2 5.5-5.2 1 0 1.9.2 2.7.7" /><circle cx="16.8" cy="16.8" r="4.2" /><path d="M13.9 13.9l5.8 5.8" /></>,
  active: <><circle cx="10" cy="8.4" r="3.6" /><path d="M3.8 20.2c.6-3.8 3.1-5.7 6.2-5.7 1.5 0 2.9.4 4 1.3" /><circle cx="17.6" cy="17.6" r="3.4" fill="currentColor" stroke="none" /></>,
  paycard: <><rect x="3.5" y="6" width="17" height="12.5" rx="2.5" /><path d="M3.5 10h17M7 15h4" /></>,
  activity: <><rect x="5" y="4.5" width="14" height="16" rx="2.5" /><path d="M9 9.5h6M9 13h6M9 16.5h4" /></>,
  phone: <><rect x="7" y="3.5" width="10" height="17" rx="2.5" /><path d="M10.8 17.8h2.4" /></>,
  cube: <><path d="M12 3.5l8 4.3v8.4l-8 4.3-8-4.3V7.8z" /><path d="M4 7.8l8 4.3 8-4.3M12 12.1v8.4" /></>,
  briefcase: <><rect x="3.5" y="8" width="17" height="11.5" rx="2.5" /><path d="M9 8V6.5A2.5 2.5 0 0 1 11.5 4h1A2.5 2.5 0 0 1 15 6.5V8M3.5 13h17M10 13v2h4v-2" /></>,
  terms: <><path d="M6 3.5h12.5v17H6z" /><path d="M6 3.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2M9.5 8h6M9.5 11.5h6" /></>,
  cookies: <><circle cx="12" cy="12" r="8.8" /><path d="M8.5 10.5h.01M12 8h.01M15.5 11h.01M10 14.5h.01M14.5 15.5h.01" strokeWidth="3.4" /></>,
  standards: <><path d="M12 20.5S4 15.6 4 9.9A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z" /></>,
  userGear: <><circle cx="10" cy="8.4" r="3.6" /><path d="M3.8 20.2c.6-3.8 3.1-5.7 6.2-5.7 1.2 0 2.3.3 3.3.9" /><circle cx="17.4" cy="17.4" r="2.1" /><path d="M17.4 12.9v1.6M17.4 20.3v1.6M12.9 17.4h1.6M20.3 17.4h1.6M14.2 14.2l1.1 1.1M19.5 19.5l1.1 1.1M20.6 14.2l-1.1 1.1M15.3 19.5l-1.1 1.1" /></>,
  homeKey: <><path d="M4 11l8-6.5L20 11M6 9.5V20h12V9.5" /><circle cx="12" cy="13.6" r="2" /><path d="M12 15.6v2.6" /></>,
  monitor: <><rect x="3.5" y="5" width="17" height="12" rx="2.5" /><path d="M9.5 20.5h5M12 17v3.5" /></>,
  link: <><path d="M10.5 13.5l3-3M13.8 9.2l2.4-2.4a3.9 3.9 0 0 1 5.5 5.5l-2.4 2.4M10.2 14.8l-2.4 2.4a3.9 3.9 0 0 1-5.5-5.5l2.4-2.4" /></>,
  pencil: <><path d="M14.5 4.5l5 5L8 21H3v-5z" /><path d="M12.5 6.5l5 5" /></>,
  appicon: <><circle cx="12" cy="12" r="9" /><path d="M14.8 7.2v6.1a2.6 2.6 0 0 1-5.2 0M8.2 16.8c1.2.9 3 1.2 4.6.7" /></>,
  /* Profile settings (owner Facebook screenshots 2026-12-24, profile
     three-dot): thin outline icons, black, ~28px rows. */
  highlight: <><circle cx="12" cy="12" r="8.8" strokeDasharray="4.6 3.2" /><path d="M12 16.8S8.2 14.2 8.2 11.4a2.2 2.2 0 0 1 3.8-1.5 2.2 2.2 0 0 1 3.8 1.5c0 2.8-3.8 5.4-3.8 5.4z" /></>,
  archive: <><rect x="3.5" y="4.5" width="17" height="4.6" rx="1.6" /><path d="M5.5 9.1v9.4a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V9.1M10 13.4h4" /></>,
  review: <><path d="M5 4.5h13.5v15H7.2A2.2 2.2 0 0 1 5 17.3z" /><path d="M5 17.3V4.5M9 9h6M9 12.5h6" /></>,
  eye: <><path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z" /><circle cx="12" cy="12" r="3.2" /></>,
};
/* Filled variants for the active tab (Facebook tab icons are solid when
   selected, bold outline otherwise) — original shapes, same 24px box. */
const F: Record<string, React.ReactNode> = {
  home: <path d="M12 3.2l8.8 7.6h-2.6V20a1.5 1.5 0 0 1-1.5 1.5h-3.4v-5.6h-2.6v5.6H7.3A1.5 1.5 0 0 1 5.8 20v-9.2H3.2z" />,
  reels: <><rect x="3.5" y="4" width="17" height="16" rx="4" /><path d="M10 9.2v5.6l5-2.8z" fill="#fff" stroke="none" /></>,
  chat: <path d="M12 3.5c4.9 0 8.5 3.4 8.5 7.7 0 4.3-3.6 7.8-8.5 7.8-1 0-2-.15-2.9-.45L5 20l1.1-3.3C4.2 15.2 3.5 13.3 3.5 11.2 3.5 6.9 7.1 3.5 12 3.5z" />,
  bell: <path d="M12 3a6 6 0 0 1 6 6v4.5l1.8 3.5H4.2L6 13.5V9a6 6 0 0 1 6-6zm-2.2 16.5a2.3 2.3 0 0 0 4.4 0z" />,
  friends: <><circle cx="9" cy="8.2" r="3.8" /><path d="M2.8 20.2c.5-3.8 3-5.7 6.2-5.7s5.7 1.9 6.2 5.7z" /><path d="M15.6 4.9a3.8 3.8 0 0 1 0 6.9c1.9.8 3.1 2.6 3.5 5.4h-2.6c-.4-3-1.5-4.8-3.4-5.6a5.2 5.2 0 0 0 2.5-6.7z" /></>,
  menu: <><rect x="3.5" y="6" width="17" height="2.8" rx="1.4" /><rect x="3.5" y="10.6" width="17" height="2.8" rx="1.4" /><rect x="3.5" y="15.2" width="17" height="2.8" rx="1.4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.2l3.6 2.1" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></>,
  bookmark: <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.6L5 21V4.5a1 1 0 0 1 1-1z" />,
  video: <><rect x="2.8" y="5.5" width="13.4" height="13" rx="3" /><path d="M16.2 10.3l5-3.3v10l-5-3.3z" /></>,
  store: <><path d="M4.2 9.8L5.8 4h12.4l1.6 5.8a3.6 3.6 0 0 1-7 1.4 3.6 3.6 0 0 1-7.6 0 3.6 3.6 0 0 1-1-1.4z" /><path d="M5.5 14.2V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5.8a5.4 5.4 0 0 1-4.2.6 5.4 5.4 0 0 1-4.6 0 5.4 5.4 0 0 1-4.2-.6z" /></>,
  news: <><path d="M4 4.5h13v15H6a2 2 0 0 1-2-2z" /><path d="M17 9h2.5A1.5 1.5 0 0 1 21 10.5V18a2.5 2.5 0 0 1-2.5 2.5H17z" opacity=".65" /><path d="M7 8.5h7M7 12h7M7 15.5h4.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M3.5 10h17" fill="none" stroke="#fff" strokeWidth="2.2" /><rect x="7" y="2.8" width="2.6" height="4.4" rx="1.3" /><rect x="14.4" y="2.8" width="2.6" height="4.4" rx="1.3" /></>,
  flag: <><rect x="4.6" y="3" width="2.6" height="18" rx="1.3" /><path d="M7.2 4.2c4.2-2.1 7.3 2 12.6 0v8.6c-5.3 2-8.4-2.1-12.6 0z" /></>,
  search: <path d="M10.8 3a7.8 7.8 0 1 0 4.7 13.9l4.6 4.6a1.8 1.8 0 0 0 2.5-2.5l-4.6-4.6A7.8 7.8 0 0 0 10.8 3zm0 3a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6z" />,
  megaphone: <path d="M3.5 10v4.2a1 1 0 0 0 1 1h1.7l1.4 5.3a1.4 1.4 0 0 0 2.7-.7l-1-4.4L19.8 20V4L6.2 8.8H4.5a1 1 0 0 0-1 1.2z" />,
  game: <><rect x="2.5" y="7" width="19" height="10.5" rx="5.2" /><path d="M8 10.2v4M6 12.2h4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /><circle cx="15.6" cy="10.9" r="1.25" fill="#fff" /><circle cx="18.1" cy="13.4" r="1.25" fill="#fff" /></>,
  shield: <path d="M12 2.8l7.6 2.7v5.7c0 5-3.2 8.3-7.6 10-4.4-1.7-7.6-5-7.6-10V5.5z" />,
  like: <path d="M2.8 21V10.6a1 1 0 0 1 1-1h3.4V21zm6-10.6l3.9-7.5c1.9-.2 3.1 1.1 2.9 3L14.9 9h5.2a2 2 0 0 1 2 2.4l-1.3 6.8A2.2 2.2 0 0 1 18.6 20H8.8z" />,
  comment: <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z" />,
  share: <path d="M13.5 4.5L21 11l-7.5 6.5v-4.2c-5 0-8.3 1.7-10.5 5 .6-6.3 3.9-10.3 10.5-10.8z" />,
  photo: <><rect x="3" y="4.5" width="18" height="15" rx="3" /><circle cx="8.8" cy="9.6" r="1.9" fill="#fff" /><path d="M3 17.8l5.2-4.6 3.8 3.2 3.2-2.8L21 18.4V16.5a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3z" fill="#fff" opacity=".9" /></>,
  user: <><circle cx="12" cy="7.8" r="4.2" /><path d="M12 13.4c-4.4 0-7.8 2.6-8.6 7.1h17.2c-.8-4.5-4.2-7.1-8.6-7.1z" /></>,
  lock: <><path d="M12 2.8a5 5 0 0 1 5 5v2.7h.5A1.5 1.5 0 0 1 19 12v7.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5V12a1.5 1.5 0 0 1 1.5-1.5H7V7.8a5 5 0 0 1 5-5zm0 3a2 2 0 0 0-2 2v2.7h4V7.8a2 2 0 0 0-2-2z" /></>,
  trash: <path d="M9 3.5h6a1 1 0 0 1 1 1V6h4a1 1 0 0 1 0 2h-.7l-1 11.4a2 2 0 0 1-2 1.8H7.7a2 2 0 0 1-2-1.8L4.7 8H4a1 1 0 0 1 0-2h4V4.5a1 1 0 0 1 1-1z" />,
  help: <><circle cx="12" cy="12" r="9.2" /><path d="M9.4 9.2A2.9 2.9 0 1 1 12 13v1.2" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /><circle cx="12" cy="17.2" r="1.4" fill="#fff" /></>,
  gear: <><path d="M12 8.6A3.4 3.4 0 1 0 12 15.4 3.4 3.4 0 0 0 12 8.6z" fill="#fff" /><path d="M20.6 13.4a8.7 8.7 0 0 0 0-2.8l2-1.6-2-3.4-2.4 1a8.8 8.8 0 0 0-2.4-1.4L15.4 2.6h-4l-.4 2.6a8.8 8.8 0 0 0-2.4 1.4l-2.4-1-2 3.4 2 1.6a8.7 8.7 0 0 0 0 2.8l-2 1.6 2 3.4 2.4-1a8.8 8.8 0 0 0 2.4 1.4l.4 2.6h4l.4-2.6a8.8 8.8 0 0 0 2.4-1.4l2.4 1 2-3.4z" /></>,
  globe: <><circle cx="12" cy="12" r="9.2" /><path d="M2.8 12h18.4M12 2.8c2.6 2.5 3.9 5.6 3.9 9.2s-1.3 6.7-3.9 9.2c-2.6-2.5-3.9-5.6-3.9-9.2S9.4 5.3 12 2.8z" fill="none" stroke="#fff" strokeWidth="2" /></>,
  moon: <path d="M20.5 14.8A9 9 0 1 1 9.2 3.5a7.2 7.2 0 0 0 11.3 11.3z" />,
  sun: <><circle cx="12" cy="12" r="4.4" /><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></>,
  keyboard: <><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6 9.8h.01M9.7 9.8h.01M13.4 9.8h.01M17.1 9.8h.01M6 13.8h.01M17.6 13.8h.01M9 13.8h6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></>,
  access: <><circle cx="12" cy="4.6" r="2.3" /><path d="M4 9.2c5.3 1.1 10.7 1.1 16 0l-.5 2.6c-2.3-.5-4.6-.8-6.9-.9v3.2l3.2 6.4h-3L12 15l-.8 5.5h-3l3.2-6.4v-3.2c-2.3.1-4.6.4-6.9.9z" /></>,
};
export function Icon({ name, size = 24, filled }: { name: string; size?: number; filled?: boolean }) {
  // Facebook mobile visual weight: glyphs render larger than the nominal
  // size (24 -> 28 tab/header, 20 -> 23 actions, 30 -> 35 menu cards)
  // with a bold 2.5 stroke; active/selected icons are solid filled.
  const px = Math.round(size * 1.17);
  if (filled && F[name]) return <svg className="svgicon" width={px} height={px} viewBox="0 0 24 24"
    fill="currentColor" stroke="none" aria-hidden="true">{F[name]}</svg>;
  return <svg className="svgicon" width={px} height={px} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>;
}

/* Recognizable share-target brand marks (simplified original drawings in
   each service's own colour, so people instantly know where it goes —
   exactly how Facebook's share sheet shows WhatsApp/Facebook/etc.). */
export function BrandIcon({ name, size = 56 }: { name: string; size?: number }) {
  const inner: Record<string, React.ReactNode> = {
    whatsapp: <><circle cx="24" cy="24" r="24" fill="#25d366" /><path d="M24 10.5a13.2 13.2 0 0 0-11.3 19.9L10.5 38l7.8-2.1A13.2 13.2 0 1 0 24 10.5z" fill="#fff" /><path d="M19.2 17.6c.4-.9 1-1 1.5-1h1.2c.4 0 .9.1 1.2 1l.7 1.9c.2.4.1.9-.2 1.3l-.8 1c1 2 2.6 3.6 4.7 4.6l1-.8c.4-.3.9-.4 1.3-.2l1.9.7c.9.3 1 .8 1 1.2v1.2c0 .5-.1 1.1-1 1.5-5.9 2.7-14.6-4.9-12.5-12.4z" fill="#25d366" /></>,
    facebook: <><circle cx="24" cy="24" r="24" fill="#1877f2" /><path d="M32.5 40h-6.8V26.5h-4.6v-5.6h4.6v-4.1c0-4.6 2.8-7.1 7-7.1h4v5.7h-2.9c-1.5 0-1.9.7-1.9 2v3.5h5l-.7 5.6h-4.3z" fill="#fff" transform="translate(-1.5 1)" /></>,
    messenger: <><defs><linearGradient id="msggrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#0099ff" /><stop offset=".55" stopColor="#a033ff" /><stop offset="1" stopColor="#ff5280" /></linearGradient></defs><circle cx="24" cy="24" r="24" fill="url(#msggrad)" /><path d="M24 9.5c8.3 0 14.5 5.7 14.5 13.4S32.3 36.3 24 36.3c-1.7 0-3.4-.3-4.9-.8L13.5 38l1.5-5.2C11.9 30.4 9.5 26.9 9.5 22.9 9.5 15.2 15.7 9.5 24 9.5z" fill="#fff" /><path d="M15.8 28.6l6.4-6.9 5 4.8 8-8.7-6.4 6.9-5-4.8z" fill="url(#msggrad)" /></>,
    telegram: <><circle cx="24" cy="24" r="24" fill="#229ed9" /><path d="M38.5 12.5L9.8 23.6c-.9.4-.9 1.7.1 2l7.3 2.3 2.8 8.7c.3.8 1.3 1 2 .4l4.2-4 7.6 5.6c.8.6 2 .2 2.2-.8l4-23.4c.2-1.1-.8-2-1.5-1.9zM20 27l15.4-9.7c.3-.2.6.3.3.5L22.6 29.6l-.5 5.2z" fill="#fff" /></>,
    x: <><circle cx="24" cy="24" r="24" fill="#000" /><path d="M17 13h4.6l4.9 6.8L32.4 13h3l-7.6 9 8 11h-4.6l-5.4-7.5L19.4 33h-3l8.1-9.6z" fill="#fff" transform="translate(-1.7 1.5)" /></>,
    copy: <><circle cx="24" cy="24" r="24" fill="#e4e6eb" /><path d="M20.5 27.5l7-7M24.8 17.2l2.6-2.6a6.4 6.4 0 0 1 9 9l-2.6 2.6M23.2 30.8l-2.6 2.6a6.4 6.4 0 0 1-9-9l2.6-2.6" fill="none" stroke="#050505" strokeWidth="3.4" strokeLinecap="round" /></>,
    story: <><circle cx="24" cy="24" r="21.5" fill="none" stroke="#c9a227" strokeWidth="4" /><circle cx="24" cy="24" r="15" fill="#0d2a54" /><path d="M24 17v14M17 24h14" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" /></>,
    group: <><circle cx="24" cy="24" r="24" fill="#0d2a54" /><circle cx="19" cy="19" r="5.4" fill="#fff" /><path d="M9.5 36c.9-5.4 4.6-8.2 9.5-8.2s8.6 2.8 9.5 8.2z" fill="#fff" /><circle cx="31.5" cy="20.5" r="4.4" fill="#e6c65c" /><path d="M30 28.4c4.3.5 7.3 3.1 8.1 7.6h-5.4c-.6-3.4-2-5.9-4.4-7.3z" fill="#e6c65c" /></>,
    more: <><circle cx="24" cy="24" r="24" fill="#e4e6eb" /><circle cx="14" cy="24" r="3.2" fill="#050505" /><circle cx="24" cy="24" r="3.2" fill="#050505" /><circle cx="34" cy="24" r="3.2" fill="#050505" /></>,
    status: <><circle cx="24" cy="24" r="21.5" fill="none" stroke="#25d366" strokeWidth="4.5" strokeDasharray="9 6" /><circle cx="24" cy="24" r="13" fill="#25d366" /><path d="M24 17.5a6.5 6.5 0 0 0-5.6 9.8l-1.1 3.7 3.9-1A6.5 6.5 0 1 0 24 17.5z" fill="#fff" /></>,
  };
  return <svg className="brandicon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">{inner[name]}</svg>;
}

/* Facebook-style toggle switch (settings): grey track off, brand navy
   track on, white knob slides. One design used everywhere. */
export function FbSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label}
    className={'fb-switch' + (on ? ' on' : '')} onClick={() => onChange(!on)}><span /></button>;
}
