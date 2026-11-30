# TrackIt

Un diario delle finanze personali mobile-first, utilizzabile localmente e senza servizi esterni o dipendenze applicative. L'interfaccia, le icone e gli stili sono inclusi nel progetto.

## Avvio

Servono Python 3.9 o successivo e un browser moderno con JavaScript e `localStorage` abilitati.

```sh
python3 -m trackit
```

Il server ascolta soltanto su `127.0.0.1:8765` e apre il browser. Per scegliere la porta o evitare l'apertura automatica:

```sh
python3 -m trackit --port 8000 --no-browser
```

Aprire l'indirizzo stampato nel terminale; interrompere con Ctrl+C. Usare sempre lo stesso browser e la stessa porta: lo storage è legato all'origine (indirizzo e porta). I dati rimangono nel browser, non sul server Python; cancellare i dati del browser o usare un altro dispositivo/profilo li rende indisponibili. Non è necessario essere connessi a Internet per usare l'app dopo l'avvio locale.

## Uso e modelli

- Inserire spese o entrate con data anche passata o futura. Descrizione, categoria, tag, pagamento e note sono facoltativi e liberi; la ricerca li filtra senza imporre tassonomie.
- Selezionare vista annuale, mensile o giornaliera e periodo. I totali e le statistiche rispettano anche la ricerca.
- Una ricorrenza può ripetersi ogni N giorni, settimane, mesi o anni, con fine facoltativa. Il giorno originale è mantenuto quando possibile (ad esempio il 31 gennaio diventa il 28 o 29 febbraio e poi il 31 marzo). All'apertura, le scadenze automatiche maturate vengono registrate una volta; quelle manuali sono elencate per conferma. Eliminare un movimento ricorrente esclude quella singola scadenza dalla generazione successiva.
- Gli importi sono memorizzati in centesimi interi. Le medie giornaliere, mensili e annuali dividono la spesa per il numero di giorni, mesi o anni **con movimenti** nel periodo filtrato; le medie per categoria dividono per il numero delle relative spese. Il confronto usa il periodo immediatamente precedente con lo stesso filtro di ricerca.
- Le previsioni coprono il mese corrente e i due successivi. La stima delle spese somma la media mensile delle spese non ricorrenti nei mesi storici con movimenti, i movimenti futuri già registrati e le ricorrenze pianificate non già registrate. Le entrate comprendono movimenti futuri e ricorrenze. Il mese corrente non è riproporzionato. Le stime sono indicative, non consigli finanziari.

## Architettura e sincronizzazione

`trackit/__main__.py` serve solo gli asset previsti, senza API o database server. `trackit/web/app.js` gestisce l'interfaccia; `finance.js` contiene ricorrenze, aggregazioni e proiezioni; `storage.js` separa il repository locale dall'adapter remoto. Il repository usa la chiave `trackit.v1` nel `localStorage` e conserva movimenti, regole, cancellazioni e configurazione. Il modello include identificativi, data, importo, tipo, metadati liberi, revisione e stato di sincronizzazione.

Per impostazione predefinita nessun dato viene inviato. In **Impostazioni** si può configurare volontariamente un endpoint HTTPS e premere **Sincronizza ora**. È consentito HTTP solo per localhost. L'adapter invia un `POST` JSON con `{ "transactions": [...], "rules": [...], "deleted": [...] }`: le prime due liste contengono i record modificati in sospeso, l'ultima contiene tombstone con `id` e `collection`. Il server destinatario, da implementare separatamente, deve consentire CORS per l'origine locale, applicare upsert idempotenti per ID e cancellazioni, e rispondere con uno status HTTP 2xx solo dopo il salvataggio. I record vengono marcati sincronizzati solo dopo successo; errori e modifiche concorrenti rimangono in sospeso. Non vengono inviati token o credenziali dall'app. Configurare solo endpoint fidati, adeguatamente protetti, perché ricevono dati finanziari personali.

La sincronizzazione fornita è **unidirezionale locale → cloud**, avviata manualmente: non esiste un server cloud incluso, né download, autenticazione, risoluzione dei conflitti tra dispositivi o ripristino automatico. L'interfaccia dell'adapter permette di aggiungere in futuro altri driver e strategie di sync.

## Sviluppo e automazione

Per i test è richiesto Node.js 20 o successivo (nessun pacchetto da installare):

```sh
npm test
python3 -m compileall -q trackit
```

Il workflow `.github/workflows/build.yml` esegue questi controlli su push, pull request e avvio manuale. `build-config.json` contiene `build_executable`, booleano `false` per default. Impostandolo a `true`, il workflow crea e pubblica l'artefatto `trackit`, contenente `trackit.pyz`: un archivio Python eseguibile su sistemi con Python 3 installato, **non** un binario autonomo. Può essere avviato con `python3 trackit.pyz` oppure, su Unix, dopo avergli assegnato il permesso di esecuzione, con `./trackit.pyz`. La configurazione predefinita non produce né pubblica l'eseguibile.
