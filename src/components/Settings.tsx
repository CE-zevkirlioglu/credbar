import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Download, ExternalLink, FolderOpen, HardDrive, Keyboard, Power, Upload, X } from "lucide-react";
import { api } from "../lib/commands";
import { pickExportPath, pickFolder, pickImportFile } from "../lib/files";
import { accelFromEvent, CLIPBOARD_SECONDS, formatShortcut, MOD } from "../lib/format";
import { t } from "../i18n";
import type { ExportFormat } from "../lib/types";
import { useVault } from "../store/vaultStore";
import { CredbarAppIcon } from "./CredbarMark";
import { Button, ClosePanelButton, cx, IconButton, Segmented, Switch } from "./ui";

function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id}>
      <h3 className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-fg-3 uppercase">{title}</h3>
      <div className="divide-y divide-line overflow-hidden rounded-[10px] bg-raised shadow-[inset_0_0_0_0.5px_var(--line)]">{children}</div>
    </section>
  );
}

function Row({ label, description, children }: { label: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-fg">{label}</div>
        {description && <div className="mt-0.5 line-clamp-2 text-[11.5px] break-words text-fg-3">{description}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

function ShortcutRecorder({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        return;
      }
      const accel = accelFromEvent(e);
      if (accel) {
        setRecording(false);
        onChange(accel);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, onChange]);

  return (
    <button
      type="button"
      onClick={() => setRecording((r) => !r)}
      className={cx(
        "flex h-7 min-w-[92px] items-center justify-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition-[background,box-shadow]",
        recording
          ? "bg-accent-soft text-accent-text shadow-[inset_0_0_0_1px_var(--accent)]"
          : "bg-field text-fg shadow-[inset_0_0_0_0.5px_var(--line-strong)] hover:bg-hover",
      )}
    >
      {recording ? (
        <span className="animate-pulse">{t("settings.pressShortcut")}</span>
      ) : value ? (
        <span className="tracking-[0.08em]">{formatShortcut(value)}</span>
      ) : (
        <span className="text-fg-3">{t("settings.none")}</span>
      )}
    </button>
  );
}

export function Settings({ section }: { section?: "about" }) {
  const summary = useVault((s) => s.summary);
  const update = useVault((s) => s.updateSettings);
  const setView = useVault((s) => s.setView);
  const run = useVault((s) => s.run);
  const openDialog = useVault((s) => s.openDialog);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (section === "about") document.getElementById("about")?.scrollIntoView({ block: "start" });
  }, [section]);

  if (!summary) return null;
  const s = summary.settings;

  const doExport = (format: ExportFormat) => {
    openDialog({
      kind: "confirm",
      title: t("settings.exportTitle"),
      description: format === "json" ? t("settings.exportWarnJson") : t("settings.exportWarnCsv"),
      confirmLabel: t("common.continue"),
      danger: true,
      onConfirm: async () => {
        const path = await pickExportPath(format);
        if (!path) return;
        await run(() => api.exportVault(format, path), t("toast.exported", { file: path.split(/[\\/]/).pop() ?? path }));
      },
    });
  };

  const doImport = async () => {
    const path = await pickImportFile();
    if (path) setView({ name: "import", path, fromWatcher: false });
  };

  const chooseFolder = async () => {
    const folder = await pickFolder();
    if (folder) await update({ importFolder: folder });
  };

  return (
    <div className="anim-slide flex h-full flex-col">
      <header className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-2">
        <IconButton icon={ChevronLeft} label={t("common.back")} onClick={() => setView({ name: "list" })} />
        <h2 className="flex-1 text-[13.5px] font-semibold">{t("common.settings")}</h2>
        <ClosePanelButton />
      </header>

      <div ref={scrollRef} className="scroll flex-1 space-y-4 px-3.5 py-3.5">
        <Section title={t("settings.general")}>
          <div className="px-3 py-2.5">
            <div className="mb-2 text-[13px] text-fg">{t("settings.language")} · Language</div>
            <Segmented
              className="w-full"
              value={s.language}
              onChange={(v) => void update({ language: v })}
              options={[
                { value: "auto", label: t("settings.languageSystem") },
                { value: "tr", label: "Türkçe" },
                { value: "en", label: "English" },
              ]}
            />
          </div>
          <div className="px-3 py-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] text-fg">{t("settings.clearClipboard")}</span>
              <span className="text-[11.5px] text-fg-3">{t("settings.afterCopy")}</span>
            </div>
            <Segmented
              className="w-full"
              value={s.clipboardClearSeconds}
              onChange={(v) => void update({ clipboardClearSeconds: v })}
              options={CLIPBOARD_SECONDS.map((n) => ({ value: n as number, label: n === 0 ? t("settings.off") : t("settings.seconds", { n }) }))}
            />
          </div>
          <div className="px-3 py-2.5">
            <div className="mb-2 text-[13px] text-fg">{t("settings.closeBehavior")}</div>
            <Segmented
              className="w-full"
              value={s.closeOnBlur ? "blur" : "button"}
              onChange={(v) => void update({ closeOnBlur: v === "blur" })}
              options={[
                { value: "blur", label: t("settings.closeOnBlur") },
                { value: "button", label: t("settings.closeWithButton") },
              ]}
            />
          </div>
          <Row label={t("settings.shortcut")} description={t("settings.shortcutDesc")}>
            <ShortcutRecorder value={s.globalShortcut} onChange={(v) => void update({ globalShortcut: v })} />
          </Row>
          <Row label={t("settings.launchAtLogin")}>
            <Switch checked={s.launchAtLogin} onChange={(v) => void update({ launchAtLogin: v })} label={t("settings.launchAtLogin")} />
          </Row>
          <Row label={t("settings.mask")} description={t("settings.maskDesc")}>
            <Switch checked={s.maskValues} onChange={(v) => void update({ maskValues: v })} label={t("settings.mask")} />
          </Row>
        </Section>

        <Section title={t("settings.importExport")}>
          <Row
            label={t("settings.importFolder")}
            description={s.importFolder ? <span className="font-mono text-[11px]" title={s.importFolder}>{s.importFolder}</span> : t("settings.importFolderDesc")}
          >
            {s.importFolder && <IconButton icon={X} label={t("settings.removeFolder")} size="sm" onClick={() => void update({ importFolder: null })} />}
            <Button size="sm" icon={FolderOpen} onClick={() => void chooseFolder()}>
              {s.importFolder ? t("settings.change") : t("settings.choose")}
            </Button>
          </Row>
          <Row label={t("settings.import")} description={t("settings.importDesc")}>
            <Button size="sm" icon={Download} onClick={() => void doImport()}>
              {t("settings.chooseFile")}
            </Button>
          </Row>
          <Row label={t("settings.export")} description={t("settings.exportDesc")}>
            <Button size="sm" icon={Upload} onClick={() => doExport("json")}>
              JSON
            </Button>
            <Button size="sm" icon={Upload} onClick={() => doExport("csv")}>
              CSV
            </Button>
          </Row>
        </Section>

        <Section title={t("settings.storage")}>
          <Row label={t("settings.vaultFile")} description={<span className="font-mono text-[11px]" title={summary.vaultPath}>{summary.vaultPath}</span>}>
            <Button size="sm" icon={HardDrive} onClick={() => void run(() => api.revealVaultInFinder())}>
              {t("common.show")}
            </Button>
          </Row>
        </Section>

        <Section title={t("settings.about")} id="about">
          <div className="flex items-center gap-3 px-3 py-3">
            <CredbarAppIcon size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-fg">Credbar 0.1.1</div>
              <div className="text-[11.5px] text-fg-2">{t("settings.tagline")}</div>
            </div>
          </div>
          <div className="space-y-1.5 px-3 py-2.5 text-[11.5px] leading-relaxed text-fg-2">
            <p>
              <span className="font-medium text-fg">{t("settings.localFirst")}</span> {t("settings.localFirstDesc")}
            </p>
            <p>
              <span className="font-medium text-fg">{t("settings.encrypted")}</span> {t("settings.encryptedDesc")}
            </p>
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] text-fg-3">{t("settings.developer")}</div>
              <div className="text-[13px] font-medium text-fg">Coşkun Emre Zevkirlioğlu</div>
            </div>
            <button
              type="button"
              title={t("settings.openSite")}
              onClick={() => void run(() => api.openDeveloperSite())}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-accent-text transition-colors hover:bg-accent-soft"
            >
              cezevkirlioglu.com
              <ExternalLink size={12} strokeWidth={2.2} />
            </button>
          </div>
          <Row label={t("settings.shortcuts")} description={t("settings.shortcutsDesc", { mod: MOD })}>
            <Keyboard size={15} className="text-fg-3" />
          </Row>
          <Row label={t("settings.quitCredbar")}>
            <Button size="sm" variant="danger" icon={Power} onClick={() => void api.quitApp()}>
              {t("common.quit")}
            </Button>
          </Row>
        </Section>
      </div>
    </div>
  );
}
