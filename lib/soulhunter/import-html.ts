import { NETRUNNER_SPECIALTY_ID, catalog } from "@/src/content";
import { createInitialCharacter } from "@/src/rules/create-character";
import { SKILLS } from "@/src/rules/constants";
import { createCyberwareId } from "@/src/rules/cyberware";
import { MAX_SOUL_ITEMS, createSoulItemId } from "@/src/rules/items";
import { expandKarmaTagNames } from "@/src/rules/karma";
import type {
  AttributeValues,
  CyberwareCategory,
  CyberwareItem,
  SkillId,
  SoulHunterAbility,
  SoulHunterCharacter,
  SoulHunterIdentity,
  SoulHunterItem,
  SoulHunterKarmaTag,
  SoulHunterResources,
  SoulHunterSelections,
  SoulHunterSoulWeapon,
  SoulHunterStampbook,
  SoulHunterStyle,
  StampSlot,
} from "@/src/types";
import { createDefaultStampSlots, createStampSlotId } from "@/src/rules/stampbook";
import { CHARACTER_DATA_SCRIPT_ID } from "./export-html";

type ImportResult =
  | { ok: true; character: SoulHunterCharacter }
  | { ok: false; error: string };

const MAX_AVATAR_LENGTH = 2_000_000;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

const DATA_PATTERN = new RegExp(
  `<script\\b[^>]*id=["']${CHARACTER_DATA_SCRIPT_ID}["'][^>]*>([\\s\\S]*?)<\\/script>`,
  "i",
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function newId(): string {
  return `char-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function stringArrayOr(value: unknown, fallback: string[]): string[] {
  return Array.isArray(value) ? stringArray(value) : [...fallback];
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function karmaTagsFrom(value: unknown): SoulHunterKarmaTag[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    const name = optionalString(item.name)?.trim();
    if (!name) return [];
    return [item.starting === true ? { name, starting: true } : { name }];
  });
}

/** 从导出的 HTML 中取出内嵌角色数据；找不到或 JSON 损坏时返回 null */
export function extractCharacterPayload(html: string): unknown | null {
  const match = html.match(DATA_PATTERN);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
}

const CYBERWARE_CATEGORIES = new Set<CyberwareCategory>([
  "攻击",
  "防御",
  "感知",
  "机动",
  "网络",
  "支援",
]);

/** 边缘行者义体容错：限制条数、过滤非法类别、保证 id 唯一 */
function normalizeCyberware(value: unknown): CyberwareItem[] {
  if (!Array.isArray(value)) return [];
  const used = new Set<string>();
  const items: CyberwareItem[] = [];

  for (const raw of value.slice(0, 30)) {
    if (!isRecord(raw)) continue;
    let id = optionalString(raw.id)?.trim() || createCyberwareId();
    if (used.has(id)) id = createCyberwareId();
    used.add(id);
    const categories = Array.isArray(raw.categories)
      ? raw.categories.filter(
          (category): category is CyberwareCategory =>
            typeof category === "string" && CYBERWARE_CATEGORIES.has(category as CyberwareCategory),
        )
      : [];
    items.push({
      id,
      name: stringOr(raw.name, ""),
      slots: raw.slots === 2 ? 2 : 1,
      categories,
      description: stringOr(raw.description, ""),
      broken: raw.broken === true,
    });
  }

  return items;
}

/** 狩魂道具容错：限制最多 5 个，保证 id 唯一；图鉴来源与固化标记按可选字段保留 */
function normalizeItems(value: unknown): SoulHunterItem[] {
  if (!Array.isArray(value)) return [];
  const used = new Set<string>();
  const items: SoulHunterItem[] = [];

  for (const raw of value.slice(0, MAX_SOUL_ITEMS)) {
    if (!isRecord(raw)) continue;
    let id = optionalString(raw.id)?.trim() || createSoulItemId();
    if (used.has(id)) id = createSoulItemId();
    used.add(id);
    const catalogId = optionalString(raw.catalogId);
    const zoneRaw = optionalString(raw.zone);
    const zone =
      zoneRaw === "green" || zoneRaw === "yellow" || zoneRaw === "red" ? zoneRaw : undefined;
    items.push({
      id,
      name: stringOr(raw.name, ""),
      description: stringOr(raw.description, ""),
      effect: stringOr(raw.effect, ""),
      ...(catalogId ? { catalogId } : {}),
      ...(zone ? { zone } : {}),
      ...(raw.fixed === true ? { fixed: true } : {}),
    });
  }

  return items;
}

/** 集章册容错：旧存档没有该字段时补默认章格，导入时限制条数并保证 id 唯一 */
function normalizeStampbook(raw: Record<string, unknown> | null): SoulHunterStampbook {
  const slotsRaw = raw && Array.isArray(raw.slots) ? raw.slots : [];
  const used = new Set<string>();
  const slots: StampSlot[] = [];

  for (const item of slotsRaw.slice(0, 60)) {
    if (!isRecord(item)) continue;
    let id = optionalString(item.id)?.trim() || createStampSlotId();
    if (used.has(id)) id = createStampSlotId();
    used.add(id);
    slots.push({
      id,
      dh: stringOr(item.dh, ""),
      moduleName: stringOr(item.moduleName, ""),
      date: stringOr(item.date, ""),
      note: stringOr(item.note, ""),
    });
  }

  return {
    slots: slots.length > 0 ? slots : createDefaultStampSlots(),
  };
}

/** 把未知 JSON 归一化成当前版本的存档；结构不可识别时返回 null */
export function normalizeImportedCharacter(raw: unknown): SoulHunterCharacter | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) return null;

  const base = createInitialCharacter(newId());
  const identityRaw = isRecord(raw.identity) ? raw.identity : {};
  const abilityRaw = isRecord(raw.ability) ? raw.ability : {};
  const styleRaw = isRecord(raw.style) ? raw.style : {};
  const selectionsRaw = isRecord(raw.selections) ? raw.selections : {};
  const resourcesRaw = isRecord(raw.resources) ? raw.resources : {};
  const attributesRaw = isRecord(raw.attributes) ? raw.attributes : {};
  const skillsRaw = isRecord(raw.skills) ? raw.skills : {};
  const bondRaw = isRecord(raw.bond) ? raw.bond : null;
  const weaponRaw = isRecord(raw.soulWeapon) ? raw.soulWeapon : null;
  const stampbookRaw = isRecord(raw.stampbook) ? raw.stampbook : null;

  const identity: SoulHunterIdentity = {
    ...base.identity,
    name: stringOr(identityRaw.name, base.identity.name),
    codename: stringOr(identityRaw.codename, base.identity.codename),
    gender: optionalString(identityRaw.gender) ?? base.identity.gender,
    age: optionalString(identityRaw.age) ?? base.identity.age,
    background: optionalString(identityRaw.background) ?? base.identity.background,
  };
  const avatar = optionalString(identityRaw.avatar);
  if (avatar?.startsWith("data:image/") && avatar.length <= MAX_AVATAR_LENGTH) {
    identity.avatar = avatar;
  }

  const attributes: AttributeValues = {
    body: finiteNumber(attributesRaw.body) ?? base.attributes.body,
    mind: finiteNumber(attributesRaw.mind) ?? base.attributes.mind,
    soul: finiteNumber(attributesRaw.soul) ?? base.attributes.soul,
  };

  const skills: Partial<Record<SkillId, number>> = {};
  for (const skill of SKILLS) {
    const value = finiteNumber(skillsRaw[skill.id]);
    if (value !== undefined && value >= 0) {
      skills[skill.id] = Math.round(value);
    }
  }

  const ability: SoulHunterAbility = {
    name: stringOr(abilityRaw.name, base.ability.name),
    description: stringOr(abilityRaw.description, base.ability.description),
    defect: optionalString(abilityRaw.defect),
    specialization: optionalString(abilityRaw.specialization) ?? base.ability.specialization,
    specialization2:
      attributes.soul >= 9
        ? (optionalString(abilityRaw.specialization2) ?? base.ability.specialization2)
        : undefined,
  };

  const style: SoulHunterStyle = {
    mode: styleRaw.mode === "combined" ? "combined" : "preset",
    styleId: optionalString(styleRaw.styleId) ?? base.style.styleId,
    styleIds: stringArray(styleRaw.styleIds),
    name: optionalString(styleRaw.name),
    actionIds: stringArrayOr(styleRaw.actionIds, base.style.actionIds),
    purchasedActionIds: stringArray(styleRaw.purchasedActionIds),
  };

  const selections: SoulHunterSelections = {
    martialArtIds: stringArrayOr(
      selectionsRaw.martialArtIds,
      base.selections.martialArtIds,
    ),
    spellIds: stringArrayOr(selectionsRaw.spellIds, base.selections.spellIds),
    specialtyIds: stringArrayOr(
      selectionsRaw.specialtyIds,
      base.selections.specialtyIds,
    ),
    imprintIds: stringArrayOr(selectionsRaw.imprintIds, base.selections.imprintIds),
    quickhackIds: stringArrayOr(selectionsRaw.quickhackIds, base.selections.quickhackIds),
    ultimateTier1Id: optionalString(selectionsRaw.ultimateTier1Id),
    ultimateTier2Id: optionalString(selectionsRaw.ultimateTier2Id),
  };
  const netrunner = selections.specialtyIds.includes(NETRUNNER_SPECIALTY_ID);
  if (!netrunner) selections.quickhackIds = [];

  const resources: SoulHunterResources = {};
  for (const [key, value] of Object.entries(resourcesRaw)) {
    const number = finiteNumber(value);
    if (number !== undefined) resources[key] = Math.round(number);
  }

  const insight = finiteNumber(raw.insight);

  const soulWeapon: SoulHunterSoulWeapon | undefined = weaponRaw
    ? {
        name: stringOr(weaponRaw.name, ""),
        form: optionalString(weaponRaw.form),
        appearance: optionalString(weaponRaw.appearance),
      }
    : undefined;

  return {
    schemaVersion: 1,
    id: newId(),
    saveName: optionalString(raw.saveName),
    identity,
    bond:
      bondRaw && optionalString(bondRaw.category) && optionalString(bondRaw.name)
        ? {
            category: stringOr(bondRaw.category, ""),
            name: stringOr(bondRaw.name, ""),
            description: optionalString(bondRaw.description),
            experienceTag: optionalString(bondRaw.experienceTag),
          }
        : base.bond,
    insight: insight ?? attributes.body + attributes.mind + attributes.soul,
    ghostCoins: Math.max(0, Math.round(finiteNumber(raw.ghostCoins) ?? 0)),
    fixedItems: Math.max(0, Math.round(finiteNumber(raw.fixedItems) ?? 0)),
    expandedPockets: Math.max(0, Math.round(finiteNumber(raw.expandedPockets) ?? 0)),
    attributes,
    skills,
    ability,
    style,
    selections,
    soulWeapon,
    experienceTags: stringArrayOr(raw.experienceTags, base.experienceTags),
    karmaTags: expandKarmaTagNames(karmaTagsFrom(raw.karmaTags), catalog.karmaTags),
    eventKarma: Math.max(0, Math.round(finiteNumber(raw.eventKarma) ?? base.eventKarma ?? 0)),
    cyberware: normalizeCyberware(raw.cyberware),
    items: normalizeItems(raw.items),
    netrunner,
    pockets: optionalString(raw.pockets),
    resources: {
      ...base.resources,
      ...resources,
    },
    expansions: stringArray(raw.expansions),
    stampbook: normalizeStampbook(stampbookRaw),
  };
}

/** 读取用户选择的 HTML 文件并归一化成新存档 */
export async function importCharacterFile(file: File): Promise<ImportResult> {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "文件超过 8 MB，请确认选择的是导出的角色卡 HTML。" };
  }

  let html: string;
  try {
    html = await file.text();
  } catch {
    return { ok: false, error: "无法读取文件，请重试。" };
  }

  const payload = extractCharacterPayload(html);
  if (!payload) {
    return {
      ok: false,
      error: "没有找到内嵌角色数据。请使用当前版本导出的角色卡 HTML。",
    };
  }

  const character = normalizeImportedCharacter(payload);
  if (!character) {
    return { ok: false, error: "角色数据版本或格式不受支持，无法导入。" };
  }

  return { ok: true, character };
}
