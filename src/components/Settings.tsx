import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Download, FolderOpen, HardDrive, Keyboard, Power, Upload, X } from "lucide-react";
import { api } from "../lib/commands";
import { pickExportPath, pickFolder, pickImportFile } from "../lib/files";
import { accelFromEvent, CLIPBOARD_OPTIONS, formatShortcut } from "../lib/format";
import type { ExportFormat } from "../lib/types";
import { useVault } from "../store/vaultStore";
import { CredbarAppIcon } from "./CredbarMark";
import { Button, cx, IconButton, Segmented, Switch } from "./ui";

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
        <span className="animate-pulse">Kısayola bas…</span>
      ) : value ? (
        <span className="tracking-[0.08em]">{formatShortcut(value)}</span>
      ) : (
        <span className="text-fg-3">Yok</span>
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
      title: "Şifrelenmemiş dışa aktarma",
      description:
        format === "json"
          ? "Bu dosya şifrelenmemiş olacak: tüm şifreler ve anahtarlar düz metin olarak yazılır. Dosyayı güvenli bir yerde saklayın ve işiniz bitince silin."
          : "CSV dosyası şifrelenmemiş olacak: tüm şifreler ve anahtarlar düz metin olarak yazılır. Dosyayı güvenli bir yerde saklayın ve işiniz bitince silin.",
      confirmLabel: "Devam et",
      danger: true,
      onConfirm: async () => {
        const path = await pickExportPath(format);
        if (!path) return;
        await run(() => api.exportVault(format, path), `Dışa aktarıldı: ${path.split(/[\\/]/).pop()}`);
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
        <IconButton icon={ChevronLeft} label="Geri" onClick={() => setView({ name: "list" })} />
        <h2 className="flex-1 text-[13.5px] font-semibold">Ayarlar</h2>
      </header>

      <div ref={scrollRef} className="scroll flex-1 space-y-4 px-3.5 py-3.5">
        <Section title="Genel">
          <div className="px-3 py-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] text-fg">Panoyu temizle</span>
              <span className="text-[11.5px] text-fg-3">kopyaladıktan sonra</span>
            </div>
            <Segmented
              className="w-full"
              value={s.clipboardClearSeconds}
              onChange={(v) => void update({ clipboardClearSeconds: v })}
              options={CLIPBOARD_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>
          <Row label="Global kısayol" description="Paneli açar ve aramaya odaklanır">
            <ShortcutRecorder value={s.globalShortcut} onChange={(v) => void update({ globalShortcut: v })} />
          </Row>
          <Row label="Oturum açılışında başlat">
            <Switch checked={s.launchAtLogin} onChange={(v) => void update({ launchAtLogin: v })} label="Oturum açılışında başlat" />
          </Row>
          <Row label="Değerleri maskele" description="Şifre ve anahtarları •••• olarak göster">
            <Switch checked={s.maskValues} onChange={(v) => void update({ maskValues: v })} label="Değerleri maskele" />
          </Row>
        </Section>

        <Section title="İçe / dışa aktarma">
          <Row
            label="İçe aktarma klasörü"
            description={s.importFolder ? <span className="font-mono text-[11px]" title={s.importFolder}>{s.importFolder}</span> : "Bırakılan .json, .csv, .env dosyalarını yakala"}
          >
            {s.importFolder && <IconButton icon={X} label="Klasörü kaldır" size="sm" onClick={() => void update({ importFolder: null })} />}
            <Button size="sm" icon={FolderOpen} onClick={() => void chooseFolder()}>
              {s.importFolder ? "Değiştir" : "Seç…"}
            </Button>
          </Row>
          <Row label="İçe aktar" description="Credbar JSON, CSV veya .env">
            <Button size="sm" icon={Download} onClick={() => void doImport()}>
              Dosya seç…
            </Button>
          </Row>
          <Row label="Dışa aktar" description="Şifrelenmemiş dosya oluşturur">
            <Button size="sm" icon={Upload} onClick={() => doExport("json")}>
              JSON
            </Button>
            <Button size="sm" icon={Upload} onClick={() => doExport("csv")}>
              CSV
            </Button>
          </Row>
        </Section>

        <Section title="Depolama">
          <Row label="Vault dosyası" description={<span className="font-mono text-[11px]" title={summary.vaultPath}>{summary.vaultPath}</span>}>
            <Button size="sm" icon={HardDrive} onClick={() => void run(() => api.revealVaultInFinder())}>
              Göster
            </Button>
          </Row>
        </Section>

        <Section title="Hakkında" id="about">
          <div className="flex items-center gap-3 px-3 py-3">
            <CredbarAppIcon size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-fg">Credbar 0.1.0</div>
              <div className="text-[11.5px] text-fg-2">Test kimlik bilgileri, menü çubuğunda.</div>
            </div>
          </div>
          <div className="space-y-1.5 px-3 py-2.5 text-[11.5px] leading-relaxed text-fg-2">
            <p>
              <span className="font-medium text-fg">Local-first.</span> Hiçbir veri internete gitmez; hesap, sunucu veya telemetri yok.
            </p>
            <p>
              <span className="font-medium text-fg">Şifreli.</span> Vault diskte AES-256-GCM ile şifreli durur; anahtar sistem anahtar deposunda (Keychain) saklanır.
            </p>
          </div>
          <Row label="Klavye kısayolları" description="↑↓ seç · ⏎ şifreyi kopyala · ⌘⏎ kullanıcı adı · ⌘1–9 ortam · ⌘N yeni · ⌘F ara">
            <Keyboard size={15} className="text-fg-3" />
          </Row>
          <Row label="Credbar'dan çık">
            <Button size="sm" variant="ghost" icon={Power} className="text-danger hover:text-danger" onClick={() => void api.quitApp()}>
              Çık
            </Button>
          </Row>
        </Section>
      </div>
    </div>
  );
}
