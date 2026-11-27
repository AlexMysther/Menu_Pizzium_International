const LEGEND_ORDER = ['vegetarian', 'vegan', 'lactose-free'];

// Categoria che non esiste in categories.json: raccoglie i piatti che lo
// staff consiglia dal pannello admin, presi da tutte le categorie vere.
const RECOMMENDED_CATEGORY = '__recommended__';

// Altra categoria virtuale: tutti i piatti vegetariani o vegani del menu,
// per chi non mangia carne o pesce (o li evita, es. chi mangia halal).
const VEG_CATEGORY = '__veg__';
const VEG_TAGS = ['vegetarian', 'vegan'];

function isVeg(item) {
  return (item.tags || []).some(tag => VEG_TAGS.includes(tag));
}

// Le categorie virtuali pescano da tutto il menu: lì i piatti si
// raggruppano per categoria vera invece che per gruppo.
function isCrossCategory(id) {
  return id === RECOMMENDED_CATEGORY || id === VEG_CATEGORY;
}

// Given e.g. "img/flags/it.png", returns the @2x retina variant path.
function retinaFlag(path) {
  return path.replace(/\.png$/, '@2x.png');
}

const state = {
  languages: [],
  currentLang: null,
  dict: null,
  itDict: null,
  glossary: [],
  categories: [],
  items: [],
  activeCategory: 'pizze',
  searchQuery: '',
  view: 'menu' // 'menu' | 'bevande'
};

const el = {
  langFlag: document.getElementById('langFlag'),
  langCode: document.getElementById('langCode'),
  langSwitchBtn: document.getElementById('langSwitchBtn'),
  langSheet: document.getElementById('langSheet'),
  langSheetHead: document.getElementById('langSheetHead'),
  langSheetTitleText: document.getElementById('langSheetTitleText'),
  langSheetClose: document.getElementById('langSheetClose'),
  langSuggested: document.getElementById('langSuggested'),
  langList: document.getElementById('langList'),
  infoBtn: document.getElementById('infoBtn'),
  infoPanel: document.getElementById('infoPanel'),
  infoBackdrop: document.getElementById('infoBackdrop'),
  infoPanelTitle: document.getElementById('infoPanelTitle'),
  infoPanelIntro: document.getElementById('infoPanelIntro'),
  legendList: document.getElementById('legendList'),
  infoCoverCharge: document.getElementById('infoCoverCharge'),
  menuTitle: document.getElementById('menuTitle'),
  searchInput: document.getElementById('searchInput'),
  categoryPills: document.getElementById('categoryPills'),
  categoryNote: document.getElementById('categoryNote'),
  menuList: document.getElementById('menuList'),
  noResults: document.getElementById('noResults'),
  bottomFixed: document.getElementById('bottomFixed'),
  pizzaPromoBar: document.getElementById('pizzaPromoBar'),
  tabMenuBtn: document.getElementById('tabMenuBtn'),
  tabBevandeBtn: document.getElementById('tabBevandeBtn'),
  infoGlossaryNote: document.getElementById('infoGlossaryNote'),
  glossPopover: document.getElementById('glossPopover'),
  glossTerm: document.getElementById('glossTerm'),
  glossDesc: document.getElementById('glossDesc'),
  imgLightbox: document.getElementById('imgLightbox'),
  imgLightboxImg: document.getElementById('imgLightboxImg'),
  imgLightboxClose: document.getElementById('imgLightboxClose'),
  consentBanner: document.getElementById('consentBanner'),
  consentTitle: document.getElementById('consentTitle'),
  consentBody: document.getElementById('consentBody'),
  consentLearnMore: document.getElementById('consentLearnMore'),
  consentAccept: document.getElementById('consentAccept'),
  consentDecline: document.getElementById('consentDecline'),
  privacyLink: document.getElementById('privacyLink'),
  langNotice: document.getElementById('langNotice'),
  langNoticeText: document.getElementById('langNoticeText'),
  langNoticeChange: document.getElementById('langNoticeChange'),
  langNoticeAltWrap: document.getElementById('langNoticeAltWrap'),
  langNoticeAlt: document.getElementById('langNoticeAlt'),
  langNoticeClose: document.getElementById('langNoticeClose')
};

