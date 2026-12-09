import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, Dices, Eye, EyeOff, KeyRound, Pin, StickyNote, User } from "lucide-react";
import { api, errorMessage } from "../lib/commands";
import { ENV_META, MOD } from "../lib/format";
import type { EntryInput, EntryType, FieldName } from "../lib/types";
import { useCurrentProject, useVault } from "../store/vaultStore";
import { Button, ClosePanelButton, cx, IconButton, inputClass, Kbd, Menu, Segmented, Switch, useMenu } from "./ui";
import { t } from "../i18n";

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-[11.5px] font-medium text-fg-2">
        {label}
        {hint && <span className="font-normal text-fg-3">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function SecretInput({
  value,
  onChange,
  multiline,
  rows = 3,
  masked,
  setMasked,
  placeholder,
  extra,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  masked: boolean;
  setMasked: (m: boolean) => void;
  placeholder?: string;
  extra?: ReactNode;
  autoFocus?: boolean;
}) {
  const common = cx(inputClass, "font-mono text-[12.5px]", masked && value && "masked");
  return (
    <div className="relative">
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          spellCheck={false}
          autoFocus={autoFocus}
          className={cx(common, "resize-none py-1.5 pr-9 leading-[18px]")}
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          autoFocus={autoFocus}
          className={cx(common, "h-8", extra ? "pr-16" : "pr-9")}
        />
      )}
      <div className={cx("absolute right-1 flex items-center", multiline ? "top-1" : "top-1/2 -translate-y-1/2")}>
        {extra}
        <IconButton icon={masked ? Eye : EyeOff} label={masked ? t("common.show") : t("common.hide")} size="sm" onClick={() => setMasked(!masked)} />
      </div>
    </div>
  );
}

