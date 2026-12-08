import type { EnvKind } from "./types";

export const ENV_META: Record<EnvKind, { label: string; dot: string; text: string; soft: string }> = {
  dev: { label: "Dev", dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400", soft: "bg-emerald-500/12" },
  staging: { label: "Staging", dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400", soft: "bg-amber-500/14" },
  prod: { label: "Prod", dot: "bg-red-500", text: "text-red-600 dark:text-red-400", soft: "bg-red-500/12" },
  custom: { label: "Özel", dot: "bg-slate-400", text: "text-slate-600 dark:text-slate-300", soft: "bg-slate-500/12" },
};

export const PROJECT_COLORS = ["#6366F1", "#0EA5E9", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#8B5CF6", "#64748B"];

export const CLIPBOARD_OPTIONS = [
  { value: 15, label: "15 sn" },
  { value: 30, label: "30 sn" },
  { value: 60, label: "60 sn" },
  { value: 120, label: "120 sn" },
  { value: 0, label: "Kapalı" },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const SYMBOLS: Record<string, string> = isMac
  ? { cmd: "⌘", command: "⌘", super: "⌘", cmdorctrl: "⌘", commandorcontrol: "⌘", alt: "⌥", option: "⌥", shift: "⇧", ctrl: "⌃", control: "⌃" }
  : { cmd: "Win+", command: "Win+", super: "Win+", cmdorctrl: "Ctrl+", commandorcontrol: "Ctrl+", alt: "Alt+", option: "Alt+", shift: "Shift+", ctrl: "Ctrl+", control: "Ctrl+" };

const ORDER = ["ctrl", "control", "alt", "option", "shift", "cmd", "command", "super", "cmdorctrl", "commandorcontrol"];

/** "Alt+Cmd+P" → "⌥⌘P" on macOS. */
export function formatShortcut(accel: string): string {
  if (!accel) return "";
  const parts = accel.split("+").map((p) => p.trim()).filter(Boolean);
  const mods = parts.slice(0, -1).sort((a, b) => ORDER.indexOf(a.toLowerCase()) - ORDER.indexOf(b.toLowerCase()));
  const key = parts[parts.length - 1] ?? "";
  const keyLabel = key.replace(/^Key/, "").replace(/^Digit/, "");
  return mods.map((m) => SYMBOLS[m.toLowerCase()] ?? `${m}+`).join("") + (keyLabel.length === 1 ? keyLabel.toUpperCase() : keyLabel);
}

/** Builds a Tauri accelerator string from a keyboard event, or null if only modifiers are pressed. */
export function accelFromEvent(e: KeyboardEvent): string | null {
  const code = e.code;
  if (/^(Meta|Alt|Shift|Control|OS)(Left|Right)?$/.test(code)) return null;
  let key: string | null = null;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) key = code;
  else if (code === "Space") key = "Space";
  else if (["Period", "Comma", "Slash", "Semicolon", "Quote", "BracketLeft", "BracketRight", "Backslash", "Minus", "Equal", "Backquote"].includes(code)) key = code;
  if (!key) return null;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Cmd");
  if (mods.length === 0 || (mods.length === 1 && mods[0] === "Shift")) return null;
  return [...mods, key].join("+");
}

export const MOD = isMac ? "⌘" : "Ctrl+";

export function plural(n: number, word: string): string {
  return `${n} ${word}`;
}
