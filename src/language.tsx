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
      <p className="muted fb-lang-note">🌐 {t(lang, 'languageNote')}</p>
      <h3 className="fb-setgroup">{t(lang, 'suggested')}</h3>
      <div role="radiogroup" aria-label={t(lang, 'suggested')}>
        {SUGGESTED_LANGUAGES.map(row)}
      </div>
      {!seeAll
        ? <button type="button" className="fb-lang-seeall" aria-expanded={false}
            onClick={() => setSeeAll(true)}>{t(lang, 'allLanguages')} ({ALL_LANGUAGES_SORTED.length}) ▾</button>
        : <>
          <h3 className="fb-setgroup" style={{ marginTop: 18 }}>
            {t(lang, 'allLanguages')} ({ALL_LANGUAGES_SORTED.length})</h3>
          <div role="radiogroup" aria-label={t(lang, 'allLanguages')}>
            {ALL_LANGUAGES_SORTED.map(row)}
          </div>
        </>}
    </div>
  );
}
