import type { StampSlot } from "../types";

/** 集章册默认一行的格数 */
export const DEFAULT_STAMP_SLOT_COUNT = 4;

export function createStampSlotId(): string {
  return `stamp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createStampSlot(): StampSlot {
  return {
    id: createStampSlotId(),
    dh: "",
    moduleName: "",
    date: "",
    note: "",
  };
}

export function createDefaultStampSlots(): StampSlot[] {
  return Array.from({ length: DEFAULT_STAMP_SLOT_COUNT }, () => createStampSlot());
}
