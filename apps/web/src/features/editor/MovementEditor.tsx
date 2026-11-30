import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  isValidISODate,
  knownValues,
  formatAmountInput,
  parseAmountToMinor,
  type Attributes,
  type Movement,
  type MovementInput,
  type MovementType,
} from '@trackit/core';
import { useApp, type EditorTarget } from '../../app/context';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { Sheet } from '../../ui/Sheet';

interface AttributeRow {
  id: number;
  key: string;
  value: string;
}

const splitTags = (text: string): string[] => text.split(',').map((tag) => tag.trim()).filter(Boolean);

function EditorForm({ target }: { target: EditorTarget }) {
  const { t, settings, today, movements, closeEditor, addMovement, editMovement, deleteMovement } = useApp();
  const existing: Movement | undefined = target.kind === 'edit' ? target.movement : undefined;
  const currency = existing?.currency ?? settings.currency;
  const listId = useId();

  const [type, setType] = useState<MovementType>(existing?.type ?? 'expense');
  const [amount, setAmount] = useState(existing ? formatAmountInput(existing.amountMinor, currency) : '');
  const [date, setDate] = useState(existing?.occurredOn ?? today);
  const [category, setCategory] = useState(existing?.category ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [tags, setTags] = useState(existing?.tags.join(', ') ?? '');
  const [payment, setPayment] = useState(existing?.paymentMethod ?? '');
  const [rows, setRows] = useState<AttributeRow[]>(() =>
    Object.entries(existing?.attributes ?? {}).map(([key, value], index) => ({ id: index, key, value: String(value) })),
  );
  const [showMore, setShowMore] = useState(Boolean(existing && (existing.tags.length > 0 || existing.paymentMethod || rows.length > 0)));
  const [errors, setErrors] = useState<{ amount?: string; date?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  const suggestions = useMemo(() => knownValues(movements), [movements]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amountMinor = parseAmountToMinor(amount, currency);
    const next: typeof errors = {};
    if (!amountMinor || amountMinor <= 0) next.amount = t('form.errorAmount');
    if (!isValidISODate(date)) next.date = t('form.errorDate');
    setErrors(next);
    if (next.amount || next.date || !amountMinor) return;

    const attributes: Attributes = {};
    for (const row of rows) {
      const key = row.key.trim();
      if (!key) continue;
      const original = existing?.attributes[key];
      attributes[key] = original !== undefined && String(original) === row.value ? original : row.value;
    }

    const input: MovementInput = {
      type,
      amountMinor,
      currency,
      occurredOn: date,
      category: category.trim() || undefined,
      note: note.trim() || undefined,
      paymentMethod: payment.trim() || undefined,
      tags: splitTags(tags),
      attributes,
    };

    setSaving(true);
    try {
      if (existing) await editMovement(existing.id, input);
      else await addMovement(input);
      closeEditor();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : String(error) });
      setSaving(false);
    }
  }

  async function remove() {
    if (!existing) return;
    await deleteMovement(existing.id);
    closeEditor();
  }

  const updateRow = (id: number, patch: Partial<AttributeRow>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <Sheet title={existing ? t('form.editMovement') : t('form.newMovement')} onClose={closeEditor}>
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

        <Field label={`${t('form.amount')} (${currency})`} error={errors.amount}>
          {(props) => (
            <input {...props} className="input input-amount" inputMode="decimal" autoComplete="off" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          )}
        </Field>

        <Field label={t('form.date')} error={errors.date} hint={date !== today && isValidISODate(date) ? t('form.deferredHint') : undefined}>
          {(props) => <input {...props} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>

        <Field label={`${t('form.category')} · ${t('common.optional')}`} hint={t('form.freeText')}>
          {(props) => (
            <>
              <input {...props} className="input" list={`${listId}-cat`} autoComplete="off" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={200} />
              <datalist id={`${listId}-cat`}>
                {suggestions.categories.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </>
          )}
        </Field>

        <Field label={`${t('form.note')} · ${t('common.optional')}`}>
          {(props) => <input {...props} className="input" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />}
        </Field>

        <button type="button" className="link-button" aria-expanded={showMore} onClick={() => setShowMore((open) => !open)}>
          <Icon name="chevronDown" size={18} className={showMore ? 'rotated' : ''} />
          {showMore ? t('form.fewer') : t('form.more')}
        </button>

        {showMore ? (
          <div className="form-more">
            <Field label={t('form.tags')} hint={t('form.tagsHint')}>
              {(props) => (
                <>
                  <input {...props} className="input" list={`${listId}-tag`} autoComplete="off" value={tags} onChange={(e) => setTags(e.target.value)} />
                  <datalist id={`${listId}-tag`}>
                    {suggestions.tags.map((value) => (
                      <option key={value} value={value} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>

            <Field label={t('form.payment')}>
              {(props) => (
                <>
                  <input {...props} className="input" list={`${listId}-pay`} autoComplete="off" value={payment} onChange={(e) => setPayment(e.target.value)} maxLength={200} />
                  <datalist id={`${listId}-pay`}>
                    {suggestions.paymentMethods.map((value) => (
                      <option key={value} value={value} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>

            <fieldset className="attributes">
              <legend>{t('form.customFields')}</legend>
              {rows.map((row) => (
                <div className="attribute-row" key={row.id}>
                  <input className="input" aria-label={t('form.fieldName')} placeholder={t('form.fieldName')} value={row.key} onChange={(e) => updateRow(row.id, { key: e.target.value })} maxLength={60} />
                  <input className="input" aria-label={t('form.fieldValue')} placeholder={t('form.fieldValue')} value={row.value} onChange={(e) => updateRow(row.id, { value: e.target.value })} maxLength={500} />
                  <button type="button" className="icon-button" aria-label={t('form.removeField')} onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))}>
                    <Icon name="close" size={18} />
                  </button>
                </div>
              ))}
              <button type="button" className="link-button" onClick={() => setRows((current) => [...current, { id: Math.max(-1, ...current.map((r) => r.id)) + 1, key: '', value: '' }])}>
                <Icon name="plus" size={18} />
                {t('form.addField')}
              </button>
            </fieldset>
          </div>
        ) : null}

        {errors.form ? (
          <p className="field-note error" role="alert">
            {errors.form}
          </p>
        ) : null}

        <div className="form-actions">
          {existing ? (
            <button type="button" className="button danger" onClick={() => void remove()}>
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

/** Mounted once in the shell; `key` resets the form every time a different target is opened. */
export function MovementEditor() {
  const { editor } = useApp();
  if (!editor) return null;
  return <EditorForm key={editor.kind === 'edit' ? editor.movement.id : 'new'} target={editor} />;
}
