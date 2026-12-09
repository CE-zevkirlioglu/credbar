// In-memory backend used only when the UI runs outside Tauri (browser dev /
// design preview). It mimics the Rust commands closely enough to exercise
// every screen. Never used in the packaged app.

import type { Backend } from "./commands";
import type { Entry, EntrySummary, EnvKind, Settings, SensitiveField } from "./types";
import { SENSITIVE_FIELDS } from "./types";
import { detectLocale, resolveLocale } from "../i18n";

interface MEnv {
  id: string;
  name: string;
  kind: EnvKind;
  entries: Entry[];
}
interface MProject {
  id: string;
  name: string;
  color: string;
  environments: MEnv[];
}

const now = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 10);
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function entry(type: Entry["type"], label: string, fields: Entry["fields"], extra: Partial<Entry> = {}): Entry {
  return {
    id: uid(),
    type,
    label,
    fields,
    notes: "",
    tags: [],
    pinned: false,
    createdAt: ago(5000),
    updatedAt: ago(5000),
    lastCopiedAt: null,
    ...extra,
  };
}

function seed(): MProject[] {
  const tr = detectLocale() === "tr";
  const L = (trText: string, enText: string) => (tr ? trText : enText);
  return [
    {
      id: uid(),
      name: "Atlas Checkout",
      color: "#6366F1",
      environments: [
        {
          id: uid(),
          name: "Dev",
          kind: "dev",
          entries: [
            entry("account", L("Admin kullanıcı", "Admin user"), { username: "admin@atlas.test", password: "Dev-Admin-2026!", role: "admin", url: "http://localhost:3000/login" }, { tags: ["admin"] }),
            entry("secret", "Stripe test key", { value: "sk_test_51NxAtlasDevKey0123456789abcdef" }, { pinned: true, tags: ["payment"] }),
          ],
        },
        {
          id: uid(),
          name: "Staging",
          kind: "staging",
          entries: [
            entry("secret", "Stripe test key", { value: "sk_test_51NxAtlasStagingKey9876543210zyx" }, { pinned: true, tags: ["payment"], lastCopiedAt: ago(30) }),
            entry("account", L("Admin kullanıcı", "Admin user"), { username: "admin@test.com", password: "S3cret!Staging", role: "admin", url: "https://staging.atlas.test/login" }, { tags: ["admin"], lastCopiedAt: ago(4) }),
            entry("account", L("Normal kullanıcı", "Regular user"), { username: "user@test.com", password: "User-Pass-42", role: "customer" }, { lastCopiedAt: ago(90) }),
            entry("account", L("Satıcı hesabı", "Merchant account"), { username: "merchant@test.com", password: "Merch@nt-77", role: "merchant" }),
            entry("secret", "GitHub deploy token", { value: "ghp_AtlasStagingDeployToken1234567890" }, { tags: ["ci"] }),
            entry("note", L("Test kartı bilgisi", "Test card details"), { text: "4242 4242 4242 4242\n12/34 · CVC 123" }, { tags: ["payment"] }),
          ],
        },
        {
          id: uid(),
          name: "Prod",
          kind: "prod",
          entries: [
            entry("account", L("Smoke test hesabı", "Smoke test account"), { username: "smoke@atlas.app", password: "Pr0d-Smoke-!x9", role: "readonly", url: "https://atlas.app/login" }, { notes: L("Sadece okuma yetkisi var.", "Read-only access.") }),
            entry("secret", "Sentry DSN", { value: "https://f00dfeed@o1234.ingest.sentry.io/42" }),
          ],
        },
      ],
    },
    {
      id: uid(),
      name: "Nova Mobile API",
      color: "#10B981",
      environments: [
        {
          id: uid(),
          name: "Dev",
          kind: "dev",
          entries: [entry("secret", "Firebase API key", { value: "AIzaSyNovaDevFirebaseKey_abcdefghijk" })],
        },
        { id: uid(), name: "QA", kind: "staging", entries: [] },
      ],
    },
    { id: uid(), name: "Ledger Admin", color: "#F59E0B", environments: [{ id: uid(), name: "Dev", kind: "dev", entries: [] }] },
  ];
}

