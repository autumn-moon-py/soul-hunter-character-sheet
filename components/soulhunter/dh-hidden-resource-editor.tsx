"use client";

import { useEffect, useState } from "react";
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
import { BUILTIN_STYLE_NAMES } from "@/src/content";
import { finalizeHiddenResources } from "@/src/rules/hidden-resources";
import type {
  HiddenResources,
  MartialCard,
  SpecialtyCard,
  SpellCard,
  StyleActionCard,
  StyleDefinition,
  UltimateCard,
} from "@/src/types";
import {
  loadLocalHiddenResources,
  saveLocalHiddenResources,
} from "@/lib/soulhunter/hidden-resource-service";
import { cn } from "@/lib/utils";

interface EditorMessage {
  ok: boolean;
  text: string;
}

type HiddenKind = "martial" | "spell" | "styleAction" | "style" | "ultimate" | "specialty";
type HiddenField = keyof HiddenResources;
type HiddenItem =
  | MartialCard
  | SpellCard
  | StyleActionCard
  | StyleDefinition
  | UltimateCard
  | SpecialtyCard;

interface KindMeta {
  kind: HiddenKind;
  field: HiddenField;
  label: string;
}

const KIND_META: KindMeta[] = [
  { kind: "martial", field: "martial", label: "武技" },
  { kind: "spell", field: "spells", label: "术法" },
  { kind: "styleAction", field: "styleActions", label: "时髦动作" },
  { kind: "style", field: "styles", label: "时髦风格" },
  { kind: "ultimate", field: "ultimates", label: "绝技" },
  { kind: "specialty", field: "specialties", label: "专长" },
];

function metaOf(kind: HiddenKind): KindMeta {
  return KIND_META.find((meta) => meta.kind === kind) ?? KIND_META[0];
}

function itemsOfField(resources: HiddenResources, field: HiddenField): HiddenItem[] {
  switch (field) {
    case "martial":
      return resources.martial;
    case "spells":
      return resources.spells;
    case "styleActions":
      return resources.styleActions;
    case "styles":
      return resources.styles;
    case "ultimates":
      return resources.ultimates;
    case "specialties":
      return resources.specialties;
  }
}

function itemBadge(item: HiddenItem): string {
  switch (item.kind) {
    case "martial":
      return item.secret ? "秘传武技" : "武技";
    case "spell":
      return item.secret ? "秘传术法" : item.category || "术法";
    case "styleAction":
      return `${item.style || "未选风格"} · ${item.cost} 时髦值`;
    case "style":
      return `${item.actionIds.length} 个动作`;
    case "ultimate":
      return item.tier === 1 ? "一挡绝技" : "二挡绝技";
    case "specialty":
      return "专长";
  }
}

function itemSearchText(item: HiddenItem): string {
  const raw = item as unknown as Record<string, unknown>;
  return ["name", "effect", "description", "style", "soul", "domain", "category", "type"]
    .map((key) => (typeof raw[key] === "string" ? (raw[key] as string) : ""))
    .join(" ")
    .toLowerCase();
}

