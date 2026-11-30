# Statistics and forecast

[Italiano](../it/statistics-forecast.md) · [Documentation index](../../README.md#documentation)

All calculations are pure functions in `packages/core` (`stats.ts`, `forecast.ts`), run in the browser and are covered by unit tests. Soft-deleted movements are ignored. Statistics and forecasts are computed on **one currency at a time** (the one chosen in Settings); movements in other currencies are left out rather than converted.

## Statistics

| Indicator | Definition |
| --- | --- |
| **Totals** | Sum of expenses, income and net (`income − expense`) for a period, with counts. |
| **Averages per day / month / year** | Total spent divided by the number of days / calendar months / years between the first movement and today. Empty periods count as zero, so a quiet month lowers the average. The period still in progress is left out (it would drag the average down) unless it is the only one. |
| **Average per category** | For each category: total, share of all spending, average per movement and average per month (total ÷ calendar months touched by the range). Movements without a category are grouped together. Category matching is case-insensitive. |
| **Recurring vs one-off** | Expenses whose `source` is `recurring` against all others, with the recurring share. |
| **Period comparison** | The current period against the previous one (month vs previous month, year vs previous year): absolute and relative change. The percentage is not shown when the previous period had no spending. |
| **Series** | 12 monthly buckets for a year, one bucket per day of a month, one per year — used by the bar charts. |

## Forecast

The forecast is intentionally **explainable**:

```
expected month = scheduled recurring + variable estimate
```

1. **Scheduled recurring**: for each future month, every live rule's occurrences in that month (skipped dates excluded) × the rule's amount.
2. **Variable estimate**: the trailing average of non-recurring movements over up to the last **6 completed months** (default `lookbackMonths = 6`; months before the first movement are ignored), separately for expenses and income.
3. **Uncertainty band**: the estimate is given as `low … expected … high`, using ±1 standard deviation of the monthly totals (`low` never goes below zero variable spend).
4. **Current month**: what has already happened is kept as is. Recurring occurrences still ahead, and due ones waiting for confirmation, are added; the variable estimate is scaled by the fraction of the month that is left.
5. **Fallback**: with no completed month of history yet, the pace of the current month (spent so far ÷ elapsed days × days in month) is extrapolated; with no data at all, only scheduled recurring items are shown.

The horizon is the current month plus **6** future months (`horizonMonths = 6`). The screen shows the assumptions used (method, months averaged, baseline mean and deviation) so the numbers can be checked.

The net band is conservative: `low = income.low − expense.high`, `high = income.high − expense.low`.

This is a projection from your own history, not financial advice.