async function init() {
  // Fire every first-load request in one parallel batch, including a
  // speculative fetch of the browser/saved language: waiting for
  // languages.json to resolve before fetching the language file would
  // turn one round trip of latency into two on every page load, which
  // is the dominant cost on a slow venue wifi/4G connection (the JSON
  // payloads themselves are only ~20KB total).
  // Primo accesso = nessuna lingua salvata. Va letto prima di
  // applyLanguage, che salva subito la lingua con cui si apre il menu.
  const isFirstVisit = I18N.savedLangCode() === null;
  const guessCode = I18N.guessInitialLangCode();
  const needsOverride = guessCode !== I18N.FALLBACK_LANG;

  const [languages, categories, items, fallbackDict, guessDict] = await Promise.all([
    I18N.loadLanguages(),
    fetch('data/menu/categories.json').then(r => r.json()),
    fetch('data/menu/items.json').then(r => r.json()),
    I18N.loadLangFile(I18N.FALLBACK_LANG),
    needsOverride ? I18N.loadLangFile(guessCode).catch(() => null) : Promise.resolve(null)
  ]);

  state.languages = languages;
  state.categories = categories.sort((a, b) => a.order - b.order);
  state.items = items;
  // Kept around (not just used for the fallback merge) so pizza names can
  // always show the Italian original alongside the active language.
  state.itDict = fallbackDict;

  const codes = languages.map(l => l.code);
  const initialLang = I18N.resolveInitialLangCode(codes);
  // Quasi sempre l'ipotesi era giusta e il file è già arrivato. Serve un
  // secondo giro solo quando la prima lingua del telefono non c'è e si
  // ripiega sulla seconda (es. finlandese + inglese → inglese).
  let overrideDict = initialLang === guessCode ? guessDict : null;
  if (initialLang !== I18N.FALLBACK_LANG && !overrideDict) {
    overrideDict = await I18N.loadLangFile(initialLang).catch(() => null);
  }
  const dict = initialLang === I18N.FALLBACK_LANG
    ? fallbackDict
    : I18N.combine(fallbackDict, overrideDict);

  applyLanguage(initialLang, dict);
  bindEvents();

  const help = firstVisitHelpMode(isFirstVisit);

  // Esauriti e consigliati arrivano in tempo reale su tutti i dispositivi
  // collegati (vedi js/live-menu.js). ConsentManager carica Firebase solo
  // dopo che il cliente ha accettato il banner di consenso (vedi
  // js/consent.js) — finché non lo fa, nessuna chiamata a Google parte e
  // il menu si comporta come se nulla fosse esaurito o consigliato.
  ConsentManager.initLiveMenu(() => {
    // Lo staff può togliere l'ultimo consiglio mentre un cliente sta
    // guardando proprio quella categoria: senza questo resterebbe su una
    // pagina vuota e su una pill che nel frattempo è sparita.
    if (state.activeCategory === RECOMMENDED_CATEGORY && recommendedItems().length === 0) {
      state.activeCategory = 'pizze';
      state.view = 'menu';
      syncBottomTabs();
    }
    renderCategoryPills();
    renderMenuList();
  }, { holdBanner: help !== 'none' });

  // Mezzo secondo dopo che il menu è comparso: dietro all'aiuto il cliente
  // vede già il menu e capisce di essere nel posto giusto.
  if (help === 'panel') {
    setTimeout(() => openLangPanel({ auto: true, onClosed: finishFirstVisitHelp }), 500);
  } else if (help === 'notice') {
    setTimeout(() => showLangNotice(finishFirstVisitHelp), 500);
  }
}

// Cosa mostrare al primo accesso, in base alla prima lingua del telefono:
// - italiano: niente, il menu è già giusto;
// - inglese: il pannello, perché l'inglese lo usano tutti e non dice da
//   dove viene il cliente (es. un tedesco col telefono in inglese);
// - una lingua che non abbiamo: il pannello;
// - un'altra lingua che abbiamo: il piccolo avviso.
// L'aiuto si vede una volta sola: dal secondo accesso la lingua è salvata.
function firstVisitHelpMode(isFirstVisit) {
  if (!isFirstVisit) return 'none';
  const primary = I18N.phoneLangCodes()[0];
  if (!primary) return 'none';
  const available = state.languages.map(l => l.code);
  if (primary === 'en' || !available.includes(primary)) return 'panel';
  if (state.currentLang === I18N.FALLBACK_LANG) return 'none';
  return 'notice';
}

let firstVisitHelpDone = false;

// Chiamata una volta sola, quando l'aiuto del primo accesso è finito
// (lingua scelta, avviso o pannello chiusi, avviso sparito da solo).
function finishFirstVisitHelp() {
  if (firstVisitHelpDone) return;
  firstVisitHelpDone = true;
  ConsentManager.releaseBanner();
  pulseLangSwitch();
}

function pulseLangSwitch() {
  if (prefersReducedMotion()) return;
  const btn = el.langSwitchBtn;
  btn.classList.add('pulse');
  btn.addEventListener('animationend', () => btn.classList.remove('pulse'), { once: true });
}

function recommendedItems() {
  return state.items.filter(it => LiveMenu.isRecommended(it.id) && !LiveMenu.isSoldOut(it.id));
}

async function setLanguage(code) {
  const dict = await I18N.getTranslations(code);
  applyLanguage(code, dict);
}

function applyLanguage(code, dict) {
  state.currentLang = code;
  state.dict = dict;
  I18N.saveLangCode(code);

  const lang = state.languages.find(l => l.code === code);
  document.documentElement.lang = code;
  document.documentElement.dir = lang ? lang.dir : 'ltr';

  el.langFlag.src = lang ? lang.flag : '';
  el.langFlag.srcset = lang ? `${retinaFlag(lang.flag)} 2x` : '';
  el.langFlag.alt = lang ? lang.englishName : '';
  el.langCode.textContent = code.toUpperCase();

  state.glossary = buildGlossaryIndex(dict);
  closeGloss();

  renderStaticText();
  renderCategoryPills();
  renderLangList();
  renderLegend();
  renderMenuList();
}

function tr(path) {
  return I18N.t(state.dict, path);
}

function renderStaticText() {
  el.menuTitle.textContent = tr('ui.menuTitle');
  el.searchInput.placeholder = tr('ui.searchPlaceholder');
  el.tabMenuBtn.textContent = tr('ui.tabMenu');
  el.tabBevandeBtn.textContent = tr('ui.tabBevande');
  el.noResults.textContent = tr('ui.noResults');
  el.infoBtn.setAttribute('aria-label', tr('ui.infoLabel'));
  el.infoPanelTitle.textContent = tr('ui.infoTitle');
  el.infoPanelIntro.textContent = tr('legend.intro');
  el.infoCoverCharge.textContent = tr('ui.coverCharge');
  el.infoGlossaryNote.textContent = tr('ui.glossaryNote');
  el.infoGlossaryNote.hidden = state.glossary.length === 0;
  el.privacyLink.textContent = tr('ui.privacyLinkLabel');
  el.consentTitle.textContent = tr('ui.consentTitle');
  el.consentBody.textContent = tr('ui.consentBody');
  el.consentLearnMore.textContent = tr('ui.consentLearnMore');
  el.consentAccept.textContent = tr('ui.consentAccept');
  el.consentDecline.textContent = tr('ui.consentDecline');
}

