import { create } from "zustand";
import { api, errorMessage } from "../lib/commands";
import type { EntryInput, EntryType, EnvKind, ProjectSummary, Settings, VaultSummary } from "../lib/types";
import { setLocale, t, type Locale } from "../i18n";

export type View =
  | { name: "list" }
  | { name: "form"; entryId?: string; type?: EntryType }
  | { name: "settings"; section?: "about" }
  | { name: "import"; path: string; fromWatcher: boolean };

export type Toast = { id: number; kind: "error" | "success" | "info"; text: string };

export type Dialog =
  | {
      kind: "prompt";
      title: string;
      description?: string;
      confirmLabel: string;
      initial: string;
      placeholder?: string;
      color?: string;
      envKind?: EnvKind;
      onSubmit: (value: string, extra: { color?: string; envKind?: EnvKind }) => Promise<void> | void;
    }
  | {
      kind: "confirm";
      title: string;
      description: string;
      confirmLabel: string;
      danger?: boolean;
      /** If set, the user must type this text to enable the button. */
      typeToConfirm?: string;
      onConfirm: () => Promise<void> | void;
    };

interface State {
  summary: VaultSummary | null;
  loadError: string | null;
  projectId: string | null;
  envId: string | null;
  query: string;
  selectedIndex: number;
  view: View;
  /** `${entryId}:${field}` of the last copy, for the "Kopyalandı" feedback. */
  copiedKey: string | null;
  /** Unmasked values, keyed by `${entryId}:${field}`. Cleared when the panel hides. */
  revealed: Record<string, string>;
  toast: Toast | null;
  dialog: Dialog | null;
  searchFocusTick: number;

  load(): Promise<void>;
  refresh(): Promise<void>;
  selectProject(id: string): void;
  selectEnv(id: string): void;
  setQuery(q: string): void;
  setSelectedIndex(i: number): void;
  setView(v: View): void;
  focusSearch(): void;
  showToast(text: string, kind?: Toast["kind"]): void;
  openDialog(d: Dialog | null): void;
  run<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined>;

  copy(entryId: string, field: string): Promise<void>;
  copyAll(entryId: string): Promise<void>;
  reveal(entryId: string, field: string, autoHide?: boolean): Promise<void>;
  conceal(entryId: string, field: string): void;
  concealAll(): void;

  saveEntry(environmentId: string, input: EntryInput): Promise<boolean>;
  togglePin(id: string): Promise<void>;
  duplicate(id: string): Promise<void>;
  moveEntry(id: string, envId: string): Promise<void>;
  deleteEntry(id: string): Promise<void>;

  createProject(name: string, color: string): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
}

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
let selectionTimer: ReturnType<typeof setTimeout> | undefined;
const revealTimers = new Map<string, ReturnType<typeof setTimeout>>();
const REVEAL_SECONDS = 20;

/** Keeps project/environment selection valid after the summary changes. */
function reconcile(summary: VaultSummary, projectId: string | null, envId: string | null) {
  const project: ProjectSummary | undefined =
    summary.projects.find((p) => p.id === projectId) ??
    summary.projects.find((p) => p.id === summary.settings.lastProjectId) ??
    summary.projects[0];
  if (!project) return { projectId: null, envId: null };
  const env =
    project.environments.find((e) => e.id === envId) ??
    project.environments.find((e) => e.id === summary.settings.lastEnvironmentId) ??
    project.environments[0];
  return { projectId: project.id, envId: env?.id ?? null };
}

function persistSelection(projectId: string | null, envId: string | null) {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(() => void api.setLastSelection(projectId, envId).catch(() => {}), 400);
}

