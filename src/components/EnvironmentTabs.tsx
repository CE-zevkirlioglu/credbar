import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "../lib/commands";
import { ENV_META, MOD } from "../lib/format";
import type { EnvironmentSummary } from "../lib/types";
import { useCurrentProject, useVault } from "../store/vaultStore";
import { cx, IconButton, Menu, useMenu } from "./ui";
import { t } from "../i18n";

export function EnvironmentTabs() {
  const project = useCurrentProject();
  const envId = useVault((s) => s.envId);
  const searching = useVault((s) => s.query.trim().length > 0);
  const selectEnv = useVault((s) => s.selectEnv);
  const menu = useMenu();
  const [menuEnv, setMenuEnv] = useState<EnvironmentSummary | null>(null);

  if (!project) return null;

  const addEnv = () => {
    const s = useVault.getState();
    const next = project.environments.some((e) => e.kind === "staging") ? (project.environments.some((e) => e.kind === "prod") ? "custom" : "prod") : "staging";
    s.openDialog({
      kind: "prompt",
      title: t("env.new"),
      description: t("env.newDesc", { project: project.name }),
      confirmLabel: t("common.add"),
      initial: next === "custom" ? "" : t(`env.${next}`),
      placeholder: t("env.placeholder"),
      envKind: next,
      onSubmit: async (name, { envKind }) => {
        const env = await s.run(() => api.createEnvironment(project.id, name, envKind ?? "custom"));
        if (env) {
          await s.refresh();
          s.selectEnv(env.id);
        }
      },
    });
  };

  const editEnv = (env: EnvironmentSummary) => {
    const s = useVault.getState();
    s.openDialog({
      kind: "prompt",
      title: t("env.edit"),
      confirmLabel: t("common.save"),
      initial: env.name,
      envKind: env.kind,
      onSubmit: async (name, { envKind }) => {
        await s.run(() => api.renameEnvironment(env.id, name, envKind), t("env.updated"));
        await s.refresh();
      },
    });
  };

  const deleteEnv = (env: EnvironmentSummary) => {
    const s = useVault.getState();
    s.openDialog({
      kind: "confirm",
      title: t("env.deleteTitle", { name: env.name }),
      description: env.entries.length
        ? t("env.deleteDescEntries", { n: env.entries.length })
        : t("env.deleteDescEmpty"),
      confirmLabel: t("env.delete"),
      danger: true,
      onConfirm: async () => {
        await s.run(() => api.deleteEnvironment(env.id), t("env.deleted"));
        await s.refresh();
      },
    });
  };

  return (
    <div className="flex items-center gap-1 px-3 pb-2">
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" role="tablist" aria-label={t("env.tabs")}>
        {project.environments.map((env, i) => {
          const active = env.id === envId;
          const meta = ENV_META[env.kind];
          return (
            <button
              key={env.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={i < 9 ? `${env.name}  ${MOD}${i + 1}` : env.name}
              onClick={() => selectEnv(env.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenuEnv(env);
                menu.open({ x: e.clientX, y: e.clientY });
              }}
              className={cx(
                "flex h-[26px] shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition-[background,color,box-shadow] duration-100",
                active
                  ? cx(
                      "bg-[var(--field-focus)] text-fg shadow-[0_0_0_0.5px_var(--line-strong),0_1px_2px_rgba(0,0,0,0.07)]",
                      env.kind === "prod" && "text-prod shadow-[0_0_0_1px_color-mix(in_srgb,var(--prod)_45%,transparent)]",
                    )
                  : "text-fg-2 hover:bg-hover hover:text-fg",
                searching && !active && "opacity-70",
              )}
            >
              <span className={cx("size-1.5 rounded-full", meta.dot, !active && "opacity-80")} />
              {env.name}
              {env.entries.length > 0 && <span className={cx("text-[11px] tabular-nums", active ? "text-fg-3" : "text-fg-3/80")}>{env.entries.length}</span>}
            </button>
          );
        })}
      </div>
      <IconButton icon={Plus} label={t("env.new")} size="sm" onClick={addEnv} />
      {menu.anchor && menuEnv && (
        <Menu
          anchor={menu.anchor}
          onClose={menu.close}
          width={190}
          items={[
            { label: t("common.edit"), icon: Pencil, onSelect: () => editEnv(menuEnv) },
            {
              label: t("common.delete"),
              icon: Trash2,
              danger: true,
              disabled: project.environments.length <= 1,
              onSelect: () => deleteEnv(menuEnv),
            },
          ]}
        />
      )}
    </div>
  );
}
