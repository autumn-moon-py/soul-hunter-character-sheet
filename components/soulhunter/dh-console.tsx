"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HIDDEN_RESOURCES } from "@/src/content/hidden-resources";
import { SOUL_ITEMS } from "@/src/content/soul-items";
import { BASE, DH_COSTS } from "@/src/rules/constants";
import { derive } from "@/src/rules/derive";
import { canExpandPockets, tryExpandPockets } from "@/src/rules/dh";
import { MAX_SOUL_ITEMS } from "@/src/rules/items";
import type { SoulHunterCharacter } from "@/src/types";
import { loadLocalHiddenResources } from "@/lib/soulhunter/hidden-resource-service";
import { listSaves, loadSave, updateSave } from "@/lib/soulhunter/storage";
import { loadLocalSoulItems } from "@/lib/soulhunter/soul-item-service";
import { cn } from "@/lib/utils";
import { DhHiddenResourceEditor } from "./dh-hidden-resource-editor";
import { DhItemCatalogEditor } from "./dh-item-catalog-editor";
import { DhShelves } from "./dh-shelves";

interface DhMessage {
  ok: boolean;
  text: string;
}

type DhTab = "character" | "shelves" | "hidden" | "catalog";

function saveLabel(character: SoulHunterCharacter): string {
  return character.saveName?.trim() || character.identity.name.trim() || "无名";
}

function identityLabel(character: SoulHunterCharacter): string {
  const name = character.identity.name.trim();
  const codename = character.identity.codename.trim();
  if (codename && name) return `【${codename}】${name}`;
  return codename || name || "未填写";
}

