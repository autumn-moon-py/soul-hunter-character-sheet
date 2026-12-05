"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EDGE_RUNNER_EXPANSION_ID, NETRUNNER_SPECIALTY_ID } from "@/src/content";
import { CYBERWARE_CATEGORIES, cyberwareSlotUsed } from "@/src/rules/cyberware";
import { derive } from "@/src/rules/derive";
import type { CyberwareCategory, CyberwareItem } from "@/src/types";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { cn } from "@/lib/utils";
import { Block } from "./paper-kit";

interface CyberwareDraft {
  name: string;
  slots: 1 | 2;
  categories: CyberwareCategory[];
  description: string;
  broken: boolean;
}

const EMPTY_DRAFT: CyberwareDraft = {
  name: "",
  slots: 1,
  categories: [],
  description: "",
  broken: false,
};

function typeLabel(slots: 1 | 2): string {
  return slots === 2 ? "强化义体" : "普通义体";
}

function CyberwareCard({
  item,
  onEdit,
  onRemove,
}: {
  item: CyberwareItem;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const long = item.description.length > 48;

  return (
    <article className="group rounded border border-paper-line p-1">
      <div className="flex items-start justify-between gap-1">
        <span className="min-w-0 text-pc-md font-medium leading-tight">
          {item.name || "未命名义体"}
        </span>
        <span className="hidden shrink-0 items-center gap-1 group-hover:flex">
          <button
            type="button"
            data-export-hide
            className="text-pc-xs text-ink-hint hover:text-ink"
            onClick={onEdit}
          >
            编辑
          </button>
          <button
            type="button"
            data-export-hide
            aria-label={`移除义体${item.name || ""}`}
            className="text-ink-hint hover:text-destructive"
            onClick={onRemove}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2 text-pc-xs text-ink-muted">
        <span className="min-w-0">
          {typeLabel(item.slots)}
          {item.categories.length > 0 ? ` · ${item.categories.join("、")}` : ""}
          {item.broken ? <span className="ml-1 text-destructive">已烧毁</span> : null}
        </span>
        {long ? (
          <button
            type="button"
            data-export-expand
            data-export-label
            className="shrink-0 text-ink-hint hover:text-ink-soft"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "收起" : "展开"}
          </button>
        ) : null}
      </div>

      {item.description ? (
        <p
          data-export-collapsible
          data-export-clamp="line-clamp-2"
          className={cn(
            "mt-0.5 whitespace-pre-line text-pc-sm leading-snug text-ink-soft",
            long && !expanded && "line-clamp-2",
          )}
        >
          {item.description}
        </p>
      ) : null}
    </article>
  );
}

/** 网行者附赠的网络接入仓：固定展示，不占插槽，不参与编辑 */
function NetworkAccessCard() {
  return (
    <article className="rounded border border-paper-line p-1">
      <div className="flex items-start justify-between gap-1">
        <span className="min-w-0 text-pc-md font-medium leading-tight">网络接入仓</span>
        <span className="shrink-0 text-pc-xs text-ink-hint">网行者附赠</span>
      </div>
      <div className="text-pc-xs text-ink-muted">网络</div>
      <p className="mt-0.5 whitespace-pre-line text-pc-sm leading-snug text-ink-soft">
        插在神经端口上的赛博碟板，网行者用它接入网络、上传快速破解与执行网络漫游。
      </p>
    </article>
  );
}

