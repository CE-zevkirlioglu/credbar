import { memo, useEffect, useRef } from "react";
import {
  ArrowRightLeft,
  Check,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  StickyNote,
  Trash2,
  User,
  type LucideIcon,
} from "lucide-react";
import { ENV_META } from "../lib/format";
import type { EntrySummary, EntryType, EnvironmentSummary } from "../lib/types";
import { useCurrentProject, useVault } from "../store/vaultStore";
import { cx, IconButton, Menu, useMenu, type MenuEntry } from "./ui";
import { t } from "../i18n";

const TYPE_META: Record<EntryType, { icon: LucideIcon; tile: string; label: "type.account" | "type.secret" | "type.note" }> = {
  account: { icon: User, tile: "bg-accent-soft text-accent-text", label: "type.account" as const },
  secret: { icon: KeyRound, tile: "bg-amber-500/14 text-amber-600 dark:text-amber-400", label: "type.secret" as const },
  note: { icon: StickyNote, tile: "bg-slate-500/12 text-slate-600 dark:text-slate-300", label: "type.note" as const },
};

const DOTS = "••••••••••";

interface FieldLineProps {
  entryId: string;
  field: string;
  value?: string;
  secret?: boolean;
  hint?: string | null;
  placeholder?: string;
  multiline?: boolean;
  label: string;
}

function FieldLine({ entryId, field, value, secret, hint, placeholder, multiline, label }: FieldLineProps) {
  const key = `${entryId}:${field}`;
  const copied = useVault((s) => s.copiedKey === key);
  const revealed = useVault((s) => s.revealed[key]);
  const copy = useVault((s) => s.copy);
  const reveal = useVault((s) => s.reveal);
  const conceal = useVault((s) => s.conceal);

  const shown = secret ? revealed : value;
  return (
    <div className="group/line -mx-1.5 flex min-h-6 items-center gap-0.5 rounded-md pl-1.5 transition-colors duration-75 hover:bg-hover">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void copy(entryId, field);
        }}
        title={t("field.copy", { label })}
        className={cx(
          "min-w-0 flex-1 py-[3px] text-left font-mono text-[12px] leading-[18px]",
          multiline && shown ? "line-clamp-4 break-words whitespace-pre-wrap" : "truncate",
          shown !== undefined ? "text-fg-2 group-hover/line:text-fg" : "text-fg-3",
        )}
      >
        {shown !== undefined ? (
          shown
        ) : (
          <>
            {hint && <span className="text-fg-2">{hint}</span>}
            {placeholder ? <span className="font-sans text-[11.5px] italic">{placeholder} </span> : null}
            <span className="tracking-[0.12em]">{DOTS}</span>
          </>
        )}
      </button>
      {copied && (
        <span className="anim-copied flex shrink-0 items-center gap-1 pr-1 text-[11px] font-medium text-success">
          <Check size={12} strokeWidth={2.6} />
          {t("field.copied")}
        </span>
      )}
      {secret && !copied && (
        <IconButton
          icon={revealed !== undefined ? EyeOff : Eye}
          label={revealed !== undefined ? t("common.hide") : t("common.show")}
          size="sm"
          className="opacity-0 group-hover/line:opacity-100 focus-visible:opacity-100 [.selected_&]:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            if (revealed !== undefined) conceal(entryId, field);
            else void reveal(entryId, field);
          }}
        />
      )}
      <IconButton
        icon={copied ? Check : Copy}
        tone={copied ? "success" : "default"}
        label={t("field.copy", { label })}
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          void copy(entryId, field);
        }}
      />
    </div>
  );
}

interface EntryRowProps {
  entry: EntrySummary;
  env: EnvironmentSummary;
  index: number;
  selected: boolean;
  showEnv: boolean;
}

