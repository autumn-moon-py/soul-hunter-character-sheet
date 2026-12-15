"use client";

import { create } from "zustand";
import {
  BASE_MARTIAL_ID,
  BASE_SPELL_ID,
  CHOICE_BASE_SPELL_IDS,
  EDGE_EXPANSION_ID,
  EDGE_RUNNER_EXPANSION_ID,
  NETRUNNER_SPECIALTY_ID,
  catalog,
} from "@/src/content";
import { createInitialCharacter } from "@/src/rules/create-character";
import { createCyberwareItem } from "@/src/rules/cyberware";
import { derive } from "@/src/rules/derive";
import { MAX_SOUL_ITEMS, createSoulItem } from "@/src/rules/items";
import { expandKarmaTagNames } from "@/src/rules/karma";
import { requiredStyleActionIds } from "@/src/rules/quotas";
import { createDefaultStampSlots, createStampSlot } from "@/src/rules/stampbook";
import type {
  AttributeId,
  CyberwareItem,
  SkillId,
  SoulHunterAbility,
  SoulHunterCharacter,
  SoulHunterIdentity,
  SoulHunterItem,
  SoulHunterResources,
  StampSlot,
} from "@/src/types";

export type CardKind = "martial" | "spell" | "quickhack" | "specialty" | "imprint";

interface CharacterStore {
  character: SoulHunterCharacter;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setCharacter: (character: SoulHunterCharacter) => void;
  update: (mutator: (draft: SoulHunterCharacter) => void) => void;
  setIdentityField: (field: keyof SoulHunterIdentity, value: string) => void;
  setBond: (category: string, name: string) => void;
  setAttribute: (attribute: AttributeId, value: number) => void;
  setInsight: (value: number) => void;
  setSkillAllocation: (skill: SkillId, value: number) => void;
  setAbilityField: (field: keyof SoulHunterAbility, value: string) => void;
  setStyle: (styleId: string) => void;
  setExpansionEnabled: (expansionId: string, enabled: boolean) => void;
  addCyberware: (input?: Partial<Omit<CyberwareItem, "id">> & { id?: string }) => void;
  updateCyberware: (id: string, patch: Partial<Omit<CyberwareItem, "id">>) => void;
  removeCyberware: (id: string) => void;
  addItem: (input?: Partial<Omit<SoulHunterItem, "id">> & { id?: string }) => void;
  updateItem: (id: string, patch: Partial<Omit<SoulHunterItem, "id">>) => void;
  removeItem: (id: string) => void;
  setStartingKarmaTag: (name: string) => void;
  addEmptyKarmaTag: () => void;
  renameKarmaTag: (index: number, name: string) => void;
  removeKarmaTag: (index: number) => void;
  setEventKarma: (value: number) => void;
  setCombinedStyle: (input: {
    name: string;
    styleIds: string[];
    actionIds: string[];
  }) => void;
  setSoulWeaponField: (
    field: "name" | "form" | "appearance",
    value: string,
  ) => void;
  addCard: (kind: CardKind, id: string) => void;
  removeCard: (kind: CardKind, id: string) => void;
  replaceCard: (kind: CardKind, oldId: string, newId: string) => void;
  setUltimate: (tier: 1 | 2, id?: string) => void;
  setResource: (key: keyof SoulHunterResources, value: number) => void;
  setExperienceTags: (tags: string[]) => void;
  setPockets: (value: string) => void;
  setStampSlotField: (
    id: string,
    field: keyof Pick<StampSlot, "dh" | "moduleName" | "date" | "note">,
    value: string,
  ) => void;
  addStampSlot: () => void;
  removeStampSlot: (id: string) => void;
}

function clone(character: SoulHunterCharacter): SoulHunterCharacter {
  return structuredClone(character);
}

type ArraySelectionKey =
  | "martialArtIds"
  | "spellIds"
  | "quickhackIds"
  | "specialtyIds"
  | "imprintIds";

function ensureStampbook(character: SoulHunterCharacter) {
  if (!character.stampbook) {
    character.stampbook = {
      slots: createDefaultStampSlots(),
    };
  }
  return character.stampbook;
}

