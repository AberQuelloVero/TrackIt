import type { Language } from '@trackit/core';
import { en, type MessageKey } from './en';
import { it } from './it';

export type { MessageKey };

const dictionaries: Record<Language, Record<MessageKey, string>> = { en, it };

export const LOCALES: Record<Language, string> = { en: 'en-GB', it: 'it-IT' };

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export function createTranslator(language: Language): Translate {
  const messages = dictionaries[language];
  return (key, params) => {
    const template = messages[key];
    return params ? template.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match)) : template;
  };
}

/** First visit: follow the browser language, falling back to English. */
export function detectLanguage(): Language {
  const preferred = typeof navigator === 'undefined' ? '' : navigator.language.toLowerCase();
  return preferred.startsWith('it') ? 'it' : 'en';
}