// Keeps the page's bottom padding in sync with the fixed footer's actual
// height, since the pizza promo bar appears/disappears and its text wraps
// to a different number of lines per language.
function syncBottomFixedHeight() {
  document.body.style.paddingBottom = el.bottomFixed.offsetHeight + 'px';
  positionLangNotice();
}

function updatePizzaPromoBar() {
  const show = state.activeCategory === 'pizze';
  el.pizzaPromoBar.hidden = !show;
  el.pizzaPromoBar.textContent = show ? tr('ui.pizzaPromo') : '';
  syncBottomFixedHeight();
}

/* ---------- Bollini dei piatti ----------
   Vegetariano e vegano condividono la stessa foglia, cambia solo il verde.
   Il senza lattosio invece non ha un simbolo che si capisca al volo, quindi
   lo scriviamo: un riquadro azzurro con l'etichetta nella lingua scelta. */
const LEAF_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<g transform="rotate(-45 12 12)">' +
  '<path d="M12 2c7 5 7 15 0 20-7-5-7-15 0-20z" fill="currentColor"/>' +
  '<path d="M12 5v14" fill="none" stroke="#fff" stroke-width="1.4"' +
  ' stroke-opacity=".55" stroke-linecap="round"/>' +
  '</g></svg>';

function tagMark(code) {
  const label = tr(`tags.${code}`);

  if (code === 'lactose-free') {
    const box = document.createElement('span');
    box.className = 'tag-box tag-box--lactose-free';
    box.textContent = label;
    return box;
  }

  const leaf = document.createElement('span');
  leaf.className = `tag-leaf tag-leaf--${code}`;
  leaf.title = label;
  leaf.setAttribute('role', 'img');
  leaf.setAttribute('aria-label', label);
  leaf.innerHTML = LEAF_SVG;
  return leaf;
}

function renderLegend() {
  el.legendList.innerHTML = '';
  LEGEND_ORDER.forEach(code => {
    const li = document.createElement('li');
    li.className = 'legend-item';

    li.appendChild(tagMark(code));

    const text = document.createElement('div');
    text.className = 'legend-text';
    if (code !== 'lactose-free') {
      const label = document.createElement('strong');
      label.textContent = tr(`tags.${code}`);
      text.appendChild(label);
    }
    const desc = document.createElement('span');
    desc.className = 'legend-desc';
    desc.textContent = tr(`legend.${code}`);
    text.appendChild(desc);
    li.appendChild(text);

    el.legendList.appendChild(li);
  });
}

function renderCategoryPills() {
  el.categoryPills.innerHTML = '';

  // La pill dei consigliati apre il menu: è la scorciatoia per chi non sa
  // cosa scegliere, quindi va per prima, e c'è solo se lo staff ha davvero
  // qualcosa da consigliare in questo momento.
  const ids = state.categories.map(cat => cat.id);
  ids.unshift(VEG_CATEGORY);
  if (recommendedItems().length) ids.unshift(RECOMMENDED_CATEGORY);

  ids.forEach(id => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill' + (id === state.activeCategory ? ' active' : '');
    if (id === RECOMMENDED_CATEGORY) btn.classList.add('pill--recommended');
    if (id === VEG_CATEGORY) {
      btn.classList.add('pill--veg');
      const leaf = document.createElement('span');
      leaf.className = 'pill-leaf';
      leaf.setAttribute('aria-hidden', 'true');
      leaf.innerHTML = LEAF_SVG;
      btn.appendChild(leaf);
    }
    btn.appendChild(document.createTextNode(categoryLabel(id)));
    btn.addEventListener('click', () => {
      state.activeCategory = id;
      state.view = id === 'bevande' ? 'bevande' : 'menu';
      syncBottomTabs();
      renderCategoryPills();
      renderMenuList();
    });
    el.categoryPills.appendChild(btn);
  });
}

function categoryLabel(id) {
  if (id === RECOMMENDED_CATEGORY) return tr('ui.recommended');
  if (id === VEG_CATEGORY) return tr('ui.vegFilter');
  return tr(`categories.${id}`);
}

function syncBottomTabs() {
  el.tabMenuBtn.classList.toggle('active', state.view === 'menu');
  el.tabBevandeBtn.classList.toggle('active', state.view === 'bevande');
}

function matchesSearch(item) {
  if (!state.searchQuery) return true;
  const q = state.searchQuery.toLowerCase();
  const name = (tr(`items.${item.id}.name`) || '').toLowerCase();
  const desc = (I18N.get(state.dict, `items.${item.id}.desc`) || '').toLowerCase();
  return name.includes(q) || desc.includes(q);
}

