import { useState, useEffect } from 'react';
import { PARTS_UI_TEXT } from '../constants/partsData';

export type PartsLang = 'ar' | 'fr';

const LANG_KEY = 'market_auto_dz_parts_lang';

export function usePartsLang() {
  const [lang, setLangState] = useState<PartsLang>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'fr' ? 'fr' : 'ar';
    } catch {
      return 'ar';
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        const saved = localStorage.getItem(LANG_KEY);
        setLangState(saved === 'fr' ? 'fr' : 'ar');
      } catch {}
    };
    window.addEventListener('parts_lang_changed', sync);
    return () => window.removeEventListener('parts_lang_changed', sync);
  }, []);

  const setLang = (next: PartsLang) => {
    try {
      localStorage.setItem(LANG_KEY, next);
      window.dispatchEvent(new Event('parts_lang_changed'));
    } catch {}
    setLangState(next);
  };

  return {
    lang,
    setLang,
    t: PARTS_UI_TEXT[lang],
    isFr: lang === 'fr',
  };
}
