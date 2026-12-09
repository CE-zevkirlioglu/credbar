import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileDown, FolderPlus, Plus, Settings as SettingsIcon, ShieldAlert } from "lucide-react";
import { api, isTauri } from "./lib/commands";
import { pickImportFile } from "./lib/files";
import { MOD } from "./lib/format";
import { listItems } from "./lib/search";
import { useCurrentEnv, useCurrentProject, useVault } from "./store/vaultStore";
import { useGlobalKeys, useKeyboardNav } from "./hooks/useKeyboardNav";
import { EmptyState } from "./components/EmptyState";
import { EntryForm } from "./components/EntryForm";
import { EntryList } from "./components/EntryList";
import { EnvironmentTabs } from "./components/EnvironmentTabs";
import { ImportPreview } from "./components/ImportPreview";
import { DialogHost, ToastHost } from "./components/Overlays";
import { openNewProjectDialog, ProjectSelector } from "./components/ProjectSelector";
import { SearchBar } from "./components/SearchBar";
import { Settings } from "./components/Settings";
import { Button, ClosePanelButton, IconButton, Kbd } from "./components/ui";
import { CredbarGlyph } from "./components/CredbarMark";
import { dateLocale, t, useLocale } from "./i18n";

function useTauriEvents() {
  useEffect(() => {
    if (!isTauri) {
      const onBlur = () => useVault.getState().concealAll();
      window.addEventListener("blur", onBlur);
      return () => window.removeEventListener("blur", onBlur);
    }
    const unlisten: (() => void)[] = [];
    let disposed = false;
    void (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const subs = await Promise.all([
        listen("panel-shown", () => {
          const s = useVault.getState();
          s.focusSearch();
          void s.refresh();
        }),
        listen("focus-search", () => useVault.getState().focusSearch()),
        listen<string>("navigate", (e) => {
          const s = useVault.getState();
          s.setView(e.payload === "about" ? { name: "settings", section: "about" } : { name: "settings" });
        }),
        listen<{ path: string; fileName: string }>("import-file-detected", (e) => {
          useVault.getState().setView({ name: "import", path: e.payload.path, fromWatcher: true });
        }),
        getCurrentWindow().onFocusChanged(({ payload: focused }) => {
          // Re-mask everything as soon as the panel goes away.
          if (!focused) useVault.getState().concealAll();
        }),
      ]);
      if (disposed) subs.forEach((u) => u());
      else unlisten.push(...subs);
    })();
    return () => {
      disposed = true;
      unlisten.forEach((u) => u());
    };
  }, []);
}

function useFileDrop() {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!isTauri) return;
    let un: (() => void) | undefined;
    let disposed = false;
    void (async () => {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      const u = await getCurrentWebview().onDragDropEvent((e) => {
        const p = e.payload;
        if (p.type === "enter" || p.type === "over") setDragging(true);
        else if (p.type === "leave") setDragging(false);
        else if (p.type === "drop") {
          setDragging(false);
          const path = p.paths[0];
          if (path) useVault.getState().setView({ name: "import", path, fromWatcher: false });
        }
      });
      if (disposed) u();
      else un = u;
    })();
    return () => {
      disposed = true;
      un?.();
    };
  }, []);
  return dragging;
}

