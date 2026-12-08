// Keyboard navigation for the list view (spec §5.3):
// ↑/↓ select · Enter copies the primary value · ⌘Enter copies the username ·
// ⌘1..9 switch environment · ⌘N new entry · ⌘F or / focus search ·
// ⌘, settings · Esc clears the search, then closes the panel.

import { useEffect, type RefObject } from "react";
import { api } from "../lib/commands";
import type { ListItem } from "../lib/search";
import { useVault } from "../store/vaultStore";
import { t } from "../i18n";

/** Keys that work in every view: Esc goes back / clears / hides, ⌘, opens settings. */
export function useGlobalKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useVault.getState();
      if (s.dialog || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (s.view.name !== "list") s.setView({ name: "list" });
        else if (s.query) s.setQuery("");
        else void api.hidePanel();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        s.setView({ name: "settings" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function useKeyboardNav(items: ListItem[], searchRef: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useVault.getState();
      const mod = e.metaKey || e.ctrlKey;

      if (s.dialog) return; // the dialog handles its own keys

      if (s.view.name !== "list") return;

      const target = e.target as HTMLElement | null;
      const inSearch = target === searchRef.current;
      const inOtherField = !inSearch && !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (inOtherField) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        const d = e.key === "ArrowDown" ? 1 : -1;
        s.setSelectedIndex((s.selectedIndex + d + items.length) % items.length);
        return;
      }

      if (e.key === "Enter") {
        const item = items[s.selectedIndex];
        if (!item) return;
        e.preventDefault();
        if (mod) {
          if (item.entry.fields.username) void s.copy(item.entry.id, "username");
          else s.showToast(t("list.noUsername"), "info");
        } else if (item.entry.secretFields.length) {
          const field = item.entry.type === "account" ? "password" : item.entry.type === "secret" ? "value" : "text";
          void s.copy(item.entry.id, field);
        } else if (item.entry.fields.username) {
          void s.copy(item.entry.id, "username");
        }
        return;
      }

      if (mod && /^[1-9]$/.test(e.key)) {
        const project = s.summary?.projects.find((p) => p.id === s.projectId);
        const env = project?.environments[Number(e.key) - 1];
        if (env) {
          e.preventDefault();
          s.selectEnv(env.id);
          if (s.query) s.setQuery("");
        }
        return;
      }

      if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        if (s.projectId) s.setView({ name: "form" });
        return;
      }

      if ((mod && e.key.toLowerCase() === "f") || (e.key === "/" && !inSearch)) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }

      if (mod && e.key.toLowerCase() === "e") {
        const item = items[s.selectedIndex];
        if (item) {
          e.preventDefault();
          s.setView({ name: "form", entryId: item.entry.id });
        }
        return;
      }

      // Typing anywhere in the list goes to the search box.
      if (!inSearch && !mod && !e.altKey && e.key.length === 1 && searchRef.current) {
        searchRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, searchRef]);
}
