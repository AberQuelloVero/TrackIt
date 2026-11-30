import { useMemo, useState } from 'react';
import { knownValues, type Movement, type MovementFilter } from '@trackit/core';
import { useApp } from '../../app/context';
import { Icon } from '../../ui/Icon';

export interface FilterState {
  text: string;
  type: '' | 'expense' | 'income';
  /** `''` = any, `NO_CATEGORY` = movements without a category. */
  category: string;
  tag: string;
  paymentMethod: string;
}

export const NO_CATEGORY = '\u0000none';

export const EMPTY_FILTER: FilterState = { text: '', type: '', category: '', tag: '', paymentMethod: '' };

export function toMovementFilter(state: FilterState): MovementFilter {
  const filter: MovementFilter = {};
  if (state.text.trim()) filter.text = state.text;
  if (state.type) filter.type = state.type;
  if (state.category) filter.category = state.category === NO_CATEGORY ? null : state.category;
  if (state.tag) filter.tag = state.tag;
  if (state.paymentMethod) filter.paymentMethod = state.paymentMethod;
  return filter;
}

export function isFiltering(state: FilterState): boolean {
  return Object.values(state).some((value) => value !== '');
}

export interface FilterBarProps {
  value: FilterState;
  onChange(value: FilterState): void;
  movements: readonly Movement[];
}

/** Filters are built from the values already in use: nothing predefined, nothing mandatory. */
export function FilterBar({ value, onChange, movements }: FilterBarProps) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const options = useMemo(() => knownValues(movements), [movements]);
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });
  const active = isFiltering({ ...value, text: '' });

  return (
    <div className="filter-bar">
      <div className="filter-row">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            className="input"
            placeholder={t('filter.text')}
            aria-label={t('filter.text')}
            value={value.text}
            onChange={(event) => set({ text: event.target.value })}
          />
        </label>
        <button
          type="button"
          className={active ? 'icon-button active' : 'icon-button'}
          aria-expanded={open}
          aria-label={t('common.filters')}
          onClick={() => setOpen((current) => !current)}
        >
          <Icon name="filter" />
        </button>
      </div>

      {open ? (
        <div className="filter-panel">
          <label>
            <span>{t('filter.type')}</span>
            <select className="input" value={value.type} onChange={(event) => set({ type: event.target.value as FilterState['type'] })}>
              <option value="">{t('common.all')}</option>
              <option value="expense">{t('type.expense')}</option>
              <option value="income">{t('type.income')}</option>
            </select>
          </label>
          <label>
            <span>{t('filter.category')}</span>
            <select className="input" value={value.category} onChange={(event) => set({ category: event.target.value })}>
              <option value="">{t('common.all')}</option>
              <option value={NO_CATEGORY}>{t('common.uncategorized')}</option>
              {options.categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('filter.tag')}</span>
            <select className="input" value={value.tag} onChange={(event) => set({ tag: event.target.value })}>
              <option value="">{t('common.all')}</option>
              {options.tags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('filter.payment')}</span>
            <select className="input" value={value.paymentMethod} onChange={(event) => set({ paymentMethod: event.target.value })}>
              <option value="">{t('common.all')}</option>
              {options.paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="button ghost" onClick={() => onChange(EMPTY_FILTER)}>
            {t('filter.reset')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
