import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, FileCode2, FileJson, FileSpreadsheet, FolderInput, Loader2 } from "lucide-react";
import { api, errorMessage } from "../lib/commands";
import { ENV_META } from "../lib/format";
import type { ImportOptions, ImportPreview as Preview } from "../lib/types";
import { useVault } from "../store/vaultStore";
import { Button, ClosePanelButton, cx, IconButton, Menu, useMenu } from "./ui";
import { t, tAround } from "../i18n";

function Stat({ value, label, tone }: { value: number; label: string; tone: "add" | "update" | "same" }) {
  return (
    <div
      className={cx(
        "flex flex-1 flex-col items-start rounded-[10px] px-3 py-2.5 shadow-[inset_0_0_0_0.5px_var(--line)]",
        tone === "add" ? "bg-emerald-500/10" : tone === "update" ? "bg-amber-500/10" : "bg-raised",
      )}
    >
      <span
        className={cx(
          "text-[20px] font-semibold tabular-nums tracking-tight",
          tone === "add" ? "text-emerald-600 dark:text-emerald-400" : tone === "update" ? "text-amber-600 dark:text-amber-400" : "text-fg-2",
        )}
      >
        {value}
      </span>
      <span className="text-[11.5px] text-fg-2">{label}</span>
    </div>
  );
}

