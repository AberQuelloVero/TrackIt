import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  MovementService,
  RecurringService,
  SyncEngine,
  defaultSettings,
  generateId,
  loadSettings,
  systemContext,
  todayISO,
  updateSettings,
  type Movement,
  type MovementInput,
  type OccurrenceOverrides,
  type PendingOccurrence,
  type RecurringRule,
  type RecurringRuleInput,
  type ServiceContext,
  type Settings,
  type SyncResult,
  type TrackItStorage,
} from '@trackit/core';
import { HttpSyncRemote, type RemoteConfig } from '../data/http-remote';
import { LOCALES, createTranslator, detectLanguage } from '../i18n';
import { AppContext, type AppValue, type EditorTarget, type SyncInfo, type Toast } from './context';

const CLIENT_ID_KEY = 'trackit.clientId';
const AUTO_SYNC_DELAY_MS = 1500;

function clientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = generateId();
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return generateId();
  }
}

export interface AppProviderProps {
  storage: TrackItStorage;
  /** Injected clock and id source (tests). */
  ctx?: ServiceContext;
  fetchImpl?: ConstructorParameters<typeof HttpSyncRemote>[1];
  children: ReactNode;
}

export function AppProvider({ storage, ctx = systemContext, fetchImpl, children }: AppProviderProps) {
  const movementService = useMemo(() => new MovementService(storage, ctx), [storage, ctx]);
  const recurringService = useMemo(() => new RecurringService(storage, ctx), [storage, ctx]);

  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(() => defaultSettings(detectLanguage()));
  const [movements, setMovements] = useState<Movement[]>([]);
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [queue, setQueue] = useState<PendingOccurrence[]>([]);
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [sync, setSync] = useState<SyncInfo>({ running: false, pending: 0 });

  const settingsRef = useRef(settings);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toastCounter = useRef(0);
  const inFlight = useRef<Promise<SyncResult | undefined> | undefined>(undefined);
  const syncNowRef = useRef<() => Promise<SyncResult | undefined>>(async () => undefined);

  const refresh = useCallback(async () => {
    const [allMovements, allRules, pending] = await Promise.all([
      movementService.list(),
      recurringService.list(),
      recurringService.pendingConfirmations(),
    ]);
    const [pendingMovements, pendingRules] = await Promise.all([storage.movements.listPending(), storage.recurring.listPending()]);
    setMovements(allMovements);
    setRules(allRules);
    setQueue(pending);
    setSync((previous) => ({ ...previous, pending: pendingMovements.length + pendingRules.length }));
  }, [movementService, recurringService, storage]);

  const scheduleSync = useCallback(() => {
    const { cloud } = settingsRef.current;
    if (!cloud.enabled || !cloud.serverUrl.trim()) return;
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void syncNowRef.current(), AUTO_SYNC_DELAY_MS);
  }, []);

  const mutate = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      const result = await action();
      await refresh();
      scheduleSync();
      return result;
    },
    [refresh, scheduleSync],
  );

  const notify = useCallback((message: string, undo?: Toast['undo']) => {
    toastCounter.current += 1;
    setToast({ id: toastCounter.current, message, ...(undo ? { undo } : {}) });
  }, []);

  const applySettings = useCallback((next: Settings) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);

  const t = useMemo(() => createTranslator(settings.language), [settings.language]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadSettings(storage, detectLanguage());
      const created = await recurringService.generateDue();
      if (cancelled) return;
      applySettings(loaded);
      await refresh();
      if (cancelled) return;
      setReady(true);
      if (created.length > 0) {
        notify(createTranslator(loaded.language)('recurring.generated', { n: created.length }));
      }
      scheduleSync();
    })();
    return () => {
      cancelled = true;
    };
  }, [storage, recurringService, refresh, applySettings, notify, scheduleSync]);

  useEffect(() => {
    document.documentElement.lang = settings.language;
    if (settings.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = settings.theme;
  }, [settings.language, settings.theme]);

  useEffect(() => {
    const onOnline = () => scheduleSync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [scheduleSync]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((current) => (current?.id === toast.id ? null : current)), toast.undo ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => () => clearTimeout(syncTimer.current), []);

  const runSync = useCallback(async (): Promise<SyncResult | undefined> => {
    const { cloud } = settingsRef.current;
    if (!cloud.serverUrl.trim()) return undefined;
    setSync((previous) => ({ ...previous, running: true }));
    const engine = new SyncEngine(storage, new HttpSyncRemote({ serverUrl: cloud.serverUrl, token: cloud.token }, fetchImpl), {
      clientId: clientId(),
    });
    try {
      const result = await engine.run();
      const current = settingsRef.current;
      const { lastSyncError: _cleared, ...healthy } = current;
      const next: Settings = result.error
        ? { ...current, lastSyncError: result.error }
        : { ...healthy, lastSyncAt: ctx.now().toISOString() };
      await storage.settings.set(next);
      applySettings(next);
      setSync({ running: false, pending: result.remaining, last: result });
      return result;
    } catch (error) {
      setSync((previous) => ({ ...previous, running: false }));
      throw error;
    }
  }, [storage, fetchImpl, ctx, applySettings]);

  /** The manual button and the debounced auto-sync share one run instead of pushing twice. */
  const syncNow = useCallback((): Promise<SyncResult | undefined> => {
    inFlight.current ??= runSync().finally(() => {
      inFlight.current = undefined;
    });
    return inFlight.current;
  }, [runSync]);

  useEffect(() => {
    syncNowRef.current = async () => {
      try {
        return await syncNow();
      } catch {
        return undefined;
      }
    };
  }, [syncNow]);

  const value = useMemo<AppValue>(
    () => ({
      ready,
      settings,
      language: settings.language,
      locale: LOCALES[settings.language],
      t,
      today: todayISO(ctx.now()),
      movements,
      rules,
      queue,
      editor,
      openEditor: setEditor,
      closeEditor: () => setEditor(null),
      toast,
      dismissToast: () => setToast(null),

      addMovement: (input: MovementInput) =>
        mutate(async () => {
          const created = await movementService.create(input);
          notify(t('form.saved'));
          return created;
        }),
      editMovement: (id, patch) =>
        mutate(async () => {
          await movementService.update(id, patch);
          notify(t('form.saved'));
        }),
      deleteMovement: (id) =>
        mutate(async () => {
          await movementService.remove(id);
          notify(t('form.deleted'), async () => {
            await mutate(() => movementService.restore(id));
          });
        }),
      saveRule: (id: string | undefined, input: RecurringRuleInput) =>
        mutate(async () => {
          if (id) await recurringService.update(id, input);
          else await recurringService.create(input);
          await recurringService.generateDue();
        }),
      deleteRule: (id) => mutate(() => recurringService.remove(id)),
      confirmOccurrence: (ruleId: string, date: string, overrides?: OccurrenceOverrides) =>
        mutate(async () => {
          await recurringService.confirm(ruleId, date, overrides);
          notify(t('recurring.confirmed'));
        }),
      skipOccurrence: (ruleId, date) => mutate(() => recurringService.skip(ruleId, date)),

      changeSettings: async (patch) => {
        applySettings(await updateSettings(storage, patch, detectLanguage()));
        if (patch.cloud?.enabled) scheduleSync();
      },

      sync,
      syncNow,
      testConnection: async (config: RemoteConfig) => new HttpSyncRemote(config, fetchImpl).status(),
    }),
    [
      ready, settings, t, ctx, movements, rules, queue, editor, toast, sync, mutate, notify, applySettings, scheduleSync,
      movementService, recurringService, storage, syncNow, fetchImpl,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
