export type AttributeId = "body" | "mind" | "soul";

export type Grade = "E" | "D" | "C" | "B" | "A" | "S" | "SS" | "SSS" | "SSS+";

export type SkillId =
  | "athletics"
  | "operation"
  | "stealth"
  | "investigation"
  | "insight"
  | "persuasion"
  | "hunter-lore";

export interface AttributeValues {
  body: number;
  mind: number;
  soul: number;
}

export interface SoulHunterIdentity {
  name: string;
  codename: string;
  /** 本地压缩后的头像 data URL，随角色存档与 HTML 导出 */
  avatar?: string;
  gender?: string;
  age?: string;
  background?: string;
}

interface SoulHunterBond {
  category: string;
  name: string;
  description?: string;
  experienceTag?: string;
}

export interface SoulHunterAbility {
  name: string;
  description: string;
  defect?: string;
  specialization?: string;
  /** 第二项灵能力专精，心魂 SSS+ 时获得 */
  specialization2?: string;
}

export interface SoulHunterStyle {
  mode?: "preset" | "combined";
  styleId?: string;
  /** 组合风格由 2 个以上基础风格拼成 */
  styleIds?: string[];
  name?: string;
  actionIds: string[];
  /** 黑市购买后替换对应档位的时髦动作，切换风格时保留 */
  purchasedActionIds?: string[];
}

export interface SoulHunterSelections {
  martialArtIds: string[];
  spellIds: string[];
  specialtyIds: string[];
  imprintIds: string[];
  /** 边缘行者：快速破解；旧存档没有这个字段 */
  quickhackIds: string[];
  ultimateTier1Id?: string;
  ultimateTier2Id?: string;
}

export type CyberwareCategory = "攻击" | "防御" | "感知" | "机动" | "网络" | "支援";

/** 边缘行者：玩家自定义的义体 */
export interface CyberwareItem {
  id: string;
  name: string;
  /** 普通义体 1 槽，强化义体 2 槽 */
  slots: 1 | 2;
  categories: CyberwareCategory[];
  description: string;
  /** 过载协议后烧毁；义体医生修复前无法再次激活 */
  broken?: boolean;
}

export type SoulItemZone = "green" | "yellow" | "red";

/** 图鉴里的狩魂道具条目（content/soul-items.json） */
export interface SoulItemDefinition {
  id: string;
  name: string;
  zone: SoulItemZone;
  /** 鬼币价格 */
  price: number;
  description: string;
  effect: string;
  /** 是否允许固化；消耗品与标注不可固化的条目为 false */
  fixable: boolean;
  /** 原文注明可反复使用或被动的条目，添加时直接视为已固化 */
  autoFixed: boolean;
}

/** 狩魂道具：玩家自定义物品，名称与效果描述必填 */
export interface SoulHunterItem {
  id: string;
  name: string;
  /** 可为空；为空时导出 HTML 不展示该字段 */
  description: string;
  effect: string;
  /** 来自图鉴的条目记录来源 id；手填自定义道具没有该字段 */
  catalogId?: string;
  /** 图鉴来源区域 */
  zone?: SoulItemZone;
  /** 是否已固化；每件固化道具占用 1 点道具点上限 */
  fixed?: boolean;
}

export interface SoulHunterSoulWeapon {
  name: string;
  form?: string;
  appearance?: string;
}

export interface SoulHunterResources {
  hpCurrent?: number;
  mpCurrent?: number;
  stylePoints?: number;
  itemPoints?: number;
  exp?: number;
  [key: string]: number | undefined;
}

export interface SoulHunterKarmaTag {
  /** 形如「标签：标签内容」的整段文本 */
  name: string;
  /** 是否为羁绊对应的初始业力标签；仅用于避免重复选择，不在界面显示 */
  starting?: boolean;
}

/** 集章册里的一格：章面内填写大文豪、模组名与日期，另可双击记录该格备注 */
export interface StampSlot {
  id: string;
  dh: string;
  moduleName: string;
  date: string;
  /** 该章格的备注，随存档保存；旧存档没有该字段 */
  note?: string;
}

export interface SoulHunterStampbook {
  slots: StampSlot[];
}

export interface SoulHunterCharacter {
  schemaVersion: 1;
  id: string;
  /** 存档名，留空时使用真名 */
  saveName?: string;
  identity: SoulHunterIdentity;
  bond?: SoulHunterBond;
  insight: number;
  /** 鬼币：仅记录在纸面上的数值，不参与推导，也不进入骰娘指令 */
  ghostCoins?: number;
  /** 固化道具：每 1 点占用 1 点道具点上限，不进入骰娘指令 */
  fixedItems?: number;
  /** 主持人「拓展口袋」的次数：每 1 次使道具点上限 +1 */
  expandedPockets?: number;
  attributes: AttributeValues;
  /** 自由分配的技能点；基础值由属性推导，不存这里 */
  skills: Partial<Record<SkillId, number>>;
  ability: SoulHunterAbility;
  style: SoulHunterStyle;
  selections: SoulHunterSelections;
  soulWeapon?: SoulHunterSoulWeapon;
  experienceTags: string[];
  /** 边缘人：业力标签，内容为「标签：标签内容」 */
  karmaTags?: SoulHunterKarmaTag[];
  /** 边缘人：本次狩魂事件累计的事件业力，事件结束后清零 */
  eventKarma?: number;
  /** 边缘行者：义体列表；旧存档没有这个字段 */
  cyberware?: CyberwareItem[];
  /** 狩魂道具：旧存档没有这个字段，读取时补空数组 */
  items?: SoulHunterItem[];
  /** 边缘行者：网行者以快速破解替代术法 */
  netrunner?: boolean;
  /** 狩魂者口袋：自由记录的携带物 */
  pockets?: string;
  resources: SoulHunterResources;
  expansions: string[];
  /** 集章册；旧存档没有这个字段，读取时补默认值 */
  stampbook?: SoulHunterStampbook;
}