export function ImportPreview({ path, fromWatcher }: { path: string; fromWatcher: boolean }) {
  const summary = useVault((s) => s.summary);
  const currentProjectId = useVault((s) => s.projectId);
  const currentEnvId = useVault((s) => s.envId);
  const setView = useVault((s) => s.setView);
  const showToast = useVault((s) => s.showToast);
  const refresh = useVault((s) => s.refresh);

  const [targetProjectId, setTargetProjectId] = useState<string | null>(currentProjectId);
  const [targetEnvId, setTargetEnvId] = useState<string | null>(currentEnvId);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const projectMenu = useMenu();
  const envMenu = useMenu();

  const targetProject = summary?.projects.find((p) => p.id === targetProjectId) ?? null;
  const targetEnv = targetProject?.environments.find((e) => e.id === targetEnvId) ?? null;

  const options: ImportOptions = {
    targetProjectId: targetProject?.id ?? null,
    targetEnvironmentId: targetEnv?.id ?? null,
    moveToImported: fromWatcher,
  };

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .previewImport(path, options)
      .then((p) => alive && setPreview(p))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, targetProject?.id, targetEnv?.id]);

  const apply = async () => {
    if (!preview) return;
    if (preview.needsTarget && (!targetProject || !targetEnv)) {
      showToast(t("import.needTarget"), "error");
      return;
    }
    setBusy(true);
    try {
      const stats = await api.applyImport(path, options);
      await refresh();
      if (preview.needsTarget && targetProject && targetEnv) {
        useVault.getState().selectProject(targetProject.id);
        useVault.getState().selectEnv(targetEnv.id);
      }
      const parts = [stats.added && t("import.added", { n: stats.added }), stats.updated && t("import.updated", { n: stats.updated })].filter(Boolean);
      showToast(parts.length ? t("import.done", { parts: parts.join(", ") }) : t("import.noChanges"), "success");
      setView({ name: "list" });
    } catch (e) {
      showToast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const FileIcon = preview?.format === "json" ? FileJson : preview?.format === "csv" ? FileSpreadsheet : FileCode2;
  const fileName = preview?.fileName ?? path.split(/[\\/]/).pop() ?? path;

  return (
    <div className="anim-slide flex h-full flex-col">
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
        <IconButton icon={ChevronLeft} label={t("common.back")} onClick={() => setView({ name: "list" })} />
        <h2 className="flex-1 text-[13.5px] font-semibold">{t("import.title")}</h2>
        <ClosePanelButton />
      </header>

      <div className="scroll flex-1 space-y-4 px-4 py-4">
        {fromWatcher && (
          <div className="flex items-start gap-2 rounded-[10px] bg-accent-soft px-3 py-2 text-[12px] text-accent-text">
            <FolderInput size={14} className="mt-px shrink-0" />
            <span>
              {tAround("import.found", "file")[0]}
              <b className="font-semibold">{fileName}</b>
              {tAround("import.found", "file")[1]}
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 rounded-[10px] bg-raised px-3 py-2.5 shadow-[inset_0_0_0_0.5px_var(--line)]">
          <div className="flex size-9 items-center justify-center rounded-[9px] bg-field text-fg-2">
            <FileIcon size={18} strokeWidth={1.8} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-fg">{fileName}</div>
            <div className="truncate font-mono text-[11px] text-fg-3" title={path}>
              {path}
            </div>
          </div>
          {preview && <span className="rounded-[4px] bg-field px-1.5 py-0.5 text-[10.5px] font-semibold text-fg-2 uppercase">{preview.format}</span>}
        </div>

        {error && <div className="rounded-[10px] bg-danger/10 px-3 py-2.5 text-[12.5px] text-danger">{error}</div>}

        {!preview && !error && (
          <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-fg-3">
            <Loader2 size={15} className="animate-spin" /> {t("import.reading")}
          </div>
        )}

        {preview?.needsTarget && summary && (
          <div>
            <div className="mb-1.5 px-0.5 text-[11.5px] font-medium text-fg-2">{t("import.target")}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={(e) => projectMenu.openBelow(e.currentTarget)}
                className="flex h-8 items-center gap-2 rounded-md bg-field px-2.5 text-left text-[12.5px] shadow-[inset_0_0_0_0.5px_var(--line)] hover:bg-hover"
              >
                {targetProject ? <span className="size-2 shrink-0 rounded-full" style={{ background: targetProject.color }} /> : null}
                <span className="min-w-0 flex-1 truncate">{targetProject?.name ?? t("import.pickProject")}</span>
                <ChevronDown size={13} className="text-fg-3" />
              </button>
              <button
                type="button"
                disabled={!targetProject}
                onClick={(e) => envMenu.openBelow(e.currentTarget)}
                className="flex h-8 items-center gap-2 rounded-md bg-field px-2.5 text-left text-[12.5px] shadow-[inset_0_0_0_0.5px_var(--line)] hover:bg-hover disabled:opacity-50"
              >
                {targetEnv ? <span className={cx("size-1.5 shrink-0 rounded-full", ENV_META[targetEnv.kind].dot)} /> : null}
                <span className="min-w-0 flex-1 truncate">{targetEnv?.name ?? t("import.pickEnv")}</span>
                <ChevronDown size={13} className="text-fg-3" />
              </button>
            </div>
          </div>
        )}

        {preview && (
          <>
            <div>
              <div className="mb-1.5 px-0.5 text-[11.5px] font-medium text-fg-2">{t("import.preview", { n: preview.total })}</div>
              <div className="flex gap-2">
                <Stat value={preview.stats.added} label={t("import.toAdd")} tone="add" />
                <Stat value={preview.stats.updated} label={t("import.toUpdate")} tone="update" />
                <Stat value={preview.stats.unchanged} label={t("import.unchanged")} tone="same" />
              </div>
              {(preview.stats.projectsCreated > 0 || preview.stats.environmentsCreated > 0) && (
                <p className="mt-2 px-0.5 text-[11.5px] text-fg-2">
                  {t("import.willCreate", {
                    what: [
                      preview.stats.projectsCreated && t("import.newProjects", { n: preview.stats.projectsCreated }),
                      preview.stats.environmentsCreated && t("import.newEnvs", { n: preview.stats.environmentsCreated }),
                    ]
                      .filter(Boolean)
                      .join(t("import.and")),
                  })}
                </p>
              )}
            </div>
            {preview.sampleLabels.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {preview.sampleLabels.map((l, i) => (
                  <span key={`${l}-${i}`} className="max-w-full truncate rounded-[5px] bg-field px-1.5 py-0.5 font-mono text-[11px] text-fg-2">
                    {l}
                  </span>
                ))}
                {preview.total > preview.sampleLabels.length && <span className="px-1 py-0.5 text-[11px] text-fg-3">+{preview.total - preview.sampleLabels.length}</span>}
              </div>
            )}
          </>
        )}
      </div>

      <footer className="flex h-12 shrink-0 items-center justify-end gap-2 border-t border-line px-3">
        <Button onClick={() => setView({ name: "list" })}>{t("common.cancel")}</Button>
        <Button variant="primary" onClick={() => void apply()} disabled={!preview || busy || (preview.needsTarget && !targetEnv)}>
          {busy ? t("import.importing") : t("import.title")}
        </Button>
      </footer>

      {projectMenu.anchor && summary && (
        <Menu
          anchor={projectMenu.anchor}
          onClose={projectMenu.close}
          items={summary.projects.map((p) => ({
            label: p.name,
            dot: p.color,
            checked: p.id === targetProject?.id,
            onSelect: () => {
              setTargetProjectId(p.id);
              setTargetEnvId(p.environments[0]?.id ?? null);
            },
          }))}
        />
      )}
      {envMenu.anchor && targetProject && (
        <Menu
          anchor={envMenu.anchor}
          onClose={envMenu.close}
          width={170}
          items={targetProject.environments.map((e) => ({
            label: e.name,
            checked: e.id === targetEnv?.id,
            dot: e.kind === "dev" ? "#10B981" : e.kind === "staging" ? "#F59E0B" : e.kind === "prod" ? "#EF4444" : "#94A3B8",
            onSelect: () => setTargetEnvId(e.id),
          }))}
        />
      )}
    </div>
  );
}
