import { useMemo } from 'react';
import { forecast } from '@trackit/core';
import { useApp } from '../../app/context';
import { BarChart, type BarItem } from '../../ui/Charts';
import { formatMonth, formatMonthShort, money } from '../../ui/format';

export function Forecast() {
  const { t, locale, today, movements, rules, settings } = useApp();
  const currency = settings.currency;
  const fmt = (amount: number) => money(amount, currency, locale);

  const result = useMemo(
    () =>
      forecast(
        movements.filter((m) => m.currency === currency),
        rules.filter((rule) => rule.currency === currency),
        { today, horizonMonths: 6, lookbackMonths: 6 },
      ),
    [movements, rules, currency, today],
  );

  const current = result.months.find((month) => month.isCurrent);
  const upcoming = result.months.filter((month) => !month.isCurrent);
  const next = upcoming[0];
  const { method, monthsUsed } = result.assumptions;

  const items: BarItem[] = result.months.map((month) => ({
    key: month.month,
    label: formatMonthShort(`${month.month}-01`, locale),
    title: `${formatMonth(`${month.month}-01`, locale)}: ${fmt(month.expense.expected)} (${fmt(month.expense.low)} – ${fmt(month.expense.high)})`,
    bars: [{ value: month.expense.expected, tone: 'expense' as const }],
    band: { low: month.expense.low, high: month.expense.high },
    highlight: month.isCurrent,
  }));

  const basis =
    method === 'history'
      ? t('forecast.basis.history', { n: monthsUsed })
      : method === 'current-month-pace'
        ? t('forecast.basis.pace')
        : t('forecast.basis.none');

  return (
    <section className="screen" aria-labelledby="forecast-title">
      <h1 id="forecast-title" className="screen-title">
        {t('forecast.title')}
      </h1>
      <p className="muted">{t('forecast.intro')}</p>

      {next ? (
        <div className="hero-card">
          <span className="summary-label">
            {t('forecast.nextMonth')} · {formatMonth(`${next.month}-01`, locale)}
          </span>
          <strong className="hero-value">{fmt(next.expense.expected)}</strong>
          <span className="hero-sub">{t('forecast.range', { low: fmt(next.expense.low), high: fmt(next.expense.high) })}</span>
          <dl className="legend">
            <div>
              <dt>{t('forecast.recurringPart')}</dt>
              <dd>{fmt(next.recurringExpense)}</dd>
            </div>
            <div>
              <dt>{t('forecast.variablePart')}</dt>
              <dd>{fmt(next.variableExpense.expected)}</dd>
            </div>
            <div>
              <dt>{t('forecast.expectedIncome')}</dt>
              <dd>{fmt(next.income.expected)}</dd>
            </div>
            <div>
              <dt>{t('forecast.expectedNet')}</dt>
              <dd>{fmt(next.net.expected)}</dd>
            </div>
          </dl>
        </div>
      ) : null}

      {current ? (
        <div className="card">
          <span className="summary-label">
            {t('forecast.thisMonth')} · {formatMonth(`${current.month}-01`, locale)}
          </span>
          <strong className="card-value">{fmt(current.expense.expected)}</strong>
          <span className="muted">{t('forecast.soFar', { amount: fmt(current.actualExpense) })}</span>
        </div>
      ) : null}

      <p className="notice">{basis}</p>

      <h2 className="section-title">{t('forecast.chart')}</h2>
      <BarChart items={items} label={t('forecast.chart')} />

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('forecast.month')}</th>
              <th scope="col">{t('forecast.expectedExpense')}</th>
              <th scope="col">{t('forecast.expectedIncome')}</th>
              <th scope="col">{t('forecast.expectedNet')}</th>
            </tr>
          </thead>
          <tbody>
            {result.months.map((month) => (
              <tr key={month.month} className={month.isCurrent ? 'highlight' : undefined}>
                <th scope="row">{formatMonth(`${month.month}-01`, locale)}</th>
                <td>{fmt(month.expense.expected)}</td>
                <td>{fmt(month.income.expected)}</td>
                <td>{fmt(month.net.expected)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
