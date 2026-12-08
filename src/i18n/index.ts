// Tiny i18n layer. The active locale lives in a Zustand store; `t()` can be
// called anywhere (components, store actions, dialogs). The app root re-mounts
// the panel when the locale changes, so components need no subscription.

import { create } from "zustand";
import { en } from "./en";
import { tr, type MessageKey } from "./tr";

export type Locale = "tr" | "en";
export type LanguagePref = "auto" | Locale;
export type { MessageKey };

const DICTS: Record<Locale, Record<MessageKey, string>> = { tr, en };

export function detectLocale(): Locale {
  const lang = (typeof navigator !== "undefined" ? (navigator.languages?.[0] ?? navigator.language) : "") || "";
  return lang.toLowerCase().startsWith("tr") ? "tr" : "en";
}

export function resolveLocale(pref: string | undefined): Locale {
  return pref === "tr" || pref === "en" ? pref : detectLocale();
}

export const useLocale = create<{ locale: Locale }>(() => ({ locale: detectLocale() }));

export function getLocale(): Locale {
  return useLocale.getState().locale;
}

export function setLocale(locale: Locale) {
  if (typeof document !== "undefined") document.documentElement.lang = locale;
  if (useLocale.getState().locale !== locale) useLocale.setState({ locale });
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  let msg = DICTS[getLocale()][key];
  if (msg.includes("|") && vars && typeof vars.n === "number") {
    const [one, other] = msg.split("|");
    msg = (vars.n === 1 ? one : other) ?? msg;
  }
  if (!vars) return msg;
  return msg.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** BCP 47 tag for `toLocale*String` calls. */
export function dateLocale(): string {
  return getLocale() === "tr" ? "tr-TR" : "en-US";
}

/** Splits a message around `{varName}` so the value can be styled separately. */
export function tAround(key: MessageKey, varName: string): [string, string] {
  const msg = t(key);
  const token = `{${varName}}`;
  const i = msg.indexOf(token);
  return i < 0 ? [msg, ""] : [msg.slice(0, i), msg.slice(i + token.length)];
}
