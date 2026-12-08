// In-panel dialog (prompt / confirm) and toast.

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useVault } from "../store/vaultStore";
import { ENV_META, PROJECT_COLORS } from "../lib/format";
import type { EnvKind } from "../lib/types";
import { Button, cx, inputClass } from "./ui";
import { t, tAround } from "../i18n";

const ENV_KINDS: EnvKind[] = ["dev", "staging", "prod", "custom"];

export function DialogHost() {
  const dialog = useVault((s) => s.dialog);
  const openDialog = useVault((s) => s.openDialog);
  const close = useCallback(() => openDialog(null), [openDialog]);
  const [value, setValue] = useState("");
  const [color, setColor] = useState<string | undefined>();
  const [envKind, setEnvKind] = useState<EnvKind | undefined>();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dialog) return;
    setBusy(false);
    if (dialog.kind === "prompt") {
      setValue(dialog.initial);
      setColor(dialog.color);
      setEnvKind(dialog.envKind);
    } else {
      setValue("");
    }
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dialog, close]);

  if (!dialog) return null;

  const canSubmit =
    !busy && (dialog.kind === "prompt" ? value.trim().length > 0 : !dialog.typeToConfirm || value.trim() === dialog.typeToConfirm.trim());

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      if (dialog.kind === "prompt") await dialog.onSubmit(value.trim(), { color, envKind });
      else await dialog.onConfirm();
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="anim-fade absolute inset-0 z-40 flex items-start justify-center bg-[var(--overlay)] px-4 pt-16" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form
        className="anim-pop w-full max-w-[320px] rounded-xl bg-[var(--panel-solid)] p-4 shadow-pop"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex items-start gap-3">
          {dialog.kind === "confirm" && dialog.danger && (
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-danger/12 text-danger">
              <AlertTriangle size={16} strokeWidth={2} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-[13px] font-semibold text-fg">{dialog.title}</h2>
            {"description" in dialog && dialog.description && <p className="mt-1 text-[12px] leading-relaxed text-fg-2">{dialog.description}</p>}
          </div>
        </div>

        {dialog.kind === "prompt" && (
          <div className="mt-3 space-y-3">
            <input ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} placeholder={dialog.placeholder} maxLength={80} className={cx(inputClass, "h-8")} />
            {color !== undefined && (
              <div className="flex items-center gap-1.5">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={t("dialog.color", { color: c })}
                    onClick={() => setColor(c)}
                    className={cx("size-5 rounded-full transition-transform duration-100 hover:scale-110", color === c && "ring-2 ring-offset-2 ring-offset-[var(--panel-solid)]")}
                    style={{ background: c, ["--tw-ring-color" as string]: c }}
                  />
                ))}
              </div>
            )}
            {envKind !== undefined && (
              <div className="grid grid-cols-4 gap-1">
                {ENV_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEnvKind(k)}
                    className={cx(
                      "flex h-7 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors",
                      envKind === k ? cx(ENV_META[k].soft, ENV_META[k].text, "shadow-[inset_0_0_0_1px_currentColor]") : "bg-field text-fg-2 hover:text-fg",
                    )}
                  >
                    <span className={cx("size-1.5 rounded-full", ENV_META[k].dot)} />
                    {t(`env.${k}`)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {dialog.kind === "confirm" && dialog.typeToConfirm && (
          <div className="mt-3">
            <label className="mb-1 block text-[11.5px] text-fg-2">
              {tAround("dialog.typeToConfirm", "name")[0]}
              <span className="font-semibold text-fg">{dialog.typeToConfirm}</span>
              {tAround("dialog.typeToConfirm", "name")[1]}
            </label>
            <input ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} className={cx(inputClass, "h-8")} autoComplete="off" spellCheck={false} />
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant={dialog.kind === "confirm" && dialog.danger ? "danger" : "primary"} disabled={!canSubmit}>
            {dialog.confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function ToastHost() {
  const toast = useVault((s) => s.toast);
  if (!toast) return null;
  const Icon = toast.kind === "error" ? XCircle : toast.kind === "success" ? CheckCircle2 : Info;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-14 z-50 flex justify-center px-4">
      <div
        key={toast.id}
        role="status"
        className="anim-slide pointer-events-auto flex max-w-full items-center gap-2 rounded-lg bg-[var(--panel-solid)] px-3 py-2 text-[12.5px] text-fg shadow-pop"
      >
        <Icon size={15} strokeWidth={2} className={toast.kind === "error" ? "text-danger" : toast.kind === "success" ? "text-success" : "text-accent"} />
        <span className="min-w-0">{toast.text}</span>
      </div>
    </div>
  );
}