function renderMenuList() {
  updatePizzaPromoBar();
  closeGloss();

  // Fra i consigliati e i vegetariani i piatti arrivano da categorie
  // diverse, quindi sono quelle a fare da sotto-sezioni, al posto dei
  // gruppi del menu normale.
  const active = state.activeCategory;
  const crossCategory = isCrossCategory(active);

  let note;
  if (active === RECOMMENDED_CATEGORY) note = tr('ui.recommendedNote');
  else if (active === VEG_CATEGORY) note = tr('ui.vegFilterNote');
  else note = I18N.get(state.dict, `categoryNotes.${active}`);
  el.categoryNote.textContent = note || '';
  el.categoryNote.hidden = !note;

  const inView = it => {
    if (active === RECOMMENDED_CATEGORY) return LiveMenu.isRecommended(it.id);
    if (active === VEG_CATEGORY) return isVeg(it);
    return it.categoryId === active;
  };

  el.menuList.innerHTML = '';
  const items = state.items.filter(
    it => inView(it) && matchesSearch(it) && !LiveMenu.isSoldOut(it.id)
  );

  if (items.length === 0) {
    el.noResults.hidden = false;
    playSectionEnterAnimation();
    return;
  }
  el.noResults.hidden = true;

  const groups = [];
  const groupIndex = {};
  items.forEach(it => {
    const key = crossCategory ? it.categoryId : (it.group || '__ungrouped__');
    if (!(key in groupIndex)) {
      groupIndex[key] = groups.length;
      groups.push({ key, items: [] });
    }
    groups[groupIndex[key]].items.push(it);
  });

  // I consigliati seguono l'ordine del menu cartaceo (antipasti prima dei
  // dolci) invece dell'ordine in cui lo staff li ha selezionati.
  if (crossCategory) {
    const order = state.categories.map(cat => cat.id);
    groups.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }

  groups.forEach(group => {
    if (group.key !== '__ungrouped__') {
      const h = document.createElement('h2');
      h.className = 'group-title';
      h.textContent = crossCategory
        ? categoryLabel(group.key)
        : tr(`groups.${group.key}`);
      el.menuList.appendChild(h);
    }
    group.items.forEach(item => el.menuList.appendChild(renderItem(item)));
  });

  playSectionEnterAnimation();
}

// Rigioca l'animazione di comparsa ogni volta che si cambia sezione/categoria:
// rimuovere e riaggiungere la classe forza il browser a far ripartire la
// keyframe anche se era già presente dall'ultimo render.
function playSectionEnterAnimation() {
  el.menuList.classList.remove('section-enter');
  void el.menuList.offsetWidth;
  el.menuList.classList.add('section-enter');
}

// I formati "20cl"/"40cl" sono già neutri (solo cifre e unità di misura),
// quindi passano invariati; "glass" e "bottle-75cl" invece sono codici che
// vanno tradotti, non testo da mostrare così com'è.
function variantLabel(label) {
  if (label === 'glass') return tr('ui.glass');
  const bottleMatch = label.match(/^bottle-(.+)$/);
  if (bottleMatch) return `${tr('ui.bottle')} ${bottleMatch[1]}`;
  return label;
}

function formatPrice(item) {
  if (item.variants && item.variants.length) {
    return item.variants.map(v => `${variantLabel(v.label)} € ${v.price}`).join(' / ');
  }
  if (item.price) return `€ ${item.price}`;
  return '';
}

// Convenzione: la foto del piatto, se esiste, sta in
// img/immagini_piatti/<id>.jpg (o .png, provato come seconda opzione).
// Niente da aggiornare in items.json: se nessuno dei due file esiste,
// l'onerror toglie l'immagine e la riga torna a essere quella di sempre
// (senza foto rotta).
const THUMB_EXTENSIONS = ['jpg', 'png'];

// Categorie senza foto piatto: evitiamo di tentare il caricamento per
// non riempire la console di 404 ad ogni rendering della sezione.
const NO_PHOTO_CATEGORIES = ['bevande'];

function renderItemThumb(item) {
  const img = document.createElement('img');
  img.className = 'item-thumb';
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  // Resta invisibile finché la foto non è davvero caricata: altrimenti
  // si vede per un istante il riquadro vuoto (sfondo di .item-thumb)
  // prima che l'onerror lo rimuova, quando il piatto non ha foto.
  img.style.visibility = 'hidden';

  let extIndex = 0;
  const tryNext = () => {
    if (extIndex >= THUMB_EXTENSIONS.length) {
      img.remove();
      return;
    }
    img.src = `img/immagini_piatti/${item.id}.${THUMB_EXTENSIONS[extIndex]}`;
    extIndex++;
  };
  img.addEventListener('error', tryNext);
  img.addEventListener('load', () => { img.style.visibility = 'visible'; });
  tryNext();

  img.addEventListener('click', () => openImgLightbox(img.src));

  return img;
}

function openImgLightbox(src) {
  el.imgLightboxImg.src = src;
  el.imgLightbox.hidden = false;
}

function closeImgLightbox() {
  el.imgLightbox.hidden = true;
  el.imgLightboxImg.src = '';
}

function renderItem(item) {
  const wrap = document.createElement('article');
  wrap.className = 'menu-item';
  if (!NO_PHOTO_CATEGORIES.includes(item.categoryId)) wrap.appendChild(renderItemThumb(item));

  const body = document.createElement('div');
  body.className = 'item-body';

  const name = document.createElement('h3');
  name.className = 'item-name';
  const nameText = tr(`items.${item.id}.name`);
  name.textContent = nameText;

  // La stella resta anche dentro la categoria normale: chi arriva al piatto
  // sfogliando il menu deve poter vedere che è fra i consigliati.
  if (LiveMenu.isRecommended(item.id)) {
    const star = document.createElement('span');
    star.className = 'item-recommended';
    star.textContent = '★';
    star.setAttribute('role', 'img');
    star.setAttribute('aria-label', tr('ui.recommendedItem'));
    star.title = tr('ui.recommendedItem');
    name.appendChild(star);
  }

  // Shown for every category (not just pizze): the Italian-majority staff
  // relies on the Italian name to identify orders regardless of dish type.
  const itName = I18N.get(state.itDict, `items.${item.id}.name`);
  if (itName && itName !== nameText) {
    const itSpan = document.createElement('span');
    itSpan.className = 'item-name-it';
    itSpan.textContent = ` (${itName})`;
    name.appendChild(itSpan);
  }
  body.appendChild(name);

  const priceText = formatPrice(item);
  if (priceText) {
    const price = document.createElement('span');
    price.className = 'item-price';
    if (item.variants && item.variants.length > 1) price.classList.add('item-price--variants');
    price.textContent = priceText;
    body.appendChild(price);
  }

  const descText = I18N.get(state.dict, `items.${item.id}.desc`);
  if (descText) {
    const desc = document.createElement('p');
    desc.className = 'item-desc';
    desc.appendChild(glossedText(descText));
    body.appendChild(desc);
  }

  if (item.tags && item.tags.length) {
    const tags = document.createElement('div');
    tags.className = 'item-tags';
    item.tags.forEach(code => tags.appendChild(tagMark(code)));
    body.appendChild(tags);
  }

  wrap.appendChild(body);
  return wrap;
}

