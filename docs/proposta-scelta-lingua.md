# Proposta: scelta della lingua al primo accesso

## Il problema

Molti turisti tengono il telefono in inglese, anche se non è la loro lingua. Quando scansionano il QR, il menu si apre in inglese e non leggono mai il menu nella loro lingua.

C'è anche un errore che esiste già oggi: alcuni telefoni indicano la lingua con un codice diverso dal nostro, e il menu ricade sull'italiano (vedi punto 1).

## L'idea

Al primo accesso aiutiamo il cliente a trovare la sua lingua, senza dare fastidio a chi il menu lo vede già nella lingua giusta.

---

## 1. Prima di tutto: riconoscere bene la lingua del telefono (errore da correggere)

Oggi alcuni codici non vengono riconosciuti e il menu ricade sull'italiano:

- Norvegese: i telefoni dicono `nb` (o `nn`), noi usiamo `no` → **oggi un norvegese vede il menu in italiano**
- Ebraico: alcuni vecchi Android dicono `iw`, noi usiamo `he`

Invece di aggiungere i casi uno alla volta, serve una regola unica:

1. Si guarda la lista delle lingue del telefono (`navigator.languages`), nell'ordine.
2. Per ogni codice si prende solo la prima parte, in minuscolo: `pt-BR` → `pt`, `de-AT` → `de`.
3. Si applica una piccola tabella di alias: `nb`/`nn` → `no`, `iw` → `he`.
4. La prima lingua che abbiamo vince.

**Cinese:** abbiamo il cinese **semplificato**. Chi ha il telefono in cinese tradizionale (`zh-TW`, `zh-HK`, `zh-Hant`: Taiwan, Hong Kong) vede comunque il semplificato: lo capisce, anche se non è la sua scrittura abituale.

Questa correzione non dipende dal resto della proposta: **va rilasciata subito, da sola**.

---

## 2. Chi vede cosa

Vale solo al primo accesso, se il cliente non ha ancora scelto una lingua.

| Lingua del telefono | Esempio | Cosa vede |
|---|---|---|
| Italiano | Cliente italiano | Niente, il menu è già giusto |
| Inglese | Tedesco col telefono in inglese | Si apre il **pannello delle lingue** |
| Un'altra lingua che abbiamo | Telefono in tedesco | Un **piccolo avviso** in basso |
| Una lingua che non abbiamo | Telefono in finlandese | Si apre il **pannello delle lingue** |

**Perché l'inglese è trattato a parte:** l'inglese lo usano tutti, anche chi non è inglese, quindi non ci dice da dove viene il cliente. Se invece il telefono è in tedesco, il cliente è quasi sicuramente tedesco e il menu è già giusto.

