# Tongue · Il filo delle notizie

## Direzione

Tongue è un media digitale nato per rendere l’attualità più facile da seguire su smartphone. Il feed tech si rivolge a lettori italiani che vogliono capire rapidamente che cosa è uscito, spesso tra una pausa e l’altra. L’interfaccia parla italiano e mostra i titoli nella lingua originale.

Il tratto distintivo è il **margine degli orari**. L’ora di pubblicazione aiuta a ritrovare il proprio punto nel feed e dà un ritmo riconoscibile alla pagina. La testata è compatta e porta direttamente alle notizie. Tutti gli articoli hanno lo stesso peso tipografico, coerente con l’ordine ricevuto da Hacker News.

## Gerarchia e struttura

1. **Testata.** Barra petrolio con marchio `tongue.` a sinistra e attribuzione cliccabile a **Hacker News**. Entrambi usano testo chiaro.
2. **Intestazione del feed.** «Ultime notizie tech», selettori **Tutte** e **Salvate**, conteggio e comando **Aggiorna feed**. Il conteggio indica le voci presenti nella vista selezionata.
3. **Notizia.** Ora e data di pubblicazione, titolo cliccabile, fonte e pulsante **Leggi dopo**. Il titolo domina per peso e dimensione. Il riferimento temporale allineato permette di scorrere in verticale.
4. **Fine del gruppo.** **Load more** e, quando serve, un messaggio di stato o il comando **Riprova**.

La prima data del feed appare con lo stile ordinario. La prima notizia di ogni giorno successivo ha un fondo paglia e un po’ di spazio sopra la riga. Il fondo sporge verso il margine, così il testo degli orari mantiene lo stesso allineamento. Lo stacco si calcola confrontando le date disponibili nella sequenza ricevuta. Per date mancanti, lo stesso spazio ospita «Data non disponibile».

## Palette

| Nome | Valore | Uso |
| --- | --- | --- |
| Nebbia | `#F1F4F4` | Sfondo della pagina |
| Bianco | `#FFFFFF` | Superficie del feed, marchio, link e indicatore di focus nella testata |
| Inchiostro | `#202B30` | Titoli delle notizie, testo e testo sul fondo paglia |
| Petrolio | `#375054` | Fondo della testata, link in interazione, comandi e indicatori di focus nel feed |
| Petrolio intenso | `#205E64` | Intestazione «Ultime notizie tech» |
| Verde acqua chiaro | `#C4DDDC` | Punto del marchio e dicitura «Fonte» nella testata |
| Paglia | `#F4E6A2` | Riferimento temporale a un cambio di giorno |
| Ardesia | `#4E6469` | Fonte, data e messaggi secondari |
| Bordo | `#647C80` | Contorni utili a riconoscere i controlli |

Il fondo paglia è riservato ai cambi di giorno. I passaggi del mouse e del focus agiscono sul singolo comando. Quando un controllo comunica uno stato, anche il testo, la sottolineatura o il contorno lo rendono riconoscibile.

## Tipografia

La famiglia è **Chivo**, con `system-ui, sans-serif` come fallback. Gli orari usano cifre tabulari dove disponibili. Testo e titoli sono allineati a sinistra.

| Elemento | Dimensione proposta | Peso |
| --- | --- | --- |
| Marchio | 24–28 px | 700 |
| Intestazione «Ultime notizie tech» | 28 px su mobile, fino a 36 px su desktop | 700 |
| Titolo di una notizia | 17 px su mobile, 18–20 px su desktop | 600 |
| Ora | 16 px | 600 |
| Data, fonte e comandi | 14–16 px | 400–600 |

I titoli vanno a capo per intero. Fonte e data sono leggibili anche quando il titolo occupa più righe. Le misure sono riferimenti da tradurre in unità relative e controllare con zoom e dimensione del testo aumentata.

## Layout

### Desktop

Da `48rem`, la lista usa tre colonne e i titoli delle notizie misurano da `1.125rem` a `1.25rem`. Il margine temporale ha una larghezza indicativa di `7–8rem`, il titolo occupa lo spazio flessibile e il salvataggio si allinea a destra. **Leggi dopo** e **Rimuovi** condividono la stessa larghezza minima. Un separatore leggero divide le notizie dentro una superficie continua.

