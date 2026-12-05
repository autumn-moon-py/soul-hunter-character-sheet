import type { CyberwareCategory, CyberwareItem } from "../types";

export const CYBERWARE_CATEGORIES: CyberwareCategory[] = [
  "攻击",
  "防御",
  "感知",
  "机动",
  "网络",
  "支援",
];

export function createCyberwareId(): string {
  return `cyberware-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createCyberwareItem(): CyberwareItem {
  return {
    id: createCyberwareId(),
    name: "",
    slots: 1,
    categories: [],
    description: "",
    broken: false,
  };
}

/** 当前义体占用的插槽总数 */
export function cyberwareSlotUsed(items: readonly CyberwareItem[] | undefined): number {
  return (items ?? []).reduce((total, item) => total + item.slots, 0);
}
