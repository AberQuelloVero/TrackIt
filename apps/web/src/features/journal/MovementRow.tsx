import type { Movement } from '@trackit/core';
import { useApp } from '../../app/context';
import { Icon } from '../../ui/Icon';
import { signedMoney } from '../../ui/format';

export function MovementRow({ movement }: { movement: Movement }) {
  const { t, locale, openEditor } = useApp();
  const title = movement.category ?? movement.note ?? t('common.uncategorized');
  const subtitle = movement.category ? movement.note : undefined;

  return (
    <li>
      <button type="button" className="movement" onClick={() => openEditor({ kind: 'edit', movement })}>
        <span className={`movement-icon tone-${movement.type}`}>
          <Icon name={movement.type === 'expense' ? 'arrowUp' : 'arrowDown'} size={18} />
        </span>
        <span className="movement-main">
          <span className="movement-title">{title}</span>
          {subtitle ? <span className="movement-sub">{subtitle}</span> : null}
          <span className="movement-meta">
            {movement.source === 'recurring' ? (
              <span className="badge">
                <Icon name="recurring" size={12} /> {t('journal.recurringBadge')}
              </span>
            ) : null}
            {movement.source === 'deferred' ? (
              <span className="badge">
                <Icon name="clock" size={12} /> {t('journal.deferredBadge')}
              </span>
            ) : null}
            {movement.paymentMethod ? (
              <span className="badge">
                <Icon name="card" size={12} /> {movement.paymentMethod}
              </span>
            ) : null}
            {movement.tags.map((tag) => (
              <span key={tag} className="badge">
                <Icon name="tag" size={12} /> {tag}
              </span>
            ))}
          </span>
        </span>
        <span className={`movement-amount tone-text-${movement.type}`}>
          {signedMoney(movement.amountMinor, movement.type, movement.currency, locale)}
        </span>
      </button>
    </li>
  );
}
