"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { BASE_MARTIAL_ID, CHOICE_BASE_SPELL_IDS, EXPANSION_NAMES, catalog } from "@/src/content";
import { derive } from "@/src/rules/derive";
import { isSecretAllowed } from "@/src/rules/grades";
import type { AnyContentCard, SoulHunterCharacter } from "@/src/types";
import type { CardKind } from "@/lib/soulhunter/store";
import { CARD_KIND_LABEL, getQuota, isBaseCard } from "@/lib/soulhunter/card-kind";
import { isCardSelected, useCharacterStore } from "@/lib/soulhunter/store";
import { cn } from "@/lib/utils";
import { EmptyHint, MetaBadge } from "./ui-bits";


function cardsOfKind(kind: CardKind): AnyContentCard[] {
  let cards: AnyContentCard[];
  switch (kind) {
    case "martial":
      cards = catalog.martialArts;
      break;
    case "spell":
      cards = catalog.spells;
      break;
    case "quickhack":
      cards = catalog.quickhacks;
      break;
    case "specialty":
      cards = catalog.specialties;
      break;
    case "imprint":
      cards = catalog.imprints;
      break;
  }
  // 理术与阿戈尔等 DH 内容不出现在玩家选卡池，只能由 DH 管理台添加
  return cards.filter((card) => !card.dhOnly);
}



function cardText(card: AnyContentCard): string {
  if (card.kind === "martial") {
    return [card.name, card.cost, card.target, card.effect, card.flavor ?? ""].join(" ");
  }
  if (card.kind === "spell") {
    return [card.name, card.category, card.type, card.cost, card.target, card.effect, card.flavor ?? ""].join(" ");
  }
  if (card.kind === "quickhack") {
    return [card.name, card.rarity, card.type, card.cost, card.target, card.effect].join(" ");
  }
  if (card.kind === "specialty" || card.kind === "imprint") {
    return [card.name, card.description].join(" ");
  }
  return card.name;
}

const SPELL_CATEGORIES = ["符箓", "祷诀", "凭术", "阵法", "基础"] as const;
const QUICKHACK_RARITIES = ["罕见", "稀有", "史诗", "传说"] as const;

/** 混合型术法（如「效果术法/攻击术法【体魄】」）同时归入两类 */
function matchesSpellType(type: string, filter: "effect" | "attack"): boolean {
  return filter === "attack" ? type.includes("攻击术法") : type.includes("效果术法");
}

function costBucket(cost: string): "none" | "low" | "mid" | "high" {
  if (!cost || cost.includes("无")) return "none";
  const match = cost.match(/\d+/);
  const value = match ? Number(match[0]) : 0;
  if (value <= 2) return "low";
  if (value <= 4) return "mid";
  return "high";
}

/** 智慧低于 5 时，凝爆/超感只能二选一；替换当前二选一时允许选另一张 */
function blockedByChosenBaseSpell(
  character: SoulHunterCharacter,
  card: AnyContentCard,
  replaceId?: string,
): boolean {
  if (character.attributes.mind >= 5) return false;
  if (!CHOICE_BASE_SPELL_IDS.some((id) => id === card.id)) return false;
  if (replaceId && CHOICE_BASE_SPELL_IDS.some((id) => id === replaceId)) return false;
  return character.selections.spellIds.some(
    (id) => id !== card.id && CHOICE_BASE_SPELL_IDS.some((choice) => choice === id),
  );
}

function canAddCard(
  character: SoulHunterCharacter,
  kind: CardKind,
  card: AnyContentCard,
  quota: { used: number; max: number },
  selected: boolean,
): boolean {
  if (card.expansion && !character.expansions.includes(card.expansion)) return false;
  if (selected) return false;
  if (kind === "spell" && blockedByChosenBaseSpell(character, card)) return false;

  if (kind === "spell" && isBaseCard(kind, card.id)) return true;
  if (kind === "martial" && card.id === BASE_MARTIAL_ID) return true;

  if (quota.max - quota.used <= 0) return false;

  if (card.kind === "martial" && card.secret && !isSecretAllowed("body", character.attributes.body)) {
    return false;
  }
  if (card.kind === "spell" && card.secret && !isSecretAllowed("mind", character.attributes.mind)) {
    return false;
  }
  if (card.kind === "quickhack" && character.attributes.mind < card.minMind) {
    return false;
  }
  return true;
}

/** 替换时不占用新配额，但仍要满足秘传门槛 */
function canReplaceCard(
  character: SoulHunterCharacter,
  card: AnyContentCard,
  selected: boolean,
  replaceId?: string,
): boolean {
  if (card.expansion && !character.expansions.includes(card.expansion)) return false;
  if (selected) return false;
  if (card.kind === "spell" && blockedByChosenBaseSpell(character, card, replaceId)) return false;
  if (card.kind === "martial" && card.secret && !isSecretAllowed("body", character.attributes.body)) {
    return false;
  }
  if (card.kind === "spell" && card.secret && !isSecretAllowed("mind", character.attributes.mind)) {
    return false;
  }
  if (card.kind === "quickhack" && character.attributes.mind < card.minMind) {
    return false;
  }
  return true;
}

