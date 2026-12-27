"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { ZONE_LABELS } from "@/src/content/soul-items";
import {
  canPurchaseDhCard,
  canPurchaseDhStyleAction,
  dhCardReplacementTargets,
  tryPurchaseDhCard,
  tryPurchaseDhStyleAction,
  type DhCardReplacementTarget,
  type DhResult,
} from "@/src/rules/dh";
import { MAX_SOUL_ITEMS } from "@/src/rules/items";
import {
  dailyShelfSeed,
  loadShelfSeedState,
  localDateKey,
  nextShelfSeed,
  saveShelfSeedState,
  buildShelves,
  type ShelfSeedState,
} from "@/src/rules/shelf-seed";
import {
  addSoulItemBlockReason,
  tryAddSoulItem,
  tryRemoveSoulItem,
  type KnowledgeCandidate,
} from "@/src/rules/soul-items";
import type {
  SoulHunterCharacter,
  SoulHunterItem,
  SoulItemDefinition,
  SoulItemZone,
} from "@/src/types";
import { DhZoneTabs } from "./dh-zone-tabs";

type CardKnowledgeCandidate =
  | Extract<KnowledgeCandidate, { kind: "martial" }>
  | Extract<KnowledgeCandidate, { kind: "spell" }>;

type ShelfMenu =
  | { x: number; y: number; kind: "item"; item: SoulItemDefinition }
  | { x: number; y: number; kind: "knowledge"; candidate: KnowledgeCandidate }
  | {
      x: number;
      y: number;
      kind: "replace";
      candidate: CardKnowledgeCandidate;
      targets: DhCardReplacementTarget[];
    };

const MENU_WIDTH = 224;
const MENU_HEIGHT = 190;

function clampMenuPosition(x: number, y: number) {
  return {
    x: Math.max(8, Math.min(x, window.innerWidth - MENU_WIDTH - 8)),
    y: Math.max(8, Math.min(y, window.innerHeight - MENU_HEIGHT - 8)),
  };
}

const MENU_ITEM_CLASS =
  "block w-full rounded-sm px-2 py-1.5 text-left text-xs text-ink transition-colors hover:bg-paper-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent";

