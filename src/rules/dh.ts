import {
  BASE_MARTIAL_ID,
  BASE_SPELL_ID,
  CHOICE_BASE_SPELL_IDS,
  EDGE_EXPANSION_ID,
  EDGE_RUNNER_EXPANSION_ID,
  catalog as defaultCatalog,
} from "../content";
import type {
  ContentCatalog,
  MartialCard,
  SoulHunterCharacter,
  SpellCard,
  StyleActionCard,
  StyleDefinition,
} from "../types";
import { DH_COSTS } from "./constants";
import { applyPurchasedStyleActions } from "./quotas";

export interface DhResult {
  ok: boolean;
  character: SoulHunterCharacter;
  error?: string;
}

export type DhPurchaseKind = "regular" | "secret";

interface DhOptions {
  catalog?: ContentCatalog;
}

function clone(character: SoulHunterCharacter): SoulHunterCharacter {
  return structuredClone(character);
}

function resourceCost(character: SoulHunterCharacter, cost: { exp: number; ghostCoins: number }): boolean {
  return (
    (character.resources.exp ?? 0) >= cost.exp &&
    (character.ghostCoins ?? 0) >= cost.ghostCoins
  );
}

function ownsCard(character: SoulHunterCharacter, cardId: string): boolean {
  return (
    character.selections.martialArtIds.includes(cardId) ||
    character.selections.spellIds.includes(cardId)
  );
}

function isPurchasableCard(
  card: ReturnType<ContentCatalog["byId"]["get"]>,
): card is MartialCard | SpellCard {
  return Boolean(
    card && card.dhOnly === true && (card.kind === "martial" || card.kind === "spell"),
  );
}

export function canExpandPockets(character: SoulHunterCharacter): boolean {
  return resourceCost(character, DH_COSTS.expandPockets);
}

/** 拓展口袋：消耗 4 经验与 50 鬼币，道具点上限永久 +1，可重复操作 */
export function tryExpandPockets(character: SoulHunterCharacter): DhResult {
  const { exp, ghostCoins } = DH_COSTS.expandPockets;
  const currentExp = character.resources.exp ?? 0;
  const currentCoins = character.ghostCoins ?? 0;
  if (currentExp < exp) {
    return { ok: false, character, error: `经验不足，拓展口袋需要 ${exp} 点经验` };
  }
  if (currentCoins < ghostCoins) {
    return { ok: false, character, error: `鬼币不足，拓展口袋需要 ${ghostCoins} 鬼币` };
  }

  const next = clone(character);
  next.resources.exp = currentExp - exp;
  next.ghostCoins = currentCoins - ghostCoins;
  next.expandedPockets = Math.max(0, Math.floor(character.expandedPockets ?? 0)) + 1;
  return { ok: true, character: next };
}

/** 可购买/授予的 DH 内容，按常规与秘传分组，自动排除已掌握的卡 */
export function dhPurchaseCandidates(
  character: SoulHunterCharacter,
  kind: DhPurchaseKind,
  options: DhOptions = {},
): Array<MartialCard | SpellCard> {
  const catalog = options.catalog ?? defaultCatalog;
  const wantedSecret = kind === "secret";
  return [...catalog.martialArts, ...catalog.spells].filter(
    (card) =>
      card.dhOnly === true &&
      card.secret === wantedSecret &&
      !ownsCard(character, card.id),
  );
}

export interface DhCardReplacementTarget {
  id: string;
  name: string;
  secret: boolean;
  dhOnly: boolean;
}

