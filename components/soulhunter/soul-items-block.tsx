"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ZONE_LABELS } from "@/src/content/soul-items";
import { MAX_SOUL_ITEMS } from "@/src/rules/items";
import type { SoulHunterItem } from "@/src/types";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { cn } from "@/lib/utils";
import { Block } from "./paper-kit";

interface ItemDraft {
  name: string;
  description: string;
  effect: string;
}

const EMPTY_DRAFT: ItemDraft = {
  name: "",
  description: "",
  effect: "",
};

export function SoulItemsBlock({ className }: { className?: string }) {
  const character = useCharacterStore((state) => state.character);
  const addItem = useCharacterStore((state) => state.addItem);
  const updateItem = useCharacterStore((state) => state.updateItem);
  const removeItem = useCharacterStore((state) => state.removeItem);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<ItemDraft>(EMPTY_DRAFT);

  const items = character.items ?? [];
  const full = items.length >= MAX_SOUL_ITEMS;

  const openCreate = () => {
    if (full) return;
    setEditingId(undefined);
    setDraft(EMPTY_DRAFT);
    setDialogOpen(true);
  };

  const openEdit = (item: SoulHunterItem) => {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      description: item.description,
      effect: item.effect,
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingId(undefined);
  };

  const canSave = Boolean(draft.name.trim() && draft.effect.trim());

  const saveDraft = () => {
    if (!canSave) return;
    const payload = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      effect: draft.effect.trim(),
    };
    if (editingId) updateItem(editingId, payload);
    else addItem(payload);
    closeDialog();
  };

  const deleteDraft = () => {
    if (!editingId) return;
    removeItem(editingId);
    closeDialog();
  };

  return (
    <Block
      title="狩魂道具"
      meta={
        <span className="tabular-nums">
          {items.length} / {MAX_SOUL_ITEMS}
        </span>
      }
      className={cn("soul-items-block flex min-h-0 flex-1 flex-col", className)}
      bodyClassName="flex min-h-0 flex-1 flex-col"
    >
      <div data-export-hide className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        <div className="flex flex-wrap content-start gap-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              title="点击编辑"
              className="inline-flex max-w-full items-center rounded border border-paper-line bg-white/60 px-1.5 py-1 text-left text-pc-lg text-ink-soft transition-colors hover:bg-paper-hover"
              onClick={() => openEdit(item)}
            >
              <span className="truncate">{item.name}</span>
              {item.zone ? (
                <span className="ml-1 shrink-0 text-pc-xs text-ink-hint">
                  {ZONE_LABELS[item.zone]}
                </span>
              ) : null}
              {item.fixed ? (
                <span className="ml-1 shrink-0 text-pc-xs text-ink-hint">已固化</span>
              ) : null}
            </button>
          ))}
          <button
            type="button"
            disabled={full}
            className="inline-flex max-w-full shrink-0 items-center rounded border border-dashed border-paper-line px-1.5 py-1 text-pc-lg text-ink-hint transition-colors hover:border-paper-line-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-paper-line disabled:hover:text-ink-hint"
            onClick={openCreate}
          >
            {full ? `已达 ${MAX_SOUL_ITEMS} 个上限` : "+ 新增物品"}
          </button>
        </div>
      </div>

      {/* 导出 HTML 时把此区域展示为完整物品信息，编辑态隐藏 */}
      <div className="soul-items-detail">
        {items.length === 0 ? (
          <p className="text-pc-xs text-ink-hint">暂无狩魂道具</p>
        ) : (
          items.map((item) => (
            <article
              key={item.id}
              className="rounded border border-paper-line bg-white/60 p-1.5"
            >
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <div className="text-pc-sm font-semibold leading-snug">{item.name}</div>
                {item.zone ? (
                  <span className="text-pc-xs text-ink-hint">{ZONE_LABELS[item.zone]}</span>
                ) : null}
                {item.fixed ? <span className="text-pc-xs text-ink-hint">已固化</span> : null}
              </div>
              {item.description.trim() ? (
                <div className="mt-1">
                  <div className="text-pc-xs font-medium text-ink-hint">物品描述</div>
                  <p className="whitespace-pre-line text-pc-sm leading-snug text-ink-soft">
                    {item.description}
                  </p>
                </div>
              ) : null}
              <div className="mt-1">
                <div className="text-pc-xs font-medium text-ink-hint">效果描述</div>
                <p className="whitespace-pre-line text-pc-sm leading-snug text-ink-soft">
                  {item.effect}
                </p>
              </div>
            </article>
          ))
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(next) => !next && closeDialog()}>
        <DialogContent className="dialog-surface grid max-h-[88vh] w-[min(520px,calc(100vw-1rem))] grid-cols-1 gap-0 overflow-y-auto p-0">
          <DialogHeader className="border-b px-5 py-3">
            <DialogTitle className="text-base">
              {editingId ? "编辑物品" : "新增物品"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 px-5 py-4">
            <div>
              <div className="mb-1 text-xs text-muted-foreground">物品名称</div>
              <Input
                autoFocus
                value={draft.name}
                className="h-9"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
              />
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">物品描述</div>
              <Textarea
                value={draft.description}
                rows={3}
                placeholder="可留空"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, description: event.target.value }))
                }
              />
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">效果描述</div>
              <Textarea
                value={draft.effect}
                rows={3}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, effect: event.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
            {editingId ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mr-auto text-destructive hover:text-destructive"
                onClick={deleteDraft}
              >
                删除
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={closeDialog}>
              取消
            </Button>
            <Button type="button" size="sm" disabled={!canSave} onClick={saveDraft}>
              保存
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Block>
  );
}
