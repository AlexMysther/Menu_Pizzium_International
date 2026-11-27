/**
 * Pannelli che salgono dal basso (bottom sheet), costruiti su <dialog>.
 *
 * Struttura attesa nel dialog (classe "sheet"):
 *   .sheet-head   intestazione: trascinandola giù il pannello si chiude
 *   .sheet-close  pulsante ✕
 *
 * Si chiudono con ✕, tocco fuori (sullo sfondo scuro), trascinamento in
 * giù, Esc e tasto indietro del telefono. Per quest'ultimo, all'apertura
 * si aggiunge una voce alla cronologia: "indietro" chiude il pannello
 * invece di uscire dal sito. Se il pannello si chiude in un altro modo,
 * la voce si toglie, così la cronologia resta pulita.
 */
const Sheet = (() => {
  // history.back() che abbiamo chiamato noi e il cui popstate deve
  // ancora arrivare.
  let pendingBacks = 0;
  // Pannelli aperti con una voce nella cronologia, l'ultimo in cima.
  const stack = [];

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function pushHistory(s) {
    try {
      history.pushState({ pizziumSheet: true }, '');
      s.historyPushed = true;
      stack.push(s);
    } catch (e) {}
  }

  window.addEventListener('popstate', () => {
    if (pendingBacks > 0) {
      pendingBacks--;
      // Un pannello aperto mentre il nostro back era in corso aspettava
      // che finisse per aggiungere la sua voce (altrimenti il back
      // l'avrebbe tolta subito).
      if (pendingBacks === 0) {
        sheets.forEach(s => {
          if (s.wantsHistory && s.dialog.open) {
            s.wantsHistory = false;
            pushHistory(s);
          }
        });
      }
      return;
    }
    // Il cliente ha premuto indietro: il browser ha già tolto la voce,
    // basta chiudere il pannello in cima.
    const top = stack.pop();
    if (top) {
      top.historyPushed = false;
      top.close();
    }
  });

  const sheets = [];

  function create(dialog, { onClose = null } = {}) {
    const s = { dialog, historyPushed: false, wantsHistory: false, onClosed: null };
    const head = dialog.querySelector('.sheet-head');
    const closeBtn = dialog.querySelector('.sheet-close');

    function resetMotion() {
      dialog.classList.remove('closing');
      dialog.style.removeProperty('--drag-from');
      dialog.style.transform = '';
      dialog.style.transition = '';
    }

    // onClosed: chiamata a pannello chiuso, comunque sia stato chiuso.
    // focus: elemento da cui far partire il focus (altrimenti il primo).
    s.open = ({ onClosed = null, focus = null } = {}) => {
      if (dialog.open) return;
      s.onClosed = onClosed;
      resetMotion();
      document.documentElement.classList.add('sheet-open');
      dialog.showModal();
      if (pendingBacks > 0) s.wantsHistory = true;
      else pushHistory(s);
      if (focus) focus.focus({ preventScroll: true });
    };

    // Chiude con l'animazione verso il basso; la pulizia vera avviene
    // nell'evento "close".
    s.close = () => {
      if (!dialog.open || dialog.classList.contains('closing')) return;
      if (prefersReducedMotion()) {
        dialog.close();
        return;
      }
      dialog.classList.add('closing');
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        dialog.removeEventListener('animationend', finish);
        dialog.close();
      };
      dialog.addEventListener('animationend', finish);
      setTimeout(finish, 300); // se l'animazione non parte, si chiude lo stesso
    };

    s.isOpen = () => dialog.open;

    dialog.addEventListener('close', () => {
      resetMotion();
      if (!document.querySelector('dialog.sheet[open]')) {
        document.documentElement.classList.remove('sheet-open');
      }
      s.wantsHistory = false;
      if (s.historyPushed) {
        s.historyPushed = false;
        const i = stack.indexOf(s);
        if (i !== -1) stack.splice(i, 1);
        pendingBacks++;
        history.back();
      }
      const cb = s.onClosed;
      s.onClosed = null;
      if (onClose) onClose();
      if (cb) cb();
    });

    if (closeBtn) closeBtn.addEventListener('click', () => s.close());
    // Un tocco fuori dal pannello (sullo sfondo scuro) arriva al dialog stesso.
    dialog.addEventListener('click', e => {
      if (e.target === dialog) s.close();
    });
    // Esc: chiusura con la stessa animazione degli altri modi.
    dialog.addEventListener('cancel', e => {
      e.preventDefault();
      s.close();
    });
    if (head) bindDrag(dialog, head, s);

    sheets.push(s);
    return s;
  }

  // Trascinando giù l'intestazione il pannello segue il dito; oltre una
  // certa distanza (o con un gesto veloce) si chiude, altrimenti torna su.
  function bindDrag(dialog, head, s) {
    let startY = null;
    let startT = 0;
    let dy = 0;

    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      startY = e.clientY;
      startT = performance.now();
      dy = 0;
      dialog.style.transition = 'none';
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener('pointermove', e => {
      if (startY === null) return;
      dy = Math.max(0, e.clientY - startY);
      dialog.style.transform = dy ? `translateY(${dy}px)` : '';
    });
    const end = () => {
      if (startY === null) return;
      const speed = dy / Math.max(1, performance.now() - startT); // px/ms
      startY = null;
      if (dy > 90 || (dy > 30 && speed > 0.6)) {
        dialog.style.transition = '';
        dialog.style.transform = '';
        dialog.style.setProperty('--drag-from', `translateY(${dy}px)`);
        s.close();
      } else {
        dialog.style.transition = 'transform .18s ease-out';
        dialog.style.transform = '';
      }
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  }

  return { create, prefersReducedMotion };
})();
