import { useMemo, useState, type FormEvent } from 'react';
import {
  formatAmountInput,
  isValidISODate,
  knownValues,
  nextOccurrence,
  parseAmountToMinor,
  type Frequency,
  type MovementType,
  type RecurrenceMode,
  type RecurringRule,
  type RecurringRuleInput,
} from '@trackit/core';
import { useApp } from '../../app/context';
import type { MessageKey } from '../../i18n';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { Sheet } from '../../ui/Sheet';
import { formatShortDate, money } from '../../ui/format';

const FREQUENCY_KEY: Record<Frequency, MessageKey> = {
  daily: 'recurring.daily',
  weekly: 'recurring.weekly',
  monthly: 'recurring.monthly',
  yearly: 'recurring.yearly',
};

const UNIT_KEY: Record<Frequency, MessageKey> = {
  daily: 'recurring.unitDay',
  weekly: 'recurring.unitWeek',
  monthly: 'recurring.unitMonth',
  yearly: 'recurring.unitYear',
};

function RuleEditor({ rule, onClose }: { rule: RecurringRule | undefined; onClose(): void }) {
  const { t, settings, today, movements, saveRule, deleteRule } = useApp();
  const currency = rule?.currency ?? settings.currency;

  const [type, setType] = useState<MovementType>(rule?.type ?? 'expense');
  const [title, setTitle] = useState(rule?.title ?? '');
  const [amount, setAmount] = useState(rule ? formatAmountInput(rule.amountMinor, currency) : '');
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly');
  const [interval, setInterval] = useState(String(rule?.interval ?? 1));
  const [startDate, setStartDate] = useState(rule?.startDate ?? today);
  const [endDate, setEndDate] = useState(rule?.endDate ?? '');
  const [mode, setMode] = useState<RecurrenceMode>(rule?.mode ?? 'confirm');
  const [category, setCategory] = useState(rule?.category ?? '');
  const [note, setNote] = useState(rule?.note ?? '');
  const [active, setActive] = useState(rule?.active ?? true);
  const [errors, setErrors] = useState<{ title?: string; amount?: string; start?: string; end?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => knownValues(movements).categories, [movements]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amountMinor = parseAmountToMinor(amount, currency);
    const next: typeof errors = {};
    if (!title.trim()) next.title = t('recurring.errorName');
    if (!amountMinor || amountMinor <= 0) next.amount = t('form.errorAmount');
    if (!isValidISODate(startDate)) next.start = t('form.errorDate');
    if (endDate && !isValidISODate(endDate)) next.end = t('form.errorDate');
    else if (endDate && endDate < startDate) next.end = t('recurring.errorEnd');
    setErrors(next);
    if (Object.keys(next).length > 0 || !amountMinor) return;

    const input: RecurringRuleInput = {
      type,
      title: title.trim(),
      amountMinor,
      currency,
      frequency,
      interval: Math.min(366, Math.max(1, Math.floor(Number(interval)) || 1)),
      startDate,
      endDate: endDate || undefined,
      mode,
      active,
      category: category.trim() || undefined,
      note: note.trim() || undefined,
      tags: rule?.tags ?? [],
      attributes: rule?.attributes ?? {},
    };

    setSaving(true);
    try {
      await saveRule(rule?.id, input);
      onClose();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : String(error) });
      setSaving(false);
    }
  }

  return (
    <Sheet title={rule ? t('recurring.edit') : t('recurring.new')} onClose={onClose}>
      <form className="form" onSubmit={(event) => void submit(event)} noValidate>
        <Segmented<MovementType>
          label={t('filter.type')}
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: t('type.expense') },
            { value: 'income', label: t('type.income') },
          ]}
        />
        <Field label={t('recurring.name')} error={errors.title}>
          {(props) => <input {...props} className="input" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />}
        </Field>
        <Field label={`${t('form.amount')} (${currency})`} error={errors.amount}>
          {(props) => <input {...props} className="input input-amount" inputMode="decimal" autoComplete="off" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>

        <div className="form-grid">
          <Field label={t('recurring.frequency')}>
            {(props) => (
              <select {...props} className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
                {(Object.keys(FREQUENCY_KEY) as Frequency[]).map((value) => (
                  <option key={value} value={value}>
                    {t(FREQUENCY_KEY[value])}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={`${t('recurring.every')} (${t(UNIT_KEY[frequency])})`}>
            {(props) => <input {...props} className="input" type="number" min={1} max={366} inputMode="numeric" value={interval} onChange={(e) => setInterval(e.target.value)} />}
          </Field>
        </div>

        <div className="form-grid">
          <Field label={t('recurring.start')} error={errors.start}>
            {(props) => <input {...props} className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}
          </Field>
          <Field label={`${t('recurring.end')} · ${t('common.optional')}`} error={errors.end}>
            {(props) => <input {...props} className="input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
          </Field>
        </div>

        <div className="field">
          <span className="field-label">{t('recurring.mode')}</span>
          <Segmented<RecurrenceMode>
            label={t('recurring.mode')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'auto', label: t('recurring.modeAuto') },
              { value: 'confirm', label: t('recurring.modeConfirm') },
            ]}
          />
          <p className="field-note">{mode === 'auto' ? t('recurring.modeAutoHint') : t('recurring.modeConfirmHint')}</p>
        </div>

        <Field label={`${t('form.category')} · ${t('common.optional')}`}>
          {(props) => (
            <>
              <input {...props} className="input" list="rule-categories" autoComplete="off" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={200} />
              <datalist id="rule-categories">
                {categories.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label={`${t('form.note')} · ${t('common.optional')}`}>
          {(props) => <input {...props} className="input" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />}
        </Field>

        {rule ? (
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>{t('recurring.active')}</span>
          </label>
        ) : null}

        {errors.form ? (
          <p className="field-note error" role="alert">
            {errors.form}
          </p>
        ) : null}

        <div className="form-actions">
          {rule ? (
            <button
              type="button"
              className="button danger"
              onClick={() => {
                void deleteRule(rule.id).then(onClose);
              }}
            >
              <Icon name="trash" size={18} />
              {t('common.delete')}
            </button>
          ) : null}
          <button type="submit" className="button primary" disabled={saving}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function Recurring() {
  const { t, locale, today, rules, queue, confirmOccurrence, skipOccurrence } = useApp();
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null);

  const describe = (rule: RecurringRule) =>
    rule.interval > 1 ? t('recurring.everyN', { n: rule.interval, unit: t(UNIT_KEY[rule.frequency]) }) : t(FREQUENCY_KEY[rule.frequency]);

  return (
    <section className="screen" aria-labelledby="recurring-title">
      <div className="screen-head">
        <h1 id="recurring-title" className="screen-title">
          {t('recurring.title')}
        </h1>
        <button type="button" className="button primary small" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} />
          {t('recurring.new')}
        </button>
      </div>

      <h2 className="section-title">{t('recurring.pending')}</h2>
      {queue.length === 0 ? (
        <p className="muted">{t('recurring.pendingEmpty')}</p>
      ) : (
        <ul className="list cards">
          {queue.map((item) => (
            <li key={item.movementId} className="card queue-item">
              <div className="row-main">
                <span className="row-title">{item.rule.title}</span>
                <span className="row-sub">{formatShortDate(item.date, locale)}</span>
              </div>
              <span className={`movement-amount tone-text-${item.rule.type}`}>{money(item.rule.amountMinor, item.rule.currency, locale)}</span>
              <div className="queue-actions">
                <button type="button" className="button primary small" onClick={() => void confirmOccurrence(item.rule.id, item.date)}>
                  <Icon name="check" size={18} />
                  {t('common.confirm')}
                </button>
                <button type="button" className="button ghost small" onClick={() => void skipOccurrence(item.rule.id, item.date)}>
                  {t('common.skip')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">{t('recurring.rules')}</h2>
      {rules.length === 0 ? (
        <div className="empty">
          <Icon name="recurring" size={40} />
          <p>{t('recurring.empty')}</p>
        </div>
      ) : (
        <ul className="list">
          {rules.map((rule) => {
            const next = rule.active ? nextOccurrence(rule, today) : undefined;
            const status = !rule.active ? t('recurring.paused') : next ? t('recurring.next', { date: formatShortDate(next, locale) }) : t('recurring.ended');
            return (
              <li key={rule.id}>
                <button type="button" className="row-button" onClick={() => setEditing(rule)}>
                  <span className="row-main">
                    <span className="row-title">{rule.title}</span>
                    <span className="row-sub">
                      {describe(rule)} · {status}
                    </span>
                    <span className="movement-meta">
                      <span className="badge">{rule.mode === 'auto' ? t('recurring.auto') : t('recurring.manual')}</span>
                      {rule.category ? <span className="badge">{rule.category}</span> : null}
                    </span>
                  </span>
                  <span className={`movement-amount tone-text-${rule.type}`}>{money(rule.amountMinor, rule.currency, locale)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? <RuleEditor key={editing === 'new' ? 'new' : editing.id} rule={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}