```text
tongue.                                         Fonte Hacker News
Ultime notizie tech             Tutte  Salvate     Aggiorna feed

14:05     Titolo della notizia                     Leggi dopo
14 dic    dominio della fonte
13:52     Titolo della notizia                     Leggi dopo
14 dic    dominio della fonte

                            Load more
```

### Mobile

Su schermi stretti la lista è a colonna singola. Ora e data precedono il titolo. La fonte viene subito dopo, con il pulsante **Leggi dopo** in una posizione distinta. I comandi del feed possono andare a capo senza sovrapporsi. La testata lascia spazio alla prima notizia già nella schermata iniziale sui dispositivi comuni.

```text
tongue.         Fonte Hacker News
Ultime notizie tech
Tutte   Salvate     Aggiorna feed

14:05  14 dic
Titolo della notizia
dominio della fonte
                       Leggi dopo
```

L’ordine di lettura e di navigazione da tastiera segue quello visivo. Se l’intestazione segue lo scorrimento, il focus e i titoli appena raggiunti restano visibili sotto di essa.

## Componenti e stati

| Componente | Comportamento |
| --- | --- |
| Titolo | Link nativo. Su desktop si sottolinea al passaggio del mouse. Da tastiera, sottolineatura e contorno identificano l’elemento attivo. Su touch, sottolineatura visibile a riposo. |
| Fonte e ora | Il dominio è testo secondario. Se il titolo apre la discussione, usare «Discussione su Hacker News». Data e ora usano il fuso del dispositivo e l’elemento `time` quando disponibili. |
| Leggi dopo | Pulsante testuale separato dal titolo, con il nome dell’articolo nel nome accessibile. Dopo il salvataggio diventa **Rimuovi**. La riga mantiene il proprio sfondo. |
| Tutte e Salvate | Il controllo selezionato ha uno stato visivo riconoscibile e `aria-pressed`. Nella vista vuota, «Usa “Leggi dopo” per ritrovare qui le notizie che vuoi leggere.» |
| Aggiorna feed | Durante la richiesta, «Aggiornamento del feed…». A conclusione, indica quante notizie sono state aggiunte, se il feed è già aggiornato o se occorre riprovare. Mantiene il punto di lettura. |
| Load more | Mantiene il nome del brief. I risultati si aggiungono in fondo. Se il focus è ancora sul pulsante, passa al primo nuovo titolo. A fine lista appare un messaggio di stato. |
| Caricamento ed errori | I messaggi di stato descrivono l’operazione in corso, gli errori parziali e le azioni disponibili. **Riprova** resta vicino al messaggio relativo a **Load more**. |

Evitare animazioni automatiche. Usare messaggi di stato e variazioni locali per rendere visibili gli esiti delle azioni.

## Vincoli e verifiche

- Mostrare titolo, link e data per ogni voce. Mantenere i blocchi di dieci ID, l’ordine della fonte, la paginazione originale dopo **Aggiorna feed** e il recupero dei link mancanti.
- Riutilizzare il template della notizia per entrambe le viste. Verificare che **Salvate** mantenga gli articoli dopo il ricaricamento e che la rimozione lasci il focus in un punto sensato.
- Controllare larghezze da 320 px a desktop, titoli lunghi, font ingranditi, date mancanti e cambi di giorno tra due blocchi. Verificare che l’aggiornamento mantenga visibile la stessa notizia.
- Provare titoli e pulsanti con mouse, touch e tastiera. Verificare il contrasto di testo, contorni e focus negli stati visibili. Usare `4,5:1` per il testo normale e `3:1` per i contorni necessari a identificare i controlli.
- Eseguire i test Vitest e la build Vite quando si passerà all’implementazione. La checklist di consegna rimane composta da repository GitHub con sorgenti e README, demo online collegata e PDF con link cliccabile al repository.

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Documentazione Hacker News](https://github.com/HackerNews/API)