const CardRow = memo(function CardRow({
  card,
  selected,
  enabled,
  base,
  onToggle,
}: {
  card: AnyContentCard;
  selected: boolean;
  enabled: boolean;
  base: boolean;
  onToggle: (id: string) => void;
}) {
  const effect =
    card.kind === "martial" || card.kind === "spell" || card.kind === "quickhack"
      ? card.effect
      : card.kind === "specialty" || card.kind === "imprint"
        ? card.description
        : "";
  const expansionId = card.sourceExpansion ?? card.expansion;
  const expansionName = expansionId ? (EXPANSION_NAMES[expansionId] ?? expansionId) : null;

  return (
    <div
      data-selected={selected}
      className={cn(
        "entry-row rounded-lg p-3",
        !enabled && !selected && "opacity-55",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="whitespace-nowrap text-sm font-medium">{card.name}</span>
            {base ? <MetaBadge tone="accent">天生</MetaBadge> : null}
            {"secret" in card && card.secret ? <MetaBadge tone="outline">秘传</MetaBadge> : null}
            {expansionName ? <MetaBadge>{expansionName}</MetaBadge> : null}
            {card.kind === "spell" ? <MetaBadge>{card.category}</MetaBadge> : null}
            {card.kind === "spell" ? <MetaBadge>{card.type}</MetaBadge> : null}
            {card.kind === "quickhack" ? <MetaBadge>{card.rarity}</MetaBadge> : null}
            {card.kind === "quickhack" ? <MetaBadge>{card.type}</MetaBadge> : null}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {"cost" in card ? <span>消耗：{card.cost}</span> : null}
            {"target" in card ? <span>目标：{card.target}</span> : null}
            {card.kind === "martial" ? (
              <span>灵能力辅助：{card.support ? "可" : "不可"}</span>
            ) : null}
          </div>
          {effect ? (
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-foreground/80">
              {effect}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant={selected ? "outline" : "default"}
          className={cn(
            "shrink-0",
            selected &&
              "border-border bg-muted text-muted-foreground hover:bg-muted",
          )}
          disabled={!selected && !enabled}
          onClick={() => onToggle(card.id)}
        >
          {selected ? (
            <>
              <Check className="mr-1 h-3.5 w-3.5" />
              已选
            </>
          ) : enabled ? (
            "选择"
          ) : (
            "不可选"
          )}
        </Button>
      </div>
    </div>
  );
});

export function CardPicker({
  kind,
  open,
  replaceId,
  onClose,
}: {
  kind: CardKind;
  open: boolean;
  replaceId?: string;
  onClose: () => void;
}) {
  const character = useCharacterStore((state) => state.character);
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [hideSelected, setHideSelected] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [spellTypeFilter, setSpellTypeFilter] = useState("all");
  const [secretFilter, setSecretFilter] = useState("all");
  const [costFilter, setCostFilter] = useState("all");
  const [rarityFilter, setRarityFilter] = useState("all");
  const showTypeFilters = kind === "spell" || kind === "martial";
  const [isTwoColumn, setIsTwoColumn] = useState(true);

  // 每次打开都从干净筛选开始，避免上次的搜索词或筛选让列表看起来只剩几张
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setOnlyAvailable(false);
    setHideSelected(false);
    setTypeFilter("all");
    setSpellTypeFilter("all");
    setSecretFilter("all");
    setCostFilter("all");
    setRarityFilter("all");
  }, [open]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const update = () => setIsTwoColumn(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const derived = useMemo(() => derive(character), [character]);
  const quota = useMemo(
    () => getQuota(character, kind, derived),
    [character, kind, derived],
  );
  // 灵能印记只有免费位能直接选，其余需在成长面板消耗经验锻造
  const addQuota = useMemo(
    () =>
      kind === "imprint"
        ? { used: quota.used, max: Math.min(quota.max, derived.quotas.freeImprints) }
        : quota,
    [kind, quota, derived],
  );
  const allCards = useMemo(() => cardsOfKind(kind), [kind]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return allCards.filter((card) => {
      if (term && !cardText(card).toLowerCase().includes(term)) return false;
      if (
        kind === "spell" &&
        card.kind === "spell" &&
        typeFilter !== "all" &&
        card.category !== typeFilter
      ) {
        return false;
      }
      if (
        kind === "spell" &&
        card.kind === "spell" &&
        spellTypeFilter !== "all" &&
        !matchesSpellType(card.type, spellTypeFilter as "effect" | "attack")
      ) {
        return false;
      }
      if (
        kind === "quickhack" &&
        card.kind === "quickhack" &&
        rarityFilter !== "all" &&
        card.rarity !== rarityFilter
      ) {
        return false;
      }
      if (kind === "martial" && card.kind === "martial") {
        if (typeFilter === "support" && !card.support) return false;
        if (typeFilter === "normal" && card.support) return false;
      }
      if (showTypeFilters && secretFilter !== "all") {
        const isSecret = "secret" in card && card.secret;
        if (secretFilter === "secret" && !isSecret) return false;
        if (secretFilter === "normal" && isSecret) return false;
      }
      if (showTypeFilters && costFilter !== "all") {
        if ("cost" in card && costBucket(String(card.cost)) !== costFilter) return false;
      }
      const selected = isCardSelected(character, kind, card.id);
      if (hideSelected && selected) return false;
      if (replaceId) {
        if (selected) return false;
        // 替换时默认列出未选卡；不满足秘传门槛的保留在列表里并标为不可选
        return onlyAvailable ? canReplaceCard(character, card, selected, replaceId) : true;
      }
      return onlyAvailable
        ? canAddCard(character, kind, card, addQuota, selected) || selected
        : true;
    });
  }, [addQuota, allCards, character, hideSelected, kind, onlyAvailable, query, replaceId, showTypeFilters, secretFilter, spellTypeFilter, typeFilter, costFilter, rarityFilter]);

  const handleToggle = useCallback(
    (cardId: string) => {
      const state = useCharacterStore.getState();
      if (replaceId) {
        state.replaceCard(kind, replaceId, cardId);
        onClose();
        return;
      }
      if (isCardSelected(state.character, kind, cardId)) {
        state.removeCard(kind, cardId);
      } else {
        state.addCard(kind, cardId);
      }
    },
    [kind, onClose, replaceId],
  );

  const renderCard = (card: AnyContentCard) => {
    const selected = isCardSelected(character, kind, card.id);
    return (
      <CardRow
        key={card.id}
        card={card}
        selected={selected}
        enabled={
          replaceId
            ? canReplaceCard(character, card, selected, replaceId)
            : canAddCard(character, kind, card, addQuota, selected)
        }
        base={isBaseCard(kind, card.id)}
        onToggle={handleToggle}
      />
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="dialog-surface flex h-[min(760px,88vh)] w-[min(1080px,calc(100vw-1rem))] max-w-none flex-col gap-0 p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            {replaceId ? "替换" : "选择"}
            {CARD_KIND_LABEL[kind]}
            <span className="rounded border bg-muted px-1.5 py-0.5 text-xs font-normal tabular-nums text-muted-foreground">
              {quota.used} / {quota.max}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
          {kind === "quickhack" ? (
            <Select value={rarityFilter} onValueChange={setRarityFilter}>
              <SelectTrigger className="h-9 w-[108px] text-xs" aria-label="稀有度筛选">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部稀有度</SelectItem>
                {QUICKHACK_RARITIES.map((rarity) => (
                  <SelectItem key={rarity} value={rarity}>
                    {rarity}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {showTypeFilters ? (
            <>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-9 w-[108px] text-xs" aria-label="类别筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {kind === "spell" ? "全部类别" : "全部类型"}
                  </SelectItem>
                  {kind === "spell" ? (
                    SPELL_CATEGORIES.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="support">辅助</SelectItem>
                      <SelectItem value="normal">非辅助</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
              {kind === "spell" ? (
                <Select value={spellTypeFilter} onValueChange={setSpellTypeFilter}>
                  <SelectTrigger className="h-9 w-[112px] text-xs" aria-label="术法类型筛选">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部类型</SelectItem>
                    <SelectItem value="effect">效果术法</SelectItem>
                    <SelectItem value="attack">攻击术法</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
              <Select value={secretFilter} onValueChange={setSecretFilter}>
                <SelectTrigger className="h-9 w-[96px] text-xs" aria-label="秘传筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部秘传</SelectItem>
                  <SelectItem value="secret">仅秘传</SelectItem>
                  <SelectItem value="normal">非秘传</SelectItem>
                </SelectContent>
              </Select>
              <Select value={costFilter} onValueChange={setCostFilter}>
                <SelectTrigger className="h-9 w-[104px] text-xs" aria-label="消耗筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部消耗</SelectItem>
                  <SelectItem value="none">无消耗</SelectItem>
                  <SelectItem value="low">1-2 点</SelectItem>
                  <SelectItem value="mid">3-4 点</SelectItem>
                  <SelectItem value="high">5 点以上</SelectItem>
                </SelectContent>
              </Select>
            </>
          ) : null}
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索名称、效果、类别……"
              className="h-9 pl-8"
            />
            {query ? (
              <button
                type="button"
                className="absolute right-2 top-2.5 text-muted-foreground"
                onClick={() => setQuery("")}
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={onlyAvailable}
                onCheckedChange={(checked) => setOnlyAvailable(checked === true)}
              />
              只显示可选
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={hideSelected}
                onCheckedChange={(checked) => setHideSelected(checked === true)}
              />
              隐藏已添加
            </label>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-5 py-3">
            {filtered.length === 0 ? (
              <EmptyHint>没有匹配的内容。</EmptyHint>
            ) : isTwoColumn ? (
              <div className="columns-2 gap-3 [column-fill:balance]">
                {filtered.map((card) => (
                  <div key={card.id} className="mb-3 break-inside-avoid">
                    {renderCard(card)}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-3">{filtered.map(renderCard)}</div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