export function CyberwareBlock() {
  const character = useCharacterStore((state) => state.character);
  const addCyberware = useCharacterStore((state) => state.addCyberware);
  const updateCyberware = useCharacterStore((state) => state.updateCyberware);
  const removeCyberware = useCharacterStore((state) => state.removeCyberware);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<CyberwareDraft>(EMPTY_DRAFT);

  const runnerEnabled = character.expansions.includes(EDGE_RUNNER_EXPANSION_ID);
  if (!runnerEnabled) return null;

  const netrunner = character.selections.specialtyIds.includes(NETRUNNER_SPECIALTY_ID);
  const derived = derive(character);
  const items = character.cyberware ?? [];
  const used = cyberwareSlotUsed(items);
  const max = derived.cyberwareSlotsMax;
  const overflow = used > max;
  const remaining = Math.max(0, max - used);
  // 编辑时把该义体已占的槽位先还回去，避免误判为无法强化
  const editingItem = editingId ? items.find((item) => item.id === editingId) : undefined;
  const draftSlotBudget = max - used + (editingItem?.slots ?? 0);

  const openCreate = () => {
    setEditingId(undefined);
    setDraft(EMPTY_DRAFT);
    setDialogOpen(true);
  };

  const openEdit = (item: CyberwareItem) => {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      slots: item.slots,
      categories: item.categories.slice(0, item.slots === 2 ? 2 : 1),
      description: item.description,
      broken: item.broken === true,
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingId(undefined);
  };

  const saveDraft = () => {
    if (!draft.name.trim()) return;
    if (editingId) {
      updateCyberware(editingId, draft);
    } else {
      addCyberware(draft);
    }
    closeDialog();
  };

  // 普通义体 1 个适用类别，强化义体 2 个
  const updateDraftSlots = (slots: 1 | 2) => {
    setDraft((current) => ({
      ...current,
      slots,
      categories: slots === 1 ? current.categories.slice(0, 1) : current.categories,
    }));
  };

  const setDraftCategory = (index: 0 | 1, value: string) => {
    setDraft((current) => {
      const limit = current.slots === 2 ? 2 : 1;
      const next: Array<CyberwareCategory | undefined> = [
        current.categories[0],
        limit === 2 ? current.categories[1] : undefined,
      ];
      next[index] = value === "none" ? undefined : (value as CyberwareCategory);
      if (next[1] === next[0]) next[1] = undefined;
      return {
        ...current,
        categories: next.filter((entry): entry is CyberwareCategory => Boolean(entry)),
      };
    });
  };

  return (
    <Block
      title="义体"
      meta={
        <span className={cn("tabular-nums", overflow && "text-destructive")}>
          {used} / {max}
        </span>
      }
    >
      <div className="space-y-1">
        {netrunner ? <NetworkAccessCard /> : null}

        {items.map((item) => (
          <CyberwareCard
            key={item.id}
            item={item}
            onEdit={() => openEdit(item)}
            onRemove={() => removeCyberware(item.id)}
          />
        ))}

        {!netrunner ? (
          <div className="rounded border border-dashed border-paper-line px-1.5 py-1 text-pc-xs leading-snug text-ink-hint">
            在「专长」中选择「网行者」后，可用快速破解替代术法。
          </div>
        ) : null}

        {remaining > 0 ? (
          <button
            type="button"
            data-export-hide
            className="flex w-full items-center justify-center rounded border border-dashed border-paper-line py-1 text-pc-xs text-ink-hint transition-colors hover:border-paper-line-hover hover:text-ink"
            onClick={openCreate}
          >
            + 添加义体
          </button>
        ) : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(next) => !next && closeDialog()}>
        <DialogContent className="dialog-surface grid max-h-[88vh] w-[min(520px,calc(100vw-1rem))] grid-cols-1 gap-0 overflow-y-auto p-0">
          <DialogHeader className="border-b px-5 py-3">
            <DialogTitle className="text-base">
              {editingId ? "编辑义体" : "添加义体"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 px-5 py-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-full max-w-[120px]">
                <div className="mb-1 text-xs text-muted-foreground">名称</div>
                <Input
                  autoFocus
                  value={draft.name}
                  className="h-9"
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </div>
              <div className="w-[68px] shrink-0">
                <div className="mb-1 text-xs text-muted-foreground">类型</div>
                <Select
                  value={String(draft.slots)}
                  onValueChange={(value) => updateDraftSlots(value === "2" ? 2 : 1)}
                >
                  <SelectTrigger className="h-9 px-2 text-sm" aria-label="义体类型">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">普通</SelectItem>
                    <SelectItem value="2" disabled={draftSlotBudget < 2}>
                      强化
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-[112px] shrink-0">
                <div className="mb-1 text-xs text-muted-foreground">适用类别</div>
                <Select
                  value={draft.categories[0] ?? "none"}
                  onValueChange={(value) => setDraftCategory(0, value)}
                >
                  <SelectTrigger className="h-9 px-2 text-sm" aria-label="适用类别">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">未选</SelectItem>
                    {CYBERWARE_CATEGORIES.filter(
                      (category) => category !== draft.categories[1],
                    ).map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {draft.slots === 2 ? (
                <div className="w-[112px] shrink-0">
                  <div className="mb-1 text-xs text-muted-foreground">第二类别</div>
                  <Select
                    value={draft.categories[1] ?? "none"}
                    onValueChange={(value) => setDraftCategory(1, value)}
                    disabled={!draft.categories[0]}
                  >
                    <SelectTrigger className="h-9 px-2 text-sm" aria-label="第二适用类别">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">未选</SelectItem>
                      {CYBERWARE_CATEGORIES.filter(
                        (category) => category !== draft.categories[0],
                      ).map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">描述</div>
              <Textarea
                value={draft.description}
                rows={1}
                className="min-h-0"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, description: event.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t px-5 py-3">
            <Button type="button" variant="outline" size="sm" onClick={closeDialog}>
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!draft.name.trim() || draft.slots > draftSlotBudget}
              onClick={saveDraft}
            >
              保存
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Block>
  );
}
