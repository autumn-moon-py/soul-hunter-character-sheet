import type { ContentCatalog, SoulHunterStyle } from "../types";
import { BASE_SPELL_ID, CHOICE_BASE_SPELL_IDS } from "../content";
import {
  MARTIAL_THRESHOLDS,
  SPELL_THRESHOLDS,
} from "./constants";
import { strengthFromValue } from "./grades";

export function martialQuota(body: number): number {
  const base = MARTIAL_THRESHOLDS.filter((threshold) => body >= threshold).length;
  // 官方拓展允许属性突破 9，体魄达到 11 时再多一项
  return base + (body >= 11 ? 1 : 0);
}

export function spellQuota(mind: number): number {
  return 2 * SPELL_THRESHOLDS.filter((threshold) => mind >= threshold).length;
}

/** 边缘行者：快速破解沿用术法的智慧档位节奏 */
export function quickhackQuota(mind: number): number {
  return spellQuota(mind);
}

/** 边缘行者：义体插槽上限 = 2 + 体魄强度 */
export function cyberwareSlotsMax(body: number): number {
  return 2 + strengthFromValue(body);
}

export function specialtyQuota(insight: number): number {
  if (insight >= 16) return 2;
  if (insight >= 10) return 1;
  return 0;
}

export function ultimateQuota(insight: number): number {
  if (insight >= 18) return 2;
  if (insight >= 14) return 1;
  return 0;
}

/** 灵识 12 或心魂 C(3) 提前觉醒灵魂武器 */
export function hasSoulWeapon(insight: number, soul: number): boolean {
  return insight >= 12 || soul >= 3;
}

/**
 * 免费印记：
 * - 获得灵魂武器时（灵识 12 或心魂 3）自带 1 枚；
 * - 心魂达到 5（A级）时再获得 1 枚；
 * - 之后只能消耗经验锻造。
 */
export function freeImprintQuota(insight: number, soul: number): number {
  if (soul >= 5) return 2;
  return hasSoulWeapon(insight, soul) ? 1 : 0;
}

/**
 * 灵能印记总数上限：不超过心魂强度（规则书 2.6）。
 * 心魂 5 之前若觉醒武器保底为 1，心魂达到 5 之后上限为心魂强度。
 */
export function imprintQuota(insight: number, soul: number): number {
  if (!hasSoulWeapon(insight, soul)) return 0;
  if (soul < 5) return 1;
  return strengthFromValue(soul);
}

/**
 * 已实际习得的必选天生术法数。
 * 天生术法不占自选名额，但缺失的天生也不能被提前扣除，
 * 否则会把一项自选术法误当成缺失的天生名额。
 */
export function selectedBaseSpellCount(
  spellIds: readonly string[],
  mind: number,
): number {
  const chosen = CHOICE_BASE_SPELL_IDS.filter((id) => spellIds.includes(id));
  const required = [
    BASE_SPELL_ID,
    ...(mind >= 5 ? CHOICE_BASE_SPELL_IDS : chosen.slice(0, 1)),
  ];
  return required.filter((id) => spellIds.includes(id)).length;
}

export function universalStyleActions(
  catalog: ContentCatalog,
  expansions: readonly string[],
): string[] {
  return catalog.styleActions
    .filter(
      (action) =>
        action.style === "通用" &&
        (!action.expansion || expansions.includes(action.expansion)),
    )
    .map((action) => action.id);
}

export function styleActionQuota(
  catalog: ContentCatalog,
  style: SoulHunterStyle,
  expansions: readonly string[],
): number {
  const universal = universalStyleActions(catalog, expansions).length;
  if (style.mode === "combined") {
    return 5 + universal;
  }
  const preset = catalog.styles.find((candidate) => candidate.id === style.styleId);
  if (!preset || preset.name === "通用") {
    return universal;
  }
  return preset.actionIds.length + universal;
}

export function requiredStyleActionIds(
  catalog: ContentCatalog,
  style: SoulHunterStyle,
  expansions: readonly string[],
): string[] {
  const universal = universalStyleActions(catalog, expansions);
  if (style.mode === "combined") {
    return universal;
  }
  const preset = catalog.styles.find((candidate) => candidate.id === style.styleId);
  if (!preset || preset.name === "通用") {
    return universal;
  }
  return [...preset.actionIds, ...universal];
}

/**
 * 黑市购得的时髦动作按时髦值档位替换当前动作；通用动作与其他档位保持不动。
 * purchasedActionIds 同时承担已购记录，切换风格重建动作时仍能套用。
 */
export function applyPurchasedStyleActions(
  catalog: ContentCatalog,
  actionIds: readonly string[],
  purchasedActionIds: readonly string[] | undefined,
): string[] {
  const purchased = (purchasedActionIds ?? []).flatMap((id) => {
    const card = catalog.byId.get(id);
    return card?.kind === "styleAction" ? [card] : [];
  });
  if (purchased.length === 0) return [...actionIds];

  let next = [...actionIds];
  for (const action of purchased) {
    next = next.filter((id) => {
      const card = catalog.byId.get(id);
      return !(card?.kind === "styleAction" && card.style !== "通用" && card.cost === action.cost);
    });
    if (!next.includes(action.id)) next.push(action.id);
  }
  return next;
}
