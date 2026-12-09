// Small shared UI primitives.

import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, X, type LucideIcon } from "lucide-react";
import { api } from "../lib/commands";
import { t } from "../i18n";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ buttons

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  size?: "sm" | "md";
  active?: boolean;
  tone?: "default" | "success" | "danger";
}

/** ✕ in the top-right corner: hides the panel (data stays as it is). */
export function ClosePanelButton() {
  return <IconButton icon={X} label={t("common.closePanel")} onClick={() => void api.hidePanel()} />;
}

export function IconButton({ icon: Icon, label, size = "md", active, tone = "default", className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-md transition-colors duration-100",
        size === "sm" ? "size-6" : "size-7",
        tone === "success" ? "text-success" : tone === "danger" ? "text-danger hover:bg-danger/10" : "text-fg-2 hover:bg-hover hover:text-fg active:bg-press",
        active && "bg-hover text-fg",
        "disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      <Icon size={size === "sm" ? 14 : 16} strokeWidth={1.9} />
    </button>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: LucideIcon;
  size?: "sm" | "md";
}

export function Button({ variant = "secondary", icon: Icon, size = "md", className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-[background,color,box-shadow,opacity] duration-100",
        size === "sm" ? "h-6 px-2 text-[12px]" : "h-7 px-3 text-[13px]",
        variant === "primary" && "bg-accent text-accent-fg shadow-[inset_0_0.5px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.12)] hover:brightness-110 active:brightness-95",
        variant === "secondary" && "bg-raised text-fg shadow-[0_0_0_0.5px_var(--line-strong),0_1px_1.5px_rgba(0,0,0,0.06)] hover:bg-hover active:bg-press",
        variant === "ghost" && "text-fg-2 hover:bg-hover hover:text-fg active:bg-press",
        variant === "danger" && "bg-danger text-white hover:brightness-110 active:brightness-95",
        "disabled:pointer-events-none disabled:opacity-45",
        className,
      )}
      {...rest}
    >
      {Icon && <Icon size={14} strokeWidth={2} />}
      {children}
    </button>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] px-1 font-sans text-[10.5px] font-medium text-fg-3 shadow-[0_0_0_0.5px_var(--line-strong)]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

// ----------------------------------------------------------------- controls

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-150",
        checked ? "bg-accent" : "bg-press shadow-[inset_0_0_0_0.5px_var(--line-strong)]",
      )}
    >
      <span
        className={cx(
          "absolute top-[2px] size-[14px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-[left] duration-150",
          checked ? "left-[14px]" : "left-[2px]",
        )}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cx("inline-flex rounded-[7px] bg-field p-[2px]", className)} role="radiogroup">
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex h-[22px] flex-1 items-center justify-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors duration-100",
              active ? "bg-[var(--field-focus)] text-fg shadow-[0_0_0_0.5px_var(--line-strong),0_1px_2px_rgba(0,0,0,0.08)]" : "text-fg-2 hover:text-fg",
            )}
          >
            {Icon && <Icon size={13} strokeWidth={2} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const inputClass =
  "w-full rounded-md bg-field px-2.5 text-[13px] text-fg placeholder:text-fg-3 shadow-[inset_0_0_0_0.5px_var(--line)] transition-[background,box-shadow] duration-100 focus:bg-[var(--field-focus)] focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--accent-soft)]";

// -------------------------------------------------------------------- menus

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  danger?: boolean;
  checked?: boolean;
  hint?: string;
  dot?: string;
  disabled?: boolean;
  children?: MenuItem[];
}
export type MenuEntry = MenuItem | "separator";

export interface MenuAnchor {
  x: number;
  y: number;
  /** Align the menu's right edge to x instead of its left edge. */
  alignRight?: boolean;
}

export function Menu({ anchor, items, onClose, width = 220 }: { anchor: MenuAnchor; items: MenuEntry[]; onClose: () => void; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [stack, setStack] = useState<{ title: string; items: MenuEntry[] }[]>([]);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: anchor.x, top: anchor.y });
  const current = stack.length ? stack[stack.length - 1]!.items : items;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = el.getBoundingClientRect();
    let left = anchor.alignRight ? anchor.x - r.width : anchor.x;
    let top = anchor.y;
    left = Math.max(6, Math.min(left, vw - r.width - 6));
    if (top + r.height > vh - 6) top = Math.max(6, vh - r.height - 6);
    setPos({ left, top });
  }, [anchor, stack.length]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        if (stack.length) setStack((s) => s.slice(0, -1));
        else onClose();
      }
    };
    document.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose, stack.length]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      style={{ left: pos.left, top: pos.top, width }}
      className="anim-pop fixed z-50 rounded-[9px] bg-[var(--panel-solid)] p-1 shadow-pop"
      onContextMenu={(e) => e.preventDefault()}
    >
      {stack.length > 0 && (
        <button
          type="button"
          className="mb-0.5 flex h-7 w-full items-center gap-1.5 rounded-[5px] px-1.5 text-[12px] font-semibold text-fg-2 hover:bg-hover"
          onClick={() => setStack((s) => s.slice(0, -1))}
        >
          <ChevronLeft size={14} />
          {stack[stack.length - 1]!.title}
        </button>
      )}
      {current.map((item, i) =>
        item === "separator" ? (
          <div key={`sep-${i}`} className="mx-1.5 my-1 h-px bg-line" />
        ) : (
          <button
            key={`${item.label}-${i}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              if (item.children) setStack((s) => [...s, { title: item.label, items: item.children! }]);
              else {
                onClose();
                item.onSelect?.();
              }
            }}
            className={cx(
              "group flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] transition-colors duration-75",
              item.danger ? "text-danger hover:bg-danger hover:text-white" : "text-fg hover:bg-accent hover:text-accent-fg",
              "disabled:pointer-events-none disabled:opacity-40",
            )}
          >
            {item.dot ? (
              <span className="flex w-4 justify-center">
                <span className="size-2 rounded-full ring-2 ring-black/5" style={{ background: item.dot }} />
              </span>
            ) : item.icon ? (
              <item.icon size={14} strokeWidth={1.9} className={cx("shrink-0", !item.danger && "text-fg-2 group-hover:text-accent-fg")} />
            ) : null}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.hint && <span className="text-[11px] text-fg-3 group-hover:text-accent-fg/80">{item.hint}</span>}
            {item.checked && <Check size={14} strokeWidth={2.2} />}
            {item.children && <ChevronRight size={14} className="text-fg-3 group-hover:text-accent-fg" />}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}

/** Hook for buttons/rows that open a Menu. */
export function useMenu() {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  return {
    anchor,
    open: (a: MenuAnchor) => setAnchor(a),
    openBelow: (el: HTMLElement, alignRight = false) => {
      const r = el.getBoundingClientRect();
      setAnchor({ x: alignRight ? r.right : r.left, y: r.bottom + 4, alignRight });
    },
    close: () => setAnchor(null),
  };
}
