import {
  BASE_MARTIAL_ID,
  BASE_SPELL_ID,
  CHOICE_BASE_SPELL_IDS,
  EDGE_EXPANSION_ID,
  EDGE_RUNNER_EXPANSION_ID,
  NETRUNNER_SPECIALTY_ID,
  catalog as defaultCatalog,
} from "../content";
import type {
  AttributeId,
  ContentCatalog,
  CyberwareCategory,
  CyberwareItem,
  SkillId,
  SoulHunterCharacter,
} from "../types";
import { createCyberwareId } from "./cyberware";
import { applyPurchasedStyleActions, requiredStyleActionIds } from "./quotas";

type CardOperationKind = "martial" | "spell" | "quickhack" | "specialty" | "imprint";

/**
 * 受控变更操作：MCP 提案与网页面板共用。
 * 这里只定义「意图」，最终落库仍由 store 的 action 执行。
 */
export type CharacterOperation =
  | { op: "setAttribute"; attribute: AttributeId; value: number }
  | { op: "setInsight"; value: number }
  | { op: "setSkill"; skill: SkillId; value: number }
  | { op: "addCard"; kind: CardOperationKind; id: string }
  | { op: "removeCard"; kind: CardOperationKind; id: string }
  | { op: "replaceCard"; kind: CardOperationKind; oldId: string; newId: string }
  | { op: "setUltimate"; tier: 1 | 2; id?: string }
  | { op: "setStyle"; styleId: string }
  | { op: "setCombinedStyle"; name: string; styleIds: string[]; actionIds: string[] }
  | { op: "setExpansion"; expansionId: string; enabled: boolean }
  | { op: "setStartingKarmaTag"; name: string }
  | { op: "setBond"; category: string; name: string }
  | {
      op: "setAbilityField";
      field: "name" | "description" | "defect" | "specialization" | "specialization2";
      value: string;
    }
  | { op: "setExperienceTags"; tags: string[] }
  | { op: "setSoulWeaponName"; value: string }
  | { op: "setSoulWeaponField"; field: "name" | "form" | "appearance"; value: string }
  | {
      op: "addCyberware";
      id?: string;
      name: string;
      slots: 1 | 2;
      categories: CyberwareCategory[];
      description: string;
      broken?: boolean;
    }
  | {
      op: "updateCyberware";
      id: string;
      name?: string;
      slots?: 1 | 2;
      categories?: CyberwareCategory[];
      description?: string;
      broken?: boolean;
    }
  | { op: "removeCyberware"; id: string }
  | { op: "setPockets"; value: string }
  | {
      op: "setIdentityField";
      field: "name" | "codename" | "gender" | "age" | "background";
      value: string;
    };

interface SimulateResult {
  character: SoulHunterCharacter;
  warnings: string[];
}

type SelectionKey =
  | "martialArtIds"
  | "spellIds"
  | "quickhackIds"
  | "specialtyIds"
  | "imprintIds";

function selectionKey(kind: CardOperationKind): SelectionKey {
  switch (kind) {
    case "martial":
      return "martialArtIds";
    case "spell":
      return "spellIds";
    case "quickhack":
      return "quickhackIds";
    case "specialty":
      return "specialtyIds";
    case "imprint":
      return "imprintIds";
  }
}

/**
 * 启用或禁用扩展，并清理与扩展绑定的数据。
 * MCP 操作、网页 store 与预演共用同一套逻辑，避免两边行为漂移。
 */
