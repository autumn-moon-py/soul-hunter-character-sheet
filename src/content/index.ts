import martialJson from "../../content/martial-arts.json";
import spellJson from "../../content/spells.json";
import imprintJson from "../../content/imprints.json";
import specialtyJson from "../../content/specialties.json";
import ultimateJson from "../../content/ultimates.json";
import styleJson from "../../content/style-actions.json";
import bondJson from "../../content/bonds.json";
import edgeJson from "../../content/edge.json";
import expansionJson from "../../content/expansions.json";
import type {
  AnyContentCard,
  BondDefinition,
  ContentCatalog,
  ImprintCard,
  KarmaTagDefinition,
  MartialCard,
  SpecialtyCard,
  SpellCard,
  StyleActionCard,
  StyleDefinition,
  UltimateCard,
} from "../types";

export const catalog: ContentCatalog = {
  martialArts: martialJson.items as MartialCard[],
  spells: spellJson.items as SpellCard[],
  imprints: imprintJson.items as ImprintCard[],
  specialties: specialtyJson.items as SpecialtyCard[],
  ultimates: ultimateJson.items as UltimateCard[],
  styleActions: styleJson.items as StyleActionCard[],
  styles: styleJson.styles as StyleDefinition[],
  bonds: bondJson.items as BondDefinition[],
  edgeBonds: edgeJson.bonds as BondDefinition[],
  karmaTags: edgeJson.karmaTags as KarmaTagDefinition[],
  expansions: expansionJson.items,
  byId: new Map(),
};

const allCards: AnyContentCard[] = [
  ...catalog.martialArts,
  ...catalog.spells,
  ...catalog.imprints,
  ...catalog.specialties,
  ...catalog.ultimates,
  ...catalog.styleActions,
  ...catalog.bonds,
];

for (const card of allCards) {
  if (catalog.byId.has(card.id)) {
    throw new Error(`Duplicate content id: ${card.id}`);
  }
  catalog.byId.set(card.id, card);
}

export const BASE_MARTIAL_ID = "martial.常规攻击";
export const BASE_SPELL_ID = "spell.灵迹";
export const CHOICE_BASE_SPELL_IDS = ["spell.凝爆", "spell.超感"] as const;
export const EDGE_EXPANSION_ID = "edge-dweller";

/** 已接入拓展的展示名，包含默认并入核心的三项 */
export const EXPANSION_NAMES: Record<string, string> = {
  [EDGE_EXPANSION_ID]: "边缘人扮演指南",
  xiajie: "侠界之旅联动",
  "liuhang-spear": "刘航的枪术大全",
  "weichi-talisman": "韦迟的符咒手册",
};