export function DhShelves({
  character,
  characterName,
  catalogItems,
  onChange,
  onMessage,
}: {
  character: SoulHunterCharacter;
  characterName: string;
  catalogItems: SoulItemDefinition[];
  onChange: (next: SoulHunterCharacter) => void;
  onMessage: (message: { ok: boolean; text: string }) => void;
}) {
  const [zone, setZone] = useState<SoulItemZone>("green");
  const [seedState, setSeedState] = useState<ShelfSeedState>(() => {
    const today = localDateKey();
    return loadShelfSeedState(today) ?? { date: today, seed: dailyShelfSeed() };
  });
  const [menu, setMenu] = useState<ShelfMenu | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const items = character.items ?? [];
  const ghostCoins = character.ghostCoins ?? 0;
  const exp = character.resources.exp ?? 0;

  // 跨天自动回到当日默认种子；换一批后的种子按日期保存在本地，刷新页面仍沿用
  const todayKey = localDateKey();
  const baseSeed = seedState.date === todayKey ? seedState.seed : dailyShelfSeed();

  const shelves = useMemo(
    () => buildShelves(baseSeed, character, { items: catalogItems }),
    [baseSeed, character, catalogItems],
  );

  const reroll = () => {
    const current = seedState.date === todayKey ? seedState.seed : dailyShelfSeed();
    const nextState: ShelfSeedState = { date: todayKey, seed: nextShelfSeed(current) };
    saveShelfSeedState(nextState);
    setSeedState(nextState);
    setMenu(null);
  };

  useEffect(() => {
    setMenu(null);
  }, [character.id, zone]);

  useEffect(() => {
    if (!menu) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      setMenu(null);
    };
    const closeOnKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    const dismiss = () => setMenu(null);
    firstMenuItem();
    window.addEventListener("mousedown", closeOnOutside);
    window.addEventListener("keydown", closeOnKey);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("mousedown", closeOnOutside);
      window.removeEventListener("keydown", closeOnKey);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [menu]);

  function firstMenuItem() {
    const target =
      menuRef.current?.querySelector<HTMLButtonElement>("button[role='menuitem']:not(:disabled)") ??
      menuRef.current;
    target?.focus();
  }

  const knowledgeShelf = zone === "yellow" ? shelves.yellowKnowledge : [];
  const zoneItems =
    zone === "green" ? shelves.green : zone === "yellow" ? shelves.yellowItems : shelves.red;

  const commit = (result: DhResult, text: string) => {
    if (!result.ok) {
      onMessage({ ok: false, text: result.error ?? "操作失败" });
      return;
    }
    onChange(result.character);
    onMessage({ ok: true, text });
  };

  const addItem = (item: SoulItemDefinition, fixed: boolean) => {
    const result = tryAddSoulItem(character, item.id, { items: catalogItems, fixed });
    commit(result, `已为「${characterName}」添加「${item.name}」，消耗 ${item.price} 鬼币`);
  };

  const removeItem = (item: SoulHunterItem) => {
    const result = tryRemoveSoulItem(character, item.id);
    commit(result, `已从「${characterName}」移除「${item.name}」`);
  };

  const buyKnowledge = (candidate: KnowledgeCandidate) => {
    const result =
      candidate.kind === "styleAction"
        ? tryPurchaseDhStyleAction(character, candidate.id)
        : tryPurchaseDhCard(character, candidate.id);
    const label =
      candidate.kind === "styleAction"
        ? `时髦动作「${candidate.name}」`
        : `${candidate.tag}「${candidate.name}」`;
    commit(result, `已为「${characterName}」购买${label}`);
  };

  const knowledgeBlockReason = (candidate: KnowledgeCandidate): string | null => {
    if (exp < candidate.cost.exp) {
      return `经验不足（${exp}/${candidate.cost.exp}）`;
    }
    if (ghostCoins < candidate.cost.ghostCoins) {
      return `鬼币不足（${ghostCoins}/${candidate.cost.ghostCoins}）`;
    }
    if (
      candidate.kind !== "styleAction" &&
      dhCardReplacementTargets(character, candidate.id).length === 0
    ) {
      return `没有可替换的现有${candidate.kind === "martial" ? "武技" : "术法"}`;
    }
    const ok =
      candidate.kind === "styleAction"
        ? canPurchaseDhStyleAction(character, candidate.id)
        : canPurchaseDhCard(character, candidate.id);
    return ok ? null : "不可购买";
  };

  const openMenu = (
    event: ReactMouseEvent<HTMLButtonElement>,
    target:
      | { kind: "item"; item: SoulItemDefinition }
      | { kind: "knowledge"; candidate: KnowledgeCandidate },
  ) => {
    const position = clampMenuPosition(event.clientX, event.clientY);
    setMenu({ ...target, ...position });
  };

  const isItemMenuOpen = (id: string) => menu?.kind === "item" && menu.item.id === id;
  const isKnowledgeMenuOpen = (id: string) =>
    (menu?.kind === "knowledge" || menu?.kind === "replace") &&
    menu.candidate.id === id;

  return (
    <>
      <section className="border-t border-paper-line px-3.5 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">持有狩魂道具</h3>
          <span className="text-xs tabular-nums text-ink-muted">
            {items.length} / {MAX_SOUL_ITEMS}
          </span>
        </div>
        {items.length === 0 ? (
          <p className="mt-1.5 text-xs text-ink-muted">暂无狩魂道具</p>
        ) : (
          <div className="mt-1 divide-y divide-paper-line-faint">
            {items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-medium">{item.name}</span>
                    <span className="text-xs text-ink-muted">
                      {[
                        item.zone ? ZONE_LABELS[item.zone] : "自定义",
                        item.fixed ? "已固化" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  {item.description ? (
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                      {item.description}
                    </p>
                  ) : null}
                  {item.effect ? (
                    <details className="mt-0.5 text-xs">
                      <summary className="cursor-pointer rounded-sm text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
                        效果
                      </summary>
                      <p className="mt-0.5 whitespace-pre-line leading-relaxed text-ink-soft">
                        {item.effect}
                      </p>
                    </details>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="shrink-0 rounded-sm text-xs text-ink-muted transition-colors hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  onClick={() => removeItem(item)}
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-paper-line px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h3 className="text-sm font-semibold">区域货架</h3>
            <span className="text-xs tabular-nums text-ink-muted">
              经验 {exp} · 鬼币 {ghostCoins}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DhZoneTabs value={zone} onChange={setZone} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 border-zinc-300 bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink"
              onClick={reroll}
            >
              换一批
            </Button>
          </div>
        </div>

        <div className="mt-2.5 space-y-3">
          {zone === "yellow" ? (
            <div>
              <h4 className="text-xs font-semibold text-ink-soft">知识</h4>
              {knowledgeShelf.length === 0 ? (
                <p className="mt-1.5 text-xs text-ink-muted">暂无可购买知识</p>
              ) : (
                <div className="mt-2 grid gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
                  {knowledgeShelf.map((candidate) => {
                    const effect =
                      candidate.kind === "styleAction"
                        ? candidate.action.effect
                        : candidate.card.effect;
                    return (
                      <article key={candidate.id} className="min-w-0">
                        <button
                          type="button"
                          aria-haspopup="menu"
                          aria-expanded={isKnowledgeMenuOpen(candidate.id)}
                          className="block w-full min-w-0 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-paper-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
                          onClick={(event) =>
                            openMenu(event, { kind: "knowledge", candidate })
                          }
                        >
                          <span className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-paper-line-faint pb-1">
                            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                              <span className="text-sm font-semibold">{candidate.name}</span>
                              <span className="text-xs text-ink-muted">{candidate.tag}</span>
                            </span>
                            <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                              {candidate.cost.exp} 经验 + {candidate.cost.ghostCoins} 鬼币
                            </span>
                          </span>
                          <span className="mt-1 block whitespace-pre-line text-xs leading-relaxed text-ink-soft">
                            {effect}
                          </span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          <div>
            <h4 className="text-xs font-semibold text-ink-soft">
              {zone === "yellow" ? "道具" : zone === "green" ? "奇趣物品" : "危险品"}
            </h4>
            {zoneItems.length === 0 ? (
              <p className="mt-1.5 text-xs text-ink-muted">该区域暂无道具</p>
            ) : (
              <div className="mt-2 grid gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
                {zoneItems.map((item) => (
                  <article key={item.id} className="min-w-0">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={isItemMenuOpen(item.id)}
                      className="block w-full min-w-0 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-paper-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
                      onClick={(event) => openMenu(event, { kind: "item", item })}
                    >
                      <span className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-paper-line-faint pb-1">
                        <span className="text-sm font-semibold">{item.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-ink-soft">
                          {item.price} 鬼币
                        </span>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-ink-muted">
                        {item.description}
                      </span>
                      {item.effect ? (
                        <span className="mt-1 block whitespace-pre-line text-xs leading-relaxed text-ink-soft">
                          {item.effect}
                        </span>
                      ) : null}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {menu ? (
        <div
          ref={menuRef}
          role="menu"
          tabIndex={-1}
          aria-label={menu.kind === "item" ? menu.item.name : menu.candidate.name}
          className="fixed z-50 max-h-[70vh] w-56 overflow-y-auto rounded-md border border-paper-line bg-white p-1 text-xs shadow-md focus-visible:outline-none"
          style={{ left: menu.x, top: menu.y }}
        >
          {menu.kind === "replace" ? (
            <>
              <div className="border-b border-paper-line-faint px-2 py-1.5">
                <p className="truncate text-xs font-semibold">{menu.candidate.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  选择要替换的{menu.candidate.kind === "martial" ? "武技" : "术法"}
                </p>
              </div>
              <div className="p-1">
                {menu.targets.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    role="menuitem"
                    className={MENU_ITEM_CLASS}
                    onClick={() => {
                      const candidate = menu.candidate;
                      const result = tryPurchaseDhCard(character, candidate.id, {
                        replaceId: target.id,
                      });
                      setMenu(null);
                      commit(
                        result,
                        `已为「${characterName}」购买${candidate.tag}「${candidate.name}」，替换「${target.name}」`,
                      );
                    }}
                  >
                    <span className="block font-medium">{target.name}</span>
                    {target.secret || target.dhOnly ? (
                      <span className="mt-0.5 block text-ink-muted">
                        {[target.secret ? "秘传" : null, target.dhOnly ? "黑市" : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </>
          ) : menu.kind === "item" ? (
            <>
              <div className="border-b border-paper-line-faint px-2 py-1.5">
                <p className="truncate text-xs font-semibold">{menu.item.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{menu.item.price} 鬼币</p>
              </div>
              <div className="p-1">
                {(menu.item.autoFixed
                  ? [{ label: "添加（自动固化）", fixed: false }]
                  : menu.item.fixable
                    ? [
                        { label: "添加", fixed: false },
                        { label: "固化添加", fixed: true },
                      ]
                    : [{ label: "添加", fixed: false }]
                ).map((option) => {
                  const reason = addSoulItemBlockReason(character, menu.item, option.fixed);
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="menuitem"
                      disabled={Boolean(reason)}
                      title={reason ?? undefined}
                      className={MENU_ITEM_CLASS}
                      onClick={() => {
                        const item = menu.item;
                        setMenu(null);
                        addItem(item, option.fixed);
                      }}
                    >
                      <span className="block font-medium">{option.label}</span>
                      {reason ? (
                        <span className="mt-0.5 block text-ink-muted">{reason}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-paper-line-faint px-2 py-1.5">
                <p className="truncate text-xs font-semibold">{menu.candidate.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {menu.candidate.tag} · {menu.candidate.cost.exp} 经验 +{" "}
                  {menu.candidate.cost.ghostCoins} 鬼币
                </p>
              </div>
              <div className="p-1">
                {(() => {
                  const reason = knowledgeBlockReason(menu.candidate);
                  return (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={Boolean(reason)}
                      title={reason ?? undefined}
                      className={MENU_ITEM_CLASS}
                      onClick={() => {
                        const candidate = menu.candidate;
                        if (candidate.kind === "styleAction") {
                          setMenu(null);
                          buyKnowledge(candidate);
                          return;
                        }
                        const targets = dhCardReplacementTargets(character, candidate.id);
                        if (targets.length === 0) {
                          setMenu(null);
                          onMessage({
                            ok: false,
                            text: `没有可替换的现有${candidate.kind === "martial" ? "武技" : "术法"}`,
                          });
                          return;
                        }
                        setMenu({
                          x: menu.x,
                          y: menu.y,
                          kind: "replace",
                          candidate,
                          targets,
                        });
                      }}
                    >
                      <span className="block font-medium">购买</span>
                      {reason ? (
                        <span className="mt-0.5 block text-ink-muted">{reason}</span>
                      ) : null}
                    </button>
                  );
                })()}
              </div>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