function selectionKey(kind: CardKind): ArraySelectionKey {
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

export const useCharacterStore = create<CharacterStore>((set, get) => ({
  character: createInitialCharacter(),
  hydrated: false,

  setHydrated: (value) => set({ hydrated: value }),
  setCharacter: (character) => {
    const netrunner = character.selections.specialtyIds.includes(NETRUNNER_SPECIALTY_ID);
    set({
      character: {
        ...character,
        selections: {
          ...character.selections,
          // 未选「网行者」时不留快速破解，避免切换专长后残留
          quickhackIds: netrunner ? (character.selections.quickhackIds ?? []) : [],
        },
        cyberware: character.cyberware ?? [],
        items: character.items ?? [],
        netrunner,
        karmaTags: expandKarmaTagNames(character.karmaTags ?? [], catalog.karmaTags),
      },
    });
  },

  update: (mutator) =>
    set((state) => {
      const draft = clone(state.character);
      mutator(draft);
      return { character: draft };
    }),


  setIdentityField: (field, value) =>
    get().update((draft) => {
      draft.identity[field] = value;
    }),

  setBond: (category, name) =>
    get().update((draft) => {
      const edgeEnabled = draft.expansions.includes(EDGE_EXPANSION_ID);
      const runnerEnabled = draft.expansions.includes(EDGE_RUNNER_EXPANSION_ID);
      const bondPool = edgeEnabled
        ? catalog.edgeBonds
        : runnerEnabled
          ? catalog.runnerBonds
          : catalog.bonds;
      const previousTag = draft.bond?.experienceTag;
      const clearPreviousTag = () => {
        if (previousTag) {
          draft.experienceTags = draft.experienceTags.filter((tag) => tag !== previousTag);
        }
      };

      // 清空羁绊
      if (!category) {
        draft.bond = undefined;
        clearPreviousTag();
        return;
      }

      const bond = name
        ? bondPool.find(
            (candidate) => candidate.category === category && candidate.name === name,
          )
        : undefined;

      // 只选类别、未选具体关系，或关系不在范例表中
      if (!bond) {
        draft.bond = { category, name: name ?? "" };
        clearPreviousTag();
        return;
      }

      // 规则 2.2：确定羁绊后获得一个对应经历标签；切换羁绊时替换旧标签
      const nextTag = bond.experienceTag ?? "";
      let tags = draft.experienceTags;
      if (previousTag) tags = tags.filter((tag) => tag !== previousTag);
      if (nextTag && !tags.includes(nextTag)) tags = [...tags, nextTag];

      draft.experienceTags = tags.slice(0, 3);
      draft.bond = {
        category: bond.category,
        name: bond.name,
        description: bond.description,
        experienceTag: nextTag,
      };
    }),

  setAttribute: (attribute, value) =>
    get().update((draft) => {
      // 0 表示尚未分配；灵识由玩家单独填写，不再随属性联动
      draft.attributes[attribute] = Math.max(0, Math.min(9, Math.round(value)));
      // 心魂不足 SSS+ 时，第二项专精不再成立
      if (draft.attributes.soul < 9) draft.ability.specialization2 = undefined;
    }),

  setInsight: (value) =>
    get().update((draft) => {
      draft.insight = Math.max(0, Math.round(value));
    }),

  setSkillAllocation: (skill, value) =>
    get().update((draft) => {
      const next = Math.max(0, Math.round(value));
      draft.skills[skill] = next;
      const derived = derive(draft);
      if (derived.skillPointsSpent > derived.skillPointsTotal) {
        draft.skills[skill] = Math.max(0, next - (derived.skillPointsSpent - derived.skillPointsTotal));
      }
    }),

  setAbilityField: (field, value) =>
    get().update((draft) => {
      draft.ability[field] = value;
    }),

  setStyle: (styleId) =>
    get().update((draft) => {
      draft.style = {
        mode: "preset",
        styleId,
        actionIds: styleId
          ? requiredStyleActionIds(
              catalog,
              { mode: "preset", styleId, actionIds: [] },
              draft.expansions,
            )
          : [],
      };
    }),

  setExpansionEnabled: (expansionId, enabled) =>
    get().update((draft) => {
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
        draft.style.actionIds = draft.style.actionIds.filter((id) => !isExpansionCard(id));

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
          draft.style.actionIds = Array.from(new Set([...draft.style.actionIds, ...required]));
        }
        return;
      }

      draft.expansions = draft.expansions.filter((id) => id !== expansionId);
      if (expansionId === EDGE_EXPANSION_ID || expansionId === EDGE_RUNNER_EXPANSION_ID) {
        resetBond();
      }
      if (expansionId === EDGE_EXPANSION_ID) clearEdgeData();
      if (expansionId === EDGE_RUNNER_EXPANSION_ID) clearRunnerData();
      clearExpansionCards(expansionId);
    }),

  addCyberware: (input) =>
    get().update((draft) => {
      if (!draft.expansions.includes(EDGE_RUNNER_EXPANSION_ID)) return;
      draft.cyberware = [...(draft.cyberware ?? []), { ...createCyberwareItem(), ...input }];
    }),

  updateCyberware: (id, patch) =>
    get().update((draft) => {
      const item = draft.cyberware?.find((entry) => entry.id === id);
      if (!item) return;
      Object.assign(item, patch);
    }),

  removeCyberware: (id) =>
    get().update((draft) => {
      draft.cyberware = (draft.cyberware ?? []).filter((item) => item.id !== id);
    }),

  addItem: (input) =>
    get().update((draft) => {
      const items = draft.items ?? (draft.items = []);
      if (items.length >= MAX_SOUL_ITEMS) return;
      items.push({ ...createSoulItem(), ...input });
    }),

  updateItem: (id, patch) =>
    get().update((draft) => {
      const item = draft.items?.find((entry) => entry.id === id);
      if (!item) return;
      Object.assign(item, patch);
    }),

  removeItem: (id) =>
    get().update((draft) => {
      draft.items = (draft.items ?? []).filter((item) => item.id !== id);
    }),

  setStartingKarmaTag: (name) =>
    get().update((draft) => {
      if (!draft.expansions.includes(EDGE_EXPANSION_ID)) return;
      const category = draft.bond?.category;
      if (!category) return;
      const definition = catalog.karmaTags.find(
        (tag) => tag.category === category && tag.name === name,
      );
      if (!definition) return;
      const others = (draft.karmaTags ?? []).filter((tag) => !tag.starting);
      draft.karmaTags = [
        { name: `${definition.name}：${definition.description}`, starting: true },
        ...others,
      ];
    }),

  addEmptyKarmaTag: () =>
    get().update((draft) => {
      if (!draft.expansions.includes(EDGE_EXPANSION_ID)) return;
      draft.karmaTags = [...(draft.karmaTags ?? []), { name: "" }];
    }),

  renameKarmaTag: (index, name) =>
    get().update((draft) => {
      const tag = draft.karmaTags?.[index];
      if (!tag) return;
      tag.name = name;
    }),

  removeKarmaTag: (index) =>
    get().update((draft) => {
      const tags = draft.karmaTags ?? [];
      if (!tags[index]) return;
      draft.karmaTags = tags.filter((_, itemIndex) => itemIndex !== index);
    }),

  setEventKarma: (value) =>
    get().update((draft) => {
      draft.eventKarma = Math.max(0, Math.round(value));
    }),

  setCombinedStyle: ({ name, styleIds, actionIds }) =>
    get().update((draft) => {
      draft.style = {
        mode: "combined",
        name,
        styleIds,
        actionIds,
      };
    }),

  setSoulWeaponField: (field, value) =>
    get().update((draft) => {
      draft.soulWeapon = {
        ...(draft.soulWeapon ?? { name: "" }),
        [field]: value,
      };
    }),

  addCard: (kind, id) =>
    get().update((draft) => {
      const card = catalog.byId.get(id);
      if (!card || card.kind !== kind) return;
      if (card.expansion && !draft.expansions.includes(card.expansion)) return;

      const key = selectionKey(kind);
      const current = draft.selections[key];
      if (current.includes(id)) return;

      if (kind === "spell" && draft.attributes.mind < 5) {
        const isChoice = CHOICE_BASE_SPELL_IDS.some((spellId) => spellId === id);
        const otherChosen = CHOICE_BASE_SPELL_IDS.some(
          (spellId) => spellId !== id && draft.selections.spellIds.includes(spellId),
        );
        if (isChoice && otherChosen) return;
      }

      draft.selections[key] = [...draft.selections[key], id];
      if (kind === "specialty" && id === NETRUNNER_SPECIALTY_ID) {
        draft.netrunner = true;
      }
    }),

  removeCard: (kind, id) =>
    get().update((draft) => {
      if (kind === "martial" && id === BASE_MARTIAL_ID) return;
      if (kind === "spell" && id === BASE_SPELL_ID) return;
      if (
        kind === "spell" &&
        draft.attributes.mind >= 5 &&
        CHOICE_BASE_SPELL_IDS.includes(id as (typeof CHOICE_BASE_SPELL_IDS)[number])
      ) {
        return;
      }

      const key = selectionKey(kind);
      draft.selections[key] = draft.selections[key].filter(
        (candidate) => candidate !== id,
      );
      if (kind === "specialty" && id === NETRUNNER_SPECIALTY_ID) {
        draft.netrunner = false;
        draft.selections.quickhackIds = [];
      }
    }),

  replaceCard: (kind, oldId, newId) =>
    get().update((draft) => {
      const card = catalog.byId.get(newId);
      if (!card || card.kind !== kind) return;
      if (card.expansion && !draft.expansions.includes(card.expansion)) return;
      const key = selectionKey(kind);
      const ids = draft.selections[key];
      if (!ids.includes(oldId) || ids.includes(newId)) return;
      draft.selections[key] = ids.map((id) => (id === oldId ? newId : id));
      if (kind === "specialty") {
        draft.netrunner = draft.selections.specialtyIds.includes(NETRUNNER_SPECIALTY_ID);
        if (!draft.netrunner) draft.selections.quickhackIds = [];
      }
    }),

  setUltimate: (tier, id) =>
    get().update((draft) => {
      if (!id) {
        if (tier === 1) draft.selections.ultimateTier1Id = undefined;
        else draft.selections.ultimateTier2Id = undefined;
        return;
      }
      const card = catalog.byId.get(id);
      if (card?.kind !== "ultimate" || card.tier !== tier) return;
      if (card.expansion && !draft.expansions.includes(card.expansion)) return;
      if (tier === 1) draft.selections.ultimateTier1Id = id;
      else draft.selections.ultimateTier2Id = id;
    }),

  setResource: (key, value) =>
    get().update((draft) => {
      draft.resources[key] = Math.max(0, Math.round(value));
    }),

  setExperienceTags: (tags) =>
    get().update((draft) => {
      draft.experienceTags = tags.slice(0, 3).map((tag) => tag.trim());
    }),

  setPockets: (value) =>
    get().update((draft) => {
      draft.pockets = value;
    }),

  setStampSlotField: (id, field, value) =>
    get().update((draft) => {
      const slot = ensureStampbook(draft).slots.find((item) => item.id === id);
      if (slot) slot[field] = value;
    }),

  addStampSlot: () =>
    get().update((draft) => {
      const stampbook = ensureStampbook(draft);
      stampbook.slots.push(createStampSlot());
    }),

  removeStampSlot: (id) =>
    get().update((draft) => {
      const stampbook = ensureStampbook(draft);
      stampbook.slots = stampbook.slots.filter((slot) => slot.id !== id);
    }),
}));

export function isCardSelected(
  character: SoulHunterCharacter,
  kind: CardKind,
  id: string,
): boolean {
  const key = selectionKey(kind);
  return (character.selections[key] as string[]).includes(id);
}


