import { useId, type ReactElement, type ReactNode } from 'react';

export interface FieldProps {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** Receives the generated id so the label is bound to the control. */
  children(props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }): ReactElement;
  trailing?: ReactNode;
}

export function Field({ label, hint, error, children, trailing }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  const controlProps = {
    id,
    ...(note ? { 'aria-describedby': noteId } : {}),
    ...(error ? { 'aria-invalid': true } : {}),
  };
  return (
    <div className={error ? 'field has-error' : 'field'}>
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {trailing}
      </div>
      {children(controlProps)}
      {note ? (
        <p id={noteId} className={error ? 'field-note error' : 'field-note'} role={error ? 'alert' : undefined}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
