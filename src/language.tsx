import React, { useState } from 'react';
import {
  ALL_LANGUAGES_SORTED, SUGGESTED_LANGUAGES, LanguageOption,
  isTranslatedLang, t,
} from './i18n';

/* Settings → Language and region (Facebook-notes): Suggested group +
   All languages alphabetical, each row in its own native name.
   Tap applies immediately — there is NO save button. The caller persists
   (localStorage + profile language). Untranslated languages honestly
   fall back to English UI strings (note shown on screen). */
export function LanguageScreen({ lang, onPick, onBack }: {
  lang: string;
  onPick: (code: string) => void;
  onBack: () => void;
}) {
  const [q, setQ] = useState('');
  const match = (l: LanguageOption) => !q
    || l.native.toLowerCase().includes(q.toLowerCase())
    || l.english.toLowerCase().includes(q.toLowerCase())
    || l.code.toLowerCase() === q.toLowerCase();
  const suggested = SUGGESTED_LANGUAGES.filter(match);
  const all = ALL_LANGUAGES_SORTED.filter(match);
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
    <div className="fb-settings">
      <div className="card fb-settings-head">
        <button className="fb-roundbtn" aria-label={t(lang, 'back')} onClick={onBack}>‹</button>
        <h2 style={{ margin: 0 }}>{t(lang, 'languageRegion')}</h2>
      </div>
      <div className="card">
        <input className="fbsearch-pill" placeholder={'🔎 ' + t(lang, 'searchPlaceholder')}
          value={q} onChange={(e) => setQ(e.target.value)}
          aria-label={t(lang, 'search')} />
        <p className="muted" style={{ margin: '10px 2px 0', lineHeight: 1.55 }}>
          🌐 {t(lang, 'languageNote')}
        </p>
      </div>
      {suggested.length > 0 && (
        <div className="card fb-settings-list">
          <h3 className="fb-setgroup">{t(lang, 'suggested')} ({suggested.length})</h3>
          <div role="radiogroup" aria-label={t(lang, 'suggested')}>{suggested.map(row)}</div>
        </div>)}
      <div className="card fb-settings-list">
        <h3 className="fb-setgroup">{t(lang, 'allLanguages')} ({all.length})</h3>
        <div role="radiogroup" aria-label={t(lang, 'allLanguages')}>{all.map(row)}</div>
        {all.length === 0 && <p className="muted">কোনো ভাষা পাওয়া যায়নি।</p>}
      </div>
    </div>
  );
}
