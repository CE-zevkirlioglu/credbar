import { forwardRef } from "react";
import { Search, X } from "lucide-react";
import { formatShortcut } from "../lib/format";
import { useVault } from "../store/vaultStore";
import { cx, Kbd } from "./ui";
import { t } from "../i18n";

export const SearchBar = forwardRef<HTMLInputElement>(function SearchBar(_props, ref) {
  const query = useVault((s) => s.query);
  const setQuery = useVault((s) => s.setQuery);
  const shortcut = useVault((s) => s.summary?.settings.globalShortcut ?? "");

  return (
    <div className="px-3 pb-2.5">
      <label className="group relative flex h-8 items-center">
        <Search size={14} strokeWidth={2.1} className="pointer-events-none absolute left-2.5 text-fg-3 group-focus-within:text-accent" />
        <input
          ref={ref}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("list.search")}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          data-search
          className={cx(
            "h-8 w-full rounded-lg bg-field pr-16 pl-8 text-[13px] text-fg placeholder:text-fg-3",
            "shadow-[inset_0_0_0_0.5px_var(--line)] transition-[background,box-shadow] duration-100",
            "focus:bg-[var(--field-focus)] focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--accent-soft)]",
          )}
        />
        <span className="absolute right-1.5 flex items-center">
          {query ? (
            <button
              type="button"
              aria-label={t("list.clearSearch")}
              onClick={() => setQuery("")}
              className="flex size-5 items-center justify-center rounded-full bg-fg-3/30 text-fg-2 hover:bg-fg-3/50"
            >
              <X size={11} strokeWidth={2.6} />
            </button>
          ) : (
            shortcut && <Kbd className="tracking-wider">{formatShortcut(shortcut)}</Kbd>
          )}
        </span>
      </label>
    </div>
  );
});
