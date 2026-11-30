import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  ArrowUp,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Grid2x2,
  Pin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { ContextMenuPortal } from "../common/ContextMenuPortal";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type { DesktopEntry, FenceItemLink, WidgetRecord } from "../../types";

interface FenceWidgetProps {
  widget: WidgetRecord;
}

export const FenceWidget: React.FC<FenceWidgetProps> = ({ widget }) => {
  const fenceItems = useDeskStore((s) => s.fenceItems);
  const allWidgets = useDeskStore((s) => s.widgets);
  const updateWidget = useDeskStore((s) => s.updateWidget);
  const addFenceItem = useDeskStore((s) => s.addFenceItem);
  const moveFenceItem = useDeskStore((s) => s.moveFenceItem);
  const removeFenceItem = useDeskStore((s) => s.removeFenceItem);
  const sortFenceItems = useDeskStore((s) => s.sortFenceItems);
  const pinToDock = useDeskStore((s) => s.pinToDock);
  const showToast = useDeskStore((s) => s.showToast);

  const isFolderPortal = widget.widgetType === "folder_portal";
  const accent = (widget.config?.accent as string) || "#007AFF";
  const iconSize = (widget.config?.iconSize as "sm" | "md" | "lg") || "md";
  const viewMode = (widget.config?.viewMode as "grid" | "list") || "grid";

  const [portalPath, setPortalPath] = useState<string>(
    (widget.config?.folderPath as string) || ""
  );
  const [portalEntries, setPortalEntries] = useState<DesktopEntry[]>([]);
  const [portalLoading, setPortalLoading] = useState(false);
  const [dropOver, setDropOver] = useState(false);
  const [addingUrl, setAddingUrl] = useState(false);
  const [newUrlName, setNewUrlName] = useState("");
  const [newUrlTarget, setNewUrlTarget] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    item: FenceItemLink;
    isPortal: boolean;
  } | null>(null);

  const loadPortal = async (dir: string) => {
    if (!dir || !isTauri()) return;
    setPortalLoading(true);
    try {
      const list = await api.scanFolderPortal(dir);
      setPortalEntries(list);
    } catch (e: any) {
      showToast(String(e));
    } finally {
      setPortalLoading(false);
    }
  };

  useEffect(() => {
    if (isFolderPortal && portalPath) loadPortal(portalPath);
  }, [isFolderPortal, portalPath]);

  useEffect(() => {
    const close = () => setCtxMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const items: FenceItemLink[] = useMemo(() => {
    if (isFolderPortal) {
      return portalEntries.map((e, idx) => ({
        id: e.id,
        widgetId: widget.id,
        name: e.name,
        target: e.path,
        itemType: e.isDir ? "folder" : e.entryType || "file",
        category: e.category,
        iconUrl: e.iconUrl,
        sortOrder: idx,
      }));
    }
    return fenceItems.filter((fi) => fi.widgetId === widget.id);
  }, [isFolderPortal, portalEntries, fenceItems, widget.id]);

  const filteredItems: FenceItemLink[] = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.name.toLowerCase().includes(q) || it.target.toLowerCase().includes(q)
    );
  }, [items, filterText]);

  const breadcrumbs = useMemo(() => {
    if (!isFolderPortal || !portalPath) return [];
    const cleaned = portalPath.replace(/[\\/]+$/, "");
    const parts = cleaned.split(/[\\/]+/).filter(Boolean);
    const segs: { label: string; path: string }[] = [];
    let acc = "";
    parts.forEach((p, idx) => {
      if (idx === 0 && p.endsWith(":")) {
        acc = `${p}\\`;
      } else {
        acc = acc.endsWith("\\") ? `${acc}${p}` : `${acc}\\${p}`;
      }
      segs.push({ label: p, path: acc });
    });
    return segs;
  }, [isFolderPortal, portalPath]);

  const otherBoxes = useMemo(
    () =>
      allWidgets.filter(
        (w) =>
          w.id !== widget.id &&
          (w.widgetType === "fence" || w.widgetType === "custom_box")
      ),
    [allWidgets, widget.id]
  );

  const handleLaunch = async (item: FenceItemLink, admin = false) => {
    if (isFolderPortal && item.itemType === "folder") {
      setPortalPath(item.target);
      return;
    }
    if (!isTauri()) {
      showToast(`预览模式启动：${item.name}`);
      return;
    }
    try {
      await api.launchTarget(item.target, admin);
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const handlePickFileToAdd = async () => {
    const picked = await api.pickFile({ title: "添加程序或文件到当前格子" });
    if (!picked) return;
    try {
      const info = await api.inspectSingleFile(picked);
      await addFenceItem({
        id: crypto.randomUUID(),
        widgetId: widget.id,
        name: info.name,
        target: info.path,
        itemType: info.entryType || "file",
        category: info.category,
        iconUrl: info.iconUrl,
        sortOrder: items.length,
      });
      showToast(`已添加到「${widget.title}」`);
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const handleAddUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrlName.trim() || !newUrlTarget.trim()) return;
    const raw = newUrlTarget.trim();
    const target =
      raw.startsWith("http://") ||
      raw.startsWith("https://") ||
      raw.includes(":\\") ||
      raw.startsWith("ms-settings:")
        ? raw
        : `https://${raw}`;
    await addFenceItem({
      id: crypto.randomUUID(),
      widgetId: widget.id,
      name: newUrlName.trim(),
      target,
      itemType: target.startsWith("http") ? "url" : "command",
      category: "web",
      iconUrl: null,
      sortOrder: items.length,
    });
    setNewUrlName("");
    setNewUrlTarget("");
    setAddingUrl(false);
  };

  const cycleIconSize = () => {
    const next = iconSize === "sm" ? "md" : iconSize === "md" ? "lg" : "sm";
    updateWidget(widget.id, { config: { ...widget.config, iconSize: next } });
  };

  const goParentDir = () => {
    if (!portalPath) return;
    const cleaned = portalPath.replace(/[\\/]+$/, "");
    const idx = Math.max(cleaned.lastIndexOf("\\"), cleaned.lastIndexOf("/"));
    if (idx > 2) setPortalPath(cleaned.slice(0, idx));
  };

  // Authentic macOS Finder / System Preferences high-density icon grid (25-30 crisp icons per box!)
  const gridColsClass =
    iconSize === "sm"
      ? "grid-cols-[repeat(auto-fill,minmax(48px,1fr))]"
      : iconSize === "lg"
      ? "grid-cols-[repeat(auto-fill,minmax(72px,1fr))]"
      : "grid-cols-[repeat(auto-fill,minmax(56px,1fr))]";

  const iconDim =
    iconSize === "sm" ? "w-6 h-6" : iconSize === "lg" ? "w-9 h-9" : "w-7 h-7";

  const labelClass =
    iconSize === "sm"
      ? "text-[9.5px] truncate"
      : iconSize === "lg"
      ? "text-[10.5px] line-clamp-2 break-words"
      : "text-[10px] truncate";

  return (
    <WidgetFrame
      widget={widget}
      minW={220}
      minH={130}
      accentColor={accent}
      diyExtra={
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] text-[var(--dg-fg-sec)]">展示形态</span>
            <div className="flex gap-1 bg-[var(--dg-subtle)] p-0.5 rounded-lg">
              {(
                [
                  ["grid", "图标网格"],
                  ["list", "紧凑列表"],
                ] as const
              ).map(([m, lb]) => (
                <button
                  key={m}
                  onClick={() =>
                    updateWidget(widget.id, { config: { ...widget.config, viewMode: m } })
                  }
                  className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                    viewMode === m
                      ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                      : "text-[var(--dg-fg-sec)]"
                  }`}
                >
                  {lb}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] text-[var(--dg-fg-sec)]">图标密度</span>
            <div className="flex gap-1 bg-[var(--dg-subtle)] p-0.5 rounded-lg">
              {(
                [
                  ["sm", "高密度"],
                  ["md", "标准"],
                  ["lg", "大图"],
                ] as const
              ).map(([sz, lb]) => (
                <button
                  key={sz}
                  onClick={() =>
                    updateWidget(widget.id, { config: { ...widget.config, iconSize: sz } })
                  }
                  className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                    iconSize === sz
                      ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                      : "text-[var(--dg-fg-sec)]"
                  }`}
                >
                  {lb}
                </button>
              ))}
            </div>
          </div>
          {!isFolderPortal && (
            <div className="flex items-center justify-between pt-1 border-t border-[var(--dg-divider)]">
              <span className="text-[10.5px] text-[var(--dg-fg-sec)] flex items-center gap-1">
                <ArrowDownAZ className="w-3 h-3" /> 一键排序
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => sortFenceItems(widget.id, "name")}
                  className="px-2.5 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[10.5px] font-semibold text-[var(--dg-fg-sec)] transition-colors cursor-pointer"
                >
                  名称 A→Z
                </button>
                <button
                  onClick={() => sortFenceItems(widget.id, "type")}
                  className="px-2.5 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[10.5px] font-semibold text-[var(--dg-fg-sec)] transition-colors cursor-pointer"
                >
                  按类型
                </button>
              </div>
            </div>
          )}
        </div>
      }
      headerIcon={
        isFolderPortal ? (
          <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
        ) : (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: accent }}
          />
        )
      }
      headerExtra={
        <>
          <span className="text-[10px] font-semibold text-[var(--dg-fg-muted)] bg-[var(--dg-subtle)] px-1.5 py-0.2 rounded-full tabular mr-0.5">
            {filterText.trim() ? `${filteredItems.length}/${items.length}` : items.length}
          </span>
          <button
            data-fence-search-btn={widget.id}
            title="格子内实时筛选搜索"
            onClick={() => {
              setSearchOpen((v) => {
                if (v) setFilterText("");
                return !v;
              });
            }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              searchOpen
                ? "bg-[var(--dg-accent)] text-white"
                : "hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)]"
            }`}
          >
            <Search className="w-3 h-3" />
          </button>
          {isFolderPortal ? (
            <>
              <button
                title="返回上级目录"
                onClick={goParentDir}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                title="刷新目录"
                onClick={() => loadPortal(portalPath)}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${portalLoading ? "animate-spin" : ""}`} />
              </button>
            </>
          ) : (
            <>
              <button
                title="切换图标密度 (高密度 / 标准 / 大图)"
                onClick={cycleIconSize}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
              >
                <Grid2x2 className="w-3.5 h-3.5" />
              </button>
              <button
                title="添加文件或快捷网址"
                onClick={() => setAddingUrl((v) => !v)}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </>
      }
    >
      <div
        onDragOver={(e) => {
          if (isFolderPortal) return;
          e.preventDefault();
          setDropOver(true);
        }}
        onDragLeave={() => setDropOver(false)}
        onDrop={(e) => {
          if (isFolderPortal) return;
          e.preventDefault();
          setDropOver(false);
          const itemId = e.dataTransfer.getData("text/deskgoat-fence-item");
          if (itemId) moveFenceItem(itemId, widget.id);
        }}
        className={`h-full flex flex-col transition-colors ${
          dropOver ? "bg-[var(--dg-accent-soft)] ring-2 ring-inset ring-[var(--dg-accent)]" : ""
        }`}
      >
        {isFolderPortal && (
          <div className="px-3 py-1 text-[10.5px] text-[var(--dg-fg-muted)] border-b border-[var(--dg-divider)] flex items-center justify-between gap-2 bg-[var(--dg-subtle)]">
            <div className="flex items-center gap-0.5 min-w-0 overflow-hidden">
              {breadcrumbs.slice(-4).map((seg, idx, arr) => (
                <React.Fragment key={seg.path}>
                  <button
                    onClick={() => setPortalPath(seg.path)}
                    title={seg.path}
                    className={`truncate max-w-[92px] px-1 py-0.5 rounded hover:bg-[var(--dg-hover)] cursor-pointer transition-colors ${
                      idx === arr.length - 1
                        ? "text-[var(--dg-fg)] font-semibold"
                        : "text-[var(--dg-fg-muted)]"
                    }`}
                  >
                    {seg.label}
                  </button>
                  {idx < arr.length - 1 && (
                    <ChevronRight className="w-2.5 h-2.5 shrink-0 opacity-50" />
                  )}
                </React.Fragment>
              ))}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => api.openInTerminal(portalPath).catch((e) => showToast(String(e)))}
                className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] hover:text-[var(--dg-accent)] cursor-pointer"
                title="在此目录打开 Windows Terminal"
              >
                <Terminal className="w-3 h-3" />
              </button>
              <button
                onClick={() => api.launchTarget(portalPath)}
                className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-accent)] hover:opacity-80 cursor-pointer"
                title="在资源管理器中打开"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {searchOpen && (
          <div className="px-2.5 py-1.5 border-b border-[var(--dg-divider)] bg-[var(--dg-subtle)] flex items-center gap-1.5">
            <Search className="w-3 h-3 text-[var(--dg-fg-muted)] shrink-0" />
            <input
              data-fence-search-input={widget.id}
              autoFocus
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setFilterText("");
                  setSearchOpen(false);
                }
              }}
              placeholder={`筛选「${widget.title}」中的项目...`}
              className="flex-1 bg-transparent text-[11.5px] text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none min-w-0"
            />
            {filterText && (
              <button
                onClick={() => setFilterText("")}
                className="p-0.5 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-muted)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {!isFolderPortal && addingUrl && (
          <form
            onSubmit={handleAddUrlSubmit}
            className="p-2.5 border-b border-[var(--dg-divider)] bg-[var(--dg-subtle)] flex flex-col gap-1.5"
          >
            <div className="flex gap-1.5">
              <input
                value={newUrlName}
                onChange={(e) => setNewUrlName(e.target.value)}
                placeholder="名称"
                className="w-24 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
              />
              <input
                value={newUrlTarget}
                onChange={(e) => setNewUrlTarget(e.target.value)}
                placeholder="网址或路径..."
                className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePickFileToAdd}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--dg-hover)] text-[var(--dg-fg)] cursor-pointer"
              >
                + 选择本地文件
              </button>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setAddingUrl(false)}
                  className="text-[11px] px-2 py-1 rounded-lg text-[var(--dg-fg-muted)] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="text-[11px] px-3 py-1 rounded-lg bg-[var(--dg-accent)] text-white font-semibold cursor-pointer"
                >
                  添加
                </button>
              </div>
            </div>
          </form>
        )}

        {/* High-Density Bare macOS Finder Icons OR List View */}
        {viewMode === "list" ? (
          <div className="flex-1 overflow-y-auto dg-scroll p-2 flex flex-col gap-0.5">
            {filteredItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--dg-fg-muted)]">
                {filterText.trim() ? `未找到匹配 “${filterText}” 的项目` : "暂无项目"}
              </div>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  draggable={!isFolderPortal}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/deskgoat-fence-item", item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDoubleClick={() => handleLaunch(item)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCtxMenu({ x: e.clientX, y: e.clientY, item, isPortal: isFolderPortal });
                  }}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[var(--dg-hover)] transition-colors cursor-pointer"
                >
                  {item.iconUrl ? (
                    <img src={item.iconUrl} alt={item.name} draggable={false} className="w-4.5 h-4.5 object-contain shrink-0" />
                  ) : item.itemType === "url" ? (
                    <Globe className="w-4 h-4 text-[var(--dg-accent)] shrink-0" />
                  ) : item.itemType === "folder" ? (
                    <Folder className="w-4 h-4 text-sky-500 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-[var(--dg-fg-sec)] shrink-0" />
                  )}
                  <span className="flex-1 text-[11.5px] text-[var(--dg-fg)] truncate">{item.name}</span>
                </div>
              ))
            )}
          </div>
        ) : (
          <div
            data-fence-grid="true"
            className={`flex-1 overflow-y-auto dg-scroll px-2.5 py-2 grid ${gridColsClass} gap-x-1 gap-y-1.5 content-start`}
          >
            {filteredItems.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs text-[var(--dg-fg-muted)] flex flex-col items-center gap-2">
                <Folder className="w-6 h-6 opacity-45" />
                <span>
                  {filterText.trim()
                    ? `未找到匹配 “${filterText}” 的项目`
                    : isFolderPortal
                    ? "目录为空"
                    : "可直接从资源管理器拖入文件，或点击 + 添加"}
                </span>
              </div>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  draggable={!isFolderPortal}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/deskgoat-fence-item", item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDoubleClick={() => handleLaunch(item)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCtxMenu({ x: e.clientX, y: e.clientY, item, isPortal: isFolderPortal });
                  }}
                  title={`${item.name}\n${item.target}\n双击打开 · 右键更多操作`}
                  className="group/icon flex flex-col items-center justify-start gap-1 px-0.5 py-1 rounded-[9px] hover:bg-[var(--dg-hover)] active:scale-95 transition-all cursor-pointer min-w-0"
                >
                  {/* Clean bare macOS Finder-style crisp icon (NO bulky box around each icon!) */}
                  <div className={`${iconDim} flex items-center justify-center shrink-0 group-hover/icon:scale-108 transition-transform`}>
                    {item.iconUrl ? (
                      <img
                        src={item.iconUrl}
                        alt={item.name}
                        draggable={false}
                        className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                      />
                    ) : item.itemType === "url" ? (
                      <Globe className="w-full h-full text-[var(--dg-accent)]" />
                    ) : item.itemType === "folder" ? (
                      <Folder className="w-full h-full text-sky-500" />
                    ) : (
                      <FileText className="w-full h-full text-[var(--dg-fg-sec)]" />
                    )}
                  </div>
                  <span
                    className={`w-full text-center ${labelClass} font-medium leading-[1.2] text-[var(--dg-fg)]`}
                  >
                    {item.name}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* macOS Frosted Context Menu (Portaled to document.body + viewport-clamped, zero clipping!) */}
      {ctxMenu && (
        <ContextMenuPortal
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          className="w-48 rounded-[14px] dg-glass-strong backdrop-blur-2xl p-1.5 text-xs text-[var(--dg-fg)] shadow-2xl"
        >
          <button
            onClick={() => {
              handleLaunch(ctxMenu.item);
              setCtxMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 打开 / 启动
          </button>
          {ctxMenu.item.itemType !== "url" && !ctxMenu.item.target.startsWith("shell:") && (
            <>
              <button
                onClick={() => {
                  handleLaunch(ctxMenu.item, true);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> 以管理员身份运行
              </button>
              <button
                onClick={() => {
                  api.revealInExplorer(ctxMenu.item.target);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" /> 在资源管理器中显示
              </button>
              {ctxMenu.item.itemType === "folder" && (
                <button
                  onClick={() => {
                    api
                      .openInTerminal(ctxMenu.item.target)
                      .catch((e) => showToast(String(e)));
                    setCtxMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5" /> 在终端中打开此目录
                </button>
              )}
            </>
          )}
          <button
            onClick={() => {
              pinToDock({
                name: ctxMenu.item.name,
                target: ctxMenu.item.target,
                itemType: ctxMenu.item.itemType === "url" ? "url" : "app",
                iconUrl: ctxMenu.item.iconUrl,
                badgeColor: null,
              });
              setCtxMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5" /> 固定到 Dock 栏
          </button>

          {!ctxMenu.isPortal && otherBoxes.length > 0 && (
            <div className="my-1 pt-1 border-t border-[var(--dg-divider)]">
              <div className="px-2.5 py-0.5 text-[10px] text-[var(--dg-fg-muted)]">移至其他格子</div>
              {otherBoxes.slice(0, 5).map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    moveFenceItem(ctxMenu.item.id, b.id);
                    setCtxMenu(null);
                  }}
                  className="w-full truncate px-2.5 py-1 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
                >
                  → {b.title}
                </button>
              ))}
            </div>
          )}

          {!ctxMenu.isPortal && (
            <button
              onClick={() => {
                removeFenceItem(ctxMenu.item.id);
                setCtxMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-500 hover:text-white text-rose-500 text-left mt-1 border-t border-[var(--dg-divider)] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 从格子移除
            </button>
          )}
        </ContextMenuPortal>
      )}
    </WidgetFrame>
  );
};
