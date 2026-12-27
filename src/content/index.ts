import martialJson from "../../content/martial-arts.json";
import spellJson from "../../content/spells.json";
import quickhackJson from "../../content/quickhacks.json";
import imprintJson from "../../content/imprints.json";
import specialtyJson from "../../content/specialties.json";
import ultimateJson from "../../content/ultimates.json";
import styleJson from "../../content/style-actions.json";
import bondJson from "../../content/bonds.json";
import edgeJson from "../../content/edge.json";
import runnerJson from "../../content/edge-runner.json";
import expansionJson from "../../content/expansions.json";
import hiddenJson from "../../content/hidden-resources.json";
import type {
  AnyContentCard,
  BondDefinition,
  ContentCatalog,
  ImprintCard,
  KarmaTagDefinition,
  MartialCard,
  QuickhackCard,
  SpecialtyCard,
  SpellCard,
  StyleActionCard,
  StyleDefinition,
  UltimateCard,
} from "../types";

const baseStyles = styleJson.styles as StyleDefinition[];

/** 规则书里的基础风格名，隐藏资源编辑时用来判断是否重名 */
export const BUILTIN_STYLE_NAMES: string[] = baseStyles.map((style) => style.name);

export const catalog: ContentCatalog = {
  martialArts: [...martialJson.items, ...hiddenJson.martial] as MartialCard[],
  spells: [...spellJson.items, ...hiddenJson.spells] as SpellCard[],
  quickhacks: quickhackJson.items as QuickhackCard[],
  imprints: imprintJson.items as ImprintCard[],
  specialties: [...specialtyJson.items, ...hiddenJson.specialties] as SpecialtyCard[],
  ultimates: [...ultimateJson.items, ...hiddenJson.ultimates] as UltimateCard[],
  styleActions: [...styleJson.items, ...hiddenJson.styleActions] as StyleActionCard[],
  styles: [...baseStyles, ...hiddenJson.styles] as StyleDefinition[],
  bonds: bondJson.items as BondDefinition[],
  edgeBonds: edgeJson.bonds as BondDefinition[],
  runnerBonds: runnerJson.bonds as BondDefinition[],
  karmaTags: edgeJson.karmaTags as KarmaTagDefinition[],
  expansions: expansionJson.items,
  byId: new Map(),
};

const allCards: AnyContentCard[] = [
  ...catalog.martialArts,
  ...catalog.spells,
  ...catalog.quickhacks,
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
export const EDGE_RUNNER_EXPANSION_ID = "edge-runner";
/** 边缘行者：选择该专长后以快速破解替代术法 */
export const NETRUNNER_SPECIALTY_ID = "specialty.网行者";

/** 已接入拓展的展示名，包含默认并入核心的三项 */
export const EXPANSION_NAMES: Record<string, string> = {
  [EDGE_EXPANSION_ID]: "边缘人",
  [EDGE_RUNNER_EXPANSION_ID]: "边缘行者",
  xiajie: "侠界之旅联动",
  "liuhang-spear": "刘航的枪术大全",
  "weichi-talisman": "韦迟的符咒手册",
};
