// Typed wrappers around the Rust commands (spec §7.1).
// Outside Tauri (plain `npm run dev` in a browser) an in-memory mock with
// demo data is used so the UI can be developed and previewed.

import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import type {
  EntryInput,
  Entry,
  EntrySummary,
  EnvKind,
  EnvironmentSummary,
  ExportFormat,
  ImportOptions,
  ImportPreview,
  ImportStats,
  ProjectSummary,
  Settings,
  VaultSummary,
} from "./types";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface Backend {
  getVaultSummary(): Promise<VaultSummary>;
  createProject(name: string, color: string): Promise<ProjectSummary>;
  renameProject(id: string, name: string): Promise<void>;
  setProjectColor(id: string, color: string): Promise<void>;
  deleteProject(id: string): Promise<void>;
  createEnvironment(projectId: string, name: string, kind: EnvKind): Promise<EnvironmentSummary>;
  renameEnvironment(id: string, name: string, kind?: EnvKind): Promise<void>;
  deleteEnvironment(id: string): Promise<void>;
  upsertEntry(environmentId: string, entry: EntryInput): Promise<EntrySummary>;
  deleteEntry(id: string): Promise<void>;
  moveEntry(id: string, targetEnvironmentId: string): Promise<void>;
  duplicateEntry(id: string): Promise<EntrySummary>;
  togglePin(id: string): Promise<boolean>;
  /** `field` may be `"primary"` (password / value / text). */
  copyField(entryId: string, field: string): Promise<void>;
  copyAllFields(entryId: string): Promise<void>;
  revealField(entryId: string, field: string): Promise<string>;
  getEntryForEdit(entryId: string): Promise<Entry>;
  getSettings(): Promise<Settings>;
  updateSettings(settings: Settings): Promise<Settings>;
  setLastSelection(projectId: string | null, environmentId: string | null): Promise<void>;
  exportVault(format: ExportFormat, path: string): Promise<void>;
  previewImport(path: string, options?: ImportOptions): Promise<ImportPreview>;
  applyImport(path: string, options?: ImportOptions): Promise<ImportStats>;
  generatePassword(length?: number): Promise<string>;
  revealVaultInFinder(): Promise<void>;
  hidePanel(): Promise<void>;
  setKeepOpen(keep: boolean): Promise<void>;
  quitApp(): Promise<void>;
  getLocale(): Promise<"tr" | "en">;
  openDeveloperSite(): Promise<void>;
}

const tauriBackend: Backend = {
  getVaultSummary: () => invoke("get_vault_summary"),
  createProject: (name, color) => invoke("create_project", { name, color }),
  renameProject: (id, name) => invoke("rename_project", { id, name }),
  setProjectColor: (id, color) => invoke("set_project_color", { id, color }),
  deleteProject: (id) => invoke("delete_project", { id }),
  createEnvironment: (projectId, name, kind) => invoke("create_environment", { projectId, name, kind }),
  renameEnvironment: (id, name, kind) => invoke("rename_environment", { id, name, kind: kind ?? null }),
  deleteEnvironment: (id) => invoke("delete_environment", { id }),
  upsertEntry: (environmentId, entry) => invoke("upsert_entry", { environmentId, entry }),
  deleteEntry: (id) => invoke("delete_entry", { id }),
  moveEntry: (id, targetEnvironmentId) => invoke("move_entry", { id, targetEnvironmentId }),
  duplicateEntry: (id) => invoke("duplicate_entry", { id }),
  togglePin: (id) => invoke("toggle_pin", { id }),
  copyField: (entryId, field) => invoke("copy_field", { entryId, field }),
  copyAllFields: (entryId) => invoke("copy_all_fields", { entryId }),
  revealField: (entryId, field) => invoke("reveal_field", { entryId, field }),
  getEntryForEdit: (entryId) => invoke("get_entry_for_edit", { entryId }),
  getSettings: () => invoke("get_settings"),
  updateSettings: (settings) => invoke("update_settings", { settings }),
  setLastSelection: (projectId, environmentId) => invoke("set_last_selection", { projectId, environmentId }),
  exportVault: (format, path) => invoke("export_vault", { format, path }),
  previewImport: (path, options) => invoke("preview_import", { path, options: options ?? null }),
  applyImport: (path, options) => invoke("apply_import", { path, options: options ?? null }),
  generatePassword: (length) => invoke("generate_password", { length: length ?? null }),
  revealVaultInFinder: () => invoke("reveal_vault_in_finder"),
  hidePanel: () => invoke("hide_panel"),
  setKeepOpen: (keep) => invoke("set_keep_open", { keep }),
  quitApp: () => invoke("quit_app"),
  getLocale: () => invoke("get_locale"),
  openDeveloperSite: () => invoke("open_developer_site"),
};

let backendPromise: Promise<Backend> | null = null;

async function backend(): Promise<Backend> {
  if (isTauri) return tauriBackend;
  backendPromise ??= import("./mock").then((m) => m.createMockBackend());
  return backendPromise;
}

/** Proxy so call sites can write `api.copyField(...)`. */
export const api: Backend = new Proxy({} as Backend, {
  get(_t, prop: string) {
    return async (...args: unknown[]) => {
      const b = await backend();
      const fn = b[prop as keyof Backend] as (...a: unknown[]) => Promise<unknown>;
      return fn(...args);
    };
  },
});

/** Normalizes errors from `invoke` (plain strings) and JS exceptions. */
export function errorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return t("common.unexpectedError");
}