/* ---------- Glossario degli ingredienti ----------
   Ogni lingua elenca in `glossary` i termini opachi per chi non parla
   italiano (gorgonzola, capocollo, DOP...) con le forme che compaiono
   davvero nelle sue descrizioni. Il termine viene tradotto una volta
   sola per lingua, non a ogni piatto in cui ricorre. */

// Lettera o cifra in qualsiasi alfabeto: serve a non evidenziare un
// termine che sia in realtà un pezzo di una parola più lunga.
const GLOSS_WORD_CHAR = /[\p{L}\p{N}]/u;
// Scritture senza spazi fra le parole (cinese, giapponese, coreano):
// lì il controllo sui confini di parola bloccherebbe ogni occorrenza.
const GLOSS_UNSPACED = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/;

function buildGlossaryIndex(dict) {
  const glossary = I18N.get(dict, 'glossary') || {};
  const forms = [];
  Object.keys(glossary).forEach(id => {
    (glossary[id].match || []).forEach(form => {
      if (form) forms.push({ id, form: form.toLowerCase(), boundary: !GLOSS_UNSPACED.test(form) });
    });
  });
  // Le forme più lunghe per prime, così "grana padano" vince su "grana"
  // e "riso venere" su "venere": la prima che occupa il testo lo blocca.
  return forms.sort((a, b) => b.form.length - a.form.length);
}

// Un vicino ideografico non fa parola con il termine: "DOP" in
// "帕达诺干酪DOP" è una sigla a sé, non il pezzo di una parola più lunga.
function isWordNeighbour(ch) {
  return !!ch && GLOSS_WORD_CHAR.test(ch) && !GLOSS_UNSPACED.test(ch);
}

function isStandaloneWord(text, start, end) {
  return !isWordNeighbour(start > 0 ? text[start - 1] : '')
    && !isWordNeighbour(end < text.length ? text[end] : '');
}

function findGlossMatches(text) {
  const lower = text.toLowerCase();
  const found = [];
  state.glossary.forEach(entry => {
    let from = 0;
    let at;
    while ((at = lower.indexOf(entry.form, from)) !== -1) {
      const end = at + entry.form.length;
      from = end;
      if (entry.boundary && !isStandaloneWord(text, at, end)) continue;
      if (found.some(m => at < m.end && end > m.start)) continue;
      found.push({ start: at, end, id: entry.id });
    }
  });
  return found.sort((a, b) => a.start - b.start);
}

// Restituisce la descrizione come frammento in cui i termini del
// glossario sono bottoni; il testo non riconosciuto resta testo.
function glossedText(text) {
  const frag = document.createDocumentFragment();
  const matches = state.glossary.length ? findGlossMatches(text) : [];
  let cursor = 0;
  matches.forEach(m => {
    if (m.start > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, m.start)));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gloss-term';
    btn.textContent = text.slice(m.start, m.end);
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      toggleGloss(btn, m.id);
    });
    frag.appendChild(btn);
    cursor = m.end;
  });
  if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
  return frag;
}

let openGlossBtn = null;

function toggleGloss(btn, id) {
  if (openGlossBtn === btn) {
    closeGloss();
    return;
  }
  const entry = I18N.get(state.dict, `glossary.${id}`);
  if (!entry) return;

  closeGloss();
  el.glossTerm.textContent = entry.term;
  el.glossDesc.textContent = entry.desc;
  el.glossPopover.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  btn.setAttribute('aria-describedby', 'glossPopover');
  btn.classList.add('gloss-term--open');
  openGlossBtn = btn;
  positionGloss(btn);
}

// La porzione di pagina che l'utente sta davvero guardando. Con lo zoom a
// due dita è molto più stretta della pagina: a 2x se ne vede metà. Va
// misurata con visualViewport, non con clientWidth, altrimenti il riquadro
// del glossario viene dimensionato su spazio che in quel momento non si
// vede — e chi ingrandisce perché legge a fatica è proprio chi ha più
// bisogno di leggerlo per intero.
function visibleArea() {
  const vv = window.visualViewport;
  if (vv) return { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height };
  const doc = document.documentElement;
  return { left: 0, top: 0, width: doc.clientWidth, height: doc.clientHeight };
}