/** 可被新购武技/术法替换的现有条目：排除天生武技与天生术法 */
export function dhCardReplacementTargets(
  character: SoulHunterCharacter,
  cardId: string,
  options: DhOptions = {},
): DhCardReplacementTarget[] {
  const catalog = options.catalog ?? defaultCatalog;
  const card = catalog.byId.get(cardId);
  if (!isPurchasableCard(card)) return [];
  const ids =
    card.kind === "martial"
      ? character.selections.martialArtIds
      : character.selections.spellIds;
  const baseIds =
    card.kind === "martial"
      ? new Set<string>([BASE_MARTIAL_ID])
      : new Set<string>([BASE_SPELL_ID, ...CHOICE_BASE_SPELL_IDS]);
  const targets: DhCardReplacementTarget[] = [];
  for (const id of ids) {
    if (baseIds.has(id) || id === cardId) continue;
    const existing = catalog.byId.get(id);
    if (!existing || existing.kind !== card.kind) continue;
    targets.push({
      id: existing.id,
      name: existing.name,
      secret: Boolean(existing.secret),
      dhOnly: Boolean(existing.dhOnly),
    });
  }
  return targets;
}

export function canPurchaseDhCard(
  character: SoulHunterCharacter,
  cardId: string,
  options: DhOptions = {},
): boolean {
  const catalog = options.catalog ?? defaultCatalog;
  const card = catalog.byId.get(cardId);
  if (!isPurchasableCard(card)) return false;
  if (ownsCard(character, cardId)) return false;
  if (dhCardReplacementTargets(character, cardId, options).length === 0) return false;
  return resourceCost(
    character,
    card.secret ? DH_COSTS.purchaseSecret : DH_COSTS.purchaseRegular,
  );
}

/** 购买武技/术法：常规 3 经验 + 30 鬼币，秘传 5 经验 + 80 鬼币，需选择一项现有同类知识替换 */
export function tryPurchaseDhCard(
  character: SoulHunterCharacter,
  cardId: string,
  options: DhOptions & { replaceId?: string } = {},
): DhResult {
  const catalog = options.catalog ?? defaultCatalog;
  const card = catalog.byId.get(cardId);
  if (!isPurchasableCard(card)) {
    return { ok: false, character, error: "该内容不可购买" };
  }
  if (ownsCard(character, cardId)) {
    return { ok: false, character, error: `已经掌握「${card.name}」` };
  }
  const cost = card.secret ? DH_COSTS.purchaseSecret : DH_COSTS.purchaseRegular;
  const currentExp = character.resources.exp ?? 0;
  const currentCoins = character.ghostCoins ?? 0;
  if (currentExp < cost.exp) {
    return {
      ok: false,
      character,
      error: `经验不足，购买「${card.name}」需要 ${cost.exp} 点经验`,
    };
  }
  if (currentCoins < cost.ghostCoins) {
    return {
      ok: false,
      character,
      error: `鬼币不足，购买「${card.name}」需要 ${cost.ghostCoins} 鬼币`,
    };
  }

  const kindLabel = card.kind === "martial" ? "武技" : "术法";
  const targets = dhCardReplacementTargets(character, cardId, options);
  if (targets.length === 0) {
    return { ok: false, character, error: `没有可替换的现有${kindLabel}` };
  }
  const replaceId = options.replaceId;
  if (!replaceId) {
    return { ok: false, character, error: `请选择要替换的现有${kindLabel}` };
  }
  const target = targets.find((item) => item.id === replaceId);
  if (!target) {
    return { ok: false, character, error: "替换项无效" };
  }

  const next = clone(character);
  next.resources.exp = currentExp - cost.exp;
  next.ghostCoins = currentCoins - cost.ghostCoins;
  if (card.kind === "martial") {
    next.selections.martialArtIds = next.selections.martialArtIds.map((id) =>
      id === replaceId ? cardId : id,
    );
  } else {
    next.selections.spellIds = next.selections.spellIds.map((id) =>
      id === replaceId ? cardId : id,
    );
  }
  return { ok: true, character: next };
}

const EXTRA_STYLE_EXPANSIONS = new Set<string>([EDGE_EXPANSION_ID, EDGE_RUNNER_EXPANSION_ID]);

