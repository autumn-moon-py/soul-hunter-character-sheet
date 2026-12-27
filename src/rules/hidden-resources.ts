import { BUILTIN_STYLE_NAMES, catalog } from "../content";
import type {
  HiddenResources,
  MartialCard,
  SpecialtyCard,
  SpellCard,
  StyleActionCard,
  StyleDefinition,
  UltimateCard,
} from "../types";

const TEMP_PREFIX = "temp-";

function isTempId(id: string): boolean {
  return id.startsWith(TEMP_PREFIX);
}

function uniqueSortedCosts(actions: readonly StyleActionCard[]): number[] {
  return [...new Set(actions.map((action) => action.cost))].sort((left, right) => left - right);
}

/**
 * 校验并整理隐藏资源草稿：临时 id 换成基于名称的正式 id，全部标记 dhOnly，
 * 并为未归属到时髦风格的单个时髦动作自动补一个隐藏风格。
 */
export function finalizeHiddenResources(draft: HiddenResources): HiddenResources {
  const usedIds = new Set<string>(catalog.byId.keys());
  for (const style of catalog.styles) usedIds.add(style.id);
  for (const field of [
    "martial",
    "spells",
    "styleActions",
    "styles",
    "ultimates",
    "specialties",
  ] as const) {
    for (const item of draft[field]) {
      if (!isTempId(item.id)) usedIds.add(item.id);
    }
  }

  const allocate = (base: string): string => {
    let id = base;
    let index = 2;
    while (usedIds.has(id)) {
      id = `${base}-${index}`;
      index += 1;
    }
    usedIds.add(id);
    return id;
  };
  const finalizeId = (item: { id: string }, base: string): string =>
    isTempId(item.id) ? allocate(base) : item.id;

  // 时髦风格名称先校验，动作在风格内时以风格名为准
  const builtinNames = new Set(BUILTIN_STYLE_NAMES);
  const styleNames = new Set<string>();
  const styleNameById = new Map<string, string>();
  const styleActionStyleName = new Map<string, string>();
  for (const style of draft.styles) {
    const name = style.name.trim();
    if (!name) throw new Error("存在未填写名称的时髦风格");
    if (builtinNames.has(name)) throw new Error(`时髦风格「${name}」与现有风格重名`);
    if (styleNames.has(name)) throw new Error(`存在重名的时髦风格「${name}」`);
    styleNames.add(name);
    styleNameById.set(style.id, name);
    for (const actionId of style.actionIds) styleActionStyleName.set(actionId, name);
  }

  // 时髦动作
  const actionIdMap = new Map<string, string>();
  const styleActions: StyleActionCard[] = draft.styleActions.map((action) => {
    const name = action.name.trim();
    if (!name) throw new Error("存在未填写名称的时髦动作");
    const style = (styleActionStyleName.get(action.id) ?? action.style).trim();
    if (!style) throw new Error(`时髦动作「${name}」缺少所属风格`);
    const effect = action.effect.trim();
    if (!effect) throw new Error(`时髦动作「${name}」缺少效果`);
    const cost = Number(action.cost);
    if (!Number.isFinite(cost) || cost < 0) throw new Error(`时髦动作「${name}」的时髦值无效`);
    const id = finalizeId(action, `styleAction.${style}.${name}`);
    actionIdMap.set(action.id, id);
    return {
      ...action,
      id,
      kind: "styleAction",
      name,
      style,
      cost: Math.round(cost),
      effect,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });
  const actionById = new Map(styleActions.map((action) => [action.id, action]));

  // 时髦风格
  const styles: StyleDefinition[] = draft.styles.map((style) => {
    const name = styleNameById.get(style.id)!;
    const actionIds = style.actionIds
      .map((id) => actionIdMap.get(id) ?? id)
      .filter((id) => actionById.has(id));
    if (actionIds.length === 0) throw new Error(`时髦风格「${name}」至少需要一个动作`);
    const actions = actionIds.map((id) => actionById.get(id)!);
    return {
      ...style,
      id: finalizeId(style, `style.${name}`),
      kind: "style",
      name,
      description: "",
      actionIds,
      costs: uniqueSortedCosts(actions),
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });

  // 单个时髦动作填了新风格名但还没建风格时自动补齐
  const knownStyleNames = new Set<string>([...builtinNames, ...styleNames]);
  const orphanGroups = new Map<string, StyleActionCard[]>();
  for (const action of styleActions) {
    if (knownStyleNames.has(action.style)) continue;
    const group = orphanGroups.get(action.style) ?? [];
    group.push(action);
    orphanGroups.set(action.style, group);
  }
  for (const [name, actions] of orphanGroups) {
    styles.push({
      id: allocate(`style.${name}`),
      kind: "style",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      description: "",
      actionIds: actions.map((action) => action.id),
      costs: uniqueSortedCosts(actions),
    });
  }

  // 武技
  const martial: MartialCard[] = draft.martial.map((card) => {
    const name = card.name.trim();
    if (!name) throw new Error("存在未填写名称的武技");
    const effect = card.effect.trim();
    if (!effect) throw new Error(`武技「${name}」缺少效果`);
    return {
      ...card,
      id: finalizeId(card, `martial.${name}`),
      kind: "martial",
      name,
      cost: card.cost.trim(),
      target: card.target.trim(),
      effect,
      flavor: (card.flavor ?? "").trim(),
      support: Boolean(card.support),
      secret: Boolean(card.secret),
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });

  // 术法
  const spells: SpellCard[] = draft.spells.map((card) => {
    const name = card.name.trim();
    if (!name) throw new Error("存在未填写名称的术法");
    const category = card.category.trim();
    if (!category) throw new Error(`术法「${name}」缺少类别`);
    const type = card.type.trim();
    if (!type) throw new Error(`术法「${name}」缺少类型`);
    const effect = card.effect.trim();
    if (!effect) throw new Error(`术法「${name}」缺少效果`);
    return {
      ...card,
      id: finalizeId(card, `spell.${name}`),
      kind: "spell",
      name,
      category,
      type,
      cost: card.cost.trim(),
      target: card.target.trim(),
      effect,
      flavor: (card.flavor ?? "").trim(),
      secret: Boolean(card.secret),
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });

  // 绝技
  const ultimates: UltimateCard[] = draft.ultimates.map((card) => {
    const name = card.name.trim();
    if (!name) throw new Error("存在未填写名称的绝技");
    const description = card.description.trim();
    if (!description) throw new Error(`绝技「${name}」缺少描述`);
    const effect = card.effect.trim();
    if (!effect) throw new Error(`绝技「${name}」缺少效果`);
    return {
      ...card,
      id: finalizeId(card, `ultimate.${name}`),
      kind: "ultimate",
      name,
      tier: card.tier === 2 ? 2 : 1,
      soul: card.soul.trim(),
      domain: card.domain.trim(),
      description,
      effect,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });

  // 专长
  const specialties: SpecialtyCard[] = draft.specialties.map((card) => {
    const name = card.name.trim();
    if (!name) throw new Error("存在未填写名称的专长");
    const description = card.description.trim();
    if (!description) throw new Error(`专长「${name}」缺少描述`);
    return {
      ...card,
      id: finalizeId(card, `specialty.${name}`),
      kind: "specialty",
      name,
      description,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });

  return {
    martial,
    spells,
    styleActions,
    styles,
    ultimates,
    specialties,
  };
}