// Il popover vive in fondo al body con coordinate assolute di documento:
// così scorre insieme alla pagina senza bisogno di riposizionarlo, e non
// viene tagliato dal riquadro del piatto.
function positionGloss(btn) {
  const pop = el.glossPopover;
  const view = visibleArea();
  const margin = 10;

  // Stretto quanto serve per stare nella parte visibile: ingrandendo, il
  // riquadro si restringe e il testo va a capo, invece di finire fuori.
  pop.style.left = '0px';
  pop.style.maxWidth = Math.min(300, view.width - margin * 2) + 'px';
  pop.style.maxHeight = (view.height - margin * 2) + 'px';

  const rect = btn.getBoundingClientRect();
  // In RTL il riquadro parte dal bordo destro del termine, come il resto
  // della pagina; poi in entrambi i versi lo si riporta dentro il visibile.
  const anchor = document.documentElement.dir === 'rtl' ? rect.right - pop.offsetWidth : rect.left;
  const minLeft = view.left + margin;
  const maxLeft = view.left + view.width - pop.offsetWidth - margin;
  const left = Math.max(minLeft, Math.min(anchor, Math.max(minLeft, maxLeft)));

  // Sotto il termine; se lì sotto non c'è spazio visibile, sopra; se non
  // c'è né sotto né sopra (zoom forte, finestra alta poche righe) lo si
  // incolla in cima al visibile e il testo scorre dentro al riquadro.
  const gap = 6;
  const height = pop.offsetHeight;
  const below = rect.bottom + gap;
  const above = rect.top - gap - height;
  let top;
  if (below + height <= view.top + view.height - margin) top = below;
  else if (above >= view.top + margin) top = above;
  else top = view.top + margin;

  pop.style.left = (left + window.scrollX) + 'px';
  pop.style.top = (top + window.scrollY) + 'px';
}

function repositionGloss() {
  if (openGlossBtn) positionGloss(openGlossBtn);
}

function closeGloss() {
  if (openGlossBtn) {
    openGlossBtn.setAttribute('aria-expanded', 'false');
    openGlossBtn.removeAttribute('aria-describedby');
    openGlossBtn.classList.remove('gloss-term--open');
    openGlossBtn = null;
  }
  el.glossPopover.hidden = true;
}

// Titolo del pannello quando si apre da solo al primo accesso: sempre in
// inglese, perché in quel caso non sappiamo ancora se il cliente legge la
// lingua del menu (telefono in inglese o in una lingua che non abbiamo).
const LANG_SHEET_AUTO_TITLE = 'Choose your language';

const CHECK_SVG = '<svg class="lang-check" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.5 9.5l3.5 3.5 7.5-8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const sheet = {
  auto: false,       // aperto da solo al primo accesso (non dalla bandierina)
  onClosed: null,    // chi l'ha aperto vuole sapere quando si chiude
  // Tasto indietro del telefono: all'apertura si aggiunge una voce alla
  // cronologia, così "indietro" chiude il pannello invece di uscire dal
  // sito. Se il pannello si chiude in un altro modo, la voce si toglie.
  historyPushed: false,
  historyBackPending: false
};

function langByCode(code) {
  return state.languages.find(l => l.code === code);
}

function flagImg(l) {
  // alt vuoto: il nome della lingua è già scritto accanto alla bandiera.
  return `<img class="flag" src="${l.flag}" srcset="${retinaFlag(l.flag)} 2x" alt="">`;
}

// Lingue suggerite (max 3, la lingua attuale compresa e messa per ultima):
// 1. le lingue del telefono che abbiamo;
// 2. se il telefono è in inglese e indica un paese con una lingua sola
//    ("en-DE"), la lingua di quel paese;
// 3. l'inglese, se la lingua del telefono non ce l'abbiamo.
// Se resterebbe solo la lingua attuale, non si mostra niente.
function suggestedLangCodes() {
  const available = state.languages.map(l => l.code);
  const out = [];
  const add = code => {
    if (code && available.includes(code) && !out.includes(code)) out.push(code);
  };
  const phone = I18N.phoneLangCodes();
  // Telefono in italiano: è un cliente italiano, non serve suggerire
  // niente. Senza questo compariva l'inglese, che Chrome e molti telefoni
  // aggiungono da soli come seconda lingua.
  if (phone[0] === I18N.FALLBACK_LANG) return [];
  phone.forEach(add);
  if (phone[0] === 'en') add(I18N.phoneCountryLangCode());
  if (phone[0] && !available.includes(phone[0])) add('en');

  const others = out.filter(code => code !== state.currentLang).slice(0, 2);
  return others.length ? [...others, state.currentLang] : [];
}

function chooseLanguage(code) {
  if (code !== state.currentLang) setLanguage(code);
  closeLangPanel();
}