function ListView() {
  const project = useCurrentProject();
  const env = useCurrentEnv();
  const query = useVault((s) => s.query);
  const focusTick = useVault((s) => s.searchFocusTick);
  const setView = useVault((s) => s.setView);
  const searchRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => (project ? listItems(project.environments, env?.id ?? null, query) : []), [project, env?.id, query]);
  useKeyboardNav(items, searchRef);

  // Keep the selection on the same entry when the list re-orders, and in range when it shrinks.
  const selectedIndex = useVault((s) => s.selectedIndex);
  const setSelectedIndex = useVault((s) => s.setSelectedIndex);
  const selectedId = useRef<string | null>(null);
  useEffect(() => {
    const current = items[selectedIndex]?.entry.id ?? null;
    if (selectedId.current && current !== selectedId.current) {
      const j = items.findIndex((i) => i.entry.id === selectedId.current);
      if (j >= 0) {
        setSelectedIndex(j);
        return;
      }
    }
    if (selectedIndex >= items.length && items.length > 0) setSelectedIndex(items.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  useEffect(() => {
    selectedId.current = items[selectedIndex]?.entry.id ?? null;
  }, [items, selectedIndex]);

  useEffect(() => {
    searchRef.current?.focus();
    searchRef.current?.select();
  }, [focusTick]);

  const isProd = env?.kind === "prod" && !query.trim();

  return (
    <>
      {isProd && <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] bg-prod" aria-hidden />}
      <header className="flex h-12 shrink-0 items-center gap-2 px-3 pt-1">
        <div className="flex min-w-0 flex-1 items-center">
          <ProjectSelector />
        </div>
        {isProd && (
          <span className="anim-fade flex items-center gap-1 rounded-[5px] bg-prod px-1.5 py-[3px] text-[10px] font-bold tracking-[0.08em] text-white shadow-[0_1px_4px_-1px_var(--prod)]">
            PROD
          </span>
        )}
        <div className="-mr-1 flex items-center">
          <IconButton icon={SettingsIcon} label={`${t("common.settings")}  ${MOD},`} onClick={() => setView({ name: "settings" })} />
          <ClosePanelButton />
        </div>
      </header>
      <EnvironmentTabs />
      <SearchBar ref={searchRef} />
      <div className="scroll relative min-h-0 flex-1 border-t border-line">
        <EntryList items={items} />
      </div>
      <footer className="flex h-11 shrink-0 items-center justify-between border-t border-line pr-3 pl-1.5">
        <Button variant="ghost" icon={Plus} className="text-accent-text hover:text-accent-text" onClick={() => setView({ name: "form" })}>
          {t("common.newEntry")}
        </Button>
        {items.length > 0 && (
          <div className="flex items-center gap-2.5 text-[11px] text-fg-3">
            <span className="flex items-center gap-1">
              <Kbd>⏎</Kbd> {t("list.hintCopy")}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>{MOD}⏎</Kbd> {t("list.hintUser")}
            </span>
          </div>
        )}
      </footer>
    </>
  );
}

function NoProjects() {
  const setView = useVault((s) => s.setView);
  return (
    <>
      <header className="flex h-12 shrink-0 items-center justify-between px-4 pt-1">
        <span className="text-[13.5px] font-semibold tracking-[-0.01em]">Credbar</span>
        <div className="-mr-2 flex items-center">
          <IconButton icon={SettingsIcon} label={t("common.settings")} onClick={() => setView({ name: "settings" })} />
          <ClosePanelButton />
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <EmptyState
          icon={FolderPlus}
          title={t("app.noProjects")}
          description={t("app.noProjectsDesc")}
        >
          <Button variant="primary" icon={Plus} onClick={openNewProjectDialog}>
            {t("app.createFirst")}
          </Button>
          <Button
            variant="ghost"
            icon={Download}
            onClick={() =>
              void pickImportFile().then((path) => {
                if (path) setView({ name: "import", path, fromWatcher: false });
              })
            }
          >
            {t("app.importFromFile")}
          </Button>
        </EmptyState>
      </div>
    </>
  );
}

function LoadError({ message }: { message: string }) {
  const load = useVault((s) => s.load);
  return (
    <EmptyState icon={ShieldAlert} title={t("app.loadError")} description={message}>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => void load()}>
          {t("common.retry")}
        </Button>
        <Button onClick={() => void api.quitApp()}>{t("common.quit")}</Button>
      </div>
    </EmptyState>
  );
}

function Panel() {
  const summary = useVault((s) => s.summary);
  const loadError = useVault((s) => s.loadError);
  const view = useVault((s) => s.view);
  const dragging = useFileDrop();
  useGlobalKeys();

  let body;
  if (loadError) body = <LoadError message={loadError} />;
  else if (!summary) body = null;
  else if (view.name === "settings") body = <Settings section={view.section} />;
  else if (view.name === "import") body = <ImportPreview key={view.path} path={view.path} fromWatcher={view.fromWatcher} />;
  else if (summary.projects.length === 0) body = <NoProjects />;
  else if (view.name === "form") body = <EntryForm key={view.entryId ?? "new"} entryId={view.entryId} initialType={view.type} />;
  else body = <ListView />;

  return (
    <div
      className="panel relative flex h-full flex-col overflow-hidden"
    >
      {body}
      <DialogHost />
      <ToastHost />
      {dragging && (
        <div className="anim-fade pointer-events-none absolute inset-2 z-50 flex flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-accent bg-[var(--overlay)] text-accent-text backdrop-blur-sm">
          <FileDown size={26} strokeWidth={1.8} />
          <span className="text-[13px] font-semibold">{t("app.dropTitle")}</span>
          <span className="text-[11.5px] text-fg-2">.json · .csv · .env</span>
        </div>
      )}
    </div>
  );
}

/** Browser-only frame that imitates the macOS menu bar around the panel. */
function PreviewFrame({ children }: { children: React.ReactNode }) {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-7 shrink-0 items-center justify-end gap-4 bg-white/35 px-4 text-[12.5px] font-medium text-black/80 backdrop-blur-xl dark:bg-black/30 dark:text-white/85">
        <span className="flex size-6 items-center justify-center rounded-[5px] bg-black/10 dark:bg-white/15" title="Credbar">
          <CredbarGlyph size={17} />
        </span>
        <span>{time.toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" })}</span>
        <span className="tabular-nums">{time.toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      <div className="flex flex-1 justify-center p-2 sm:justify-end sm:pr-[110px]">
        <div className="h-[540px] max-h-[calc(100vh-48px)] w-[380px] max-w-full">{children}</div>
      </div>
    </div>
  );
}

export default function App() {
  const load = useVault((s) => s.load);
  // Re-mount the panel when the language changes so every `t()` re-runs.
  const locale = useLocale((s) => s.locale);
  useTauriEvents();

  useEffect(() => {
    document.documentElement.classList.toggle("tauri", isTauri);
    document.documentElement.classList.toggle("windows", /Windows/i.test(navigator.userAgent));
    void load();
  }, [load]);

  if (!isTauri)
    return (
      <PreviewFrame>
        <Panel key={locale} />
      </PreviewFrame>
    );
  return <Panel key={locale} />;
}
