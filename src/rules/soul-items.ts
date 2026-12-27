import { catalog as defaultCatalog } from "../content";
import { SOUL_ITEMS } from "../content/soul-items";
import type {
  ContentCatalog,
  MartialCard,
  SoulHunterCharacter,
  SoulHunterItem,
  SoulItemDefinition,
  SoulItemZone,
  SpellCard,
  StyleActionCard,
} from "../types";
import { DH_COSTS } from "./constants";
import { derive } from "./derive";
import { dhStyleActionPool, type DhResult } from "./dh";
import { MAX_SOUL_ITEMS, createSoulItemId } from "./items";

interface SoulItemOptions {
  items?: readonly SoulItemDefinition[];
}

interface KnowledgeOptions {
  catalog?: ContentCatalog;
}

export const SHELF_LIMITS = {
  green: 9,
  yellowItems: 6,
  yellowKnowledge: 9,
  red: 6,
} as const;

export function resolveSoulItemCatalog(
  options: SoulItemOptions = {},
): readonly SoulItemDefinition[] {
  return options.items ?? SOUL_ITEMS;
}

export function zoneShelfItems(
  zone: SoulItemZone,
  options: SoulItemOptions = {},
): SoulItemDefinition[] {
  return resolveSoulItemCatalog(options).filter((item) => item.zone === zone);
}

const KNOWLEDGE_TAG: Record<"martial" | "spell", { regular: string; secret: string }> = {
  martial: { regular: "武技", secret: "秘传武技" },
  spell: { regular: "术法", secret: "秘传术法" },
};

export type KnowledgeCandidate =
  | {
      kind: "martial";
      id: string;
      name: string;
      tag: string;
      card: MartialCard;
      cost: { exp: number; ghostCoins: number };
    }
  | {
      kind: "spell";
      id: string;
      name: string;
      tag: string;
      card: SpellCard;
      cost: { exp: number; ghostCoins: number };
    }
  | {
      kind: "styleAction";
      id: string;
      name: string;
      tag: string;
      action: StyleActionCard;
      cost: { exp: number; ghostCoins: number };
    };

/** 全部黄区知识池：隐藏的理术/阿戈尔武技术法 + 边缘人/边缘行者/阿戈尔时髦动作（不按已掌握过滤） */
export function allKnowledgeCandidates(options: KnowledgeOptions = {}): KnowledgeCandidate[] {
  const catalog = options.catalog ?? defaultCatalog;
  const cards = [...catalog.martialArts, ...catalog.spells].filter(
    (card) => card.dhOnly === true,
  );
  const cardCandidates: KnowledgeCandidate[] = cards.map((card) => {
    const cost = card.secret ? DH_COSTS.purchaseSecret : DH_COSTS.purchaseRegular;
    if (card.kind === "martial") {
      return {
        kind: "martial",
        id: card.id,
        name: card.name,
        tag: card.secret ? KNOWLEDGE_TAG.martial.secret : KNOWLEDGE_TAG.martial.regular,
        card,
        cost,
      };
    }
    return {
      kind: "spell",
      id: card.id,
      name: card.name,
      tag: card.secret ? KNOWLEDGE_TAG.spell.secret : KNOWLEDGE_TAG.spell.regular,
      card,
      cost,
    };
  });
  const styleCandidates: KnowledgeCandidate[] = dhStyleActionPool({ catalog }).map((action) => ({
    kind: "styleAction",
    id: action.id,
    name: action.name,
    tag: `时髦动作 · ${action.style}`,
    action,
    cost: { exp: DH_COSTS.purchaseStyleAction.exp, ghostCoins: action.cost },
  }));
  return [...cardCandidates, ...styleCandidates];
}

/** 黄区知识货架候选：从全部知识池中排除角色已掌握的条目 */
export function knowledgeCandidates(
  character: SoulHunterCharacter,
  options: KnowledgeOptions = {},
): KnowledgeCandidate[] {
  const owned = new Set([
    ...character.selections.martialArtIds,
    ...character.selections.spellIds,
    ...character.style.actionIds,
    ...(character.style.purchasedActionIds ?? []),
  ]);
  return allKnowledgeCandidates(options).filter((candidate) => !owned.has(candidate.id));
}

function fixedCountOf(items: readonly SoulHunterItem[]): number {
  return items.filter((item) => item.fixed === true).length;
}

/** 返回无法添加的原因；可直接用于按钮禁用提示 */
export function addSoulItemBlockReason(
  character: SoulHunterCharacter,
  item: SoulItemDefinition,
  fixed = false,
): string | null {
  const items = character.items ?? [];
  if (items.length >= MAX_SOUL_ITEMS) return `狩魂道具已达上限 ${MAX_SOUL_ITEMS} 个`;
  const coins = character.ghostCoins ?? 0;
  if (coins < item.price) return `鬼币不足（当前 ${coins} / 需要 ${item.price}）`;
  const wantFixed = item.autoFixed || fixed;
  if (wantFixed) {
    if (!item.fixable) return "该狩魂道具不可固化";
    if (derive(character).itemPointsMax < 1) return "道具点上限不足，无法固化";
  }
  return null;
}

export function canAddSoulItem(
  character: SoulHunterCharacter,
  item: SoulItemDefinition,
  fixed = false,
): boolean {
  return addSoulItemBlockReason(character, item, fixed) === null;
}

export function fixedOwnedItemCount(character: SoulHunterCharacter): number {
  return fixedCountOf(character.items ?? []);
}

export function tryAddSoulItem(
  character: SoulHunterCharacter,
  itemId: string,
  options: SoulItemOptions & { fixed?: boolean } = {},
): DhResult {
  const item = resolveSoulItemCatalog(options).find((entry) => entry.id === itemId);
  if (!item) {
    return { ok: false, character, error: "该狩魂道具不存在" };
  }
  const reason = addSoulItemBlockReason(character, item, options.fixed === true);
  if (reason) {
    return { ok: false, character, error: reason };
  }

  const wantFixed = item.autoFixed || options.fixed === true;
  const next = structuredClone(character);
  next.ghostCoins = (character.ghostCoins ?? 0) - item.price;
  next.items = [
    ...(next.items ?? []),
    {
      id: createSoulItemId(),
      catalogId: item.id,
      name: item.name,
      description: item.description,
      effect: item.effect,
      zone: item.zone,
      ...(wantFixed ? { fixed: true } : {}),
    },
  ];
  return { ok: true, character: next };
}

/** 移除已拥有的狩魂道具：不退鬼币，固化占用随 derive 自动恢复 */
export function tryRemoveSoulItem(
  character: SoulHunterCharacter,
  instanceId: string,
): DhResult {
  const items = character.items ?? [];
  if (!items.some((item) => item.id === instanceId)) {
    return { ok: false, character, error: "没有找到该狩魂道具" };
  }
  const next = structuredClone(character);
  next.items = (next.items ?? []).filter((item) => item.id !== instanceId);
  return { ok: true, character: next };
}