function renderLangList() {
  el.langSuggested.innerHTML = '';
  const suggested = suggestedLangCodes();
  suggested.forEach(code => {
    const l = langByCode(code);
    if (!l) return;
    const active = code === state.currentLang;
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.lang = l.code;
    btn.className = 'lang-suggestion' + (active ? ' active' : '');
    if (active) btn.setAttribute('aria-current', 'true');
    btn.innerHTML = `${flagImg(l)}<span class="native">${l.nativeName}</span>${active ? CHECK_SVG : ''}`;
    btn.addEventListener('click', () => chooseLanguage(l.code));
    li.appendChild(btn);
    el.langSuggested.appendChild(li);
  });
  el.langSuggested.hidden = suggested.length === 0;

  el.langList.innerHTML = '';
  // Le lingue già suggerite in alto non si ripetono nella lista completa.
  state.languages.filter(l => !suggested.includes(l.code)).forEach(l => {
    const active = l.code === state.currentLang;
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-item' + (active ? ' active' : '');
    if (active) btn.setAttribute('aria-current', 'true');
    btn.innerHTML = `${flagImg(l)}<span class="native" lang="${l.code}">${l.nativeName}</span><span class="english" lang="en">${l.englishName}</span>${active ? CHECK_SVG : ''}`;
    btn.addEventListener('click', () => chooseLanguage(l.code));
    li.appendChild(btn);
    el.langList.appendChild(li);
  });
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// auto: aperto da solo al primo accesso. onClosed: chiamata a pannello
// chiuso, comunque sia stato chiuso.
function openLangPanel({ auto = false, onClosed = null } = {}) {
  if (el.langSheet.open) return;
  // Se l'avviso del primo accesso è ancora lì (da "Cambia" o dalla
  // bandierina), lascia il posto al pannello: l'aiuto finisce quando si
  // chiude il pannello.
  if (notice.onDone) {
    const done = notice.onDone;
    notice.onDone = null;
    const prev = onClosed;
    onClosed = () => { if (prev) prev(); done(); };
  }
  hideLangNotice();
  closeGloss();
  closeInfoPanel();
  sheet.auto = auto;
  sheet.onClosed = onClosed;
  el.langSheetTitleText.textContent = auto ? LANG_SHEET_AUTO_TITLE : tr('ui.langPanelTitle');
  el.langSheetClose.setAttribute('aria-label', auto ? 'Close' : tr('ui.close'));
  renderLangList();
  el.langSheet.classList.remove('closing');
  el.langSheet.style.removeProperty('--drag-from');
  el.langSheet.style.transform = '';
  document.documentElement.classList.add('sheet-open');
  el.langSheet.showModal();
  try {
    history.pushState({ pizziumLangSheet: true }, '');
    sheet.historyPushed = true;
  } catch (e) {}
  el.langSwitchBtn.setAttribute('aria-expanded', 'true');
  // Il focus va sulla lingua attuale invece che sulla ✕: chi usa la
  // tastiera o un lettore di schermo parte da dove si trova.
  const current = el.langSheet.querySelector('.lang-suggestion.active, .lang-item.active');
  if (current) current.focus({ preventScroll: true });
}

// Chiude con l'animazione verso il basso; la pulizia vera avviene
// nell'evento "close" del dialog (onLangSheetClosed).
function closeLangPanel() {
  const d = el.langSheet;
  if (!d.open || d.classList.contains('closing')) return;
  if (prefersReducedMotion()) {
    d.close();
    return;
  }
  d.classList.add('closing');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    d.removeEventListener('animationend', finish);
    d.close();
  };
  d.addEventListener('animationend', finish);
  setTimeout(finish, 300); // se l'animazione non parte, si chiude lo stesso
}

function onLangSheetClosed() {
  const d = el.langSheet;
  d.classList.remove('closing');
  d.style.removeProperty('--drag-from');
  d.style.transform = '';
  d.style.transition = '';
  document.documentElement.classList.remove('sheet-open');
  el.langSwitchBtn.setAttribute('aria-expanded', 'false');
  if (sheet.historyPushed) {
    sheet.historyPushed = false;
    sheet.historyBackPending = true;
    history.back();
  }
  const cb = sheet.onClosed;
  sheet.onClosed = null;
  sheet.auto = false;
  if (cb) cb();
}

// Piccolo avviso del primo accesso ("Menü auf Deutsch · Ändern ✕").
// Sparisce da solo dopo NOTICE_MS; il conto si ferma finché il dito (o il
// mouse, o il focus) è sopra. Scorrere il menu non lo chiude.
const NOTICE_MS = 4000;
const notice = {
  timer: null,
  remaining: 0,
  startedAt: 0,
  hovered: false,
  focused: false,
  onDone: null
};

function positionLangNotice() {
  el.langNotice.style.bottom = (el.bottomFixed.offsetHeight + 12) + 'px';
  if (!el.langNotice.hidden) markLangNoticeWrap();
}

// La seconda lingua del telefono che abbiamo, offerta come scorciatoia.
function noticeShortcutLang() {
  const available = state.languages.map(l => l.code);
  const code = I18N.phoneLangCodes().find(c => c !== state.currentLang && available.includes(c));
  return code ? langByCode(code) : null;
}

function showLangNotice(onDone) {
  notice.onDone = onDone;
  const alt = noticeShortcutLang();
  el.langNoticeAltWrap.hidden = !alt;
  el.langNoticeClose.setAttribute('aria-label', tr('ui.close'));
  positionLangNotice();
  el.langNotice.hidden = false;
  // Il testo si scrive dopo che l'avviso è visibile, così i lettori di
  // schermo lo annunciano (role="status").
  requestAnimationFrame(() => {
    el.langNoticeText.textContent = tr('ui.langNotice');
    el.langNoticeChange.textContent = tr('ui.langChange');
    if (alt) {
      el.langNoticeAlt.textContent = `${alt.nativeName}?`;
      el.langNoticeAlt.lang = alt.code;
      el.langNoticeAlt.dataset.code = alt.code;
    }
    el.langNotice.classList.add('visible');
    markLangNoticeWrap();
  });
  notice.remaining = NOTICE_MS;
  syncNoticeTimer();
}

function markLangNoticeWrap() {
  el.langNotice.classList.remove('wrapped');
  const text = el.langNoticeText;
  const actions = el.langNoticeChange.parentElement;
  if (actions.offsetTop > text.offsetTop + text.offsetHeight / 2) {
    el.langNotice.classList.add('wrapped');
  }
}

function syncNoticeTimer() {
  const shouldRun = !el.langNotice.hidden && !notice.hovered && !notice.focused;
  if (notice.timer && !shouldRun) {
    clearTimeout(notice.timer);
    notice.timer = null;
    notice.remaining -= performance.now() - notice.startedAt;
  } else if (!notice.timer && shouldRun) {
    notice.startedAt = performance.now();
    notice.timer = setTimeout(() => {
      notice.timer = null;
      hideLangNotice();
    }, Math.max(0, notice.remaining));
  }
}

function hideLangNotice() {
  if (el.langNotice.hidden) return;
  clearTimeout(notice.timer);
  notice.timer = null;
  notice.hovered = false;
  notice.focused = false;
  el.langNotice.classList.remove('visible');
  const reduce = prefersReducedMotion();
  setTimeout(() => {
    if (!el.langNotice.classList.contains('visible')) el.langNotice.hidden = true;
  }, reduce ? 0 : 260);
  const done = notice.onDone;
  notice.onDone = null;
  if (done) done();
}

