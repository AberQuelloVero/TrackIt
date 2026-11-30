import { Forecast } from '../features/forecast/Forecast';
import { Journal } from '../features/journal/Journal';
import { MovementEditor } from '../features/editor/MovementEditor';
import { Recurring } from '../features/recurring/Recurring';
import { SettingsScreen } from '../features/settings/Settings';
import { Stats } from '../features/stats/Stats';
import { Icon, type IconName } from '../ui/Icon';
import type { MessageKey } from '../i18n';
import { useApp } from './context';
import { ROUTES, hrefFor, useRoute, type Route } from './router';

const NAV: Record<Route, { icon: IconName; label: MessageKey }> = {
  journal: { icon: 'journal', label: 'nav.journal' },
  stats: { icon: 'stats', label: 'nav.stats' },
  forecast: { icon: 'forecast', label: 'nav.forecast' },
  recurring: { icon: 'recurring', label: 'nav.recurring' },
  settings: { icon: 'settings', label: 'nav.settings' },
};

function Screen({ route }: { route: Route }) {
  switch (route) {
    case 'journal':
      return <Journal />;
    case 'stats':
      return <Stats />;
    case 'forecast':
      return <Forecast />;
    case 'recurring':
      return <Recurring />;
    case 'settings':
      return <SettingsScreen />;
  }
}

export function App() {
  const { t, ready, queue, toast, dismissToast, openEditor, sync, settings } = useApp();
  const route = useRoute();

  if (!ready) {
    return (
      <div className="splash" role="status">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="shell">
      <nav className="nav" aria-label={t('nav.main')}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="stats" size={20} />
          </span>
          <span className="brand-name">{t('app.name')}</span>
        </div>
        <ul>
          {ROUTES.map((name) => (
            <li key={name}>
              <a href={hrefFor(name)} className={name === route ? 'nav-link active' : 'nav-link'} aria-current={name === route ? 'page' : undefined}>
                <span className="nav-icon">
                  <Icon name={NAV[name].icon} size={22} />
                  {name === 'recurring' && queue.length > 0 ? <span className="nav-badge" aria-label={String(queue.length)}>{queue.length}</span> : null}
                </span>
                <span className="nav-label">{t(NAV[name].label)}</span>
              </a>
            </li>
          ))}
        </ul>
        {settings.cloud.enabled ? (
          <span className={sync.pending > 0 ? 'sync-pill pending' : 'sync-pill'} title={t('settings.pending', { n: sync.pending })}>
            <Icon name="cloud" size={16} />
            {sync.running ? t('settings.syncing') : sync.pending}
          </span>
        ) : null}
      </nav>

      <main className="content">
        <Screen route={route} />
      </main>

      <button type="button" className="fab" onClick={() => openEditor({ kind: 'new' })} aria-label={t('nav.add')}>
        <Icon name="plus" size={28} />
      </button>

      <MovementEditor />

      {toast ? (
        <div className="toast" role="status" key={toast.id}>
          <span>{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                const undo = toast.undo;
                dismissToast();
                void undo?.();
              }}
            >
              {t('common.undo')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
