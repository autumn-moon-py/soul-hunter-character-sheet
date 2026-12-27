"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ZONE_LABELS, ZONE_ORDER } from "@/src/content/soul-items";
import type { SoulItemDefinition, SoulItemZone } from "@/src/types";
import { loadLocalSoulItems, saveLocalSoulItems } from "@/lib/soulhunter/soul-item-service";
import { cn } from "@/lib/utils";
import { DhZoneTabs } from "./dh-zone-tabs";

interface EditorMessage {
  ok: boolean;
  text: string;
}

function tempId(): string {
  return `temp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

/** 提交前把临时 id 换成基于名称的正式 id，并去重 */
function assignFinalIds(items: SoulItemDefinition[]): SoulItemDefinition[] {
  const used = new Set(items.filter((item) => !item.id.startsWith("temp-")).map((item) => item.id));
  return items.map((item) => {
    if (!item.id.startsWith("temp-")) return item;
    const base = `soulItem.${item.name.trim() || "未命名"}`;
    let id = base;
    let index = 2;
    while (used.has(id)) {
      id = `${base}-${index}`;
      index += 1;
    }
    used.add(id);
    return { ...item, id };
  });
}

export function DhItemCatalogEditor({
  items,
  onSaved,
}: {
  items: SoulItemDefinition[];
  onSaved: (items: SoulItemDefinition[]) => void;
}) {
  const [draftItems, setDraftItems] = useState<SoulItemDefinition[]>(items);
  const [zone, setZone] = useState<SoulItemZone>("green");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<EditorMessage | null>(null);

  useEffect(() => {
    setDraftItems(items);
    setSelectedId((current) =>
      current && items.some((item) => item.id === current) ? current : items[0]?.id ?? null,
    );
  }, [items]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return draftItems.filter(
      (item) =>
        item.zone === zone &&
        (!keyword ||
          item.name.toLowerCase().includes(keyword) ||
          item.description.toLowerCase().includes(keyword) ||
          item.effect.toLowerCase().includes(keyword)),
    );
  }, [draftItems, zone, query]);

  const selected = draftItems.find((item) => item.id === selectedId) ?? null;

  const updateItem = (id: string, patch: Partial<SoulItemDefinition>) => {
    setDraftItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
    setDirty(true);
    setMessage(null);
  };

  const addItem = () => {
    const next: SoulItemDefinition = {
      id: tempId(),
      name: "",
      zone,
      price: 10,
      description: "",
      effect: "",
      fixable: true,
      autoFixed: false,
    };
    setDraftItems((current) => [...current, next]);
    setZone(zone);
    setQuery("");
    setSelectedId(next.id);
    setDirty(true);
    setMessage(null);
  };

  const removeItem = (id: string) => {
    setDraftItems((current) => current.filter((item) => item.id !== id));
    setSelectedId((current) => (current === id ? null : current));
    setDirty(true);
    setMessage(null);
  };

  const save = async () => {
    const selectedIndex = draftItems.findIndex((item) => item.id === selectedId);
    const normalized = assignFinalIds(draftItems).map((item) =>
      item.autoFixed ? { ...item, fixable: true } : item,
    );
    const emptyName = normalized.find((item) => !item.name.trim());
    if (emptyName) {
      setMessage({ ok: false, text: "存在未填写名称的道具" });
      return;
    }
    const badPrice = normalized.find((item) => !Number.isFinite(item.price) || item.price < 0);
    if (badPrice) {
      setMessage({ ok: false, text: `「${badPrice.name}」价格无效` });
      return;
    }
    setSaving(true);
    const result = await saveLocalSoulItems(normalized);
    setSaving(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error ?? "保存失败" });
      return;
    }
    const saved = result.items ?? normalized;
    setDraftItems(saved);
    setDirty(false);
    // 新增条目的临时 id 会在保存时换成正式 id，按原位置选中新条目
    setSelectedId(saved[selectedIndex]?.id ?? saved[0]?.id ?? null);
    onSaved(saved);
    setMessage({ ok: true, text: "已保存" });
  };

  const reload = async () => {
    const loaded = await loadLocalSoulItems();
    if (!loaded) {
      setMessage({ ok: false, text: "读取失败" });
      return;
    }
    setDraftItems(loaded);
    setDirty(false);
    setSelectedId((current) =>
      current && loaded.some((item) => item.id === current) ? current : loaded[0]?.id ?? null,
    );
    onSaved(loaded);
    setMessage({ ok: true, text: "已重新读取" });
  };

  return (
    <div className="rounded-md border border-paper-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line px-3.5 py-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-sm font-semibold">狩魂道具图鉴</h2>
          <span className="text-xs text-ink-muted">{draftItems.length} 件</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 border-zinc-300 bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink"
            onClick={reload}
          >
            重新读取
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 border-zinc-300 bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink"
            onClick={addItem}
          >
            <Plus />
            新增道具
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 bg-ink px-3.5 text-xs text-white hover:bg-ink-soft"
            disabled={!dirty || saving}
            onClick={save}
          >
            <Save />
            {saving ? "保存中" : "保存图鉴"}
          </Button>
        </div>
      </div>

      {message ? (
        <p
          role="status"
          className={cn(
            "border-b border-paper-line px-3.5 py-2 text-xs",
            message.ok ? "text-ink-soft" : "text-red-700",
          )}
        >
          {message.text}
        </p>
      ) : null}

      <div className="grid gap-4 p-3.5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <DhZoneTabs value={zone} onChange={setZone} />
          <Input
            value={query}
            aria-label="搜索图鉴道具"
            placeholder="搜索名称、描述或效果"
            className="mt-2 h-8 border-zinc-300 bg-white text-xs placeholder:text-ink-muted md:text-xs"
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="mt-2 max-h-[56vh] overflow-y-auto rounded-md border border-paper-line p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-ink-muted">没有匹配的道具</p>
            ) : (
              <div className="grid grid-cols-2 gap-1">
                {filtered.map((item) => {
                  const active = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={cn(
                        "relative block w-full min-w-0 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
                        active ? "bg-paper-tint" : "hover:bg-paper-hover",
                      )}
                      onClick={() => setSelectedId(item.id)}
                    >
                      {active ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-ink"
                        />
                      ) : null}
                      <span className="flex items-baseline justify-between gap-1.5">
                        <span className="truncate text-xs font-medium sm:text-sm">
                          {item.name || "未命名道具"}
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-ink-soft sm:text-xs">
                          {item.price} 鬼币
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0">
          {selected ? (
            <div className="space-y-3 rounded-md border border-paper-line bg-paper p-3">
              <div className="flex items-baseline justify-between gap-2 border-b border-paper-line pb-2">
                <h3 className="text-sm font-semibold">编辑道具</h3>
                <span className="truncate text-xs text-ink-muted">
                  {selected.name || "未命名道具"}
                </span>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
                <label className="block min-w-0 flex-1 text-xs font-medium text-ink-soft">
                  名称
                  <Input
                    value={selected.name}
                    className="mt-1 h-9 border-zinc-400 bg-white text-sm text-ink md:text-sm"
                    onChange={(event) => updateItem(selected.id, { name: event.target.value })}
                  />
                </label>
                <label className="block text-xs font-medium text-ink-soft sm:w-24">
                  区域
                  <Select
                    value={selected.zone}
                    onValueChange={(value) =>
                      updateItem(selected.id, { zone: value as SoulItemZone })
                    }
                  >
                    <SelectTrigger className="mt-1 h-9 border-zinc-400 bg-white text-sm text-ink">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ZONE_ORDER.map((item) => (
                        <SelectItem key={item} value={item} className="text-sm">
                          {ZONE_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="block text-xs font-medium text-ink-soft sm:w-24">
                  鬼币价格
                  <Input
                    type="number"
                    min={0}
                    value={selected.price}
                    className="mt-1 h-9 border-zinc-400 bg-white text-sm tabular-nums text-ink md:text-sm"
                    onChange={(event) =>
                      updateItem(selected.id, {
                        price: Math.max(0, Math.round(Number(event.target.value) || 0)),
                      })
                    }
                  />
                </label>
                <div className="flex h-9 flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-ink sm:shrink-0">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selected.fixable}
                      className="accent-ink"
                      onChange={(event) =>
                        updateItem(selected.id, {
                          fixable: event.target.checked,
                          ...(event.target.checked ? {} : { autoFixed: false }),
                        })
                      }
                    />
                    可固化
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selected.autoFixed}
                      className="accent-ink"
                      onChange={(event) =>
                        updateItem(selected.id, {
                          autoFixed: event.target.checked,
                          ...(event.target.checked ? { fixable: true } : {}),
                        })
                      }
                    />
                    自动固化
                  </label>
                </div>
              </div>

              <label className="block text-xs font-medium text-ink-soft">
                描述
                <Textarea
                  value={selected.description}
                  rows={3}
                  className="mt-1 min-h-0 border border-zinc-400 bg-white text-sm text-ink"
                  onChange={(event) =>
                    updateItem(selected.id, { description: event.target.value })
                  }
                />
              </label>

              <label className="block text-xs font-medium text-ink-soft">
                效果
                <Textarea
                  value={selected.effect}
                  rows={5}
                  className="mt-1 min-h-0 border border-zinc-400 bg-white text-sm text-ink"
                  onChange={(event) => updateItem(selected.id, { effect: event.target.value })}
                />
              </label>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 border-zinc-400 bg-white px-2.5 text-xs text-red-700 hover:bg-red-50 hover:text-red-700"
                  onClick={() => removeItem(selected.id)}
                >
                  删除该道具
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[160px] items-center justify-center rounded-md border border-paper-line-faint bg-paper px-4 text-xs text-ink-muted">
              选择左侧道具进行编辑
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
