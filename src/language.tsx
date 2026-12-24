import React, { useState } from 'react';
import {
  ALL_LANGUAGES_SORTED, SUGGESTED_LANGUAGES, LanguageOption,
  isTranslatedLang, t,
} from './i18n';
import { Icon } from './icons';

/* Language (Facebook-notes): back arrow + title, then one long list —
   Suggested group, then All languages alphabetical, each row in its own
   native name. Tap applies immediately — there is NO save button and no
   global app header on this screen. The caller persists (localStorage +
   profile language). Untranslated languages honestly fall back to
   English UI strings ('· English' in the row). */
export function LanguageScreen({ lang, onPick, onBack }: {
  lang: string;
  onPick: (code: string) => void;
  onBack: () => void;
}) {
  const [seeAll, setSeeAll] = useState(false);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const matches = (l: LanguageOption) => !needle
    || l.native.toLowerCase().includes(needle)
    || l.english.toLowerCase().includes(needle)
    || l.code.toLowerCase().includes(needle);
  const suggested = SUGGESTED_LANGUAGES.filter(matches);
  const all = ALL_LANGUAGES_SORTED.filter(matches);
  const row = (l: LanguageOption) => (
    <button key={l.code} type="button" role="radio" aria-checked={lang === l.code}
      className={'fb-lang-row' + (lang === l.code ? ' active' : '')}
      onClick={() => onPick(l.code)}>
      <span className="fb-lang-main">
        <b lang={l.code}>{l.native}</b>
        <span className="muted">
          {l.english}
          {isTranslatedLang(l.code) ? '' : ' · English'}
        </span>
      </span>
      {lang === l.code
        ? <span className="fb-lang-check" aria-label="বেছে নেওয়া">✓</span>
        : <span className="fb-lang-radio" aria-hidden />}
    </button>
  );
  return (
    <div className="fb-language">
      <div className="fb-screen-head">
        <button className="fb-search-back" aria-label={t(lang, 'back')} onClick={onBack}>
          <Icon name="back" size={26} /></button>
        <h2 style={{ margin: 0 }}>{t(lang, 'language')}</h2>
      </div>
      <label className="fb-search-field fb-lang-search">
        <Icon name="search" size={20} />
        <input placeholder={t(lang, 'searchPlaceholder')} value={q}
          onChange={(e) => setQ(e.target.value)} aria-label={t(lang, 'search')} />
        {q && <button type="button" className="fb-search-clear" aria-label="মুছুন"
          onClick={() => setQ('')}>✕</button>}
      </label>
      <p className="muted fb-lang-note">🌐 {t(lang, 'languageNote')}</p>
      <h3 className="fb-setgroup">{t(lang, 'suggested')}</h3>
      <div role="radiogroup" aria-label={t(lang, 'suggested')}>
        {suggested.map(row)}
      </div>
      {!seeAll && !needle
        ? <button type="button" className="fb-lang-seeall" aria-expanded={false}
            onClick={() => setSeeAll(true)}>{t(lang, 'allLanguages')} ({ALL_LANGUAGES_SORTED.length}) ▾</button>
        : <>
          <h3 className="fb-setgroup" style={{ marginTop: 18 }}>
            {t(lang, 'allLanguages')} ({ALL_LANGUAGES_SORTED.length})</h3>
          <div role="radiogroup" aria-label={t(lang, 'allLanguages')}>
            {all.map(row)}
          </div>
        </>}
    </div>
  );
}
