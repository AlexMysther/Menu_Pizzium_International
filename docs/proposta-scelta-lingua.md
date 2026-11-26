# Proposta: scelta della lingua al primo accesso

## Il problema

Molti turisti tengono il telefono in inglese, anche se non è la loro lingua. Quando scansionano il QR, il menu si apre in inglese e non leggono mai il menu nella loro lingua.

## L'idea

Al primo accesso aiutiamo il cliente a trovare la sua lingua, senza dare fastidio a chi il menu lo vede già nella lingua giusta.

---

## 1. Chi vede cosa

Vale solo al primo accesso, se il cliente non ha ancora scelto una lingua.

| Lingua del telefono | Esempio | Cosa vede |
|---|---|---|
| Italiano | Cliente italiano | Niente, il menu è già giusto |
| Inglese | Tedesco col telefono in inglese | Si apre subito il **pannello delle lingue** |
| Un'altra lingua che abbiamo | Telefono in tedesco | Un **piccolo avviso** in basso |
| Una lingua che non abbiamo | Telefono in finlandese | Si apre subito il **pannello delle lingue** |

**Perché l'inglese è trattato a parte:** l'inglese lo usano tutti, anche chi non è inglese, quindi non ci dice da dove viene il cliente. Se invece il telefono è in tedesco, il cliente è quasi sicuramente tedesco e il menu è già giusto.

La scelta viene ricordata: la volta dopo non compare più niente.

---

## 2. Il piccolo avviso

```
🌐 Menü auf Deutsch · Ändern   ✕
```

- È scritto nella lingua del menu, così il cliente capisce subito che il menu è nella sua lingua.
- Non copre il menu e non scurisce lo sfondo.
- **"Cambia"** apre il pannello delle lingue.
- Se il telefono ha anche una seconda lingua che abbiamo, compare una scorciatoia (es. "English?") che cambia lingua con un tocco.
- La **✕** lo chiude subito.
- Se nessuno lo tocca, sparisce da solo dopo **circa 4 secondi**.
- Scorrere il menu non lo fa sparire.

---

## 3. Il pannello delle lingue

Sale dal basso dello schermo, così si usa comodamente con il pollice. Prende il posto del pannello lingue di oggi: si apre anche toccando la bandierina in alto.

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

- **Titolo:** in inglese quando si apre da solo, nella lingua del menu quando si apre dalla bandierina.
- **Lingue suggerite:** le lingue impostate sul telefono che abbiamo (più l'inglese se il telefono è in una lingua che non abbiamo). Se c'è solo la lingua attuale, questa parte non compare.
- **Lista completa:** nome della lingua scritto nella lingua stessa (es. "Deutsch"), sotto il nome in inglese più piccolo, bandiera piccola come aiuto. La lingua attuale ha la ✓.
- **Un tocco su una lingua:** la lingua cambia e il pannello si chiude. Nessun pulsante "Conferma".
- **Per chiudere senza cambiare:** ✕, tocco fuori, trascinamento in giù o tasto indietro del telefono.
- Il menu resta nel punto in cui il cliente era arrivato.
- Colori: rosso Pizzium per la lingua attuale e i suggerimenti.

---

## 4. La bandierina che pulsa

Quando l'avviso o il pannello si chiudono per la prima volta, la bandierina in alto pulsa due volte, in modo leggero. Così il cliente capisce che la lingua si può cambiare da lì quando vuole.

Chi ha disattivato le animazioni sul telefono non la vede pulsare.

---

## 5. Errore da correggere (c'è già oggi)

Alcuni telefoni indicano la loro lingua con un codice diverso da quello che usiamo noi, e il menu ricade sull'italiano:

- Norvegese: i telefoni dicono `nb`, noi usiamo `no` → **oggi un norvegese vede il menu in italiano**
- Ebraico: alcuni vecchi Android dicono `iw`, noi usiamo `he`

Va aggiunta una piccola tabella di corrispondenze.

---

## 6. Note per lo sviluppo

- Usare l'elemento `<dialog>` del browser per il pannello: gestisce già tasto Esc, focus e accessibilità.
- Pulsanti alti almeno 48px, pannello alto al massimo l'85% dello schermo, con la lista che scorre.
- Bloccare lo scroll del menu sotto il pannello (attenzione su iPhone) e rispettare lo spazio in basso degli iPhone.
- Salvare la scelta in modo sicuro: se il browser non lo permette (es. browser dentro Instagram, navigazione in incognito), ricordarla almeno per la visita in corso.
- Aggiornare la lingua della pagina (`<html lang>`) quando cambia.
- Arabo ed ebraico si leggono da destra a sinistra: il pannello e l'avviso devono girarsi al contrario.
- Aggiungere i testi dell'avviso ("Menu in…", "Cambia") alle traduzioni di tutte le lingue.
- **Tasto indietro del telefono:** farlo per ultimo e provarlo su un Android vero, perché è la parte più delicata.

---

## 7. Cosa non facciamo

- Riconoscere il paese del cliente dall'indirizzo internet: non serve, basta la lingua del telefono.
- Una ricerca nella lista delle lingue: non serve con 26 lingue, si valuterà solo se superano le 40.