interface Quotas {
  /** 常规攻击之外的武技数量 */
  martialArts: number;
  /** 天生术法之外的自选术法数量 */
  spells: number;
  specialties: number;
  ultimates: number;
  /** 灵能印记总数上限 */
  imprints: number;
  /** 免费印记位：灵魂武器自带 1 枚 */
  freeImprints: number;
  abilityTags: number;
  abilityChars: number;
  experienceTags: number;
  /** 风格动作 + 通用超灵觉醒 */
  styleActions: number;
  /** 边缘行者：快速破解数量上限 */
  quickhacks: number;
}

export interface DerivedStats {
  insight: number;
  grades: Record<AttributeId, Grade>;
  strengths: Record<AttributeId, number>;
  hpMax: number;
  mpMax: number;
  /** 道具点上限，受专长、固化道具与拓展口袋影响 */
  itemPointsMax: number;
  /** 当前固化占用：旧存档手填基数 + 持有已固化狩魂道具数 */
  fixedItems: number;
  /** 生效的时髦值：专长「人名树影」使聚会开始时至少为 20 点 */
  stylePoints: number;
  defense: number;
  skillBase: Record<SkillId, number>;
  skills: Record<SkillId, number>;
  skillPointsTotal: number;
  skillPointsSpent: number;
  skillPointsRemaining: number;
  quotas: Quotas;
  /** 边缘行者：义体插槽上限 = 2 + 体魄强度 */
  cyberwareSlotsMax: number;
  /** 当前角色应具备的天生术法 ID */
  baseSpellIds: string[];
  /** 当前灵识/属性解锁的里程碑 */
  unlocked: string[];
}

export type IssueLevel = "error" | "warning" | "info";

export interface ValidationIssue {
  level: IssueLevel;
  code: string;
  message: string;
  path?: string;
}

interface ContentCardBase {
  id: string;
  kind: string;
  name: string;
  expansion?: string | null;
  /** 内容来源拓展，仅用于界面标注；默认可用的拓展不参与启用过滤 */
  sourceExpansion?: string | null;
  /** 仅由 DH 管理台购买/发放的内容，不进入玩家可选卡池，也不占常规配额 */
  dhOnly?: boolean;
}

export interface MartialCard extends ContentCardBase {
  kind: "martial";
  secret: boolean;
  support: boolean;
  cost: string;
  target: string;
  effect: string;
  flavor?: string;
}

export interface SpellCard extends ContentCardBase {
  kind: "spell";
  secret: boolean;
  category: string;
  type: string;
  cost: string;
  target: string;
  effect: string;
  flavor?: string;
}

type QuickhackRarity = "罕见" | "稀有" | "史诗" | "传说";

/** 边缘行者：快速破解，独立于术法的卡池 */
export interface QuickhackCard extends ContentCardBase {
  kind: "quickhack";
  rarity: QuickhackRarity;
  /** 学习所需的智慧下限 */
  minMind: number;
  cost: string;
  target: string;
  type: string;
  effect: string;
}

export interface ImprintCard extends ContentCardBase {
  kind: "imprint";
  description: string;
}

export interface SpecialtyCard extends ContentCardBase {
  kind: "specialty";
  description: string;
}

export interface UltimateCard extends ContentCardBase {
  kind: "ultimate";
  tier: 1 | 2;
  soul: string;
  domain: string;
  description: string;
  effect: string;
}

export interface StyleActionCard extends ContentCardBase {
  kind: "styleAction";
  style: string;
  cost: number;
  effect: string;
}

export interface StyleDefinition {
  id: string;
  kind: "style";
  name: string;
  expansion?: string | null;
  sourceExpansion?: string | null;
  /** 仅由 DH 管理台授予的时髦风格，不进入玩家可选风格 */
  dhOnly?: boolean;
  description?: string;
  actionIds: string[];
  costs: number[];
}

export interface BondDefinition {
  id: string;
  kind: "bond";
  category: string;
  roll: number;
  name: string;
  description: string;
  /** 规则书 2.6 给出的羁绊示例经历标签 */
  experienceTag?: string;
  expansion?: string | null;
  sourceExpansion?: string | null;
  dhOnly?: boolean;
}

export interface KarmaTagDefinition {
  id: string;
  kind: "karmaTag";
  name: string;
  category: string;
  description: string;
  expansion?: string | null;
}

export type AnyContentCard =
  | MartialCard
  | SpellCard
  | QuickhackCard
  | ImprintCard
  | SpecialtyCard
  | UltimateCard
  | StyleActionCard
  | BondDefinition;

/** 隐藏资源（content/hidden-resources.json），初始由规则书隐藏内容生成，可在 DH 管理台编辑，全部标记 dhOnly */
export interface HiddenResources {
  martial: MartialCard[];
  spells: SpellCard[];
  styleActions: StyleActionCard[];
  styles: StyleDefinition[];
  ultimates: UltimateCard[];
  specialties: SpecialtyCard[];
}

export interface ContentCatalog {
  martialArts: MartialCard[];
  spells: SpellCard[];
  quickhacks: QuickhackCard[];
  imprints: ImprintCard[];
  specialties: SpecialtyCard[];
  ultimates: UltimateCard[];
  styleActions: StyleActionCard[];
  styles: StyleDefinition[];
  bonds: BondDefinition[];
  edgeBonds: BondDefinition[];
  runnerBonds: BondDefinition[];
  karmaTags: KarmaTagDefinition[];
  expansions: Array<{ id: string; name: string }>;
  byId: Map<string, AnyContentCard>;
}
