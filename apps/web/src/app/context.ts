import { createContext, useContext } from 'react';
import type {
  Language,
  Movement,
  MovementInput,
  OccurrenceOverrides,
  PendingOccurrence,
  RecurringRule,
  RecurringRuleInput,
  Settings,
  SyncResult,
} from '@trackit/core';
import type { Translate } from '../i18n';
import type { ServerStatus } from '../data/http-remote';

export type EditorTarget = { kind: 'new' } | { kind: 'edit'; movement: Movement };

export interface Toast {
  id: number;
  message: string;
  undo?: () => Promise<void> | void;
}

export interface SyncInfo {
  running: boolean;
  /** Records waiting to be sent to the cloud. */
  pending: number;
  last?: SyncResult;
}

export interface AppValue {
  ready: boolean;
  settings: Settings;
  language: Language;
  locale: string;
  t: Translate;
  today: string;

  movements: Movement[];
  rules: RecurringRule[];
  queue: PendingOccurrence[];

  editor: EditorTarget | null;
  openEditor(target: EditorTarget): void;
  closeEditor(): void;

  toast: Toast | null;
  dismissToast(): void;

  addMovement(input: MovementInput): Promise<Movement>;
  editMovement(id: string, patch: Partial<MovementInput>): Promise<void>;
  deleteMovement(id: string): Promise<void>;
  saveRule(id: string | undefined, input: RecurringRuleInput): Promise<void>;
  deleteRule(id: string): Promise<void>;
  confirmOccurrence(ruleId: string, date: string, overrides?: OccurrenceOverrides): Promise<void>;
  skipOccurrence(ruleId: string, date: string): Promise<void>;
  changeSettings(patch: Partial<Settings>): Promise<void>;

  sync: SyncInfo;
  syncNow(): Promise<SyncResult | undefined>;
  testConnection(config: Settings['cloud']): Promise<ServerStatus>;
}

export const AppContext = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppProvider>');
  return value;
}