**Il compromesso:** anche un inglese vero vedrà il pannello. Gli costa un tocco (l'inglese è già evidenziato con la ✓), ed è un prezzo accettabile per far trovare la lingua giusta a tutti gli altri.

### Quando il primo accesso è "chiuso"

Il primo accesso si considera concluso, e non compare più niente, in **tutti** questi casi:

- il cliente sceglie una lingua (dal pannello, dall'avviso o dalla bandierina);
- chiude il pannello o l'avviso senza scegliere;
- l'avviso sparisce da solo.

In altre parole: il cliente vede l'aiuto **una volta sola**, comunque vada.

---

## 3. Il piccolo avviso

```
🌐 Menü auf Deutsch · Ändern   ✕
```

- È scritto nella lingua del menu, così il cliente capisce subito che il menu è nella sua lingua.
- Non copre il menu e non scurisce lo sfondo. Se in basso c'è già qualcosa di fisso, l'avviso sta sopra.
- **"Cambia"** apre il pannello delle lingue.
- Se il telefono ha anche una seconda lingua che abbiamo, compare una scorciatoia (es. "English?") che cambia lingua con un tocco.
- La **✕** lo chiude subito.
- Se nessuno lo tocca, sparisce da solo dopo **circa 4 secondi**. Il conto alla rovescia si ferma mentre il dito è sopra l'avviso.
- Scorrere il menu non lo fa sparire.
- Compare e sparisce con una breve dissolvenza dal basso, senza movimenti bruschi.

---

## 4. Il pannello delle lingue

Sale dal basso dello schermo, così si usa comodamente con il pollice. Prende il posto del pannello lingue di oggi: si apre anche toccando la bandierina in alto. **Un solo componente, due modi per aprirlo.**

```
┌──────────────────────────────┐
│            ───               │  ← si chiude trascinando giù
│  🌐 Choose your language   ✕  │
│                              │
│  [ Deutsch              ]    │  ← lingue suggerite (max 3)
│  [ English            ✓ ]    │  ← lingua attuale
│  ─────────────────────────   │
│  🇫🇷 Français       French     │
│  🇪🇸 Español        Spanish    │  ← tutte le lingue
│  🇯🇵 日本語          Japanese   │
│  ...                         │
└──────────────────────────────┘
```

- **Quando si apre da solo:** subito dopo che il menu è comparso (circa mezzo secondo), così dietro al pannello il cliente vede già il menu e capisce di essere nel posto giusto. Mai su una pagina vuota.
- **Titolo:** in inglese quando si apre da solo, nella lingua del menu quando si apre dalla bandierina.
- **Lingue suggerite (max 3), in quest'ordine:**
  1. le lingue impostate sul telefono che abbiamo;
  2. se il telefono è in inglese ma indica un paese (es. `en-DE` = inglese, Germania), la lingua di quel paese, se la abbiamo. Vale **solo per i paesi con una lingua sola** (Germania → tedesco, Francia → francese, Giappone → giapponese…). Per paesi con più lingue (Svizzera, Belgio, Canada…) non si suggerisce niente. Non tutti i telefoni indicano il paese, ma quando c'è è un ottimo indizio;
  3. l'inglese, se il telefono è in una lingua che non abbiamo.

  Se alla fine c'è solo la lingua attuale, questa parte non compare.
- **Lista completa:** nome della lingua scritto nella lingua stessa (es. "Deutsch") come etichetta principale, accanto il nome in inglese più piccolo e grigio, bandiera piccola come aiuto. La bandiera non è mai l'unico modo per riconoscere la lingua. La lingua attuale ha la ✓.
- **Un tocco su una lingua:** la lingua cambia subito, senza ricaricare la pagina, e il pannello si chiude. Nessun pulsante "Conferma".
- **Per chiudere senza cambiare:** ✕, tocco fuori, trascinamento in giù o tasto indietro del telefono.
- Il menu resta nel punto in cui il cliente era arrivato.
- Colori: rosso Pizzium per la lingua attuale e i suggerimenti, il resto neutro.

---

## 5. La bandierina che pulsa

La prima volta che l'avviso o il pannello si chiudono, la bandierina in alto pulsa due volte, in modo leggero (circa un secondo in tutto). Così il cliente capisce che la lingua si può cambiare da lì quando vuole.

- Succede **una volta sola**, mai più.
- Chi ha disattivato le animazioni sul telefono non la vede pulsare.

---

## 6. Note per lo sviluppo

- Usare l'elemento `<dialog>` del browser con `showModal()` per il pannello: gestisce già tasto Esc, focus e accessibilità.
- L'avviso deve essere annunciato ai lettori di schermo senza interrompere (`role="status"`).
- Pulsanti alti almeno 48px, pannello alto al massimo l'85% dello schermo, con la lista che scorre e la parte in alto (titolo e ✕) sempre visibile.
- Bloccare lo scroll del menu sotto il pannello (attenzione su iPhone) e rispettare lo spazio in basso degli iPhone (`env(safe-area-inset-bottom)`).
- Salvare la scelta in modo sicuro (`localStorage` dentro `try/catch`): se il browser non lo permette (es. browser dentro Instagram, navigazione in incognito), ricordarla almeno per la visita in corso.
- Aggiornare la lingua della pagina (`<html lang>`) quando cambia.
- Arabo ed ebraico si leggono da destra a sinistra: il pannello e l'avviso devono girarsi al contrario.
- Aggiungere i testi dell'avviso ("Menu in…", "Cambia") e il titolo del pannello alle traduzioni di tutte le lingue.
- **Tasto indietro del telefono:** farlo per ultimo e provarlo su un Android vero, perché è la parte più delicata. Se non si chiude bene, il gesto fa uscire dal sito.
- **Pagina privacy:** il sito salva sul telefono un'informazione in più ("l'aiuto è già stato mostrato"). Aggiornare il testo di `privacy.html`, che oggi parla di due sole informazioni salvate. Resta tutto sul telefono del cliente, non viene inviato niente.

---

## 7. Ordine di sviluppo

Un passo alla volta, ognuno provato sul telefono prima del successivo:

1. **Riconoscimento della lingua** (punto 1). Si rilascia subito, da solo.
2. **Nuovo pannello** che sostituisce quello di oggi, aperto solo dalla bandierina.
3. **Logica del primo accesso** e piccolo avviso (punti 2 e 3).
4. **Bandierina che pulsa** (punto 5).
5. **Tasto indietro** del telefono.

---

## 8. Cosa non facciamo

- Raccogliere statistiche o dati sui clienti: non serve, e il sito continua a non inviare niente a nessuno.
- Riconoscere il paese del cliente dall'indirizzo internet: non serve, basta la lingua del telefono.
- Una ricerca nella lista delle lingue: con meno di 40 lingue non serve.