/** 额外时髦资源范围：边缘人、边缘行者与阿戈尔风格 */
function isExtraStyle(style: StyleDefinition): boolean {
  return (
    style.dhOnly === true ||
    (style.expansion != null && EXTRA_STYLE_EXPANSIONS.has(style.expansion))
  );
}

/** 可购买时髦动作的范围：边缘人、边缘行者、阿戈尔三个风格组 */
function extraStyleActionIds(catalog: ContentCatalog): Set<string> {
  const ids = new Set<string>();
  for (const style of catalog.styles) {
    if (!isExtraStyle(style)) continue;
    for (const id of style.actionIds) ids.add(id);
  }
  return ids;
}

function masteredStyleActionIds(character: SoulHunterCharacter): Set<string> {
  return new Set([
    ...character.style.actionIds,
    ...(character.style.purchasedActionIds ?? []),
  ]);
}

/** 全部可购买/授予的额外时髦动作（不含已掌握过滤），用于货架固定顺序 */
export function dhStyleActionPool(options: DhOptions = {}): StyleActionCard[] {
  const catalog = options.catalog ?? defaultCatalog;
  const allowed = extraStyleActionIds(catalog);
  return catalog.styleActions.filter(
    (action) => allowed.has(action.id) && action.style !== "通用",
  );
}

export function dhStyleActionCandidates(
  character: SoulHunterCharacter,
  options: DhOptions = {},
): StyleActionCard[] {
  const mastered = masteredStyleActionIds(character);
  return dhStyleActionPool(options).filter((action) => !mastered.has(action.id));
}

function styleActionPurchaseCost(action: StyleActionCard) {
  return { exp: DH_COSTS.purchaseStyleAction.exp, ghostCoins: action.cost };
}

export function canPurchaseDhStyleAction(
  character: SoulHunterCharacter,
  actionId: string,
  options: DhOptions = {},
): boolean {
  const action = dhStyleActionCandidates(character, options).find((item) => item.id === actionId);
  if (!action) return false;
  return resourceCost(character, styleActionPurchaseCost(action));
}

/** 购买时髦动作：2 经验 + 时髦值张鬼币，直接替换当前对应档位动作 */
export function tryPurchaseDhStyleAction(
  character: SoulHunterCharacter,
  actionId: string,
  options: DhOptions = {},
): DhResult {
  const catalog = options.catalog ?? defaultCatalog;
  const allowed = extraStyleActionIds(catalog);
  const action = catalog.byId.get(actionId);
  if (
    !action ||
    action.kind !== "styleAction" ||
    action.style === "通用" ||
    !allowed.has(actionId)
  ) {
    return { ok: false, character, error: "该时髦动作不可购买" };
  }
  if (masteredStyleActionIds(character).has(actionId)) {
    return { ok: false, character, error: `已经掌握时髦动作「${action.name}」` };
  }
  const cost = styleActionPurchaseCost(action);
  const currentExp = character.resources.exp ?? 0;
  const currentCoins = character.ghostCoins ?? 0;
  if (currentExp < cost.exp) {
    return {
      ok: false,
      character,
      error: `经验不足，购买「${action.name}」需要 ${cost.exp} 点经验`,
    };
  }
  if (currentCoins < cost.ghostCoins) {
    return {
      ok: false,
      character,
      error: `鬼币不足，购买「${action.name}」需要 ${cost.ghostCoins} 鬼币`,
    };
  }

  const next = clone(character);
  next.resources.exp = currentExp - cost.exp;
  next.ghostCoins = currentCoins - cost.ghostCoins;
  // 同一档位只保留最新购入的动作，旧替换记录一并让位
  const purchased = (next.style.purchasedActionIds ?? []).filter((id) => {
    const existing = catalog.byId.get(id);
    return !(existing?.kind === "styleAction" && existing.style !== "通用" && existing.cost === action.cost);
  });
  next.style.purchasedActionIds = [...purchased, actionId];
  next.style.actionIds = applyPurchasedStyleActions(catalog, next.style.actionIds, [actionId]);
  return { ok: true, character: next };
}
