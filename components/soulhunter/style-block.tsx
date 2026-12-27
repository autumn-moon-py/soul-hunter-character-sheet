"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EXPANSION_NAMES, catalog } from "@/src/content";
import { derive } from "@/src/rules/derive";
import { applyPurchasedStyleActions, universalStyleActions } from "@/src/rules/quotas";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { cn } from "@/lib/utils";
import { Block, Line } from "./paper-kit";

const STYLE_EXCLUDED = new Set(["通用"]);
const STYLE_COSTS = [5, 10, 15, 20, 25] as const;

function styleExpansionLabel(style: {
  expansion?: string | null;
  sourceExpansion?: string | null;
}): string | null {
  const id = style.sourceExpansion ?? style.expansion;
  return id ? (EXPANSION_NAMES[id] ?? id) : null;
}

export function StyleBlock() {
  const character = useCharacterStore((state) => state.character);
  const setStyle = useCharacterStore((state) => state.setStyle);
  const setCombinedStyle = useCharacterStore((state) => state.setCombinedStyle);
  const derived = useMemo(() => derive(character), [character]);
  const [editing, setEditing] = useState(false);

  // DH 授予的风格只保留当前已选中的那一项用于展示，不向玩家开放其他隐藏风格
  const currentStyleIds = new Set([
    ...(character.style.styleId ? [character.style.styleId] : []),
    ...(character.style.styleIds ?? []),
  ]);
  const styleOptions = catalog.styles.filter(
    (style) =>
      !STYLE_EXCLUDED.has(style.name) &&
      (!style.expansion || character.expansions.includes(style.expansion)) &&
      (!style.dhOnly || currentStyleIds.has(style.id)),
  );
  const mode = character.style.mode ?? "preset";
  const selectedStyleIds = character.style.styleIds ?? [];
  const selectedStyles = styleOptions.filter((style) => selectedStyleIds.includes(style.id));
  const presetStyle = character.style.styleId
    ? styleOptions.find((style) => style.id === character.style.styleId)
    : undefined;
  const activeStyles = mode === "combined" ? selectedStyles : presetStyle ? [presetStyle] : [];
  const styleNotes = activeStyles.filter((style) => style.description?.trim());
  const showEditor = editing || selectedStyleIds.length === 0;
  const universalActionIds = universalStyleActions(catalog, character.expansions);
  const universalActions = universalActionIds.flatMap((id) => {
    const card = catalog.byId.get(id);
    return card && card.kind === "styleAction" ? [card] : [];
  });
  const actions = character.style.actionIds
    .flatMap((id) => {
      const card = catalog.byId.get(id);
      return card && card.kind === "styleAction" ? [card] : [];
    })
    // 无论存档里的录入顺序如何，展示时按时髦值升序排列（5 → 50）
    .sort((a, b) => a.cost - b.cost);

  const purchasedActionIds = character.style.purchasedActionIds ?? [];

  const rebuildActionIds = (styleIds: string[]) => {
    if (styleIds.length === 0) return [];
    const styles = catalog.styles.filter((style) => styleIds.includes(style.id));
    const selected = STYLE_COSTS.flatMap((cost) => {
      const current = character.style.actionIds.find((id) => {
        const action = catalog.byId.get(id);
        return (
          action?.kind === "styleAction" &&
          action.cost === cost &&
          action.style !== "通用" &&
          styles.some((style) => style.actionIds.includes(id))
        );
      });
      if (current) return [current];
      const candidate = catalog.styleActions.find(
        (action) =>
          action.style !== "通用" &&
          action.cost === cost &&
          styles.some((style) => style.actionIds.includes(action.id)),
      );
      return candidate ? [candidate.id] : [];
    });
    return applyPurchasedStyleActions(
      catalog,
      [...selected, ...universalActions.map((action) => action.id)],
      purchasedActionIds,
    );
  };

  const toggleCombined = (checked: boolean) => {
    if (!checked) {
      setStyle(character.style.styleId ?? "");
      setEditing(false);
      return;
    }
    setCombinedStyle({
      name: "组合风格",
      styleIds: [],
      actionIds: [],
    });
    setEditing(true);
  };

  const toggleStyle = (styleId: string) => {
    setEditing(true);
    const next = selectedStyleIds.includes(styleId)
      ? selectedStyleIds.filter((id) => id !== styleId)
      : [...selectedStyleIds, styleId];
    setCombinedStyle({
      name: character.style.name ?? "组合风格",
      styleIds: next,
      actionIds: rebuildActionIds(next),
    });
  };

  const setCostAction = (cost: number, actionId: string) => {
    const universalIds = character.style.actionIds.filter((id) => {
      const action = catalog.byId.get(id);
      return action?.kind === "styleAction" && universalActionIds.includes(id);
    });
    const others = character.style.actionIds.filter((id) => {
      const action = catalog.byId.get(id);
      return action?.kind === "styleAction" && action.style !== "通用" && action.cost !== cost;
    });
    setCombinedStyle({
      name: character.style.name ?? "组合风格",
      styleIds: selectedStyleIds,
      actionIds: [...others, actionId, ...universalIds],
    });
  };

  const actionList = (
    <div className="space-y-1">
      {actions.map((action) => (
        <div
          key={action.id}
          className="border-b border-dashed border-paper-line-faint pb-1 last:border-0 last:pb-0"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate text-pc-sm font-medium">{action.name}</span>
              {action.style === "通用" ? (
                <span className="shrink-0 rounded border border-paper-line px-1 text-pc-xs leading-4 text-ink-hint">
                  通用
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-pc-xs text-ink-hint">{action.cost} 时髦值</span>
          </div>
          <p className="whitespace-pre-line text-pc-sm leading-snug text-ink-soft">
            {action.effect}
          </p>
        </div>
      ))}
    </div>
  );

  return (
    <Block
      title="时髦动作"
      meta={
        <span className="tabular-nums">
          {character.style.actionIds.length} / {derived.quotas.styleActions}
        </span>
      }
    >
      <div className="mb-1.5 flex items-center justify-between">
        <div className="inline-flex overflow-hidden rounded border border-paper-line">
          <button
            type="button"
            className={cn(
              "px-2 py-0.5 text-pc-xs",
              mode !== "combined" ? "bg-ink text-white" : "bg-white text-ink-soft",
            )}
            onClick={() => mode === "combined" && toggleCombined(false)}
          >
            单一风格
          </button>
          <button
            type="button"
            className={cn(
              "px-2 py-0.5 text-pc-xs",
              mode === "combined" ? "bg-ink text-white" : "bg-white text-ink-soft",
            )}
            onClick={() => mode !== "combined" && toggleCombined(true)}
          >
            组合使用
          </button>
        </div>
        {mode === "combined" ? (
          <div className="flex items-center gap-1.5">
            <span className="text-pc-xs text-ink-hint">
              已选 {selectedStyleIds.length} 个风格
            </span>
            {selectedStyleIds.length > 0 ? (
              <button
                type="button"
                className="rounded border border-paper-line px-1.5 py-0.5 text-pc-xs text-ink-soft transition-colors hover:bg-paper-hover"
                onClick={() => setEditing((value) => !value)}
              >
                {showEditor ? "完成" : "编辑"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {styleNotes.length > 0 ? (
        <div className="mb-1.5 space-y-1 rounded border border-dashed border-paper-line bg-paper-hover px-1.5 py-1 text-pc-xs leading-snug text-ink-soft">
          {styleNotes.map((style) => (
            <p key={style.id}>
              {mode === "combined" ? (
                <span className="font-semibold">{style.name} · </span>
              ) : null}
              {style.description}
            </p>
          ))}
        </div>
      ) : null}

      {mode === "combined" ? (
        showEditor ? (
          <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Line label="名称">
              <Input
                value={character.style.name ?? ""}
                onChange={(event) =>
                  setCombinedStyle({
                    name: event.target.value,
                    styleIds: selectedStyleIds,
                    actionIds: character.style.actionIds,
                  })
                }
              />
            </Line>

            <div>
              <div className="text-pc-xs text-ink-hint">选择风格</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {styleOptions.map((style) => {
                  const active = selectedStyleIds.includes(style.id);
                  const label = styleExpansionLabel(style);
                  return (
                    <button
                      key={style.id}
                      type="button"
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-pc-xs transition-colors",
                        active
                          ? "border-ink bg-ink text-white"
                          : "border-paper-line bg-paper-hover text-ink-soft hover:border-paper-line-hover",
                      )}
                      onClick={() => toggleStyle(style.id)}
                    >
                      {style.name}
                      {label ? (
                        <span className={cn("ml-1", active ? "text-white/70" : "text-ink-hint")}>
                          {label}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedStyleIds.length === 0 ? (
              <p className="rounded border border-dashed border-paper-line px-2 py-3 text-center text-pc-xs text-ink-hint">
                尚未选择风格。先选择一个或多个风格，再为每档消耗选择动作。
              </p>
            ) : (
              <div className="space-y-0.5">
              {STYLE_COSTS.map((cost) => {
                const currentId = character.style.actionIds.find((id) => {
                  const action = catalog.byId.get(id);
                  return (
                    action?.kind === "styleAction" &&
                    action.cost === cost &&
                    action.style !== "通用"
                  );
                });
                const purchasedAtCost = catalog.styleActions.find(
                  (action) =>
                    action.style !== "通用" &&
                    action.cost === cost &&
                    purchasedActionIds.includes(action.id),
                );
                const baseOptions = catalog.styleActions.filter(
                  (action) =>
                    action.style !== "通用" &&
                    action.cost === cost &&
                    selectedStyles.some((style) => style.actionIds.includes(action.id)),
                );
                const options =
                  purchasedAtCost && !baseOptions.some((action) => action.id === purchasedAtCost.id)
                    ? [purchasedAtCost, ...baseOptions]
                    : baseOptions;
                return (
                  <div key={cost} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-pc-xs text-ink-muted">{cost} 点</span>
                    <Select
                      value={currentId ?? ""}
                      onValueChange={(value) => setCostAction(cost, value)}
                      disabled={Boolean(purchasedAtCost)}
                    >
                      <SelectTrigger className="h-6 text-pc-sm">
                        <SelectValue placeholder="选择动作" />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((action) => (
                          <SelectItem key={action.id} value={action.id}>
                            {action.style} · {action.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
              </div>
            )}
          </div>

          <div>
            {selectedStyleIds.length === 0 ? (
              <p className="flex min-h-[96px] items-center justify-center rounded border border-dashed border-paper-line px-3 py-3 text-center text-pc-xs text-ink-hint">
                选择风格后，这里会显示可用动作和效果。
              </p>
            ) : (
              actionList
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <span className="text-pc-sm font-semibold">
              {character.style.name?.trim() || "组合风格"}
            </span>
            <span className="text-pc-xs text-ink-hint">
              {selectedStyles.map((style) => style.name).join(" + ")}
            </span>
          </div>
          {actionList}
        </div>
      )
    ) : (
      <>
        <Select
            value={character.style.styleId ?? ""}
            onValueChange={(value) => setStyle(value === "none" ? "" : value)}
          >
            <SelectTrigger className="h-6 text-pc-sm">
              <SelectValue placeholder="选择风格" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none" className="text-ink-hint">
                不选择
              </SelectItem>
              {styleOptions.map((style) => {
                const label = styleExpansionLabel(style);
                return (
                  <SelectItem key={style.id} value={style.id}>
                    {style.name}
                    {label ? (
                      <span className="ml-1 text-xs text-muted-foreground">{label}</span>
                    ) : null}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <div className="mt-1.5">{actionList}</div>
        </>
      )}
    </Block>
  );
}