export const EntryRow = memo(function EntryRow({ entry, env, index, selected, showEnv }: EntryRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const project = useCurrentProject();
  const maskValues = useVault((s) => s.summary?.settings.maskValues ?? true);
  const setSelectedIndex = useVault((s) => s.setSelectedIndex);
  const menu = useMenu();
  const meta = TYPE_META[entry.type];
  const copiedAll = useVault((s) => s.copiedKey === `${entry.id}:all`);
  const urlCopied = useVault((s) => s.copiedKey === `${entry.id}:url`);

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  // With masking turned off, values are fetched on demand and stay visible.
  useEffect(() => {
    if (maskValues) return;
    const s = useVault.getState();
    for (const f of entry.secretFields) {
      if (s.revealed[`${entry.id}:${f}`] === undefined) void s.reveal(entry.id, f, false);
    }
  }, [maskValues, entry.id, entry.updatedAt, entry.secretFields]);

  const s = useVault.getState;
  const otherEnvs = project?.environments.filter((e) => e.id !== env.id) ?? [];
  const menuItems: MenuEntry[] = [
    { label: t("common.edit"), icon: Pencil, onSelect: () => s().setView({ name: "form", entryId: entry.id }) },
    { label: t("row.copyAll"), icon: Copy, onSelect: () => void s().copyAll(entry.id) },
    { label: entry.pinned ? t("row.unpin") : t("row.pin"), icon: entry.pinned ? PinOff : Pin, onSelect: () => void s().togglePin(entry.id) },
    {
      label: t("row.move"),
      icon: ArrowRightLeft,
      disabled: otherEnvs.length === 0,
      children: otherEnvs.map((e) => ({ label: e.name, dot: dotColor(e.kind), onSelect: () => void s().moveEntry(entry.id, e.id) })),
    },
    { label: t("row.duplicate"), icon: CopyPlus, onSelect: () => void s().duplicate(entry.id) },
    "separator",
    {
      label: t("common.delete"),
      icon: Trash2,
      danger: true,
      onSelect: () =>
        s().openDialog({
          kind: "confirm",
          title: t("row.deleteTitle", { name: entry.label }),
          description: t("row.deleteDesc"),
          confirmLabel: t("common.delete"),
          danger: true,
          onConfirm: () => s().deleteEntry(entry.id),
        }),
    },
  ];

  const username = entry.fields.username;
  const hasPassword = entry.secretFields.includes("password");

  return (
    <div
      ref={ref}
      role="option"
      aria-selected={selected}
      data-index={index}
      onMouseDown={() => setSelectedIndex(index)}
      onDoubleClick={() => s().setView({ name: "form", entryId: entry.id })}
      onContextMenu={(e) => {
        e.preventDefault();
        setSelectedIndex(index);
        menu.open({ x: e.clientX, y: e.clientY });
      }}
      className={cx(
        "group relative mx-1.5 flex gap-2.5 rounded-[9px] px-2 py-2 transition-[background,box-shadow] duration-100",
        selected ? "selected bg-selected shadow-[inset_0_0_0_0.5px_var(--selected-ring)]" : "hover:bg-hover/70",
        copiedAll && "bg-success/10",
      )}
    >
      <div className={cx("mt-px flex size-7 shrink-0 items-center justify-center rounded-[8px]", meta.tile)}>
        <meta.icon size={15} strokeWidth={2} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex h-6 items-center gap-1.5">
          <span className="truncate text-[13px] font-medium text-fg">{entry.label}</span>
          {entry.pinned && <Pin size={11} strokeWidth={2.4} className="shrink-0 rotate-45 text-accent" aria-label={t("row.pinned")} />}
          {entry.fields.role && (
            <span className="shrink-0 rounded-[4px] bg-field px-1.5 py-px text-[10.5px] font-medium text-fg-2 shadow-[inset_0_0_0_0.5px_var(--line)]">
              {entry.fields.role}
            </span>
          )}
          {showEnv && (
            <span className={cx("flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-px text-[10.5px] font-semibold", ENV_META[env.kind].soft, ENV_META[env.kind].text)}>
              <span className={cx("size-1 rounded-full", ENV_META[env.kind].dot)} />
              {env.name}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center">
            {entry.fields.url && (
              <IconButton
                icon={urlCopied ? Check : Link2}
                tone={urlCopied ? "success" : "default"}
                label={t("field.copyUrl")}
                size="sm"
                className={cx(!urlCopied && "opacity-0 group-hover:opacity-100 [.selected_&]:opacity-100")}
                onClick={(e) => {
                  e.stopPropagation();
                  void s().copy(entry.id, "url");
                }}
              />
            )}
            <IconButton
              icon={MoreHorizontal}
              label={t("row.more")}
              size="sm"
              active={!!menu.anchor}
              className={cx(!menu.anchor && "opacity-0 group-hover:opacity-100 [.selected_&]:opacity-100")}
              onClick={(e) => {
                e.stopPropagation();
                menu.openBelow(e.currentTarget, true);
              }}
            />
          </span>
        </div>

        <div className="mt-0.5">
          {entry.type === "account" && (
            <>
              {username && <FieldLine entryId={entry.id} field="username" value={username} label={t("field.username")} />}
              {hasPassword && <FieldLine entryId={entry.id} field="password" secret label={t("field.password")} />}
              {!username && !hasPassword && <p className="py-0.5 text-[12px] text-fg-3 italic">{t("row.emptyAccount")}</p>}
            </>
          )}
          {entry.type === "secret" &&
            (entry.secretFields.includes("value") ? (
              <FieldLine entryId={entry.id} field="value" secret hint={entry.hint} label={t("field.value")} />
            ) : (
              <p className="py-0.5 text-[12px] text-fg-3 italic">{t("row.noValue")}</p>
            ))}
          {entry.type === "note" &&
            (entry.secretFields.includes("text") ? (
              <FieldLine entryId={entry.id} field="text" secret multiline placeholder={t("field.secretNote")} label={t("field.note")} />
            ) : (
              <p className="py-0.5 text-[12px] text-fg-3 italic">{t("row.emptyNote")}</p>
            ))}
        </div>
      </div>

      {menu.anchor && <Menu anchor={menu.anchor} items={menuItems} onClose={menu.close} width={210} />}
    </div>
  );
});

function dotColor(kind: EnvironmentSummary["kind"]) {
  return kind === "dev" ? "#10B981" : kind === "staging" ? "#F59E0B" : kind === "prod" ? "#EF4444" : "#94A3B8";
}
