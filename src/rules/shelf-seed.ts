/** 区域货架的确定性随机：同一天默认使用同一个种子，换一批才推进种子 */

import type { ContentCatalog, SoulHunterCharacter, SoulItemDefinition } from "../types";
import {
  SHELF_LIMITS,
  allKnowledgeCandidates,
  knowledgeCandidates,
  zoneShelfItems,
  type KnowledgeCandidate,
} from "./soul-items";

export interface ShelfSeedState {
  /** 本地日期 YYYY-MM-DD，用于跨天重置 */
  date: string;
  seed: number;
}

export const SHELF_SEED_STORAGE_KEY = "soul-hunter.dh.shelfSeed.v1";

export const SHELF_SCOPES = {
  green: "green",
  yellowItems: "yellow.items",
  yellowKnowledge: "yellow.knowledge",
  red: "red",
} as const;

export type ShelfScope = (typeof SHELF_SCOPES)[keyof typeof SHELF_SCOPES];

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** 本地日期键（按浏览器所在时区，不用 UTC，避免早上 8 点换日） */
export function localDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** 每天默认种子：只由本地日期决定 */
export function dailyShelfSeed(date: Date = new Date()): number {
  return fnv1a(`dh-shelf-day:${localDateKey(date)}`);
}

/** 换一批：基于当天日期与当前种子推进出一个新种子 */
export function nextShelfSeed(baseSeed: number, date: Date = new Date()): number {
  const next = fnv1a(`${localDateKey(date)}:${baseSeed}:next`);
  return next === baseSeed ? (next + 1) >>> 0 : next;
}

/** 同一个总种子派生各区域的独立子种子，保证所有区域联动且互不干扰 */
export function shelfScopeSeed(baseSeed: number, scope: ShelfScope): number {
  return fnv1a(`${baseSeed}:${scope}`);
}

/** mulberry32：轻量可复现伪随机数生成器 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** 先按 id 固定排序再洗牌，保证结果不受数据源顺序影响；同一 seed 永远得到同一顺序 */
export function seededShuffle<T extends { id: string }>(pool: readonly T[], seed: number): T[] {
  const result = [...pool].sort((left, right) =>
    left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
  );
  const random = createSeededRandom(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

/** 从本地存储读取当天的种子状态；跨天或损坏时返回 null */
export function loadShelfSeedState(today: string): ShelfSeedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SHELF_SEED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ShelfSeedState>;
    if (
      parsed.date === today &&
      typeof parsed.seed === "number" &&
      Number.isFinite(parsed.seed)
    ) {
      return { date: parsed.date, seed: parsed.seed >>> 0 };
    }
  } catch {
    // 忽略存储不可用或内容损坏
  }
  return null;
}

export function saveShelfSeedState(state: ShelfSeedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SHELF_SEED_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略存储不可用
  }
}

export interface ShelfView {
  green: SoulItemDefinition[];
  yellowItems: SoulItemDefinition[];
  red: SoulItemDefinition[];
  yellowKnowledge: KnowledgeCandidate[];
}

export interface BuildShelvesOptions {
  items?: readonly SoulItemDefinition[];
  catalog?: ContentCatalog;
}

function seededZoneShelf(
  zone: "green" | "yellow" | "red",
  scope: ShelfScope,
  limit: number,
  baseSeed: number,
  items?: readonly SoulItemDefinition[],
): SoulItemDefinition[] {
  return seededShuffle(zoneShelfItems(zone, { items }), shelfScopeSeed(baseSeed, scope)).slice(
    0,
    Math.max(0, limit),
  );
}

/**
 * 由同一个总种子推导四个区域货架的固定顺序：
 * 绿区 / 黄区道具 / 红区直接洗牌截取；黄区知识先按全量池洗牌再剔除角色已掌握项，
 * 这样购买知识只会扣除自身并补位，不会让整排货架重新洗牌。
 */
export function buildShelves(
  baseSeed: number,
  character: SoulHunterCharacter,
  options: BuildShelvesOptions = {},
): ShelfView {
  const knowledgeOptions = options.catalog ? { catalog: options.catalog } : undefined;
  const knowledgeById = new Map(
    knowledgeCandidates(character, knowledgeOptions).map((candidate) => [candidate.id, candidate]),
  );
  const orderedKnowledge = seededShuffle(
    allKnowledgeCandidates(knowledgeOptions),
    shelfScopeSeed(baseSeed, SHELF_SCOPES.yellowKnowledge),
  );
  const yellowKnowledge: KnowledgeCandidate[] = [];
  for (const entry of orderedKnowledge) {
    const candidate = knowledgeById.get(entry.id);
    if (!candidate) continue;
    yellowKnowledge.push(candidate);
    if (yellowKnowledge.length >= SHELF_LIMITS.yellowKnowledge) break;
  }
  return {
    green: seededZoneShelf(
      "green",
      SHELF_SCOPES.green,
      SHELF_LIMITS.green,
      baseSeed,
      options.items,
    ),
    yellowItems: seededZoneShelf(
      "yellow",
      SHELF_SCOPES.yellowItems,
      SHELF_LIMITS.yellowItems,
      baseSeed,
      options.items,
    ),
    red: seededZoneShelf("red", SHELF_SCOPES.red, SHELF_LIMITS.red, baseSeed, options.items),
    yellowKnowledge,
  };
}
