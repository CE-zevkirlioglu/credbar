import { FileDown, Plus, SearchX, Inbox } from "lucide-react";
import type { ListItem } from "../lib/search";
import { useCurrentEnv, useVault } from "../store/vaultStore";
import { EmptyState } from "./EmptyState";
import { EntryRow } from "./EntryRow";
import { Button } from "./ui";
import { t } from "../i18n";

export function EntryList({ items }: { items: ListItem[] }) {
  const query = useVault((s) => s.query.trim());
  const selectedIndex = useVault((s) => s.selectedIndex);
  const setView = useVault((s) => s.setView);
  const env = useCurrentEnv();

  if (items.length === 0) {
    if (query) {
      return (
        <EmptyState icon={SearchX} title={t("list.noResults", { query })} description={t("list.noResultsDesc")} />
      );
    }
    return (
      <EmptyState
        icon={Inbox}
        title={env ? t("list.emptyEnv", { env: env.name }) : t("list.empty")}
        description={t("list.emptyDesc")}
      >
        <Button variant="primary" icon={Plus} onClick={() => setView({ name: "form" })}>
          {t("common.newEntry")}
        </Button>
        <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-fg-3">
          <FileDown size={12} />
          {t("list.dropHint")}
        </span>
      </EmptyState>
    );
  }

  return (
    <div role="listbox" aria-label={t("list.entries")} className="space-y-px py-1">
      {query && (
        <div className="px-4 pt-0.5 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">
          {t("list.results", { n: items.length })}
        </div>
      )}
      {items.map((item, i) => (
        <EntryRow key={item.entry.id} entry={item.entry} env={item.env} index={i} selected={i === selectedIndex} showEnv={!!query} />
      ))}
    </div>
  );
}