export function DhConsole() {
  const [ready, setReady] = useState(false);
  const [saves, setSaves] = useState<SoulHunterCharacter[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<DhMessage | null>(null);
  const [tab, setTab] = useState<DhTab>("character");
  const [catalogItems, setCatalogItems] = useState(SOUL_ITEMS);
  const [localCatalogReady, setLocalCatalogReady] = useState(false);
  const [hiddenResources, setHiddenResources] = useState(HIDDEN_RESOURCES);
  const [hiddenEditable, setHiddenEditable] = useState(false);

  const refresh = useCallback(() => {
    const list = listSaves()
      .map((meta) => loadSave(meta.id))
      .filter((character): character is SoulHunterCharacter => Boolean(character));
    setSaves(list);
  }, []);

  useEffect(() => {
    refresh();
    setReady(true);
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    void loadLocalSoulItems().then((items) => {
      if (cancelled || !items) return;
      setCatalogItems(items);
      setLocalCatalogReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadLocalHiddenResources().then((resources) => {
      if (cancelled || !resources) return;
      setHiddenResources(resources);
      setHiddenEditable(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return saves;
    return saves.filter((character) =>
      [saveLabel(character), character.identity.name, character.identity.codename].some((text) =>
        text.toLowerCase().includes(keyword),
      ),
    );
  }, [saves, query]);

  const selected = saves.find((character) => character.id === selectedId) ?? null;

  const reload = () => {
    refresh();
    setMessage({ ok: true, text: "已重新读取本浏览器的存档" });
  };

  const expandPockets = () => {
    if (!selected) return;
    const result = tryExpandPockets(selected);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error ?? "操作失败" });
      return;
    }
    updateSave(result.character);
    refresh();
    setMessage({
      ok: true,
      text: `已为「${saveLabel(result.character)}」拓展口袋，道具点上限提升至 ${derive(result.character).itemPointsMax}`,
    });
  };

  const commitCharacter = (next: SoulHunterCharacter) => {
    updateSave(next);
    refresh();
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在读取本地存档……
      </div>
    );
  }

  const pocketsCost = DH_COSTS.expandPockets;
  const expNow = selected?.resources.exp ?? 0;
  const coinsNow = selected?.ghostCoins ?? 0;
  const ledgerGroups = selected
    ? [
        [
          { label: "经验", value: `${expNow} / ${BASE.expMax}` },
          { label: "鬼币", value: coinsNow },
          { label: "道具点上限", value: derive(selected).itemPointsMax },
        ],
        [
          { label: "固化道具", value: derive(selected).fixedItems },
          { label: "拓展口袋", value: selected.expandedPockets ?? 0 },
          { label: "狩魂道具", value: `${selected.items?.length ?? 0} / ${MAX_SOUL_ITEMS}` },
        ],
      ]
    : [];

  const tabClass = (active: boolean) =>
    cn(
      "relative whitespace-nowrap rounded-md px-2 py-2.5 text-xs font-medium tracking-[0.14em] [writing-mode:vertical-rl] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
      active ? "bg-paper-tint text-ink" : "text-ink-muted hover:bg-paper-hover hover:text-ink",
    );

  const switchTab = (next: DhTab) => {
    setTab(next);
    setMessage(null);
  };

  const renderSaveList = () => (
    <aside className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-[0.08em] text-ink-soft">选择角色卡存档</h2>
        <Button
          variant="outline"
          size="sm"
          className="h-7 border-zinc-300 bg-white px-2 text-xs text-ink-soft hover:bg-paper-hover hover:text-ink"
          onClick={reload}
        >
          <RefreshCw className="h-3 w-3" />
          刷新存档
        </Button>
      </div>
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-hint" />
        <Input
          value={query}
          aria-label="搜索角色卡存档"
          placeholder="搜索存档名、姓名或代号"
          className="h-8 border-zinc-300 bg-white pl-7 text-xs placeholder:text-ink-muted md:text-xs"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="mt-2 overflow-hidden rounded-md border border-paper-line bg-white">
        {filtered.length === 0 ? (
          <p className="px-3 py-5 text-center text-xs text-ink-muted">
            {saves.length === 0 ? "本浏览器还没有任何角色卡存档" : "没有匹配的存档"}
          </p>
        ) : (
          <div className="divide-y divide-paper-line-faint">
            {filtered.map((character) => {
              const active = character.id === selectedId;
              return (
                <button
                  key={character.id}
                  type="button"
                  aria-pressed={active}
                  className={cn(
                    "relative block w-full px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
                    active ? "bg-paper-tint" : "hover:bg-paper-hover",
                  )}
                  onClick={() => {
                    setSelectedId(character.id);
                    setMessage(null);
                  }}
                >
                  {active ? (
                    <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-ink" />
                  ) : null}
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium">{saveLabel(character)}</span>
                    {active ? (
                      <span className="shrink-0 text-xs text-ink-soft">已选中</span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-ink-muted">
                    {identityLabel(character)} · 灵识 {character.insight}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[#f7f7f8] pb-12 text-ink">
      <div className="flex w-full items-start gap-3 px-3 py-5 sm:gap-4 sm:px-6 sm:py-6 lg:px-8">
        <nav
          aria-label="管理台标签"
          className="sticky top-5 flex shrink-0 flex-col gap-1 border-r border-paper-line pr-2 sm:top-6 sm:pr-3"
        >
          <button
            type="button"
            aria-pressed={tab === "character"}
            className={tabClass(tab === "character")}
            onClick={() => switchTab("character")}
          >
            {tab === "character" ? (
              <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 bg-ink" />
            ) : null}
            角色调整
          </button>
          <button
            type="button"
            aria-pressed={tab === "shelves"}
            className={tabClass(tab === "shelves")}
            onClick={() => switchTab("shelves")}
          >
            {tab === "shelves" ? (
              <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 bg-ink" />
            ) : null}
            区域货架
          </button>
          <button
            type="button"
            aria-pressed={tab === "hidden"}
            className={tabClass(tab === "hidden")}
            onClick={() => switchTab("hidden")}
          >
            {tab === "hidden" ? (
              <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 bg-ink" />
            ) : null}
            隐藏资源
          </button>
          {localCatalogReady ? (
            <button
              type="button"
              aria-pressed={tab === "catalog"}
              className={tabClass(tab === "catalog")}
              onClick={() => switchTab("catalog")}
            >
              {tab === "catalog" ? (
                <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 bg-ink" />
              ) : null}
              狩魂道具图鉴
            </button>
          ) : null}
        </nav>

        <main className="min-w-0 flex-1">
          {message ? (
            <p
              role="status"
              className={cn(
                "mb-3 border-l-2 pl-2 text-xs leading-relaxed",
                message.ok ? "border-ink text-ink-soft" : "border-red-700 text-red-700",
              )}
            >
              {message.text}
            </p>
          ) : null}

          {tab === "catalog" && localCatalogReady ? (
            <DhItemCatalogEditor items={catalogItems} onSaved={setCatalogItems} />
          ) : tab === "hidden" ? (
            <DhHiddenResourceEditor
              resources={hiddenResources}
              editable={hiddenEditable}
              onSaved={setHiddenResources}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:gap-6">
              {renderSaveList()}

              <section className="min-w-0">
                {selected ? (
                  tab === "shelves" ? (
                    <div className="rounded-md border border-paper-line bg-white">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3.5 pb-2.5 pt-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-semibold">
                            {saveLabel(selected)}
                          </h2>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {identityLabel(selected)} · 体魄 {selected.attributes.body} · 智慧{" "}
                            {selected.attributes.mind} · 心魂 {selected.attributes.soul}
                          </p>
                        </div>
                        <span className="text-xs tabular-nums text-ink-muted">
                          灵识 {selected.insight}
                        </span>
                      </div>
                      <DhShelves
                        character={selected}
                        characterName={saveLabel(selected)}
                        catalogItems={catalogItems}
                        onChange={commitCharacter}
                        onMessage={setMessage}
                      />
                    </div>
                  ) : (
                    <div className="rounded-md border border-paper-line bg-white">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3.5 pb-2.5 pt-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-semibold">
                            {saveLabel(selected)}
                          </h2>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {identityLabel(selected)} · 体魄 {selected.attributes.body} · 智慧{" "}
                            {selected.attributes.mind} · 心魂 {selected.attributes.soul}
                          </p>
                        </div>
                        <span className="text-xs tabular-nums text-ink-muted">
                          灵识 {selected.insight}
                        </span>
                      </div>

                      <div className="grid divide-y divide-paper-line-faint border-t border-paper-line-faint sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                        {ledgerGroups.map((group, groupIndex) => (
                          <dl key={groupIndex} className="divide-y divide-paper-line-faint">
                            {group.map((item) => (
                              <div
                                key={item.label}
                                className="flex items-baseline justify-between gap-3 px-3.5 py-1.5"
                              >
                                <dt className="text-xs text-ink-muted">{item.label}</dt>
                                <dd className="text-sm font-semibold tabular-nums">{item.value}</dd>
                              </div>
                            ))}
                          </dl>
                        ))}
                      </div>

                      <section className="border-t border-paper-line px-3.5 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h3 className="text-sm font-semibold">拓展口袋</h3>
                              <span className="text-xs tabular-nums text-ink-soft">
                                {pocketsCost.exp} 经验 + {pocketsCost.ghostCoins} 鬼币 · 道具点上限
                                +1
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                              当前：经验 {expNow} / {pocketsCost.exp} · 鬼币 {coinsNow} /{" "}
                              {pocketsCost.ghostCoins}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 bg-ink px-3.5 text-xs text-white hover:bg-ink-soft"
                            disabled={!canExpandPockets(selected)}
                            onClick={expandPockets}
                          >
                            拓展口袋
                          </Button>
                        </div>
                      </section>

                    </div>
                  )
                ) : (
                  <div className="flex min-h-[180px] items-center justify-center rounded-md border border-paper-line bg-white px-4 text-xs text-ink-muted">
                    请先选择角色卡存档
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
