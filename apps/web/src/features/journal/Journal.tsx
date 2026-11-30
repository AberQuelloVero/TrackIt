import { useCallback, useMemo, useState } from 'react';
import {
  applyFilter,
  dailySeries,
  groupByDay,
  monthlySeries,
  parseISODate,
  periodOf,
  shiftPeriod,
  totals,
  type ISODate,
  type PeriodKind,
} from '@trackit/core';
import { useApp } from '../../app/context';
import { BarChart, type BarItem } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { formatDay, formatMonth, formatMonthName, formatMonthShort, money } from '../../ui/format';
import { EMPTY_FILTER, FilterBar, isFiltering, toMovementFilter, type FilterState } from './FilterBar';
import { MovementRow } from './MovementRow';

export function Journal() {
  const { t, locale, today, movements, settings } = useApp();
  const currency = settings.currency;
  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchor, setAnchor] = useState<ISODate>(today);
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);

  const period = useMemo(() => periodOf(kind, anchor), [kind, anchor]);
  const matching = useMemo(() => applyFilter(movements, toMovementFilter(filter)), [movements, filter]);
  const scoped = useMemo(() => applyFilter(matching, { range: period }), [matching, period]);
  // Aggregates are single-currency; the list below still shows every movement as entered.
  const sameCurrency = useMemo(() => matching.filter((m) => m.currency === currency), [matching, currency]);
  const summary = useMemo(() => totals(sameCurrency, period), [sameCurrency, period]);

  const { year, month } = parseISODate(period.from);
  const title = kind === 'year' ? String(year) : kind === 'month' ? formatMonth(period.from, locale) : formatDay(period.from, locale);

  const go = useCallback((nextKind: PeriodKind, date: ISODate) => {
    setKind(nextKind);
    setAnchor(date);
  }, []);

  const fmt = (amount: number) => money(amount, currency, locale);

  const yearItems: BarItem[] = useMemo(
    () =>
      monthlySeries(sameCurrency, year).map((point) => {
        const date = `${point.key}-01`;
        return {
          key: point.key,
          label: formatMonthShort(date, locale),
          title: `${formatMonthName(date, locale)}: ${money(point.expense, currency, locale)}`,
          bars: [
            { value: point.expense, tone: 'expense' as const },
            { value: point.income, tone: 'income' as const },
          ],
          highlight: point.key === today.slice(0, 7),
          onSelect: () => go('month', date),
        };
      }),
    [sameCurrency, year, locale, currency, today, go],
  );

  const dayItems: BarItem[] = useMemo(
    () =>
      dailySeries(sameCurrency, year, month).map((point) => ({
        key: point.key,
        label: String(Number(point.key.slice(8))),
        title: `${formatDay(point.key, locale)}: ${money(point.expense, currency, locale)}`,
        bars: [
          { value: point.expense, tone: 'expense' as const },
          { value: point.income, tone: 'income' as const },
        ],
        highlight: point.key === today,
        onSelect: () => go('day', point.key),
      })),
    [sameCurrency, year, month, locale, currency, today, go],
  );

  const dayGroups = useMemo(() => groupByDay(scoped), [scoped]);

  return (
    <section className="screen" aria-labelledby="journal-title">
      <h1 id="journal-title" className="screen-title">
        {t('journal.title')}
      </h1>

      <Segmented
        label={t('journal.title')}
        value={kind}
        onChange={(next) => go(next, anchor)}
        options={[
          { value: 'year', label: t('period.year') },
          { value: 'month', label: t('period.month') },
          { value: 'day', label: t('period.day') },
        ]}
      />

      <div className="period-nav">
        <button type="button" className="icon-button" aria-label={t('common.previous')} onClick={() => setAnchor(shiftPeriod(period, -1).from)}>
          <Icon name="chevronLeft" />
        </button>
        <button type="button" className="period-title" onClick={() => go(kind, today)} aria-live="polite">
          {title}
        </button>
        <button type="button" className="icon-button" aria-label={t('common.next')} onClick={() => setAnchor(shiftPeriod(period, 1).from)}>
          <Icon name="chevronRight" />
        </button>
      </div>

      <FilterBar value={filter} onChange={setFilter} movements={movements} />

      <div className="summary-card">
        <div>
          <span className="summary-label">{t('type.expenses')}</span>
          <strong className="tone-text-expense">{fmt(summary.expense)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('type.incomes')}</span>
          <strong className="tone-text-income">{fmt(summary.income)}</strong>
        </div>
        <div>
          <span className="summary-label">{t('type.net')}</span>
          <strong>{fmt(summary.net)}</strong>
        </div>
      </div>

      {movements.length === 0 ? (
        <div className="empty">
          <Icon name="wallet" size={40} />
          <h2>{t('journal.empty')}</h2>
          <p>{t('journal.emptyHint')}</p>
        </div>
      ) : null}

      {movements.length > 0 && kind === 'year' ? (
        <>
          <BarChart items={yearItems} label={t('journal.monthsList')} />
          <ul className="list">
            {yearItems.map((item) => {
              const date = `${item.key}-01`;
              const monthTotals = totals(sameCurrency, periodOf('month', date));
              const count = applyFilter(matching, { range: periodOf('month', date) }).length;
              return (
                <li key={item.key}>
                  <button type="button" className="row-button" onClick={() => go('month', date)}>
                    <span className="row-main">
                      <span className="row-title">{formatMonthName(date, locale)}</span>
                      <span className="row-sub">{t('journal.movements', { n: count })}</span>
                    </span>
                    <span className="row-amounts">
                      <span className="tone-text-expense">{fmt(monthTotals.expense)}</span>
                      {monthTotals.income > 0 ? <span className="tone-text-income">{fmt(monthTotals.income)}</span> : null}
                    </span>
                    <Icon name="chevronRight" size={18} />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {movements.length > 0 && kind === 'month' ? (
        <>
          <BarChart items={dayItems} label={t('journal.daysList')} />
          {dayGroups.length === 0 ? <p className="muted">{isFiltering(filter) ? t('journal.noResults') : t('journal.empty')}</p> : null}
          {dayGroups.map((group) => (
            <div className="day-group" key={group.date}>
              <button type="button" className="day-header" onClick={() => go('day', group.date)}>
                <span>{formatDay(group.date, locale)}</span>
                <span className="muted">{fmt(group.expense)}</span>
              </button>
              <ul className="list">
                {group.movements.map((movement) => (
                  <MovementRow key={movement.id} movement={movement} />
                ))}
              </ul>
            </div>
          ))}
        </>
      ) : null}

      {movements.length > 0 && kind === 'day' ? (
        scoped.length === 0 ? (
          <p className="muted">{isFiltering(filter) ? t('journal.noResults') : t('journal.empty')}</p>
        ) : (
          <ul className="list">
            {dayGroups.flatMap((group) => group.movements).map((movement) => (
              <MovementRow key={movement.id} movement={movement} />
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