export function applyExpansionChange(
  draft: SoulHunterCharacter,
  expansionId: string,
  enabled: boolean,
  catalog: ContentCatalog = defaultCatalog,
): boolean {
  if (!catalog.expansions.some((item) => item.id === expansionId)) return false;

  // 两个扮演扩展互斥，切换时连同旧数据一起清掉，避免羁绊体系混用
  const resetBond = () => {
    const previousTag = draft.bond?.experienceTag;
    if (previousTag) {
      draft.experienceTags = draft.experienceTags.filter((tag) => tag !== previousTag);
    }
    draft.bond = undefined;
  };
  const clearRunnerData = () => {
    draft.selections.quickhackIds = [];
    draft.cyberware = [];
    draft.netrunner = false;
  };
  const clearEdgeData = () => {
    draft.karmaTags = [];
    draft.eventKarma = 0;
  };
  // 清掉某个扩展下的已选卡牌与风格，避免留下无法解释的存档
  const clearExpansionCards = (expId: string) => {
    const isExpansionCard = (cardId: string) =>
      catalog.byId.get(cardId)?.expansion === expId;
    draft.selections.martialArtIds = draft.selections.martialArtIds.filter(
      (id) => !isExpansionCard(id),
    );
    draft.selections.spellIds = draft.selections.spellIds.filter((id) => !isExpansionCard(id));
    draft.selections.quickhackIds = (draft.selections.quickhackIds ?? []).filter(
      (id) => !isExpansionCard(id),
    );
    draft.selections.specialtyIds = draft.selections.specialtyIds.filter(
      (id) => !isExpansionCard(id),
    );
    draft.selections.imprintIds = draft.selections.imprintIds.filter(
      (id) => !isExpansionCard(id),
    );
    // 黑市购入的时髦动作不随扩展关闭被清掉
    const purchasedStyleIds = new Set(draft.style.purchasedActionIds ?? []);
    draft.style.actionIds = draft.style.actionIds.filter(
      (id) => !isExpansionCard(id) || purchasedStyleIds.has(id),
    );

    if (draft.style.mode === "combined") {
      draft.style.styleIds = (draft.style.styleIds ?? []).filter((styleId) => {
        const style = catalog.styles.find((item) => item.id === styleId);
        return style?.expansion !== expId;
      });
      return;
    }
    const preset = draft.style.styleId
      ? catalog.styles.find((item) => item.id === draft.style.styleId)
      : undefined;
    if (preset?.expansion === expId) {
      draft.style = { mode: "preset", styleId: "", actionIds: [] };
    }
  };

  if (enabled) {
    draft.expansions = Array.from(new Set([...draft.expansions, expansionId]));
    const opponent =
      expansionId === EDGE_EXPANSION_ID
        ? EDGE_RUNNER_EXPANSION_ID
        : expansionId === EDGE_RUNNER_EXPANSION_ID
          ? EDGE_EXPANSION_ID
          : null;
    if (opponent) {
      draft.expansions = draft.expansions.filter((id) => id !== opponent);
      if (opponent === EDGE_EXPANSION_ID) clearEdgeData();
      if (opponent === EDGE_RUNNER_EXPANSION_ID) clearRunnerData();
      clearExpansionCards(opponent);
      resetBond();
    }
    if (expansionId === EDGE_EXPANSION_ID) clearEdgeData();
    if (expansionId === EDGE_RUNNER_EXPANSION_ID) clearRunnerData();
    // 启用拓展后补齐新可用的通用时髦动作，避免已有风格缺少动作
    if (draft.style.actionIds.length > 0) {
      const required = requiredStyleActionIds(catalog, draft.style, draft.expansions);
      draft.style.actionIds = applyPurchasedStyleActions(
        catalog,
        Array.from(new Set([...draft.style.actionIds, ...required])),
        draft.style.purchasedActionIds,
      );
    }
    return true;
  }

  draft.expansions = draft.expansions.filter((id) => id !== expansionId);
  if (expansionId === EDGE_EXPANSION_ID || expansionId === EDGE_RUNNER_EXPANSION_ID) {
    resetBond();
  }
  if (expansionId === EDGE_EXPANSION_ID) clearEdgeData();
  if (expansionId === EDGE_RUNNER_EXPANSION_ID) clearRunnerData();
  clearExpansionCards(expansionId);
  return true;
}

/**
 * 在角色副本上预演操作，供 diff、校验与提案预览使用。
 * 数值类修正（技能点截断等）不在预演中做，交给 validate 暴露，应用时以 store 为准。
 */
