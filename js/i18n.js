/**
 * i18n loader.
 * Adding a new language = add its code+metadata to data/i18n/languages.json
 * and create data/i18n/<code>.json. No JS changes required.
 */
const I18N = (() => {
  const FALLBACK_LANG = 'it';

  // La stessa versione scritta nel link a questo file (index.html,
  // "js/i18n.js?v=..."): così anche i JSON del menu e delle traduzioni si
  // scaricano nuovi dopo una pubblicazione, invece di restare in cache.
  const ASSET_VERSION = (() => {
    try {
      return new URL(document.currentScript.src).searchParams.get('v') || '';
    } catch (e) {
      return '';
    }
  })();

  function versioned(path) {
    return ASSET_VERSION ? `${path}?v=${encodeURIComponent(ASSET_VERSION)}` : path;
  }

  async function fetchJSON(path) {
    const res = await fetch(versioned(path));
    if (!res.ok) throw new Error(`Failed to load ${path}`);
    return res.json();
  }

  function loadLanguages() {
    return fetchJSON('data/i18n/languages.json');
  }

  function loadLangFile(code) {
    return fetchJSON(`data/i18n/${code}.json`);
  }

  function isPlainObject(v) {
    return v && typeof v === 'object' && !Array.isArray(v);
  }

  function deepMerge(base, override) {
    const out = { ...base };
    for (const key in override) {
      if (isPlainObject(override[key]) && isPlainObject(base[key])) {
        out[key] = deepMerge(base[key], override[key]);
      } else {
        out[key] = override[key];
      }
    }
    return out;
  }

  async function getTranslations(code) {
    const fallback = await loadLangFile(FALLBACK_LANG);
    if (code === FALLBACK_LANG) return fallback;
    try {
      const override = await loadLangFile(code);
      return deepMerge(fallback, override);
    } catch (e) {
      console.warn(`Missing translation file for "${code}", using fallback.`, e);
      return fallback;
    }
  }

  // Combines an already-fetched fallback dict with an already-fetched (or
  // failed/null) override dict, without triggering any network request.
  // Lets callers fire the fallback + override fetches in parallel with
  // everything else on first load, instead of waiting on a round trip
  // to resolve which language to fetch before fetching it.
  function combine(fallbackDict, overrideDict) {
    if (!overrideDict) return fallbackDict;
    return deepMerge(fallbackDict, overrideDict);
  }

  const STORAGE_KEY = 'pizzium_lang';

  // Codici che alcuni telefoni usano al posto dei nostri: i norvegesi
  // dicono "nb" (bokmål) o "nn" (nynorsk), i vecchi Android "iw" per
  // l'ebraico. Senza questa tabella quei clienti vedevano il menu in
  // italiano anche se la loro lingua c'è.
  const LANG_ALIASES = { nb: 'no', nn: 'no', iw: 'he' };

  // Paesi in cui si parla una lingua sola, usati solo come suggerimento
  // quando il telefono è in inglese ma indica il paese (es. "en-DE").
  // I paesi con più lingue (Svizzera, Belgio, Canada...) mancano apposta:
  // lì non si può indovinare. Un codice che non abbiamo in languages.json
  // viene semplicemente ignorato.
  const COUNTRY_LANG = {
    IT: 'it', SM: 'it',
    DE: 'de', AT: 'de',
    FR: 'fr',
    ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es', UY: 'es', EC: 'es',
    PT: 'pt', BR: 'pt',
    NL: 'nl', NO: 'no', SE: 'sv', RO: 'ro', HU: 'hu', HR: 'hr', SI: 'sl', RS: 'sr',
    CZ: 'cs', SK: 'sk', PL: 'pl', RU: 'ru', UA: 'uk', GR: 'el',
    CN: 'zh', TW: 'zh', JP: 'ja', KR: 'ko', TR: 'tr', IL: 'he',
    SA: 'ar', EG: 'ar', JO: 'ar', KW: 'ar', QA: 'ar'
  };

  // localStorage può mancare o lanciare errori (browser dentro Instagram,
  // navigazione in incognito): in quel caso la scelta resta almeno in
  // memoria per la visita in corso.
  const memoryStore = {};

  function storageGet(key) {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v;
    } catch (e) {}
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function storageSet(key, value) {
    memoryStore[key] = value;
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function storageRemove(key) {
    delete memoryStore[key];
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function savedLangCode() {
    return storageGet(STORAGE_KEY);
  }

  function saveLangCode(code) {
    storageSet(STORAGE_KEY, code);
  }

  // "pt-BR" → "pt", "nb-NO" → "no".
  function normalizeLangTag(tag) {
    const base = String(tag).split(/[-_]/)[0].toLowerCase();
    return LANG_ALIASES[base] || base;
  }

  // Le lingue impostate sul telefono, nell'ordine scelto dal cliente.
  function phoneLanguageTags() {
    const list = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    return Array.from(list).filter(Boolean);
  }

  // Codici delle lingue del telefono, normalizzati e senza doppioni.
  function phoneLangCodes() {
    const out = [];
    phoneLanguageTags().forEach(tag => {
      const code = normalizeLangTag(tag);
      if (code && !out.includes(code)) out.push(code);
    });
    return out;
  }

  // La lingua del paese indicato dalla prima lingua del telefono, se è un
  // paese con una lingua sola: "en-DE" → "de". Salta lo script ("Hant").
  function phoneCountryLangCode() {
    const first = phoneLanguageTags()[0];
    if (!first) return null;
    const region = String(first).split(/[-_]/).slice(1).find(p => /^[A-Za-z]{2}$/.test(p));
    return region ? COUNTRY_LANG[region.toUpperCase()] || null : null;
  }

  // Prima ipotesi, fatta prima di sapere quali lingue esistono, così il
  // file della lingua si scarica in parallelo a tutto il resto.
  function guessInitialLangCode() {
    return savedLangCode() || phoneLangCodes()[0] || FALLBACK_LANG;
  }

  // La lingua vera con cui aprire il menu, ora che sappiamo quali abbiamo:
  // la scelta salvata, altrimenti la prima lingua del telefono che abbiamo,
  // altrimenti l'italiano.
  function resolveInitialLangCode(available) {
    const saved = savedLangCode();
    if (saved && available.includes(saved)) return saved;
    return phoneLangCodes().find(code => available.includes(code)) || FALLBACK_LANG;
  }

  // Returns undefined (not the path) when the key is absent, so callers can
  // tell "not translated" apart from "translated to this literal string" —
  // needed for optional fields like an item description that not every
  // dish has.
  function get(dict, path) {
    const parts = path.split('.');
    let cur = dict;
    for (const p of parts) {
      if (cur == null) return undefined;
      cur = cur[p];
    }
    return cur;
  }

  function t(dict, path) {
    const v = get(dict, path);
    return v == null ? path : v;
  }

  return {
    FALLBACK_LANG, versioned, loadLanguages, loadLangFile, getTranslations, combine,
    guessInitialLangCode, resolveInitialLangCode, savedLangCode, saveLangCode,
    phoneLangCodes, phoneCountryLangCode, storageGet, storageSet, storageRemove, get, t
  };
})();
