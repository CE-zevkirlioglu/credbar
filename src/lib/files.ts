// Native file dialogs. The panel normally hides when it loses focus, so it
// is told to stay open while a dialog is showing.

import { api, isTauri } from "./commands";
import type { ExportFormat } from "./types";
import { t } from "../i18n";

async function keepOpen<T>(fn: () => Promise<T>): Promise<T> {
  await api.setKeepOpen(true);
  try {
    return await fn();
  } finally {
    // Give the panel a moment to regain focus before re-enabling hide-on-blur.
    setTimeout(() => void api.setKeepOpen(false), 300);
  }
}

export async function pickImportFile(): Promise<string | null> {
  if (!isTauri) return "/Users/demo/Downloads/staging.env";
  const { open } = await import("@tauri-apps/plugin-dialog");
  return keepOpen(async () => {
    const r = await open({
      title: t("import.pickFile"),
      multiple: false,
      directory: false,
      filters: [{ name: "Credbar / CSV / .env", extensions: ["json", "csv", "env"] }],
    });
    return typeof r === "string" ? r : null;
  });
}

export async function pickFolder(): Promise<string | null> {
  if (!isTauri) return "/Users/demo/Credbar Import";
  const { open } = await import("@tauri-apps/plugin-dialog");
  return keepOpen(async () => {
    const r = await open({ title: t("import.pickFolder"), directory: true, multiple: false });
    return typeof r === "string" ? r : null;
  });
}

export async function pickExportPath(format: ExportFormat): Promise<string | null> {
  const stamp = new Date().toISOString().slice(0, 10);
  const defaultPath = `credbar-export-${stamp}.${format}`;
  if (!isTauri) return `/tmp/${defaultPath}`;
  const { save } = await import("@tauri-apps/plugin-dialog");
  return keepOpen(() =>
    save({
      title: t("export.title"),
      defaultPath,
      filters: [format === "json" ? { name: "Credbar JSON", extensions: ["json"] } : { name: "CSV", extensions: ["csv"] }],
    }),
  );
}
