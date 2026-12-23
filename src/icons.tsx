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
  comment: <path d="M20 4.5H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3.5V20l4-3.5H20a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1z" />,
  share: <><circle cx="6" cy="12" r="2.6" /><circle cx="17.5" cy="5.5" r="2.6" /><circle cx="17.5" cy="18.5" r="2.6" /><path d="M8.4 10.8l6.7-4M8.4 13.2l6.7 4" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5S14.4 18.2 12 20.5C9.6 18.2 8.4 15.3 8.4 12S9.6 5.8 12 3.5z" /></>,
  dots: <><circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" /></>,
  close: <><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></>,
  friends: <><circle cx="9" cy="8.5" r="3.5" /><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2" /><path d="M15.5 5.4a3.5 3.5 0 0 1 0 6.2M17.8 15c1.9.7 3 2.4 3.4 5" /></>,
  store: <><path d="M4.5 9.5L6 4.5h12l1.5 5a3.4 3.4 0 0 1-6.5 1.2 3.4 3.4 0 0 1-6.5-1.2 3.4 3.4 0 0 1-2-1.2z" /><path d="M5.5 13.5V20h13v-6.5M9.5 20v-4.5h5V20" /></>,
  video: <><rect x="3.5" y="6" width="12.5" height="12" rx="2.5" /><path d="M16 10.5l4.5-3v9l-4.5-3" /></>,
  bookmark: <path d="M6.5 4h11v16l-5.5-4-5.5 4z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
};
export function Icon({ name, size = 24 }: { name: string; size?: number }) {
  return <svg className="svgicon" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>;
}
