import type { SoulHunterItem } from "../types";

export const MAX_SOUL_ITEMS = 5;

export function createSoulItemId(): string {
  return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createSoulItem(): SoulHunterItem {
  return {
    id: createSoulItemId(),
    name: "",
    description: "",
    effect: "",
  };
}
