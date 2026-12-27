import { BASE_MARTIAL_ID, BASE_SPELL_ID, CHOICE_BASE_SPELL_IDS, catalog } from "@/src/content";
import { selectedBaseSpellCount } from "@/src/rules/quotas";
import type { DerivedStats, SoulHunterCharacter } from "@/src/types";
import type { CardKind } from "./store";

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  martial: "武技",
  spell: "术法",
  quickhack: "快速破解",
  specialty: "专长",
  imprint: "灵能印记",
};

export function getSelectedIds(
  character: SoulHunterCharacter,
  kind: CardKind,
): string[] {
  switch (kind) {
    case "martial":
      return character.selections.martialArtIds;
    case "spell":
      return character.selections.spellIds;
    case "quickhack":
      return character.selections.quickhackIds ?? [];
    case "specialty":
      return character.selections.specialtyIds;
    case "imprint":
      return character.selections.imprintIds;
  }
}

export function isBaseCard(kind: CardKind, id: string): boolean {
  if (kind === "martial") return id === BASE_MARTIAL_ID;
  if (kind === "spell") {
    return (
      id === BASE_SPELL_ID ||
      CHOICE_BASE_SPELL_IDS.includes(id as (typeof CHOICE_BASE_SPELL_IDS)[number])
    );
  }
  return false;
}

/** DH 发放的武技/术法不占玩家的常规配额 */
export function dhOnlyCount(ids: readonly string[]): number {
  return ids.filter((id) => catalog.byId.get(id)?.dhOnly).length;
}

export function getQuota(
  character: SoulHunterCharacter,
  kind: CardKind,
  derived: DerivedStats,
): { used: number; max: number } {
  if (kind === "martial") {
    const selected = character.selections.martialArtIds;
    return {
      used: Math.max(
        0,
        selected.length - (selected.includes(BASE_MARTIAL_ID) ? 1 : 0) - dhOnlyCount(selected),
      ),
      max: derived.quotas.martialArts,
    };
  }
  if (kind === "spell") {
    return {
      used: Math.max(
        0,
        character.selections.spellIds.length -
          selectedBaseSpellCount(
            character.selections.spellIds,
            character.attributes.mind,
          ) -
          dhOnlyCount(character.selections.spellIds),
      ),
      max: derived.quotas.spells,
    };
  }
  if (kind === "quickhack") {
    return {
      used: (character.selections.quickhackIds ?? []).length,
      max: derived.quotas.quickhacks,
    };
  }
  if (kind === "specialty") {
    return {
      used: character.selections.specialtyIds.length,
      max: derived.quotas.specialties,
    };
  }
  return {
    used: character.selections.imprintIds.length,
    max: derived.quotas.imprints,
  };
}