export function EntryForm({ entryId, initialType }: { entryId?: string; initialType?: EntryType }) {
  const project = useCurrentProject();
  const currentEnvId = useVault((s) => s.envId);
  const saveEntry = useVault((s) => s.saveEntry);
  const setView = useVault((s) => s.setView);
  const showToast = useVault((s) => s.showToast);

  const [loading, setLoading] = useState(!!entryId);
  const [type, setType] = useState<EntryType>(initialType ?? "account");
  const [label, setLabel] = useState("");
  const [fields, setFields] = useState<Partial<Record<FieldName, string>>>({});
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [pinned, setPinned] = useState(false);
  const [envId, setEnvId] = useState<string | null>(currentEnvId);
  const [masked, setMasked] = useState<Record<string, boolean>>({ password: true, value: !!entryId, text: !!entryId });
  const [saving, setSaving] = useState(false);
  const envMenu = useMenu();
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!entryId) {
      requestAnimationFrame(() => labelRef.current?.focus());
      return;
    }
    let alive = true;
    api
      .getEntryForEdit(entryId)
      .then((e) => {
        if (!alive) return;
        setType(e.type);
        setLabel(e.label);
        setFields(e.fields);
        setNotes(e.notes);
        setTags(e.tags.join(", "));
        setPinned(e.pinned);
        const env = project?.environments.find((x) => x.entries.some((en) => en.id === entryId));
        if (env) setEnvId(env.id);
        setLoading(false);
        requestAnimationFrame(() => labelRef.current?.focus());
      })
      .catch((err) => {
        showToast(errorMessage(err), "error");
        setView({ name: "list" });
      });
    return () => {
      alive = false;
      // Drop sensitive values held by the form.
      setFields({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  const setField = (k: FieldName, v: string) => setFields((f) => ({ ...f, [k]: v }));
  const env = project?.environments.find((e) => e.id === envId) ?? project?.environments[0];

  const generate = async () => {
    try {
      const pw = await api.generatePassword(16);
      setField("password", pw);
      setMasked((m) => ({ ...m, password: false }));
    } catch (e) {
      showToast(errorMessage(e), "error");
    }
  };

  const submit = async () => {
    if (!env || saving) return;
    if (!label.trim()) {
      showToast(t("form.nameRequired"), "error");
      labelRef.current?.focus();
      return;
    }
    const keep: FieldName[] = type === "account" ? ["username", "password", "role", "url"] : type === "secret" ? ["value"] : ["text"];
    const clean: Partial<Record<FieldName, string>> = {};
    for (const k of keep) clean[k] = (fields[k] ?? "").trim() === "" ? "" : k === "password" || k === "value" || k === "text" ? (fields[k] ?? "") : (fields[k] ?? "").trim();
    const input: EntryInput = {
      id: entryId ?? null,
      type,
      label: label.trim(),
      fields: clean,
      notes: notes.trim(),
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      pinned,
    };
    setSaving(true);
    const ok = await saveEntry(env.id, input);
    setSaving(false);
    if (ok) {
      setFields({});
      setView({ name: "list" });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "s" || e.key === "Enter")) {
        e.preventDefault();
        void submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="anim-slide flex h-full flex-col">
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
        <IconButton icon={ChevronLeft} label={t("common.back")} onClick={() => setView({ name: "list" })} />
        <h2 className="flex-1 text-[13.5px] font-semibold">{entryId ? t("form.edit") : t("common.newEntry")}</h2>
        {env && (
          <button
            type="button"
            onClick={(e) => envMenu.openBelow(e.currentTarget, true)}
            className="flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-fg-2 hover:bg-hover hover:text-fg"
          >
            <span className={cx("size-1.5 rounded-full", ENV_META[env.kind].dot)} />
            {env.name}
            <ChevronDown size={12} />
          </button>
        )}
        <ClosePanelButton />
      </header>

      <div className={cx("scroll flex-1 space-y-3.5 px-4 py-3.5", loading && "pointer-events-none opacity-50")}>
        <Segmented
          className="w-full"
          value={type}
          onChange={setType}
          options={[
            { value: "account", label: t("type.account"), icon: User },
            { value: "secret", label: t("type.secret"), icon: KeyRound },
            { value: "note", label: t("type.note"), icon: StickyNote },
          ]}
        />

        <Field label={t("form.name")}>
          <input
            ref={labelRef}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t(`form.namePlaceholder.${type}`)}
            className={cx(inputClass, "h-8")}
            maxLength={120}
          />
        </Field>

        {type === "account" && (
          <>
            <Field label={t("form.username")}>
              <input
                value={fields.username ?? ""}
                onChange={(e) => setField("username", e.target.value)}
                placeholder="admin@test.com"
                spellCheck={false}
                autoComplete="off"
                className={cx(inputClass, "h-8 font-mono text-[12.5px]")}
              />
            </Field>
            <Field label={t("form.password")} hint={t("form.passwordHint")}>
              <SecretInput
                value={fields.password ?? ""}
                onChange={(v) => setField("password", v)}
                masked={masked.password ?? true}
                setMasked={(m) => setMasked((s) => ({ ...s, password: m }))}
                placeholder="••••••••"
                extra={<IconButton icon={Dices} label={t("form.generate")} size="sm" onClick={() => void generate()} />}
              />
            </Field>
            <div className="grid grid-cols-[1fr_1.6fr] gap-2.5">
              <Field label={t("form.role")}>
                <input value={fields.role ?? ""} onChange={(e) => setField("role", e.target.value)} placeholder="admin" className={cx(inputClass, "h-8")} />
              </Field>
              <Field label="URL">
                <input
                  value={fields.url ?? ""}
                  onChange={(e) => setField("url", e.target.value)}
                  placeholder="https://staging…/login"
                  spellCheck={false}
                  className={cx(inputClass, "h-8 font-mono text-[12px]")}
                />
              </Field>
            </div>
          </>
        )}

        {type === "secret" && (
          <Field label={t("form.value")} hint="API key, token, DSN…">
            <SecretInput
              multiline
              rows={3}
              value={fields.value ?? ""}
              onChange={(v) => setField("value", v)}
              masked={masked.value ?? false}
              setMasked={(m) => setMasked((s) => ({ ...s, value: m }))}
              placeholder="sk_test_…"
            />
          </Field>
        )}

        {type === "note" && (
          <Field label={t("form.text")} hint={t("form.textHint")}>
            <SecretInput
              multiline
              rows={5}
              value={fields.text ?? ""}
              onChange={(v) => setField("text", v)}
              masked={masked.text ?? false}
              setMasked={(m) => setMasked((s) => ({ ...s, text: m }))}
              placeholder="4242 4242 4242 4242, 12/34, 123"
            />
          </Field>
        )}

        <Field label={t("form.tags")} hint={t("form.tagsHint")}>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="admin, payment" className={cx(inputClass, "h-8")} />
        </Field>

        <Field label={t("form.notes")} hint={t("form.notesHint")}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={cx(inputClass, "resize-none py-1.5")} placeholder={t("form.notesPlaceholder")} />
        </Field>

        <div className="flex items-center justify-between rounded-lg bg-raised px-3 py-2 shadow-[inset_0_0_0_0.5px_var(--line)]">
          <span className="flex items-center gap-2 text-[12.5px] text-fg">
            <Pin size={13} className="rotate-45 text-fg-2" />
            {t("form.pinTop")}
          </span>
          <Switch checked={pinned} onChange={setPinned} label={t("row.pin")} />
        </div>
      </div>

      <footer className="flex h-12 shrink-0 items-center justify-between gap-2 border-t border-line px-3">
        <span className="flex items-center gap-1 text-[11px] text-fg-3">
          <Kbd>{MOD}S</Kbd> {t("form.saveHint")}
        </span>
        <div className="flex gap-2">
          <Button onClick={() => setView({ name: "list" })}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={saving || loading}>
            {entryId ? t("common.save") : t("common.add")}
          </Button>
        </div>
      </footer>

      {envMenu.anchor && project && (
        <Menu
          anchor={envMenu.anchor}
          onClose={envMenu.close}
          width={190}
          items={project.environments.map((e) => ({
            label: e.name,
            checked: e.id === env?.id,
            dot: e.kind === "dev" ? "#10B981" : e.kind === "staging" ? "#F59E0B" : e.kind === "prod" ? "#EF4444" : "#94A3B8",
            onSelect: () => setEnvId(e.id),
          }))}
        />
      )}
    </div>
  );
}
