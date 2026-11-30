import { useMemo, useState } from 'react';
import {
  byCategory,
  comparePeriods,
  dailySeries,
  monthlySeries,
  parseISODate,
  periodAverages,
  periodOf,
  recurringSplit,
  shiftPeriod,
  type ISODate,
} from '@trackit/core';
import { useApp } from '../../app/context';
import { BarChart, ShareBar, type BarItem } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { formatDay, formatMonth, formatMonthShort, formatPercent, money } from '../../ui/format';

type Scope = 'month' | 'year';

export function Stats() {
  const { t, locale, today, movements, settings } = useApp();
  const currency = settings.currency;
  const [scope, setScope] = useState<Scope>('month');
  const [anchor, setAnchor] = useState<ISODate>(today);

  const sameCurrency = useMemo(() => movements.filter((m) => m.currency === currency), [movements, currency]);
  const excluded = movements.length - sameCurrency.length;
  const period = useMemo(() => periodOf(scope, anchor), [scope, anchor]);
  const previous = useMemo(() => shiftPeriod(period, -1), [period]);

  const comparison = useMemo(() => comparePeriods(sameCurrency, period, previous), [sameCurrency, period, previous]);
  const averages = useMemo(() => periodAverages(sameCurrency, today), [sameCurrency, today]);
  const categories = useMemo(() => byCategory(sameCurrency, period), [sameCurrency, period]);
  const split = useMemo(() => recurringSplit(sameCurrency, period), [sameCurrency, period]);

  const { year, month } = parseISODate(period.from);
  const fmt = (amount: number) => money(amount, currency, locale);

  const trend: BarItem[] = useMemo(() => {
    if (scope === 'year') {
      return monthlySeries(sameCurrency, year).map((point) => ({
        key: point.key,
        label: formatMonthShort(`${point.key}-01`, locale),
        title: `${formatMonth(`${point.key}-01`, locale)}: ${money(point.expense, currency, locale)}`,
        bars: [
          { value: point.expense, tone: 'expense' as const },
          { value: point.income, tone: 'income' as const },
        ],
      }));
    }
    return dailySeries(sameCurrency, year, month).map((point) => ({
      key: point.key,
      label: String(Number(point.key.slice(8))),
      title: `${formatDay(point.key, locale)}: ${money(point.expense, currency, locale)}`,
      bars: [
        { value: point.expense, tone: 'expense' as const },
        { value: point.income, tone: 'income' as const },
      ],
    }));
  }, [scope, sameCurrency, year, month, locale, currency]);

  const hasData = comparison.current.expenseCount + comparison.current.incomeCount > 0;
  const delta = comparison.expenseDeltaPct;

  return (
    <section className="screen" aria-labelledby="stats-title">
      <h1 id="stats-title" className="screen-title">
        {t('stats.title')}
      </h1>

      <Segmented<Scope>
        label={t('stats.title')}
        value={scope}
        onChange={setScope}
        options={[
          { value: 'month', label: t('period.month') },
          { value: 'year', label: t('period.year') },
        ]}
      />

      <div className="period-nav">
        <button type="button" className="icon-button" aria-label={t('common.previous')} onClick={() => setAnchor(previous.from)}>
          <Icon name="chevronLeft" />
        </button>
        <span className="period-title" aria-live="polite">
          {scope === 'year' ? String(year) : formatMonth(period.from, locale)}
        </span>
        <button type="button" className="icon-button" aria-label={t('common.next')} onClick={() => setAnchor(shiftPeriod(period, 1).from)}>
          <Icon name="chevronRight" />
        </button>
      </div>

      {excluded > 0 ? <p className="notice">{t('stats.otherCurrency', { n: excluded })}</p> : null}

      <h2 className="section-title">{t('stats.totals')}</h2>
      <div className="summary-card">
        <div>
          <span className="summary-label">{t('type.expenses')}</span>
          <strong className="tone-text-expense">{fmt(comparison.current.expense)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('type.incomes')}</span>
          <strong className="tone-text-income">{fmt(comparison.current.income)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('type.net')}</span>
          <strong>{fmt(comparison.current.net)}</strong>
        </div>
      </div>
      <p className="muted compare">
        {delta === null ? (
          t('stats.noPrevious')
        ) : (
          <>
            <Icon name={delta >= 0 ? 'arrowUp' : 'arrowDown'} size={16} />
            {formatPercent(Math.abs(delta), locale)} {delta >= 0 ? t('stats.up') : t('stats.down')} · {t('stats.vsPrevious')}
          </>
        )}
      </p>

      <h2 className="section-title">{t('stats.trend')}</h2>
      {hasData ? <BarChart items={trend} label={t('stats.trend')} /> : <p className="muted">{t('stats.noData')}</p>}

      <h2 className="section-title">{t('stats.averages')}</h2>
      <p className="muted">{t('stats.averagesHint')}</p>
      <div className="summary-card">
        <div>
          <span className="summary-label">{t('stats.perDay')}</span>
          <strong>{fmt(averages.perDay)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('stats.perMonth')}</span>
          <strong>{fmt(averages.perMonth)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('stats.perYear')}</span>
          <strong>{fmt(averages.perYear)}</strong>
        </div>
      </div>
      {averages.periods.days > 0 ? (
        <p className="muted">{t('stats.basedOn', { days: averages.periods.days, months: averages.periods.months })}</p>
      ) : null}

      <h2 className="section-title">{t('stats.byCategory')}</h2>
      {categories.length === 0 ? (
        <p className="muted">{t('stats.noData')}</p>
      ) : (
        <ul className="list cards">
          {categories.map((stat) => (
            <li key={stat.category ?? '\u0000'} className="card category-stat">
              <div className="category-head">
                <span className="row-title">{stat.category ?? t('common.uncategorized')}</span>
                <strong>{fmt(stat.total)}</strong>
              </div>
              <div className="meter" role="img" aria-label={t('stats.share', { pct: Math.round(stat.share * 100) })}>
                <span style={{ width: `${Math.max(2, stat.share * 100)}%` }} />
              </div>
              <div className="category-foot muted">
                <span>{t('stats.share', { pct: Math.round(stat.share * 100) })}</span>
                <span>{t('stats.avgPerMovement', { amount: fmt(stat.averagePerMovement) })}</span>
                {scope === 'year' ? <span>{t('stats.avgPerMonth', { amount: fmt(stat.averagePerMonth) })}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">{t('stats.recurringSplit')}</h2>
      {split.recurring + split.oneOff === 0 ? (
        <p className="muted">{t('stats.noData')}</p>
      ) : (
        <div className="card">
          <ShareBar
            parts={[
              { label: t('stats.recurring'), value: split.recurring, tone: 'recurring' },
              { label: t('stats.oneOff'), value: split.oneOff, tone: 'oneoff' },
            ]}
          />
          <dl className="legend">
            <div>
              <dt>
                <span className="dot tone-recurring" /> {t('stats.recurring')}
              </dt>
              <dd>
                {fmt(split.recurring)} · {formatPercent(split.recurringShare, locale)}
              </dd>
            </div>
            <div>
              <dt>
                <span className="dot tone-oneoff" /> {t('stats.oneOff')}
              </dt>
              <dd>
                {fmt(split.oneOff)} · {formatPercent(1 - split.recurringShare, locale)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
