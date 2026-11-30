import { useState } from 'react';
import type { Language, Settings } from '@trackit/core';
import { useApp } from '../../app/context';
import { RemoteError } from '../../data/http-remote';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { formatDateTime } from '../../ui/format';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'PLN'];

type Probe = { state: 'idle' } | { state: 'testing' } | { state: 'ok' | 'auth' | 'fail'; message: string };

export function SettingsScreen() {
  const { t, locale, settings, movements, rules, sync, changeSettings, syncNow, testConnection } = useApp();
  const [cloud, setCloud] = useState<Settings['cloud']>(settings.cloud);
  const [probe, setProbe] = useState<Probe>({ state: 'idle' });
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const currencies = CURRENCIES.includes(settings.currency) ? CURRENCIES : [settings.currency, ...CURRENCIES];

  const commitCloud = (next: Settings['cloud']) => {
    setCloud(next);
    return changeSettings({ cloud: next });
  };

  async function runTest() {
    if (!cloud.serverUrl.trim()) {
      setProbe({ state: 'fail', message: t('settings.needUrl') });
      return;
    }
    setProbe({ state: 'testing' });
    try {
      const status = await testConnection(cloud);
      setProbe({ state: 'ok', message: t('settings.testOk', { movements: status.movements }) });
    } catch (error) {
      if (error instanceof RemoteError && (error.status === 401 || error.status === 403)) {
        setProbe({ state: 'auth', message: t('settings.testAuth') });
      } else {
        setProbe({ state: 'fail', message: t('settings.testFail', { error: error instanceof Error ? error.message : String(error) }) });
      }
    }
  }

  async function runSync() {
    setSyncMessage(null);
    try {
      const result = await syncNow();
      if (!result) setSyncMessage(t('settings.needUrl'));
      else if (result.error) setSyncMessage(t('settings.syncError', { error: result.error }));
      else if (result.rejected.length > 0) setSyncMessage(t('settings.syncRejected', { n: result.rejected.length }));
      else setSyncMessage(t('settings.syncOk'));
    } catch (error) {
      setSyncMessage(t('settings.syncError', { error: error instanceof Error ? error.message : String(error) }));
    }
  }

  return (
    <section className="screen" aria-labelledby="settings-title">
      <h1 id="settings-title" className="screen-title">
        {t('settings.title')}
      </h1>

      <div className="card stack">
        <div className="field">
          <span className="field-label">{t('settings.language')}</span>
          <Segmented<Language>
            label={t('settings.language')}
            value={settings.language}
            onChange={(language) => void changeSettings({ language })}
            options={[
              { value: 'it', label: 'Italiano' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>

        <div className="field">
          <span className="field-label">{t('settings.theme')}</span>
          <Segmented<Settings['theme']>
            label={t('settings.theme')}
            value={settings.theme}
            onChange={(theme) => void changeSettings({ theme })}
            options={[
              { value: 'system', label: t('settings.themeSystem') },
              { value: 'light', label: t('settings.themeLight') },
              { value: 'dark', label: t('settings.themeDark') },
            ]}
          />
        </div>

        <Field label={t('settings.currency')} hint={t('settings.currencyHint')}>
          {(props) => (
            <select {...props} className="input" value={settings.currency} onChange={(event) => void changeSettings({ currency: event.target.value })}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <h2 className="section-title">{t('settings.data')}</h2>
      <div className="card">
        <p>{t('settings.counts', { movements: movements.length, rules: rules.length })}</p>
        <p className="muted">{t('settings.dataHint')}</p>
      </div>

      <h2 className="section-title">{t('settings.cloud')}</h2>
      <div className="card stack">
        <p className="muted">{t('settings.cloudHint')}</p>
        <label className="check">
          <input type="checkbox" checked={cloud.enabled} onChange={(event) => void commitCloud({ ...cloud, enabled: event.target.checked })} />
          <span>{t('settings.cloudEnable')}</span>
        </label>

        {cloud.enabled ? (
          <>
            <Field label={t('settings.serverUrl')}>
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  placeholder="https://trackit.example.org"
                  value={cloud.serverUrl}
                  onChange={(event) => setCloud({ ...cloud, serverUrl: event.target.value })}
                  onBlur={() => void changeSettings({ cloud })}
                />
              )}
            </Field>
            <Field label={`${t('settings.token')} · ${t('common.optional')}`}>
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="password"
                  autoComplete="off"
                  value={cloud.token}
                  onChange={(event) => setCloud({ ...cloud, token: event.target.value })}
                  onBlur={() => void changeSettings({ cloud })}
                />
              )}
            </Field>

            <div className="button-row">
              <button type="button" className="button ghost" onClick={() => void runTest()} disabled={probe.state === 'testing'}>
                <Icon name="info" size={18} />
                {probe.state === 'testing' ? t('settings.testing') : t('settings.test')}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  void changeSettings({ cloud }).then(runSync);
                }}
                disabled={sync.running}
              >
                <Icon name="refresh" size={18} />
                {sync.running ? t('settings.syncing') : t('settings.syncNow')}
              </button>
            </div>

            {probe.state === 'ok' || probe.state === 'auth' || probe.state === 'fail' ? (
              <p className={probe.state === 'ok' ? 'notice ok' : 'notice error'} role="status">
                {probe.message}
              </p>
            ) : null}

            <dl className="legend">
              <div>
                <dt>{t('settings.pending', { n: sync.pending })}</dt>
              </div>
              <div>
                <dt>{t('settings.lastSync', { when: settings.lastSyncAt ? formatDateTime(settings.lastSyncAt, locale) : t('settings.never') })}</dt>
              </div>
            </dl>
            {syncMessage ? (
              <p className="notice" role="status">
                {syncMessage}
              </p>
            ) : null}
            {settings.lastSyncError && !syncMessage ? <p className="notice error">{t('settings.syncError', { error: settings.lastSyncError })}</p> : null}
            <p className="muted">{t('settings.oneWay')}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}
