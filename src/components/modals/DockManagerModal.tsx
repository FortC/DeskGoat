import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FilePlus,
  FolderPlus,
  Globe,
  LayoutGrid,
  Monitor,
  Pin,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type { DockItem, RunningWindowItem, SearchResultItem } from "../../types";

type DockTab = "apps" | "custom" | "pinned";

export const DockManagerModal: React.FC = () => {
  const dockItems = useDeskStore((s) => s.dockItems);
  const desktopEntries = useDeskStore((s) => s.desktopEntries);
  const pinToDock = useDeskStore((s) => s.pinToDock);
  const removeDockItem = useDeskStore((s) => s.removeDockItem);
  const setDockItems = useDeskStore((s) => s.setDockItems);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const [tab, setTab] = useState<DockTab>("apps");
  const [query, setQuery] = useState("");
  const [runningWins, setRunningWins] = useState<RunningWindowItem[]>([]);
  const [searchApps, setSearchApps] = useState<SearchResultItem[]>([]);
  const [urlName, setUrlName] = useState("");
  const [urlTarget, setUrlTarget] = useState("");

  useEffect(() => {
    if (!isTauri()) return;
    api.listRunningWindows().then(setRunningWins).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    const t = setTimeout(() => {
      if (query.trim()) {
        api
          .searchSpotlight(query.trim())
          .then((list) =>
            setSearchApps(
              list.filter((r) => r.kind === "app" || r.kind === "file" || r.kind === "folder")
            )
          )
          .catch(() => {});
      } else {
        setSearchApps([]);
      }
    }, 60);
    return () => clearTimeout(t);
  }, [query]);

  const pinnedSet = useMemo(
    () => new Set(dockItems.map((d) => d.target.toLowerCase())),
    [dockItems]
  );

  const togglePinTarget = async (item: {
    name: string;
    target: string;
    itemType: "app" | "url" | "action";
    iconUrl: string | null;
  }) => {
    const existing = dockItems.find(
      (d) => d.target.toLowerCase() === item.target.toLowerCase()
    );
    if (existing) {
      await removeDockItem(existing.id);
      showToast(`已从 Dock 移除「${existing.name}」`);
    } else {
      await pinToDock({
        name: item.name,
        target: item.target,
        itemType: item.itemType,
        iconUrl: item.iconUrl,
        badgeColor: null,
      });
    }
  };

  const handlePickLocal = async (directory: boolean) => {
    const picked = await api.pickFile({
      title: directory ? "选择要固定到 Dock 的文件夹" : "选择要固定到 Dock 的应用或文件",
      directory,
    });
    if (!picked) return;
    try {
      const info = await api.inspectSingleFile(picked);
      await pinToDock({
        name: info.name,
        target: info.path,
        itemType: "app",
        iconUrl: info.iconUrl,
        badgeColor: null,
      });
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const handleAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlName.trim() || !urlTarget.trim()) return;
    const raw = urlTarget.trim();
    const target =
      raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
    await pinToDock({
      name: urlName.trim(),
      target,
      itemType: "url",
      iconUrl: null,
      badgeColor: null,
    });
    setUrlName("");
    setUrlTarget("");
  };

  const moveItem = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= dockItems.length) return;
    const copy: DockItem[] = [...dockItems];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reordered = copy.map((d, i) => ({ ...d, sortOrder: i }));
    await setDockItems(reordered);
  };

  const candidateApps = useMemo(() => {
    if (query.trim() && searchApps.length > 0) {
      return searchApps.map((s) => ({
        id: s.id,
        name: s.title,
        subtitle: s.subtitle,
        target: s.target,
        iconUrl: s.iconUrl,
      }));
    }
    const q = query.trim().toLowerCase();
    return desktopEntries
      .filter((e) => !q || e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q))
      .slice(0, 36)
      .map((e) => ({
        id: e.id,
        name: e.name,
        subtitle: e.path,
        target: e.path,
        iconUrl: e.iconUrl,
      }));
  }, [query, searchApps, desktopEntries]);

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[760px] h-[78vh] max-h-[600px] rounded-[20px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)]"
      >
        {/* Header */}
        <div className="shrink-0 h-14 px-5 border-b border-[var(--dg-divider)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#007AFF] flex items-center justify-center shadow-sm">
              <Pin className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-bold tracking-[-0.015em]">
                固定应用与管理 Dock 栏
              </h2>
              <p className="text-[11px] text-[var(--dg-fg-muted)]">
                支持一键固定运行中软件、桌面/开始菜单应用、本地文件或直接拖放至 Dock
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[var(--dg-divider)] flex items-center justify-between gap-3">
          <div className="flex gap-1 bg-[var(--dg-subtle)] p-1 rounded-xl">
            {(
              [
                ["apps", "快速固定应用"],
                ["custom", "本地文件 / 网址"],
                ["pinned", `已固定排序 (${dockItems.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  tab === id
                    ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                    : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "apps" && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] w-60">
              <Search className="w-3.5 h-3.5 text-[var(--dg-fg-muted)] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索全部桌面/开始菜单应用..."
                className="flex-1 bg-transparent text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none min-w-0"
              />
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto dg-scroll p-5 flex flex-col gap-4 text-xs">
          {tab === "apps" && (
            <>
              {/* Running Windows Section */}
              {runningWins.length > 0 && !query.trim() && (
                <div>
                  <div className="text-[11px] font-semibold text-[var(--dg-fg-muted)] mb-2 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5" /> 正在运行的软件（点击一键固定到 Dock）
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {runningWins.slice(0, 8).map((rw) => {
                      const isPinned = pinnedSet.has(rw.exePath.toLowerCase());
                      return (
                        <button
                          key={rw.hwnd}
                          onClick={() =>
                            togglePinTarget({
                              name: rw.appName,
                              target: rw.exePath,
                              itemType: "app",
                              iconUrl: rw.iconUrl,
                            })
                          }
                          className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left transition-colors cursor-pointer"
                        >
                          <div className="w-8 h-8 flex items-center justify-center shrink-0">
                            {rw.iconUrl ? (
                              <img
                                src={rw.iconUrl}
                                alt={rw.appName}
                                className="w-7 h-7 object-contain"
                              />
                            ) : (
                              <LayoutGrid className="w-5 h-5 text-[var(--dg-fg-sec)]" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-[var(--dg-fg)] truncate">
                              {rw.appName}
                            </div>
                            <div className="text-[10.5px] text-[var(--dg-fg-muted)] truncate">
                              {rw.title}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold shrink-0 flex items-center gap-1 ${
                              isPinned
                                ? "bg-[#34C759]/18 text-[#248A3D]"
                                : "bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)]"
                            }`}
                          >
                            {isPinned ? (
                              <>
                                <Check className="w-3 h-3" /> 已固定
                              </>
                            ) : (
                              <>
                                <Pin className="w-3 h-3" /> 固定
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Desktop & Start Menu Apps */}
              <div>
                <div className="text-[11px] font-semibold text-[var(--dg-fg-muted)] mb-2">
                  {query.trim() ? `搜索结果 (${candidateApps.length})` : "桌面与常用项目"}
                </div>
                {candidateApps.length === 0 ? (
                  <div className="py-10 text-center text-[var(--dg-fg-muted)]">
                    未找到匹配应用，请尝试其他关键词或在「本地文件 / 网址」中手动选取
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {candidateApps.map((app) => {
                      const isPinned = pinnedSet.has(app.target.toLowerCase());
                      return (
                        <button
                          key={app.id}
                          onClick={() =>
                            togglePinTarget({
                              name: app.name,
                              target: app.target,
                              itemType: "app",
                              iconUrl: app.iconUrl,
                            })
                          }
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left transition-colors cursor-pointer"
                        >
                          <div className="w-7 h-7 flex items-center justify-center shrink-0">
                            {app.iconUrl ? (
                              <img
                                src={app.iconUrl}
                                alt={app.name}
                                className="w-6 h-6 object-contain"
                              />
                            ) : (
                              <LayoutGrid className="w-5 h-5 text-[var(--dg-fg-sec)]" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-[var(--dg-fg)] truncate">
                              {app.name}
                            </div>
                            <div className="text-[10px] text-[var(--dg-fg-muted)] truncate">
                              {app.subtitle}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0 ${
                              isPinned
                                ? "bg-[#34C759]/18 text-[#248A3D]"
                                : "bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)]"
                            }`}
                          >
                            {isPinned ? "已固定" : "+ 固定"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "custom" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handlePickLocal(false)}
                  className="p-4 rounded-[14px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
                    <FilePlus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-[13px]">选择本地软件 / 文件</div>
                    <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                      支持 .exe / .lnk / 脚本 / 常用文档，自动提取 128px 高清图标
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => handlePickLocal(true)}
                  className="p-4 rounded-[14px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#34C759]/15 text-[#28A745] flex items-center justify-center shrink-0">
                    <FolderPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-[13px]">固定本地文件夹</div>
                    <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                      一键固定高频项目目录、下载文件夹或工作文档库
                    </div>
                  </div>
                </button>
              </div>

              <form
                onSubmit={handleAddUrl}
                className="p-4 rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] flex flex-col gap-3"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[var(--dg-accent)]" /> 固定常用网址 / Web 应用
                </div>
                <div className="grid grid-cols-[160px_1fr_auto] gap-2">
                  <input
                    value={urlName}
                    onChange={(e) => setUrlName(e.target.value)}
                    placeholder="显示名称（如 GitHub）"
                    className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                  />
                  <input
                    value={urlTarget}
                    onChange={(e) => setUrlTarget(e.target.value)}
                    placeholder="https://github.com"
                    className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[var(--dg-accent)] text-white font-semibold hover:opacity-90 cursor-pointer"
                  >
                    固定到 Dock
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === "pinned" && (
            <div className="flex flex-col gap-2">
              {dockItems.length === 0 ? (
                <div className="py-10 text-center text-[var(--dg-fg-muted)]">
                  Dock 栏暂无自定义固定项目，请前往「快速固定应用」添加
                </div>
              ) : (
                dockItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[10.5px] font-mono text-[var(--dg-fg-muted)] w-4 text-center">
                        {idx + 1}
                      </span>
                      {item.iconUrl ? (
                        <img
                          src={item.iconUrl}
                          alt={item.name}
                          className="w-7 h-7 object-contain shrink-0"
                        />
                      ) : item.itemType === "url" ? (
                        <Globe className="w-5 h-5 text-[var(--dg-accent)] shrink-0" />
                      ) : (
                        <LayoutGrid className="w-5 h-5 text-[var(--dg-fg-sec)] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--dg-fg)] truncate">{item.name}</div>
                        <div className="text-[10.5px] text-[var(--dg-fg-muted)] truncate">
                          {item.target}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        title="向左移动"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1.5 rounded-lg hover:bg-[var(--dg-hover)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        title="向右移动"
                        disabled={idx === dockItems.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1.5 rounded-lg hover:bg-[var(--dg-hover)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        title="从 Dock 移除"
                        onClick={() => removeDockItem(item.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
