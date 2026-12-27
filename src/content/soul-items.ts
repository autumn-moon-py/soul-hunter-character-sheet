import soulItemsJson from "../../content/soul-items.json";
import type { SoulItemDefinition, SoulItemZone } from "../types";

export const SOUL_ITEMS = soulItemsJson.items as SoulItemDefinition[];

export const ZONE_LABELS: Record<SoulItemZone, string> = {
  green: "绿区",
  yellow: "黄区",
  red: "红区",
};

export const ZONE_ORDER: SoulItemZone[] = ["green", "yellow", "red"];

export function soulItemsOfZone(
  zone: SoulItemZone,
  items: readonly SoulItemDefinition[] = SOUL_ITEMS,
): SoulItemDefinition[] {
  return items.filter((item) => item.zone === zone);
}