function tempId(): string {
  return `temp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const INPUT_CLASS = "mt-1 h-9 border-zinc-500 bg-white text-sm text-ink md:text-sm";
const TEXTAREA_CLASS = "mt-1 min-h-0 border border-zinc-500 bg-white text-sm text-ink";
const OUTLINE_BUTTON_CLASS =
  "h-8 border-zinc-500 bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink";

export function DhHiddenResourceEditor({
  resources,
  editable,
  onSaved,
}: {
  resources: HiddenResources;
  editable: boolean;
  onSaved: (resources: HiddenResources) => void;
}) {
  const [draft, setDraft] = useState<HiddenResources>(resources);
  const [kind, setKind] = useState<HiddenKind>("martial");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customStyle, setCustomStyle] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<EditorMessage | null>(null);

  // 只在外部资源列表更新时同步草稿，切换类型不清空未保存的编辑
  useEffect(() => {
    setDraft(resources);
    setCustomStyle(false);
    setSelectedId((current) =>
      current &&
      itemsOfField(resources, metaOf(kind).field).some((item) => item.id === current)
        ? current
        : null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resources]);

  useEffect(() => {
    setCustomStyle(false);
  }, [selectedId]);

  const meta = metaOf(kind);
  const currentItems = itemsOfField(draft, meta.field);
  const selected = currentItems.find((item) => item.id === selectedId) ?? currentItems[0] ?? null;
  const activeId = selected?.id ?? null;
  const keyword = query.trim().toLowerCase();
  const filtered = currentItems.filter(
    (item) => !keyword || itemSearchText(item).includes(keyword),
  );
  const totalCount = KIND_META.reduce(
    (sum, entry) => sum + itemsOfField(draft, entry.field).length,
    0,
  );
  const styleOptions = Array.from(
    new Set([
      ...BUILTIN_STYLE_NAMES,
      ...draft.styles.map((style) => style.name.trim()).filter(Boolean),
    ]),
  );

  function patch<K extends HiddenField>(
    field: K,
    id: string,
    updates: Partial<HiddenResources[K][number]>,
  ) {
    setDraft((current) => {
      const list = current[field] as HiddenResources[K][number][];
      const nextList = list.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      );
      return { ...current, [field]: nextList } as HiddenResources;
    });
    setDirty(true);
    setMessage(null);
  }

  const switchKind = (next: HiddenKind) => {
    setKind(next);
    setQuery("");
    setCustomStyle(false);
    setMessage(null);
    const nextItems = itemsOfField(draft, metaOf(next).field);
    setSelectedId(nextItems[0]?.id ?? null);
  };

  const addEntry = () => {
    if (!editable) return;
    const id = tempId();
    if (kind === "style") {
      const actionIds: string[] = [];
      const actions: StyleActionCard[] = [5, 10, 15, 20, 25].map((cost) => {
        const actionId = tempId();
        actionIds.push(actionId);
        return {
          id: actionId,
          kind: "styleAction",
          name: "",
          style: "",
          cost,
          effect: "",
          expansion: null,
          sourceExpansion: null,
          dhOnly: true,
        };
      });
      const style: StyleDefinition = {
        id,
        kind: "style",
        name: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
        description: "",
        actionIds,
        costs: [5, 10, 15, 20, 25],
      };
      setDraft((current) => ({
        ...current,
        styles: [...current.styles, style],
        styleActions: [...current.styleActions, ...actions],
      }));
    } else if (kind === "martial") {
      const entry: MartialCard = {
        id,
        kind: "martial",
        name: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
        cost: "",
        target: "",
        support: false,
        secret: false,
        effect: "",
        flavor: "",
      };
      setDraft((current) => ({ ...current, martial: [...current.martial, entry] }));
    } else if (kind === "spell") {
      const entry: SpellCard = {
        id,
        kind: "spell",
        name: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
        category: "理术",
        type: "效果术法",
        cost: "",
        target: "",
        secret: false,
        effect: "",
        flavor: "",
      };
      setDraft((current) => ({ ...current, spells: [...current.spells, entry] }));
    } else if (kind === "styleAction") {
      const entry: StyleActionCard = {
        id,
        kind: "styleAction",
        name: "",
        style: "",
        cost: 5,
        effect: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
      };
      setDraft((current) => ({
        ...current,
        styleActions: [...current.styleActions, entry],
      }));
    } else if (kind === "ultimate") {
      const entry: UltimateCard = {
        id,
        kind: "ultimate",
        name: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
        tier: 1,
        soul: "",
        domain: "",
        description: "",
        effect: "",
      };
      setDraft((current) => ({ ...current, ultimates: [...current.ultimates, entry] }));
    } else {
      const entry: SpecialtyCard = {
        id,
        kind: "specialty",
        name: "",
        expansion: null,
        sourceExpansion: null,
        dhOnly: true,
        description: "",
      };
      setDraft((current) => ({ ...current, specialties: [...current.specialties, entry] }));
    }
    setQuery("");
    setSelectedId(id);
    setDirty(true);
    setMessage(null);
  };

  const removeEntry = () => {
    if (!selected || !editable) return;
    const field = meta.field;
    const removingId = selected.id;
    if (field === "styles") {
      const owned = new Set((selected as StyleDefinition).actionIds);
      setDraft((current) => ({
        ...current,
        styles: current.styles.filter((item) => item.id !== removingId),
        styleActions: current.styleActions.filter((action) => !owned.has(action.id)),
      }));
    } else if (field === "styleActions") {
      setDraft((current) => ({
        ...current,
        styleActions: current.styleActions.filter((item) => item.id !== removingId),
        styles: current.styles.map((style) =>
          style.actionIds.includes(removingId)
            ? { ...style, actionIds: style.actionIds.filter((id) => id !== removingId) }
            : style,
        ),
      }));
    } else {
      setDraft((current) => {
        switch (field) {
          case "martial":
            return {
              ...current,
              martial: current.martial.filter((item) => item.id !== removingId),
            };
          case "spells":
            return {
              ...current,
              spells: current.spells.filter((item) => item.id !== removingId),
            };
          case "ultimates":
            return {
              ...current,
              ultimates: current.ultimates.filter((item) => item.id !== removingId),
            };
          case "specialties":
            return {
              ...current,
              specialties: current.specialties.filter((item) => item.id !== removingId),
            };
          default:
            return current;
        }
      });
    }
    setSelectedId(null);
    setDirty(true);
    setMessage(null);
  };

  const renameStyle = (style: StyleDefinition, nextName: string) => {
    setDraft((current) => ({
      ...current,
      styles: current.styles.map((item) =>
        item.id === style.id ? { ...item, name: nextName } : item,
      ),
      styleActions: current.styleActions.map((action) =>
        style.actionIds.includes(action.id) ? { ...action, style: nextName } : action,
      ),
    }));
    setDirty(true);
    setMessage(null);
  };

  const changeActionStyle = (action: StyleActionCard, nextStyle: string) => {
    setDraft((current) => ({
      ...current,
      styleActions: current.styleActions.map((item) =>
        item.id === action.id ? { ...item, style: nextStyle } : item,
      ),
      styles: current.styles.map((style) => {
        const has = style.actionIds.includes(action.id);
        const shouldHave = style.name === nextStyle;
        if (has && !shouldHave) {
          return {
            ...style,
            actionIds: style.actionIds.filter((id) => id !== action.id),
          };
        }
        if (!has && shouldHave) {
          return { ...style, actionIds: [...style.actionIds, action.id] };
        }
        return style;
      }),
    }));
    setDirty(true);
    setMessage(null);
  };

  const addStyleAction = (style: StyleDefinition) => {
    const id = tempId();
    const count = style.actionIds.length;
    const cost = [5, 10, 15, 20, 25][count] ?? Math.max(5, count * 5 + 5);
    const entry: StyleActionCard = {
      id,
      kind: "styleAction",
      name: "",
      style: style.name,
      cost,
      effect: "",
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
    setDraft((current) => ({
      ...current,
      styleActions: [...current.styleActions, entry],
      styles: current.styles.map((item) =>
        item.id === style.id ? { ...item, actionIds: [...item.actionIds, id] } : item,
      ),
    }));
    setDirty(true);
    setMessage(null);
  };

  const removeStyleAction = (style: StyleDefinition, actionId: string) => {
    setDraft((current) => ({
      ...current,
      styleActions: current.styleActions.filter((action) => action.id !== actionId),
      styles: current.styles.map((item) =>
        item.id === style.id
          ? { ...item, actionIds: item.actionIds.filter((id) => id !== actionId) }
          : item,
      ),
    }));
    setDirty(true);
    setMessage(null);
  };

  const save = async () => {
    if (!editable || saving) return;
    const selectedIndex = Math.max(
      0,
      currentItems.findIndex((item) => item.id === activeId),
    );
    let finalized: HiddenResources;
    try {
      finalized = finalizeHiddenResources(draft);
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof Error ? error.message : "校验失败",
      });
      return;
    }
    setSaving(true);
    const result = await saveLocalHiddenResources(finalized);
    setSaving(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error ?? "保存失败" });
      return;
    }
    const saved = result.resources ?? finalized;
    setDraft(saved);
    setDirty(false);
    const savedItems = itemsOfField(saved, meta.field);
    setSelectedId(savedItems[selectedIndex]?.id ?? savedItems[0]?.id ?? null);
    onSaved(saved);
    setMessage({ ok: true, text: "已保存到 content/hidden-resources.json" });
  };

  const reload = async () => {
    if (!editable) return;
    const loaded = await loadLocalHiddenResources();
    if (!loaded) {
      setMessage({ ok: false, text: "读取失败" });
      return;
    }
    setDraft(loaded);
    setDirty(false);
    setSelectedId(null);
    onSaved(loaded);
    setMessage({ ok: true, text: "已重新读取" });
  };

  function renderMartialForm(card: MartialCard) {
    return (
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="block min-w-0 flex-1 text-xs font-medium text-ink">
            名称
            <Input
              value={card.name}
              className={INPUT_CLASS}
              onChange={(event) => patch("martial", card.id, { name: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-32">
            消耗
            <Input
              value={card.cost}
              placeholder="例如：无"
              className={INPUT_CLASS}
              onChange={(event) => patch("martial", card.id, { cost: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-32">
            目标
            <Input
              value={card.target}
              placeholder="例如：单一"
              className={INPUT_CLASS}
              onChange={(event) => patch("martial", card.id, { target: event.target.value })}
            />
          </label>
          <div className="flex h-9 flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-ink sm:shrink-0">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={card.secret}
                className="accent-ink"
                onChange={(event) =>
                  patch("martial", card.id, { secret: event.target.checked })
                }
              />
              秘传
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={card.support}
                className="accent-ink"
                onChange={(event) =>
                  patch("martial", card.id, { support: event.target.checked })
                }
              />
              灵能辅助
            </label>
          </div>
        </div>
        <label className="block text-xs font-medium text-ink">
          效果
          <Textarea
            value={card.effect}
            rows={5}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("martial", card.id, { effect: event.target.value })}
          />
        </label>
        <label className="block text-xs font-medium text-ink">
          风味描述
          <Textarea
            value={card.flavor ?? ""}
            rows={3}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("martial", card.id, { flavor: event.target.value })}
          />
        </label>
      </div>
    );
  }

  function renderSpellForm(card: SpellCard) {
    return (
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="block min-w-0 flex-1 text-xs font-medium text-ink sm:min-w-[150px]">
            名称
            <Input
              value={card.name}
              className={INPUT_CLASS}
              onChange={(event) => patch("spells", card.id, { name: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-24">
            类别
            <Input
              value={card.category}
              placeholder="例如：理术"
              className={INPUT_CLASS}
              onChange={(event) => patch("spells", card.id, { category: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-28">
            类型
            <Input
              value={card.type}
              placeholder="例如：效果术法"
              className={INPUT_CLASS}
              onChange={(event) => patch("spells", card.id, { type: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-36">
            消耗
            <Input
              value={card.cost}
              placeholder="例如：2 点灵力值"
              className={INPUT_CLASS}
              onChange={(event) => patch("spells", card.id, { cost: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-28">
            目标
            <Input
              value={card.target}
              placeholder="例如：自身"
              className={INPUT_CLASS}
              onChange={(event) => patch("spells", card.id, { target: event.target.value })}
            />
          </label>
          <label className="flex h-9 items-center gap-1.5 text-xs font-medium text-ink sm:shrink-0">
            <input
              type="checkbox"
              checked={card.secret}
              className="accent-ink"
              onChange={(event) => patch("spells", card.id, { secret: event.target.checked })}
            />
            秘传
          </label>
        </div>
        <label className="block text-xs font-medium text-ink">
          效果
          <Textarea
            value={card.effect}
            rows={5}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("spells", card.id, { effect: event.target.value })}
          />
        </label>
        <label className="block text-xs font-medium text-ink">
          风味描述
          <Textarea
            value={card.flavor ?? ""}
            rows={3}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("spells", card.id, { flavor: event.target.value })}
          />
        </label>
      </div>
    );
  }

  function renderStyleActionForm(action: StyleActionCard) {
    const known = styleOptions.includes(action.style);
    const showCustom = customStyle || !known;
    return (
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-start">
          <label className="block min-w-0 flex-1 text-xs font-medium text-ink">
            名称
            <Input
              value={action.name}
              className={INPUT_CLASS}
              onChange={(event) => patch("styleActions", action.id, { name: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-24">
            时髦值
            <Input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={action.cost}
              className="mt-1 h-9 border-zinc-500 bg-white text-sm tabular-nums text-ink md:text-sm"
              onChange={(event) =>
                patch("styleActions", action.id, {
                  cost: Math.max(0, Math.round(Number(event.target.value) || 0)),
                })
              }
            />
          </label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="block sm:w-56">
            <span className="block text-xs font-medium text-ink">所属风格</span>
            <Select
              value={showCustom ? "__new__" : action.style}
              onValueChange={(value) => {
                if (value === "__new__") {
                  setCustomStyle(true);
                  changeActionStyle(action, "");
                } else {
                  setCustomStyle(false);
                  changeActionStyle(action, value);
                }
              }}
            >
              <SelectTrigger className="mt-1 h-9 border-zinc-500 bg-white text-sm text-ink">
                <SelectValue placeholder="选择风格" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {styleOptions.map((name) => (
                  <SelectItem key={name} value={name} className="text-sm">
                    {name}
                  </SelectItem>
                ))}
                <SelectItem value="__new__" className="text-sm">
                  新建风格…
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {showCustom ? (
            <label className="block min-w-0 flex-1 text-xs font-medium text-ink">
              新风格名称
              <Input
                value={action.style}
                placeholder="填写后会生成对应的隐藏时髦风格"
                className={INPUT_CLASS}
                onChange={(event) => changeActionStyle(action, event.target.value)}
              />
            </label>
          ) : null}
        </div>
        <label className="block text-xs font-medium text-ink">
          效果
          <Textarea
            value={action.effect}
            rows={5}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("styleActions", action.id, { effect: event.target.value })}
          />
        </label>
      </div>
    );
  }

  function renderStyleForm(style: StyleDefinition) {
    const rows = style.actionIds
      .map((actionId) => draft.styleActions.find((action) => action.id === actionId))
      .filter((action): action is StyleActionCard => Boolean(action));
    return (
      <div className="space-y-3">
        <label className="block text-xs font-medium text-ink">
          风格名称
          <Input
            value={style.name}
            placeholder="例如：深海猎人"
            className={INPUT_CLASS}
            onChange={(event) => renameStyle(style, event.target.value)}
          />
        </label>
        <div>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-ink">时髦动作（{rows.length}）</h4>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 border-zinc-500 bg-white px-2 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink"
              onClick={() => addStyleAction(style)}
            >
              <Plus className="h-3 w-3" />
              添加动作
            </Button>
          </div>
          <div className="mt-2 space-y-2">
            {rows.length === 0 ? (
              <p className="text-xs text-ink-muted">还没有动作</p>
            ) : (
              rows.map((action, index) => (
                <div
                  key={action.id}
                  className="rounded-md border border-paper-line-hover bg-paper p-2.5"
                >
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="block min-w-0 flex-1 text-xs font-medium text-ink">
                      动作 {index + 1} 名称
                      <Input
                        value={action.name}
                        className={INPUT_CLASS}
                        onChange={(event) =>
                          patch("styleActions", action.id, { name: event.target.value })
                        }
                      />
                    </label>
                    <label className="block w-24 text-xs font-medium text-ink">
                      时髦值
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={action.cost}
                        className="mt-1 h-9 border-zinc-500 bg-white text-sm tabular-nums text-ink md:text-sm"
                        onChange={(event) =>
                          patch("styleActions", action.id, {
                            cost: Math.max(0, Math.round(Number(event.target.value) || 0)),
                          })
                        }
                      />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 border-zinc-500 bg-white px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-700"
                      onClick={() => removeStyleAction(style, action.id)}
                    >
                      删除
                    </Button>
                  </div>
                  <label className="mt-2 block text-xs font-medium text-ink">
                    效果
                    <Textarea
                      value={action.effect}
                      rows={3}
                      className={TEXTAREA_CLASS}
                      onChange={(event) =>
                        patch("styleActions", action.id, { effect: event.target.value })
                      }
                    />
                  </label>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderUltimateForm(card: UltimateCard) {
    return (
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="block min-w-0 flex-1 text-xs font-medium text-ink">
            名称
            <Input
              value={card.name}
              className={INPUT_CLASS}
              onChange={(event) => patch("ultimates", card.id, { name: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-28">
            档位
            <Select
              value={String(card.tier)}
              onValueChange={(value) =>
                patch("ultimates", card.id, { tier: value === "2" ? 2 : 1 })
              }
            >
              <SelectTrigger className="mt-1 h-9 border-zinc-500 bg-white text-sm text-ink">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1" className="text-sm">
                  一挡
                </SelectItem>
                <SelectItem value="2" className="text-sm">
                  二挡
                </SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="block text-xs font-medium text-ink sm:w-28">
            对应魂魄
            <Input
              value={card.soul}
              placeholder="例如：尸狗魄"
              className={INPUT_CLASS}
              onChange={(event) => patch("ultimates", card.id, { soul: event.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-ink sm:w-28">
            类型
            <Input
              value={card.domain}
              placeholder="例如：警觉"
              className={INPUT_CLASS}
              onChange={(event) => patch("ultimates", card.id, { domain: event.target.value })}
            />
          </label>
        </div>
        <label className="block text-xs font-medium text-ink">
          描述
          <Textarea
            value={card.description}
            rows={4}
            className={TEXTAREA_CLASS}
            onChange={(event) =>
              patch("ultimates", card.id, { description: event.target.value })
            }
          />
        </label>
        <label className="block text-xs font-medium text-ink">
          效果
          <Textarea
            value={card.effect}
            rows={4}
            className={TEXTAREA_CLASS}
            onChange={(event) => patch("ultimates", card.id, { effect: event.target.value })}
          />
        </label>
      </div>
    );
  }

  function renderSpecialtyForm(card: SpecialtyCard) {
    return (
      <div className="space-y-3">
        <label className="block text-xs font-medium text-ink">
          名称
          <Input
            value={card.name}
            className={INPUT_CLASS}
            onChange={(event) => patch("specialties", card.id, { name: event.target.value })}
          />
        </label>
        <label className="block text-xs font-medium text-ink">
          描述
          <Textarea
            value={card.description}
            rows={6}
            className={TEXTAREA_CLASS}
            onChange={(event) =>
              patch("specialties", card.id, { description: event.target.value })
            }
          />
        </label>
      </div>
    );
  }

  function renderForm(item: HiddenItem) {
    switch (item.kind) {
      case "martial":
        return renderMartialForm(item);
      case "spell":
        return renderSpellForm(item);
      case "styleAction":
        return renderStyleActionForm(item);
      case "style":
        return renderStyleForm(item);
      case "ultimate":
        return renderUltimateForm(item);
      case "specialty":
        return renderSpecialtyForm(item);
    }
  }

  return (
    <div className="rounded-md border border-paper-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line px-3.5 py-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-sm font-semibold">隐藏资源</h2>
          <span className="text-xs tabular-nums text-ink-muted">{totalCount} 条</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={OUTLINE_BUTTON_CLASS}
            disabled={!editable}
            onClick={reload}
          >
            重新读取
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={OUTLINE_BUTTON_CLASS}
            disabled={!editable}
            onClick={addEntry}
          >
            <Plus />
            新增{meta.label}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 bg-ink px-3.5 text-xs text-white hover:bg-ink-soft"
            disabled={!editable || !dirty || saving}
            onClick={save}
          >
            <Save />
            {saving ? "保存中" : "保存资源"}
          </Button>
        </div>
      </div>

      {!editable ? (
        <p className="border-b border-paper-line px-3.5 py-2 text-xs text-ink-muted">
          线上只读；本地运行 npm run dev 后可编辑并写入 content/hidden-resources.json
        </p>
      ) : message ? (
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

      <div className="grid gap-4 p-3.5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-paper-line">
            {KIND_META.map((entry) => (
              <button
                key={entry.kind}
                type="button"
                aria-pressed={kind === entry.kind}
                className={cn(
                  "px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
                  kind === entry.kind
                    ? "bg-ink text-white"
                    : "bg-white text-ink-soft hover:bg-paper-hover",
                )}
                onClick={() => switchKind(entry.kind)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <Input
            value={query}
            aria-label="搜索隐藏资源"
            placeholder={`搜索${meta.label}名称或内容`}
            className="mt-2 h-8 border-zinc-300 bg-white text-xs placeholder:text-ink-muted md:text-xs"
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="mt-2 max-h-[56vh] overflow-y-auto rounded-md border border-paper-line p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-ink-muted">
                没有匹配的{meta.label}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1">
                {filtered.map((item) => {
                  const active = item.id === activeId;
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
                          {item.name.trim() || `未命名${meta.label}`}
                        </span>
                        <span className="shrink-0 truncate text-[11px] text-ink-soft sm:text-xs">
                          {itemBadge(item)}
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
            <fieldset
              disabled={!editable}
              className="min-w-0 space-y-3 rounded-md border border-paper-line-hover bg-paper-tint p-3"
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-paper-line-hover pb-2">
                <h3 className="text-sm font-semibold text-ink">编辑{meta.label}</h3>
                <span className="truncate text-xs text-ink-muted">
                  {selected.name.trim() || `未命名${meta.label}`}
                </span>
              </div>
              {renderForm(selected)}
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 border-zinc-500 bg-white px-2.5 text-xs text-red-700 hover:bg-red-50 hover:text-red-700"
                  onClick={removeEntry}
                >
                  删除该{meta.label}
                </Button>
              </div>
            </fieldset>
          ) : (
            <div className="flex min-h-[160px] items-center justify-center rounded-md border border-paper-line bg-paper-tint px-4 text-xs text-ink-muted">
              选择左侧条目进行编辑，或点击「新增{meta.label}」
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
