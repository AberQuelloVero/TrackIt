# Sincronizzazione

[English](../en/sync.md) · [Indice della documentazione](../../README.md#documentazione)

## Principi

- **Local-first.** Nella v1 lo storage locale è la fonte di verità; l'app non ha mai bisogno del server.
- **Opzionale.** La sync è disattivata di default. Attiva *Salva anche nel cloud* nelle Impostazioni e indica indirizzo del server (ed eventualmente token).
- **A senso unico nella v1.** I record vanno da locale a cloud. Il modello dati contiene già ciò che serve alla sync bidirezionale.
- **Disaccoppiata.** Il motore di sync parla con un'interfaccia `SyncRemote`, non con HTTP. Il server salva tramite un'interfaccia `RecordStore`, non direttamente su SQLite.

## Stato dei record

| Campo | Significato |
| --- | --- |
| `rev` | Revisione monotona. Parte da 1, +1 a ogni modifica, eliminazione inclusa. |
| `syncState` | `pending` (l'ultima `rev` non è ancora confermata) oppure `synced`. Solo locale, mai inviato. |
| `deletedAt` | Tombstone, così anche le eliminazioni arrivano al server. |

## Protocollo di invio (push)

1. Il motore legge ogni record `pending` (movimenti e regole ricorrenti, tombstone inclusi).
2. Li invia a blocchi (predefinito 100, massimo del server 500) a `POST /api/v1/sync/push`:

   ```json
   { "clientId": "…", "records": [ { "kind": "movement", "id": "…", "rev": 3, "data": { … } } ] }
   ```
3. Il server valida **ogni record** con gli schemi Zod condivisi. Quelli non validi finiscono in `rejected` con un motivo e non fanno fallire il blocco. Quelli validi vengono scritti **solo se la `rev` è maggiore di quella già salvata** (invii vecchi o duplicati sono innocui) e restituiti in `acked`.
4. Per ogni `{ kind, id, rev }` confermato il client imposta `syncState = 'synced'` **solo se il record è ancora a quella `rev`**. Un record modificato mentre l'invio era in corso resta `pending` e parte alla sync successiva.

Proprietà: **idempotente** (riprovare è sempre sicuro), **riprendibile** (un errore lascia in attesa i record rimanenti) e **ordinata per record** (tramite `rev`).

## Quando viene eseguita

- A mano con **Sincronizza ora**.
- In automatico circa 1,5 s dopo una modifica quando il cloud è attivo (debounce), e di nuovo quando il browser emette `online`.
- Più avvii simultanei condividono un'unica esecuzione in corso.

Le Impostazioni mostrano i record in attesa, l'ultima sync riuscita e l'ultimo errore. I record rifiutati dal server restano `pending` e sono segnalati nel risultato (correggi i dati e sincronizza di nuovo).

## Server

`apps/server` salva i record in SQLite (una tabella `records` con chiave `kind + id` e il JSON validato in `data`). Le opzioni sono in [configuration.md](configuration.md). Un'autenticazione bearer opzionale protegge tutte le rotte tranne `/health`.

> **HTTPS.** I browser (e la WebView Android, che usa lo schema `https`) bloccano le chiamate da una pagina sicura a un server `http://` non cifrato (mixed content), tranne `http://localhost`. Per un uso reale metti il server dietro HTTPS (reverse proxy).

## Verso la sync bidirezionale

Già presenti: `rev` per record, tombstone e `GET /movements`, `GET /recurring`. Da aggiungere: una chiamata `pull` che restituisca i record modificati da un cursore, una politica di conflitto (es. vince la `rev` più alta, poi `updatedAt`) e un driver `Repository` remoto — tutto dietro le interfacce esistenti.
