/**
 * "Il mio ordine".
 *
 * Il cliente aggiunge i piatti mentre sfoglia il menu (con le foto), poi
 * mostra la schermata dell'ordine al cameriere, che li segna sul palmare.
 * Non c'è pagamento e non viene inviato niente a nessuno: l'ordine resta
 * solo sul telefono del cliente (localStorage) e si cancella da solo dopo
 * ORDER_TTL_MS, così chi torna un altro giorno non ritrova la lista vecchia.
 *
 * La schermata dell'ordine la legge il cameriere: i nomi dei piatti e le
 * portate sono in italiano, scritti grandi; sotto, più piccola, la
 * traduzione nella lingua del cliente.
 *
 * Dipende da app.js (state, tr, variantLabel, LiveMenu...), che lo usa
 * solo dopo aver caricato il menu.
 */

/* ---------- Dati dell'ordine ---------- */
const Order = (() => {
  const STORAGE_KEY = 'pizzium_order';
  const ORDER_TTL_MS = 4 * 60 * 60 * 1000; // 4 ore
  // Ogni riga: { itemId, variant (es. "40cl" o null), ricotta (bool), qty }
  let lines = [];
  const listeners = [];

  function load(validIds) {
    lines = [];
    const raw = I18N.storageGet(STORAGE_KEY);
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.lines) || !(Date.now() - data.ts < ORDER_TTL_MS)) {
        I18N.storageRemove(STORAGE_KEY);
        return;
      }
      lines = data.lines
        .filter(l => l && validIds.includes(l.itemId) && l.qty > 0)
        .map(l => ({
          itemId: l.itemId,
          variant: typeof l.variant === 'string' ? l.variant : null,
          ricotta: !!l.ricotta,
          qty: Math.min(99, Math.floor(l.qty))
        }));
    } catch (e) {
      I18N.storageRemove(STORAGE_KEY);
    }
  }

  function save() {
    if (lines.length) {
      I18N.storageSet(STORAGE_KEY, JSON.stringify({ ts: Date.now(), lines }));
    } else {
      I18N.storageRemove(STORAGE_KEY);
    }
    listeners.forEach(fn => fn());
  }

  function add(itemId, variant = null, ricotta = false) {
    const line = lines.find(l => l.itemId === itemId && l.variant === variant && l.ricotta === ricotta);
    if (line) line.qty = Math.min(99, line.qty + 1);
    else lines.push({ itemId, variant, ricotta, qty: 1 });
    save();
  }

  function changeQty(index, delta) {
    const line = lines[index];
    if (!line) return;
    line.qty = Math.min(99, line.qty + delta);
    if (line.qty <= 0) lines.splice(index, 1);
    save();
  }

  // Il "−" sul piatto nel menu toglie dalla riga aggiunta per ultima
  // (se ci sono più formati, l'ordine completo mostra il dettaglio).
  function removeOne(itemId) {
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].itemId === itemId) {
        changeQty(i, -1);
        return;
      }
    }
  }

  function qtyOf(itemId) {
    return lines.reduce((n, l) => n + (l.itemId === itemId ? l.qty : 0), 0);
  }

  function count() {
    return lines.reduce((n, l) => n + l.qty, 0);
  }

  function clear() {
    lines = [];
    save();
  }

  function getLines() {
    return lines.map((l, index) => ({ ...l, index }));
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  return { load, add, changeQty, removeOne, qtyOf, count, clear, getLines, onChange };
})();