export function simulateOps(
  character: SoulHunterCharacter,
  operations: readonly CharacterOperation[],
  options: { catalog?: ContentCatalog } = {},
): SimulateResult {
  const catalog = options.catalog ?? defaultCatalog;
  const next = structuredClone(character);
  next.selections.quickhackIds ??= [];
  const warnings: string[] = [];

  for (const op of operations) {
    switch (op.op) {
      case "setAttribute": {
        next.attributes[op.attribute] = Math.max(0, Math.min(9, Math.round(op.value)));
        if (next.attributes.soul < 9) next.ability.specialization2 = undefined;
        break;
      }
      case "setInsight": {
        next.insight = Math.max(0, Math.round(op.value));
        break;
      }
      case "setSkill": {
        next.skills[op.skill] = Math.max(0, Math.round(op.value));
        break;
      }
      case "addCard": {
        const card = catalog.byId.get(op.id);
        if (!card || card.kind !== op.kind) {
          warnings.push(`跳过不存在的卡片：${op.id}`);
          break;
        }
        const key = selectionKey(op.kind);
        if (next.selections[key].includes(op.id)) break;
        if (op.kind === "spell" && next.attributes.mind < 5) {
          const isChoice = CHOICE_BASE_SPELL_IDS.some((id) => id === op.id);
          const otherChosen = CHOICE_BASE_SPELL_IDS.some(
            (id) => id !== op.id && next.selections.spellIds.includes(id),
          );
          if (isChoice && otherChosen) break;
        }
        next.selections[key] = [...next.selections[key], op.id];
        if (op.kind === "specialty" && op.id === NETRUNNER_SPECIALTY_ID) {
          next.netrunner = true;
        }
        break;
      }
      case "removeCard": {
        if (op.kind === "martial" && op.id === BASE_MARTIAL_ID) break;
        if (op.kind === "spell" && op.id === BASE_SPELL_ID) break;
        if (
          op.kind === "spell" &&
          next.attributes.mind >= 5 &&
          CHOICE_BASE_SPELL_IDS.some((id) => id === op.id)
        ) {
          break;
        }
        const key = selectionKey(op.kind);
        next.selections[key] = next.selections[key].filter((id) => id !== op.id);
        if (op.kind === "specialty" && op.id === NETRUNNER_SPECIALTY_ID) {
          next.netrunner = false;
          next.selections.quickhackIds = [];
        }
        break;
      }
      case "replaceCard": {
        const card = catalog.byId.get(op.newId);
        if (!card || card.kind !== op.kind) {
          warnings.push(`跳过不存在的替换卡片：${op.newId}`);
          break;
        }
        const key = selectionKey(op.kind);
        if (!next.selections[key].includes(op.oldId)) break;
        if (next.selections[key].includes(op.newId)) break;
        next.selections[key] = next.selections[key].map((id) =>
          id === op.oldId ? op.newId : id,
        );
        if (op.kind === "specialty") {
          next.netrunner = next.selections.specialtyIds.includes(NETRUNNER_SPECIALTY_ID);
          if (!next.netrunner) next.selections.quickhackIds = [];
        }
        break;
      }
      case "setUltimate": {
        if (!op.id) {
          if (op.tier === 1) next.selections.ultimateTier1Id = undefined;
          else next.selections.ultimateTier2Id = undefined;
          break;
        }
        if (op.tier === 1) next.selections.ultimateTier1Id = op.id;
        else next.selections.ultimateTier2Id = op.id;
        break;
      }
      case "setStyle": {
        next.style = {
          mode: "preset",
          styleId: op.styleId,
          actionIds: op.styleId
            ? requiredStyleActionIds(
                catalog,
                { mode: "preset", styleId: op.styleId, actionIds: [] },
                next.expansions,
              )
            : [],
        };
        break;
      }
      case "setCombinedStyle": {
        next.style = {
          mode: "combined",
          name: op.name,
          styleIds: [...op.styleIds],
          actionIds: [...op.actionIds],
        };
        break;
      }
      case "setExpansion": {
        if (!applyExpansionChange(next, op.expansionId, op.enabled, catalog)) {
          warnings.push(`跳过不存在的扩展：${op.expansionId}`);
        }
        break;
      }
      case "setStartingKarmaTag": {
        if (!next.expansions.includes(EDGE_EXPANSION_ID)) break;
        const raw = op.name.trim();
        if (!raw) break;
        const category = next.bond?.category;
        const definition = category
          ? catalog.karmaTags.find((tag) => tag.category === category && tag.name === raw)
          : undefined;
        const name = definition
          ? `${definition.name}：${definition.description}`
          : raw;
        const others = (next.karmaTags ?? []).filter((tag) => !tag.starting);
        next.karmaTags = [{ name, starting: true }, ...others];
        break;
      }
      case "setBond": {
        const previousTag = next.bond?.experienceTag;
        const clearPrevious = () => {
          if (previousTag) {
            next.experienceTags = next.experienceTags.filter((tag) => tag !== previousTag);
          }
        };
        if (!op.category) {
          next.bond = undefined;
          clearPrevious();
          break;
        }
        const bondPool = next.expansions.includes(EDGE_EXPANSION_ID)
          ? catalog.edgeBonds
          : next.expansions.includes(EDGE_RUNNER_EXPANSION_ID)
            ? catalog.runnerBonds
            : catalog.bonds;
        const bond = op.name
          ? bondPool.find(
              (candidate) => candidate.category === op.category && candidate.name === op.name,
            )
          : undefined;
        if (!bond) {
          next.bond = { category: op.category, name: op.name };
          clearPrevious();
          break;
        }
        const nextTag = bond.experienceTag ?? "";
        clearPrevious();
        let tags = next.experienceTags;
        if (nextTag && !tags.includes(nextTag)) tags = [...tags, nextTag];
        next.experienceTags = tags.slice(0, 3);
        next.bond = {
          category: bond.category,
          name: bond.name,
          description: bond.description,
          experienceTag: nextTag,
        };
        break;
      }
      case "setAbilityField": {
        if (op.field === "specialization2" && next.attributes.soul < 9) break;
        next.ability[op.field] = op.value;
        break;
      }
      case "setExperienceTags": {
        next.experienceTags = op.tags.slice(0, 3).map((tag) => tag.trim());
        break;
      }
      case "setSoulWeaponName": {
        next.soulWeapon = { ...(next.soulWeapon ?? { name: "" }), name: op.value };
        break;
      }
      case "setSoulWeaponField": {
        next.soulWeapon = {
          ...(next.soulWeapon ?? { name: "" }),
          [op.field]: op.value,
        };
        break;
      }
      case "addCyberware": {
        if (!next.expansions.includes(EDGE_RUNNER_EXPANSION_ID)) {
          warnings.push("未启用边缘行者，跳过义体");
          break;
        }
        const item: CyberwareItem = {
          id: op.id ?? createCyberwareId(),
          name: op.name,
          slots: op.slots,
          categories: [...op.categories],
          description: op.description,
          broken: op.broken ?? false,
        };
        next.cyberware = [...(next.cyberware ?? []), item];
        break;
      }
      case "updateCyberware": {
        const item = next.cyberware?.find((entry) => entry.id === op.id);
        if (!item) {
          warnings.push(`跳过不存在的义体：${op.id}`);
          break;
        }
        if (op.name !== undefined) item.name = op.name;
        if (op.slots !== undefined) item.slots = op.slots;
        if (op.categories !== undefined) item.categories = [...op.categories];
        if (op.description !== undefined) item.description = op.description;
        if (op.broken !== undefined) item.broken = op.broken;
        break;
      }
      case "removeCyberware": {
        if (!next.cyberware?.some((entry) => entry.id === op.id)) {
          warnings.push(`跳过不存在的义体：${op.id}`);
          break;
        }
        next.cyberware = next.cyberware.filter((entry) => entry.id !== op.id);
        break;
      }
      case "setPockets": {
        next.pockets = op.value;
        break;
      }
      case "setIdentityField": {
        next.identity[op.field] = op.value;
        break;
      }
    }
  }

  return { character: next, warnings };
}
