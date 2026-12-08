import { useRef } from "react";
import { ChevronsUpDown, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { api } from "../lib/commands";
import { PROJECT_COLORS } from "../lib/format";
import { useCurrentProject, useVault } from "../store/vaultStore";
import { Menu, useMenu, type MenuEntry } from "./ui";
import { t } from "../i18n";

export function openNewProjectDialog() {
  const s = useVault.getState();
  const color = PROJECT_COLORS[(s.summary?.projects.length ?? 0) % PROJECT_COLORS.length] ?? PROJECT_COLORS[0]!;
  s.openDialog({
    kind: "prompt",
    title: t("project.new"),
    description: t("project.newDesc"),
    confirmLabel: t("common.create"),
    initial: "",
    placeholder: t("project.placeholder"),
    color,
    onSubmit: (name, { color: c }) => s.createProject(name, c ?? color),
  });
}

export function ProjectSelector() {
  const project = useCurrentProject();
  const projects = useVault((s) => s.summary?.projects);
  const selectProject = useVault((s) => s.selectProject);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useMenu();

  if (!projects || !project) return null;

  const editProject = () => {
    const s = useVault.getState();
    s.openDialog({
      kind: "prompt",
      title: t("project.edit"),
      confirmLabel: t("common.save"),
      initial: project.name,
      color: project.color,
      onSubmit: async (name, { color }) => {
        await s.run(async () => {
          if (name !== project.name) await api.renameProject(project.id, name);
          if (color && color !== project.color) await api.setProjectColor(project.id, color);
        }, t("project.updated"));
        await s.refresh();
      },
    });
  };

  const deleteProject = () => {
    const s = useVault.getState();
    const count = project.environments.reduce((n, e) => n + e.entries.length, 0);
    s.openDialog({
      kind: "confirm",
      title: t("project.deleteTitle", { name: project.name }),
      description: t("project.deleteDesc", { envs: project.environments.length, entries: count }),
      confirmLabel: t("project.delete"),
      danger: true,
      typeToConfirm: project.name,
      onConfirm: async () => {
        await s.run(() => api.deleteProject(project.id), t("project.deleted"));
        await s.refresh();
      },
    });
  };

  const items: MenuEntry[] = [
    ...projects.map((p) => ({
      label: p.name,
      dot: p.color,
      checked: p.id === project.id,
      hint: p.id === project.id ? undefined : String(p.environments.reduce((n, e) => n + e.entries.length, 0)),
      onSelect: () => selectProject(p.id),
    })),
    "separator",
    { label: t("project.new"), icon: FolderPlus, onSelect: openNewProjectDialog },
    { label: t("project.edit"), icon: Pencil, onSelect: editProject },
    { label: t("project.delete"), icon: Trash2, danger: true, onSelect: deleteProject },
  ];

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={() => (menu.anchor ? menu.close() : btn.current && menu.openBelow(btn.current))}
        className="group -ml-1 flex h-7 min-w-0 items-center gap-2 rounded-md pr-1.5 pl-1.5 transition-colors hover:bg-hover active:bg-press"
        aria-haspopup="menu"
      >
        <span className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_2px_var(--panel),0_0_0_3px_rgba(0,0,0,0.06)]" style={{ background: project.color }} />
        <span className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{project.name}</span>
        <ChevronsUpDown size={13} strokeWidth={2} className="shrink-0 text-fg-3 group-hover:text-fg-2" />
      </button>
      {menu.anchor && <Menu anchor={menu.anchor} items={items} onClose={menu.close} width={236} />}
    </>
  );
}