/* ---------- Interfaccia dell'ordine ---------- */
const OrderUI = (() => {
  // Il cornicione ripieno di ricotta si propone quando si aggiunge una
  // pizza: costa € 2,00 (vedi la barra promozionale delle pizze).
  const RICOTTA_PRICE = 2;
  const RICOTTA_CATEGORY = 'pizze';
  // La ricotta renderebbe il piatto non vegano / non senza lattosio.
  const RICOTTA_EXCLUDED_TAGS = ['vegan', 'lactose-free'];

  // Non si propone alle pizze che il cornicione ripieno ce l'hanno già o
  // non hanno cornicione (in items.json: "noCrustOption": true, es.
  // Piemonte e calzone), né a quelle vegane o senza lattosio.
  function offersRicottaCrust(item) {
    return item.categoryId === RICOTTA_CATEGORY
      && !item.noCrustOption
      && !(item.tags || []).some(t => RICOTTA_EXCLUDED_TAGS.includes(t));
  }

  const PLUS_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const MINUS_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  let ui = null;
  let choiceSheet = null;
  let orderSheet = null;

  function init() {
    ui = {
      bar: document.getElementById('orderBar'),
      barCount: document.getElementById('orderBarCount'),
      barLabel: document.getElementById('orderBarLabel'),
      barTotal: document.getElementById('orderBarTotal'),
      orderSheet: document.getElementById('orderSheet'),
      orderTitle: document.getElementById('orderSheetTitleText'),
      orderClose: document.getElementById('orderSheetClose'),
      orderBody: document.getElementById('orderBody'),
      choiceSheet: document.getElementById('choiceSheet'),
      choiceTitle: document.getElementById('choiceSheetTitleText'),
      choiceClose: document.getElementById('choiceSheetClose'),
      choiceQuestion: document.getElementById('choiceQuestion'),
      choiceOptions: document.getElementById('choiceOptions'),
      confirm: document.getElementById('confirmDialog'),
      confirmText: document.getElementById('confirmText'),
      confirmCancel: document.getElementById('confirmCancel'),
      confirmOk: document.getElementById('confirmOk')
    };
    choiceSheet = Sheet.create(ui.choiceSheet);
    // Se la schermata dell'ordine si chiude (es. tasto indietro), si
    // chiude anche la conferma aperta sopra.
    orderSheet = Sheet.create(ui.orderSheet, {
      onClose: () => { if (ui.confirm.open) ui.confirm.close(); }
    });
    bindConfirm();
    ui.bar.addEventListener('click', openOrderScreen);
    Order.onChange(refresh);
    refresh();
  }

  function itemById(id) {
    return state.items.find(it => it.id === id);
  }

  function variantOf(item, label) {
    return (item.variants || []).find(v => v.label === label);
  }

  function unitPrice(item, line) {
    const v = line.variant ? variantOf(item, line.variant) : null;
    let price = parseFloat(v ? v.price : item.price) || 0;
    if (line.ricotta) price += RICOTTA_PRICE;
    return price;
  }

  function money(n) {
    return `€ ${n.toFixed(2)}`;
  }

  function isSoldOut(itemId) {
    return typeof LiveMenu !== 'undefined' && LiveMenu.isSoldOut(itemId);
  }

  function total() {
    return Order.getLines().reduce((sum, line) => {
      const item = itemById(line.itemId);
      if (!item || isSoldOut(item.id)) return sum;
      return sum + unitPrice(item, line) * line.qty;
    }, 0);
  }

  function dishName(item, dict = state.dict) {
    return I18N.get(dict, `items.${item.id}.name`) || item.id;
  }

  // "40cl · Cornicione ripieno di ricotta", nella lingua del dizionario.
  function lineDetail(item, line, dict) {
    const parts = [];
    // Un formato unico (es. acqua 50cl) non serve ripeterlo.
    if (line.variant && (item.variants || []).length > 1) parts.push(variantLabel(line.variant, dict));
    if (line.ricotta) parts.push(I18N.t(dict, 'ui.orderRicottaLabel'));
    return parts.join(' · ');
  }

  /* --- Pulsante sul piatto: "+ Aggiungi", poi "− 2 +" --- */

  function renderControl(item) {
    const box = document.createElement('div');
    box.className = 'order-ctrl';
    box.dataset.id = item.id;
    fillControl(box, item);
    return box;
  }

  // Ridisegnare i pulsanti fa perdere il focus a chi usa tastiera o
  // lettore di schermo: si ricorda quale aveva e lo si rimette.
  function focusedKey(container) {
    const a = document.activeElement;
    return a && container.contains(a) ? a.dataset.focusKey || null : null;
  }

  function restoreFocus(container, key) {
    if (!key) return;
    const target = container.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)
      || container.querySelector('button');
    if (target) target.focus({ preventScroll: true });
  }

  function fillControl(box, item) {
    const qty = Order.qtyOf(item.id);
    const name = dishName(item);
    const hadFocus = focusedKey(box);
    box.innerHTML = '';
    box.classList.toggle('order-ctrl--active', qty > 0);

    if (!qty) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'order-add';
      add.setAttribute('aria-label', `${tr('ui.orderAdd')}: ${name}`);
      add.innerHTML = `${PLUS_SVG}<span>${escapeHtml(tr('ui.orderAdd'))}</span>`;
      add.dataset.focusKey = 'plus';
      add.addEventListener('click', () => startAdd(item));
      box.appendChild(add);
      restoreFocus(box, hadFocus);
      return;
    }

    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'order-step';
    minus.setAttribute('aria-label', `${tr('ui.orderRemove')}: ${name}`);
    minus.innerHTML = MINUS_SVG;
    minus.dataset.focusKey = 'minus';
    minus.addEventListener('click', () => Order.removeOne(item.id));

    const count = document.createElement('span');
    count.className = 'order-step-count';
    count.textContent = qty;

    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'order-step';
    plus.setAttribute('aria-label', `${tr('ui.orderAdd')}: ${name}`);
    plus.innerHTML = PLUS_SVG;
    plus.dataset.focusKey = 'plus';
    plus.addEventListener('click', () => startAdd(item));

    box.append(minus, count, plus);
    restoreFocus(box, hadFocus);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Più formati (birre 20/40cl, vino calice/bottiglia): si sceglie il
  // formato. Pizza: si propone il cornicione ripieno di ricotta. Il resto
  // si aggiunge subito.
  function startAdd(item) {
    const variants = item.variants || [];
    if (variants.length > 1) {
      openChoice(item, tr('ui.orderChooseFormat'), variants.map(v => ({
        label: variantLabel(v.label),
        price: money(parseFloat(v.price) || 0),
        pick: () => Order.add(item.id, v.label)
      })));
      return;
    }
    const single = variants.length === 1 ? variants[0].label : null;
    if (offersRicottaCrust(item)) {
      openChoice(item, tr('ui.orderRicottaQuestion'), [
        { label: tr('ui.orderRicottaYes'), price: `+ ${money(RICOTTA_PRICE)}`, primary: true, pick: () => Order.add(item.id, single, true) },
        { label: tr('ui.orderRicottaNo'), pick: () => Order.add(item.id, single, false) }
      ]);
      return;
    }
    Order.add(item.id, single);
  }

  function openChoice(item, question, options) {
    ui.choiceTitle.textContent = dishName(item);
    ui.choiceClose.setAttribute('aria-label', tr('ui.close'));
    ui.choiceQuestion.textContent = question;
    ui.choiceOptions.innerHTML = '';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-option' + (opt.primary ? ' choice-option--primary' : '');
      const label = document.createElement('span');
      label.className = 'choice-option-label';
      label.textContent = opt.label;
      btn.appendChild(label);
      if (opt.price) {
        const price = document.createElement('span');
        price.className = 'choice-option-price';
        price.textContent = opt.price;
        btn.appendChild(price);
      }
      btn.addEventListener('click', () => {
        opt.pick();
        choiceSheet.close();
      });
      ui.choiceOptions.appendChild(btn);
    });
    choiceSheet.open({ focus: ui.choiceOptions.firstElementChild });
  }

  /* --- Barra in basso: "🛍 3 · Vedi ordine · € 34.50" --- */

  let lastCount = null;

  function renderBar() {
    const count = Order.count();
    const wasHidden = ui.bar.hidden;
    ui.bar.hidden = count === 0;
    ui.barCount.textContent = count;
    ui.barLabel.textContent = tr('ui.orderView');
    ui.barTotal.textContent = money(total());
    // Un piccolo saltello quando si aggiunge un piatto: il cliente vede
    // dove è finito.
    if (lastCount !== null && count > lastCount && !Sheet.prefersReducedMotion()) {
      ui.bar.classList.remove('order-bar--bump');
      void ui.bar.offsetWidth;
      ui.bar.classList.add('order-bar--bump');
    }
    lastCount = count;
    if (wasHidden !== ui.bar.hidden) syncBottomFixedHeight();
  }

  /* --- Schermata dell'ordine (da mostrare al cameriere) --- */

  function openOrderScreen() {
    closeGloss();
    renderOrderScreen();
    orderSheet.open({ focus: ui.orderClose });
  }

  function renderOrderScreen() {
    ui.orderTitle.textContent = tr('ui.orderTitle');
    ui.orderClose.setAttribute('aria-label', tr('ui.close'));
    const body = ui.orderBody;
    const scroll = body.scrollTop;
    const hadFocus = focusedKey(ui.orderSheet);
    body.innerHTML = '';

    const lines = Order.getLines()
      .map(line => ({ line, item: itemById(line.itemId) }))
      .filter(x => x.item);

    if (!lines.length) {
      const empty = document.createElement('p');
      empty.className = 'order-empty';
      empty.textContent = tr('ui.orderEmpty');
      body.appendChild(empty);
      if (hadFocus) ui.orderClose.focus({ preventScroll: true });
      return;
    }

    const hint = document.createElement('p');
    hint.className = 'order-hint';
    hint.textContent = tr('ui.orderShowWaiter');
    body.appendChild(hint);

    // Per portata, nell'ordine del menu; dentro la portata, nell'ordine
    // in cui i piatti compaiono nel menu.
    const catOrder = state.categories.map(c => c.id);
    const itemOrder = state.items.map(it => it.id);
    lines.sort((a, b) =>
      (catOrder.indexOf(a.item.categoryId) - catOrder.indexOf(b.item.categoryId))
      || (itemOrder.indexOf(a.item.id) - itemOrder.indexOf(b.item.id))
      || (a.line.index - b.line.index));

    const showSub = state.currentLang !== I18N.FALLBACK_LANG;
    let list = null;
    let currentCat = null;
    lines.forEach(({ line, item }) => {
      if (item.categoryId !== currentCat) {
        currentCat = item.categoryId;
        const h = document.createElement('h3');
        h.className = 'order-group';
        h.lang = 'it';
        h.textContent = I18N.t(state.itDict, `categories.${currentCat}`);
        body.appendChild(h);
        list = document.createElement('ul');
        list.className = 'order-lines';
        body.appendChild(list);
      }
      list.appendChild(renderLine(line, item, showSub));
    });

    const totalRow = document.createElement('div');
    totalRow.className = 'order-total';
    const totalLabel = document.createElement('span');
    totalLabel.textContent = tr('ui.orderTotal');
    const totalValue = document.createElement('strong');
    totalValue.textContent = money(total());
    totalRow.append(totalLabel, totalValue);
    body.appendChild(totalRow);

    const note = document.createElement('p');
    note.className = 'order-total-note';
    note.textContent = tr('ui.orderTotalNote');
    body.appendChild(note);

    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'order-clear';
    clear.textContent = tr('ui.orderClear');
    clear.addEventListener('click', () => askConfirm(tr('ui.orderClearConfirm'), tr('ui.orderClear'), () => Order.clear()));
    body.appendChild(clear);

    body.scrollTop = scroll;
    restoreFocus(body, hadFocus);
  }

  function renderLine(line, item, showSub) {
    const soldOut = isSoldOut(item.id);
    const li = document.createElement('li');
    li.className = 'order-line' + (soldOut ? ' order-line--sold-out' : '');

    const qty = document.createElement('span');
    qty.className = 'order-qty';
    qty.dir = 'ltr'; // "2×" anche in arabo ed ebraico: lo legge il cameriere
    qty.textContent = `${line.qty}×`;

    const main = document.createElement('div');
    main.className = 'order-line-main';

    const itName = document.createElement('span');
    itName.className = 'order-line-name';
    itName.lang = 'it';
    itName.dir = 'auto';
    itName.textContent = dishName(item, state.itDict);
    main.appendChild(itName);

    const itDetail = lineDetail(item, line, state.itDict);
    if (itDetail) {
      const d = document.createElement('span');
      d.className = 'order-line-detail';
      d.lang = 'it';
      d.dir = 'auto';
      d.textContent = itDetail;
      main.appendChild(d);
    }

    if (showSub) {
      const sub = [dishName(item), lineDetail(item, line, state.dict)].filter(Boolean).join(' · ');
      const itText = [dishName(item, state.itDict), itDetail].filter(Boolean).join(' · ');
      if (sub && sub !== itText) {
        const s = document.createElement('span');
        s.className = 'order-line-sub';
        s.textContent = sub;
        main.appendChild(s);
      }
    }

    if (soldOut) {
      const badge = document.createElement('span');
      badge.className = 'order-badge';
      badge.textContent = tr('ui.orderSoldOut');
      main.appendChild(badge);
    }

    const side = document.createElement('div');
    side.className = 'order-line-side';
    const price = document.createElement('span');
    price.className = 'order-line-price';
    price.textContent = money(unitPrice(item, line) * line.qty);
    side.appendChild(price);

    const stepper = document.createElement('div');
    stepper.className = 'order-ctrl order-ctrl--active order-ctrl--small';
    const name = dishName(item);
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'order-step';
    minus.setAttribute('aria-label', `${tr('ui.orderRemove')}: ${name}`);
    minus.innerHTML = MINUS_SVG;
    const key = `${line.itemId}|${line.variant}|${line.ricotta}`;
    minus.dataset.focusKey = `${key}|minus`;
    minus.addEventListener('click', () => Order.changeQty(line.index, -1));
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'order-step';
    plus.setAttribute('aria-label', `${tr('ui.orderAdd')}: ${name}`);
    plus.innerHTML = PLUS_SVG;
    plus.dataset.focusKey = `${key}|plus`;
    plus.disabled = soldOut;
    plus.addEventListener('click', () => Order.changeQty(line.index, 1));
    stepper.append(minus, plus);
    side.appendChild(stepper);

    li.append(qty, main, side);
    return li;
  }

  /* --- Conferma (al posto di window.confirm, che mostra il nome del
     sito e non si può adattare allo stile del menu) --- */

  let onConfirm = null;

  function askConfirm(question, okLabel, action) {
    onConfirm = action;
    ui.confirmText.textContent = question;
    ui.confirmCancel.textContent = tr('ui.orderCancel');
    ui.confirmOk.textContent = okLabel;
    ui.confirm.showModal();
    ui.confirmCancel.focus();
  }

  function bindConfirm() {
    ui.confirmCancel.addEventListener('click', () => ui.confirm.close());
    ui.confirmOk.addEventListener('click', () => {
      const action = onConfirm;
      ui.confirm.close();
      if (action) action();
    });
    // Tocco fuori dal riquadro = annulla.
    ui.confirm.addEventListener('click', e => {
      if (e.target === ui.confirm) ui.confirm.close();
    });
    ui.confirm.addEventListener('close', () => { onConfirm = null; });
  }

  /* --- Aggiornamento --- */

  // Dopo ogni cambio dell'ordine, della lingua o degli esauriti.
  function refresh() {
    if (!ui) return;
    document.querySelectorAll('.order-ctrl[data-id]').forEach(box => {
      const item = itemById(box.dataset.id);
      if (item) fillControl(box, item);
    });
    renderBar();
    if (orderSheet.isOpen()) renderOrderScreen();
  }

  return { init, renderControl, refresh };
})();