function summarize(e: Entry): EntrySummary {
  const fields: EntrySummary["fields"] = {};
  const secretFields: SensitiveField[] = [];
  for (const [k, v] of Object.entries(e.fields)) {
    if ((SENSITIVE_FIELDS as readonly string[]).includes(k)) {
      if (v) secretFields.push(k as SensitiveField);
    } else if (k === "username" || k === "role" || k === "url") {
      fields[k] = v;
    }
  }
  let hint: string | null = null;
  if (e.type === "secret" && e.fields.value) {
    const v = e.fields.value;
    const head = v.slice(0, Math.min(10, Math.floor(v.length / 3)));
    const cut = Math.max(head.lastIndexOf("_"), head.lastIndexOf("-"));
    if (cut > 0 && /^[A-Za-z0-9_-]+$/.test(head.slice(0, cut + 1))) hint = head.slice(0, cut + 1);
  }
  const { fields: _f, ...rest } = e;
  void _f;
  return { ...rest, fields, secretFields, hint };
}

export function createMockBackend(): Backend {
  let projects = seed();
  let settings: Settings = {
    clipboardClearSeconds: 30,
    globalShortcut: "Alt+Cmd+P",
    launchAtLogin: true,
    importFolder: null,
    maskValues: true,
    lastProjectId: projects[0]?.id ?? null,
    lastEnvironmentId: projects[0]?.environments[1]?.id ?? null,
    language: "auto",
    closeOnBlur: true,
  };

  const findEnv = (id: string) => {
    for (const p of projects) for (const e of p.environments) if (e.id === id) return { p, e };
    throw "Ortam bulunamadı.";
  };
  const findEntry = (id: string) => {
    for (const p of projects)
      for (const env of p.environments) {
        const i = env.entries.findIndex((x) => x.id === id);
        if (i >= 0) return { p, env, i, entry: env.entries[i]! };
      }
    throw "Kayıt bulunamadı.";
  };
  const findProject = (id: string) => {
    const p = projects.find((x) => x.id === id);
    if (!p) throw "Proje bulunamadı.";
    return p;
  };
  const writeClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard may be unavailable in the preview */
    }
  };
  const primary = (e: Entry) => (e.type === "account" ? "password" : e.type === "secret" ? "value" : "text");

  return {
    async getVaultSummary() {
      return {
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          environments: p.environments.map((e) => ({ id: e.id, name: e.name, kind: e.kind, entries: e.entries.map(summarize) })),
        })),
        settings: { ...settings },
        vaultPath: "~/Library/Application Support/com.credbar.app/vault.credbar",
        locale: resolveLocale(settings.language),
      };
    },
    async createProject(name, color) {
      if (!name.trim()) throw "Proje adı boş olamaz.";
      const p: MProject = { id: uid(), name: name.trim(), color, environments: [{ id: uid(), name: "Dev", kind: "dev", entries: [] }] };
      projects.push(p);
      return { id: p.id, name: p.name, color: p.color, environments: p.environments.map((e) => ({ ...e, entries: [] })) };
    },
    async renameProject(id, name) {
      findProject(id).name = name.trim();
    },
    async setProjectColor(id, color) {
      findProject(id).color = color;
    },
    async deleteProject(id) {
      projects = projects.filter((p) => p.id !== id);
    },
    async createEnvironment(projectId, name, kind) {
      const env: MEnv = { id: uid(), name: name.trim(), kind, entries: [] };
      findProject(projectId).environments.push(env);
      return { id: env.id, name: env.name, kind, entries: [] };
    },
    async renameEnvironment(id, name, kind) {
      const { e } = findEnv(id);
      e.name = name.trim();
      if (kind) e.kind = kind;
    },
    async deleteEnvironment(id) {
      const { p } = findEnv(id);
      if (p.environments.length <= 1) throw "Bir projede en az bir ortam bulunmalı.";
      p.environments = p.environments.filter((e) => e.id !== id);
    },
    async upsertEntry(environmentId, input) {
      if (!input.label.trim()) throw "Kayıt adı boş olamaz.";
      const { e: env } = findEnv(environmentId);
      if (input.id) {
        const loc = findEntry(input.id);
        const updated: Entry = { ...loc.entry, ...input, id: loc.entry.id, updatedAt: now() };
        if (loc.env.id === env.id) loc.env.entries[loc.i] = updated;
        else {
          loc.env.entries.splice(loc.i, 1);
          env.entries.push(updated);
        }
        return summarize(updated);
      }
      const created = entry(input.type, input.label.trim(), input.fields, { notes: input.notes, tags: input.tags, pinned: input.pinned, createdAt: now(), updatedAt: now() });
      env.entries.push(created);
      return summarize(created);
    },
    async deleteEntry(id) {
      const { env, i } = findEntry(id);
      env.entries.splice(i, 1);
    },
    async moveEntry(id, target) {
      const { env, i, entry: e } = findEntry(id);
      const { e: t } = findEnv(target);
      env.entries.splice(i, 1);
      t.entries.push(e);
    },
    async duplicateEntry(id) {
      const { env, i, entry: e } = findEntry(id);
      const copy: Entry = { ...e, id: uid(), label: `${e.label} (kopya)`, pinned: false, lastCopiedAt: null, fields: { ...e.fields } };
      env.entries.splice(i + 1, 0, copy);
      return summarize(copy);
    },
    async togglePin(id) {
      const { entry: e } = findEntry(id);
      e.pinned = !e.pinned;
      return e.pinned;
    },
    async copyField(entryId, field) {
      const { entry: e } = findEntry(entryId);
      const key = (field === "primary" ? primary(e) : field) as keyof Entry["fields"];
      const value = e.fields[key];
      if (!value) throw "Alan bulunamadı.";
      e.lastCopiedAt = now();
      await writeClipboard(value);
    },
    async copyAllFields(entryId) {
      const { entry: e } = findEntry(entryId);
      e.lastCopiedAt = now();
      await writeClipboard([e.label, ...Object.entries(e.fields).map(([k, v]) => `${k}: ${v}`)].join("\n"));
    },
    async revealField(entryId, field) {
      const { entry: e } = findEntry(entryId);
      const key = (field === "primary" ? primary(e) : field) as keyof Entry["fields"];
      const v = e.fields[key];
      if (!v) throw "Alan bulunamadı.";
      return v;
    },
    async getEntryForEdit(entryId) {
      const { entry: e } = findEntry(entryId);
      return { ...e, fields: { ...e.fields }, tags: [...e.tags] };
    },
    async getSettings() {
      return { ...settings };
    },
    async updateSettings(s) {
      settings = { ...s };
      return { ...settings };
    },
    async setLastSelection(projectId, environmentId) {
      settings.lastProjectId = projectId;
      settings.lastEnvironmentId = environmentId;
    },
    async exportVault() {
      /* no-op in the preview */
    },
    async previewImport(path, options) {
      const fileName = path.split("/").pop() ?? path;
      const isEnv = fileName.endsWith(".env") || fileName.startsWith(".env");
      return {
        format: isEnv ? "env" : fileName.endsWith(".csv") ? "csv" : "json",
        fileName,
        needsTarget: isEnv,
        stats: { added: options?.targetEnvironmentId || !isEnv ? 4 : 5, updated: options?.targetEnvironmentId ? 1 : 0, unchanged: 0, projectsCreated: 0, environmentsCreated: 0 },
        sampleLabels: ["DATABASE_URL", "REDIS_URL", "STRIPE_SECRET_KEY", "JWT_SECRET", "SENTRY_DSN"],
        total: 5,
      };
    },
    async applyImport() {
      return { added: 4, updated: 1, unchanged: 0, projectsCreated: 0, environmentsCreated: 0 };
    },
    async generatePassword(length = 16) {
      const sets = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%^&*-_=+?"];
      const all = sets.join("");
      const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % n;
      const chars = sets.map((s) => s[rnd(s.length)]!);
      while (chars.length < length) chars.push(all[rnd(all.length)]!);
      for (let i = chars.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [chars[i], chars[j]] = [chars[j]!, chars[i]!];
      }
      return chars.join("");
    },
    async revealVaultInFinder() {},
    async hidePanel() {},
    async setKeepOpen() {},
    async quitApp() {},
    async getLocale() {
      return resolveLocale(settings.language);
    },
    async openDeveloperSite() {
      window.open("https://cezevkirlioglu.com", "_blank", "noopener");
    },
  };
}
