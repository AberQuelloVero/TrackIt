# Statistiche e previsioni

[English](../en/statistics-forecast.md) · [Indice della documentazione](../../README.md#documentazione)

Tutti i calcoli sono funzioni pure in `packages/core` (`stats.ts`, `forecast.ts`), girano nel browser e sono coperti da test unitari. I movimenti eliminati (soft delete) sono ignorati. Statistiche e previsioni sono calcolate su **una valuta alla volta** (quella scelta nelle Impostazioni); i movimenti in altre valute vengono esclusi, non convertiti.

## Statistiche

| Indicatore | Definizione |
| --- | --- |
| **Totali** | Somma di spese, entrate e saldo (`entrate − spese`) di un periodo, con i conteggi. |
| **Medie giornaliere / mensili / annuali** | Totale speso diviso per il numero di giorni / mesi di calendario / anni tra il primo movimento e oggi. I periodi vuoti contano zero, quindi un mese tranquillo abbassa la media. Il periodo ancora in corso è escluso (abbasserebbe la media) a meno che non sia l'unico. |
| **Media per categoria** | Per ogni categoria: totale, quota sul totale delle spese, media per movimento e media mensile (totale ÷ mesi di calendario toccati dall'intervallo). I movimenti senza categoria sono raggruppati insieme. Il confronto tra categorie ignora maiuscole/minuscole. |
| **Ricorrenti vs estemporanee** | Spese con `source` `recurring` contro tutte le altre, con la quota delle ricorrenti. |
| **Confronto tra periodi** | Il periodo corrente contro il precedente (mese vs mese precedente, anno vs anno precedente): variazione assoluta e relativa. La percentuale non è mostrata se il periodo precedente non aveva spese. |
| **Serie** | 12 colonne mensili per un anno, una colonna per ogni giorno di un mese, una per anno — usate dai grafici a barre. |

## Previsioni

La previsione è volutamente **spiegabile**:

```
mese previsto = ricorrenti pianificate + stima variabile
```

1. **Ricorrenti pianificate**: per ogni mese futuro, le occorrenze di ogni regola attiva in quel mese (escluse le date saltate) × l'importo della regola.
2. **Stima variabile**: la media mobile delle voci non ricorrenti sugli ultimi **6 mesi completati** al massimo (predefinito `lookbackMonths = 6`; i mesi precedenti al primo movimento sono ignorati), separatamente per spese ed entrate.
3. **Fascia di incertezza**: la stima è espressa come `minimo … atteso … massimo`, con ±1 deviazione standard dei totali mensili (il `minimo` variabile non scende mai sotto zero).
4. **Mese corrente**: ciò che è già accaduto resta com'è. Si sommano le occorrenze ricorrenti ancora da venire e quelle scadute in attesa di conferma; la stima variabile è proporzionata alla frazione di mese rimasta.
5. **Ripiego**: se non c'è ancora un mese completo di storico, si estrapola il ritmo del mese corrente (speso finora ÷ giorni trascorsi × giorni del mese); senza alcun dato, si mostrano solo le ricorrenti pianificate.

L'orizzonte è il mese corrente più **6** mesi futuri (`horizonMonths = 6`). La schermata mostra le ipotesi usate (metodo, mesi mediati, media e deviazione di base) per poter verificare i numeri.

La fascia del saldo è prudente: `minimo = entrate.min − spese.max`, `massimo = entrate.max − spese.min`.

È una proiezione costruita sul tuo storico, non una consulenza finanziaria.
