import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="anim-fade flex h-full flex-col items-center justify-center px-8 pb-6 text-center">
      <div className="relative mb-4">
        <div className="absolute inset-0 -m-3 rounded-full bg-accent-soft blur-xl" />
        <div className="relative flex size-12 items-center justify-center rounded-[14px] bg-raised text-accent shadow-[0_0_0_0.5px_var(--line-strong),0_4px_12px_-2px_rgba(0,0,0,0.1)]">
          <Icon size={22} strokeWidth={1.8} />
        </div>
      </div>
      <h3 className="text-[13.5px] font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-[260px] text-[12px] leading-relaxed text-fg-2">{description}</p>}
      {children && <div className="mt-4 flex flex-col items-center gap-2">{children}</div>}
    </div>
  );
}
