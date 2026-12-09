// Mirrors src-tauri/src/vault/model.rs and import_export/mod.rs one-to-one.

export type EnvKind = "dev" | "staging" | "prod" | "custom";
export type EntryType = "account" | "secret" | "note";

/** Field names whose values are secret: never in summaries, masked in the UI. */
export const SENSITIVE_FIELDS = ["password", "value", "text"] as const;
export type SensitiveField = (typeof SENSITIVE_FIELDS)[number];
export type FieldName = "username" | "password" | "role" | "url" | "value" | "text";

export interface Settings {
  /** 0 disables automatic clipboard clearing. */
  clipboardClearSeconds: number;
  globalShortcut: string;
  launchAtLogin: boolean;
  importFolder: string | null;
  maskValues: boolean;
  lastProjectId: string | null;
  lastEnvironmentId: string | null;
  /** "auto" follows the system language. */
  language: "auto" | "tr" | "en";
  /** Hide the panel when it loses focus; false = only the ✕ button closes it. */
  closeOnBlur: boolean;
}

/** Full entry, only returned by `get_entry_for_edit`. */
export interface Entry {
  id: string;
  type: EntryType;
  label: string;
  fields: Partial<Record<FieldName, string>>;
  notes: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  lastCopiedAt: string | null;
}

/** Entry without sensitive values. */
export interface EntrySummary {
  id: string;
  type: EntryType;
  label: string;
  /** Non-sensitive fields only (username, role, url). */
  fields: Partial<Record<"username" | "role" | "url", string>>;
  /** Sensitive fields that hold a value. */
  secretFields: SensitiveField[];
  /** Non-secret token prefix such as `sk_test_`. */
  hint: string | null;
  notes: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  lastCopiedAt: string | null;
}

export interface EnvironmentSummary {
  id: string;
  name: string;
  kind: EnvKind;
  entries: EntrySummary[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  color: string;
  environments: EnvironmentSummary[];
}

export interface VaultSummary {
  projects: ProjectSummary[];
  settings: Settings;
  vaultPath: string;
  /** Resolved UI language. */
  locale: "tr" | "en";
}

export interface EntryInput {
  id?: string | null;
  type: EntryType;
  label: string;
  fields: Partial<Record<FieldName, string>>;
  notes: string;
  tags: string[];
  pinned: boolean;
}

export type ImportFormat = "json" | "csv" | "env";
export type ExportFormat = "json" | "csv";

export interface ImportOptions {
  targetProjectId?: string | null;
  targetEnvironmentId?: string | null;
  moveToImported?: boolean;
}

export interface ImportStats {
  added: number;
  updated: number;
  unchanged: number;
  projectsCreated: number;
  environmentsCreated: number;
}

export interface ImportPreview {
  format: ImportFormat;
  fileName: string;
  needsTarget: boolean;
  stats: ImportStats;
  sampleLabels: string[];
  total: number;
}