export const useVault = create<State>((set, get) => ({
  summary: null,
  loadError: null,
  projectId: null,
  envId: null,
  query: "",
  selectedIndex: 0,
  view: { name: "list" },
  copiedKey: null,
  revealed: {},
  toast: null,
  dialog: null,
  searchFocusTick: 0,

  async load() {
    try {
      const summary = await api.getVaultSummary();
      setLocale(summary.locale);
      const sel = reconcile(summary, null, null);
      set({ summary, loadError: null, ...sel });
    } catch (e) {
      // The vault is unavailable, but the backend still knows the language.
      await api.getLocale().then(setLocale, () => undefined);
      set({ loadError: errorMessage(e) });
    }
  },

  async refresh() {
    try {
      const summary = await api.getVaultSummary();
      setLocale(summary.locale);
      const { projectId, envId } = get();
      set({ summary, ...reconcile(summary, projectId, envId) });
    } catch (e) {
      get().showToast(errorMessage(e), "error");
    }
  },

  selectProject(id) {
    const { summary } = get();
    if (!summary) return;
    const project = summary.projects.find((p) => p.id === id);
    const envId = project?.environments[0]?.id ?? null;
    set({ projectId: id, envId, selectedIndex: 0, query: "" });
    persistSelection(id, envId);
  },

  selectEnv(id) {
    set({ envId: id, selectedIndex: 0 });
    persistSelection(get().projectId, id);
  },

  setQuery(q) {
    set({ query: q, selectedIndex: 0 });
  },

  setSelectedIndex(i) {
    set({ selectedIndex: i });
  },

  setView(v) {
    set({ view: v });
  },

  focusSearch() {
    set((s) => {
      // An open form or import keeps its unsaved input when the panel is
      // hidden and shown again; only finished views go back to the list.
      if (s.view.name === "form" || s.view.name === "import") return {};
      return { searchFocusTick: s.searchFocusTick + 1, view: s.view.name === "list" ? s.view : { name: "list" } };
    });
  },

  showToast(text, kind = "info") {
    clearTimeout(toastTimer);
    const toast = { id: ++toastSeq, kind, text };
    set({ toast });
    toastTimer = setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null });
    }, kind === "error" ? 4200 : 2400);
  },

  openDialog(d) {
    set({ dialog: d });
  },

  async run(fn, success) {
    try {
      const r = await fn();
      if (success) get().showToast(success, "success");
      return r;
    } catch (e) {
      get().showToast(errorMessage(e), "error");
      return undefined;
    }
  },

  async copy(entryId, field) {
    const ok = await get().run(() => api.copyField(entryId, field).then(() => true));
    if (!ok) return;
    clearTimeout(copiedTimer);
    set({ copiedKey: `${entryId}:${field}` });
    copiedTimer = setTimeout(() => set({ copiedKey: null }), 1500);
    // No refresh here: the "recently used" order updates the next time the
    // panel opens, so rows don't jump under the cursor right after a copy.
  },

  async copyAll(entryId) {
    const ok = await get().run(() => api.copyAllFields(entryId).then(() => true));
    if (!ok) return;
    clearTimeout(copiedTimer);
    set({ copiedKey: `${entryId}:all` });
    copiedTimer = setTimeout(() => set({ copiedKey: null }), 1500);
    get().showToast(t("toast.copiedAll"), "success");
  },

  async reveal(entryId, field, autoHide = true) {
    const key = `${entryId}:${field}`;
    const value = await get().run(() => api.revealField(entryId, field));
    if (value === undefined) return;
    set((s) => ({ revealed: { ...s.revealed, [key]: value } }));
    clearTimeout(revealTimers.get(key));
    if (autoHide) revealTimers.set(key, setTimeout(() => get().conceal(entryId, field), REVEAL_SECONDS * 1000));
  },

  conceal(entryId, field) {
    const key = `${entryId}:${field}`;
    clearTimeout(revealTimers.get(key));
    revealTimers.delete(key);
    set((s) => {
      const { [key]: _gone, ...rest } = s.revealed;
      void _gone;
      return { revealed: rest };
    });
  },

  concealAll() {
    revealTimers.forEach((t) => clearTimeout(t));
    revealTimers.clear();
    set({ revealed: {} });
  },

  async saveEntry(environmentId, input) {
    const r = await get().run(() => api.upsertEntry(environmentId, input), input.id ? t("toast.entryUpdated") : t("toast.entryAdded"));
    if (!r) return false;
    get().concealAll();
    await get().refresh();
    return true;
  },

  async togglePin(id) {
    const pinned = await get().run(() => api.togglePin(id));
    if (pinned === undefined) return;
    get().showToast(pinned ? t("toast.pinned") : t("toast.unpinned"), "success");
    await get().refresh();
  },

  async duplicate(id) {
    if (await get().run(() => api.duplicateEntry(id), t("toast.duplicated"))) await get().refresh();
  },

  async moveEntry(id, envId) {
    const env = get()
      .summary?.projects.flatMap((p) => p.environments)
      .find((e) => e.id === envId);
    if ((await get().run(() => api.moveEntry(id, envId).then(() => true), t("toast.movedTo", { env: env?.name ?? "" }))) !== undefined) {
      await get().refresh();
    }
  },

  async deleteEntry(id) {
    if ((await get().run(() => api.deleteEntry(id).then(() => true), t("toast.deleted"))) !== undefined) await get().refresh();
  },

  async createProject(name, color) {
    const p = await get().run(() => api.createProject(name, color), t("project.created"));
    if (!p) return;
    await get().refresh();
    get().selectProject(p.id);
  },

  async updateSettings(patch) {
    const current = get().summary?.settings;
    if (!current) return;
    const next = { ...current, ...patch };
    const saved = await get().run(() => api.updateSettings(next));
    if (!saved) return;
    let locale: Locale | undefined;
    if (saved.language !== current.language) {
      locale = await api.getLocale();
      setLocale(locale);
    }
    set((s) => (s.summary ? { summary: { ...s.summary, settings: saved, locale: locale ?? s.summary.locale } } : {}));
  },
}));

// ---------------------------------------------------------------- selectors

export function useCurrentProject() {
  return useVault((s) => s.summary?.projects.find((p) => p.id === s.projectId) ?? null);
}

export function useCurrentEnv() {
  return useVault((s) => {
    const p = s.summary?.projects.find((x) => x.id === s.projectId);
    return p?.environments.find((e) => e.id === s.envId) ?? null;
  });
}
