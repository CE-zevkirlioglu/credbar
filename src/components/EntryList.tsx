import { FileDown, Plus, SearchX, Inbox } from "lucide-react";
import type { ListItem } from "../lib/search";
import { useCurrentEnv, useVault } from "../store/vaultStore";
import { EmptyState } from "./EmptyState";
import { EntryRow } from "./EntryRow";
import { Button } from "./ui";

export function EntryList({ items }: { items: ListItem[] }) {
  const query = useVault((s) => s.query.trim());
  const selectedIndex = useVault((s) => s.selectedIndex);
  const setView = useVault((s) => s.setView);
  const env = useCurrentEnv();

  if (items.length === 0) {
    if (query) {
      return (
        <EmptyState icon={SearchX} title={`“${query}” için sonuç yok`} description="Ad, kullanıcı adı, rol, etiket ve notlarda aradık. Gizli değerlerin içinde arama yapılmaz." />
      );
    }
    return (
      <EmptyState
        icon={Inbox}
        title={env ? `${env.name} ortamında kayıt yok` : "Kayıt yok"}
        description="Test hesaplarını, API anahtarlarını ve notları ekle; tek tıkla kopyala."
      >
        <Button variant="primary" icon={Plus} onClick={() => setView({ name: "form" })}>
          Yeni kayıt
        </Button>
        <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-fg-3">
          <FileDown size={12} />
          ya da bir .env / .csv dosyasını buraya sürükle
        </span>
      </EmptyState>
    );
  }

  return (
    <div role="listbox" aria-label="Kayıtlar" className="space-y-px py-1">
      {query && (
        <div className="px-4 pt-0.5 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">
          {items.length} sonuç · tüm ortamlar
        </div>
      )}
      {items.map((item, i) => (
        <EntryRow key={item.entry.id} entry={item.entry} env={item.env} index={i} selected={i === selectedIndex} showEnv={!!query} />
      ))}
    </div>
  );
}
