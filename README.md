# Tongue

Tongue è un piccolo aggregatore di notizie tech per il corso JavaScript Advanced. Mostra titolo, link, data e ora di pubblicazione delle ultime notizie di [Hacker News](https://news.ycombinator.com/newest), mantenendo l’ordine del feed originale. L’interfaccia è in italiano e i titoli sono quelli forniti dalla fonte.

**Demo online** — In attesa di pubblicazione. La configurazione per Netlify è inclusa.

## Avvio locale

Consigliato Node.js 22 (indicato in `.nvmrc`). È supportato anche Node.js 20.19 o successivo della serie 20.

```bash
npm ci
npm run dev
```

Apri l’indirizzo indicato da Vite nel terminale. Le notizie richiedono una connessione a Hacker News.

| Comando | Risultato |
| --- | --- |
| `npm test` | Esegue tutti i test con Vitest |
| `npm run test:watch` | Riesegue i test quando salvi una modifica |
| `npm run build` | Genera il sito statico in `dist/` |
| `npm run preview` | Serve in locale la build già generata |

## Come funziona

1. All’avvio l’app recupera gli ID da `/v0/newstories.json`.
2. Chiede in parallelo i dettagli dei primi 10 ID con `/v0/item/{id}.json`. A ogni pressione di **Load more**, prende al massimo altri 10 ID dalla stessa lista e aggiunge le notizie a quelle già visibili.
3. Se manca un URL esterno valido, il titolo apre la discussione su Hacker News. Gli elementi nulli, rimossi, marcati come non disponibili o privi di titolo vengono saltati. Quando manca una data valida, l’interfaccia lo segnala.
4. Se la lista iniziale o tutti i dettagli del gruppo falliscono, **Riprova** ripete il caricamento dal punto in cui si è interrotto. Con un errore parziale, l’app mostra i risultati disponibili e permette di avanzare. Il tempo limite per richiesta è di 10 secondi. Il pulsante si disattiva durante il caricamento e scompare a fine feed.

I dati provengono dall’[API ufficiale di Hacker News](https://github.com/HackerNews/API). L’app usa `fetch`, moduli ES e API native del browser.

## Funzioni di lettura

- **Leggi dopo** aggiunge una notizia alla vista **Salvate**. Puoi rimuoverla da entrambe le viste e ripristinare l’ultima rimozione con **Annulla**. I salvataggi restano nel browser dopo il ricaricamento e si sincronizzano tra schede della stessa anteprima. La vista **Salvate** si può riaprire dall’URL con `?vista=salvate`.
- **Aggiorna feed** controlla le novità e aggiunge fino a 10 nuovi articoli alla volta, evitando duplicati e conservando il punto di lettura se sei già sceso nel feed. **Load more** continua a usare la lista originale. L’interfaccia ti segnala quando ci sono altre novità da caricare o richieste da riprovare.
- L’**ora di pubblicazione** è mostrata nel fuso orario del dispositivo. L’elemento `time` conserva la data e l’ora in formato ISO.

## Perché MVC

La paginazione deve poter essere testata indipendentemente da pulsante e DOM. Il **Model** conserva la lista degli ID, calcola il gruppo successivo e normalizza i dati. Il **Controller** gestisce l’avvio, il clic e le richieste in corso. La **View** riusa lo stesso template HTML per ogni notizia e comunica gli stati all’utente. Il client API usa un’unica funzione per le richieste HTTP, così i test possono simulare le risposte senza dipendere dalla rete. I titoli forniti in HTML dall’API vengono visualizzati come testo.

```text
index.html
src/
  css/style.css
  js/
    main.js              Collega i moduli
    hacker-news-api.js   Endpoint e richieste HTTP
    news-model.js        Dati, paginazione e normalizzazione
    news-controller.js   Eventi e coordinamento
    news-view.js         Rendering e stati dell’interfaccia
    saved-news.js        Archivio delle notizie salvate
tests/
netlify.toml
```

## Accessibilità

Il feed usa HTML semantico, indicatori di focus e messaggi di stato per le tecnologie assistive. Il titolo apre la notizia e si sottolinea al passaggio del mouse, al focus da tastiera e sui dispositivi touch. **Leggi dopo** è un pulsante separato. Dopo aver attivato **Load more**, il focus passa alla prima notizia aggiunta se è ancora sul pulsante. Il margine mostra ora e data su desktop e precede ogni titolo su mobile. La fonte resta sotto il titolo.

La direzione grafica è descritta in [DESIGN.md](DESIGN.md). Chivo è servito dal progetto con [licenza SIL Open Font License 1.1](public/fonts/Chivo-OFL.txt).

Riferimenti per la verifica: [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## Predisposizione alla pubblicazione

La build è statica e non servono chiavi API. Una volta pubblicato il repository GitHub, è possibile importarlo in Netlify. Il file `netlify.toml` indica a Netlify di usare Node.js 22, eseguire `npm run build` e pubblicare `dist/`. Vedi la [guida Vite su Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/).

Per la consegna del corso serviranno l’URL della demo qui nel README e una presentazione PDF con il link cliccabile al repository GitHub.