function bindLangNotice() {
  el.langNoticeChange.addEventListener('click', () => openLangPanel());
  el.langNoticeAlt.addEventListener('click', () => {
    const code = el.langNoticeAlt.dataset.code;
    if (code) setLanguage(code);
    hideLangNotice();
  });
  el.langNoticeClose.addEventListener('click', hideLangNotice);
  el.langNotice.addEventListener('pointerenter', () => { notice.hovered = true; syncNoticeTimer(); });
  el.langNotice.addEventListener('pointerleave', () => { notice.hovered = false; syncNoticeTimer(); });
  el.langNotice.addEventListener('focusin', () => { notice.focused = true; syncNoticeTimer(); });
  el.langNotice.addEventListener('focusout', e => {
    if (el.langNotice.contains(e.relatedTarget)) return;
    notice.focused = false;
    syncNoticeTimer();
  });
}

// Trascinando giù l'intestazione il pannello segue il dito; oltre una
// certa distanza (o con un gesto veloce) si chiude, altrimenti torna su.
function bindLangSheetDrag() {
  const d = el.langSheet;
  let startY = null;
  let startT = 0;
  let dy = 0;

  el.langSheetHead.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    startY = e.clientY;
    startT = performance.now();
    dy = 0;
    d.style.transition = 'none';
    el.langSheetHead.setPointerCapture(e.pointerId);
  });
  el.langSheetHead.addEventListener('pointermove', e => {
    if (startY === null) return;
    dy = Math.max(0, e.clientY - startY);
    d.style.transform = dy ? `translateY(${dy}px)` : '';
  });
  const end = () => {
    if (startY === null) return;
    const speed = dy / Math.max(1, performance.now() - startT); // px/ms
    startY = null;
    if (dy > 90 || (dy > 30 && speed > 0.6)) {
      d.style.transition = '';
      d.style.transform = '';
      d.style.setProperty('--drag-from', `translateY(${dy}px)`);
      closeLangPanel();
    } else {
      d.style.transition = 'transform .18s ease-out';
      d.style.transform = '';
    }
  };
  el.langSheetHead.addEventListener('pointerup', end);
  el.langSheetHead.addEventListener('pointercancel', end);
}

function openInfoPanel() {
  closeGloss();
  closeLangPanel();
  el.infoPanel.hidden = false;
  el.infoBackdrop.hidden = false;
  el.infoBtn.setAttribute('aria-expanded', 'true');
}

function closeInfoPanel() {
  el.infoPanel.hidden = true;
  el.infoBackdrop.hidden = true;
  el.infoBtn.setAttribute('aria-expanded', 'false');
}

function bindEvents() {
  el.langSwitchBtn.addEventListener('click', () => openLangPanel());
  el.langSheetClose.addEventListener('click', closeLangPanel);
  // Un tocco fuori dal pannello (sullo sfondo scuro) arriva al dialog stesso.
  el.langSheet.addEventListener('click', e => {
    if (e.target === el.langSheet) closeLangPanel();
  });
  // Esc: chiusura con la stessa animazione degli altri modi.
  el.langSheet.addEventListener('cancel', e => {
    e.preventDefault();
    closeLangPanel();
  });
  el.langSheet.addEventListener('close', onLangSheetClosed);
  window.addEventListener('popstate', () => {
    // È il nostro history.back() dopo una chiusura con ✕, tocco ecc.
    if (sheet.historyBackPending) {
      sheet.historyBackPending = false;
      return;
    }
    // Il cliente ha premuto indietro col pannello aperto: la voce della
    // cronologia l'ha già tolta il browser, basta chiudere.
    if (sheet.historyPushed) {
      sheet.historyPushed = false;
      closeLangPanel();
    }
  });
  bindLangSheetDrag();
  bindLangNotice();

  el.infoBtn.addEventListener('click', () => {
    el.infoPanel.hidden ? openInfoPanel() : closeInfoPanel();
  });
  el.infoBackdrop.addEventListener('click', closeInfoPanel);

  el.searchInput.addEventListener('input', e => {
    state.searchQuery = e.target.value;
    renderMenuList();
  });

  el.tabMenuBtn.addEventListener('click', () => {
    state.view = 'menu';
    if (state.activeCategory === 'bevande') state.activeCategory = 'pizze';
    syncBottomTabs();
    renderCategoryPills();
    renderMenuList();
  });

  el.tabBevandeBtn.addEventListener('click', () => {
    state.view = 'bevande';
    state.activeCategory = 'bevande';
    syncBottomTabs();
    renderCategoryPills();
    renderMenuList();
  });

  window.addEventListener('resize', () => {
    syncBottomFixedHeight();
    closeGloss();
  });

  // Un tocco fuori dal popover lo chiude; il click sul termine si ferma
  // prima (stopPropagation) e continua a funzionare come interruttore.
  document.addEventListener('click', e => {
    if (!el.glossPopover.hidden && !el.glossPopover.contains(e.target)) closeGloss();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeGloss();
      closeImgLightbox();
    }
  });

  el.imgLightboxClose.addEventListener('click', closeImgLightbox);
  // Un tocco sullo sfondo nero chiude la lightbox; il click sulla foto
  // stessa invece non deve chiuderla, quindi si ferma qui.
  el.imgLightbox.addEventListener('click', e => {
    if (e.target === el.imgLightbox) closeImgLightbox();
  });
  el.imgLightboxImg.addEventListener('click', e => e.stopPropagation());

  // Pinch-to-zoom cambia solo il visual viewport, non fa scattare il resize
  // della finestra: senza questo, un riquadro già aperto resterebbe della
  // larghezza di prima dello zoom.
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', repositionGloss);
  }
}

init();
