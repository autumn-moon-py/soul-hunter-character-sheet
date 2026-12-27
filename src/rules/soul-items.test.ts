import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import { SOUL_ITEMS } from "../content/soul-items";
import type { SoulHunterCharacter } from "../types";
import { derive } from "./derive";
import { createLegalCharacter } from "./fixtures";
import { buildShelves, dailyShelfSeed } from "./shelf-seed";
import {
  SHELF_LIMITS,
  knowledgeCandidates,
  tryAddSoulItem,
  tryRemoveSoulItem,
} from "./soul-items";

function withResources(exp: number, ghostCoins: number): SoulHunterCharacter {
  const character = structuredClone(createLegalCharacter());
  character.resources.exp = exp;
  character.ghostCoins = ghostCoins;
  return character;
}

function itemId(name: string): string {
  const item = SOUL_ITEMS.find((entry) => entry.name === name);
  if (!item) throw new Error(`missing soul item: ${name}`);
  return item.id;
}

describe("soul item shelves", () => {
  it("samples zone shelves within the configured limits", () => {
    const shelves = buildShelves(
      dailyShelfSeed(new Date(2026, 0, 1)),
      createLegalCharacter(),
    );
    expect(shelves.green).toHaveLength(SHELF_LIMITS.green);
    expect(shelves.yellowItems).toHaveLength(SHELF_LIMITS.yellowItems);
    expect(shelves.red).toHaveLength(SHELF_LIMITS.red);
    expect(shelves.yellowKnowledge).toHaveLength(SHELF_LIMITS.yellowKnowledge);
    expect(new Set(shelves.green.map((entry) => entry.id)).size).toBe(shelves.green.length);
    expect(new Set(shelves.yellowItems.map((entry) => entry.id)).size).toBe(
      shelves.yellowItems.length,
    );
    expect(new Set(shelves.red.map((entry) => entry.id)).size).toBe(shelves.red.length);
    expect(new Set(shelves.yellowKnowledge.map((entry) => entry.id)).size).toBe(
      shelves.yellowKnowledge.length,
    );
  });

  it("offers only hidden cards and the edge/Aegir style actions as knowledge", () => {
    const character = createLegalCharacter();
    const candidates = knowledgeCandidates(character);
    const cardCandidates = candidates.filter((entry) => entry.kind !== "styleAction");
    const styleCandidates = candidates.filter((entry) => entry.kind === "styleAction");
    expect(cardCandidates.every((entry) => catalog.byId.get(entry.id)?.dhOnly === true)).toBe(true);
    expect(cardCandidates.some((entry) => entry.id === "spell.裂解重构")).toBe(true);
    expect(cardCandidates.some((entry) => entry.id === "spell.开天")).toBe(true);
    expect(cardCandidates.some((entry) => entry.id === "martial.跃浪击")).toBe(true);

    expect(styleCandidates.length).toBeGreaterThanOrEqual(30);
    const styles = new Set(styleCandidates.map((entry) => entry.action.style));
    for (const name of ["为所欲为", "万物皆虚", "天地无羁", "逆秩狂澜", "钢铁义躯", "深海猎人"]) {
      expect(styles.has(name)).toBe(true);
    }
    expect(styleCandidates.some((entry) => entry.action.style === "通用")).toBe(false);
    expect(styleCandidates.some((entry) => entry.action.style === "策定山河")).toBe(false);
  });

  it("excludes mastered knowledge as the character learns it", () => {
    const character = createLegalCharacter();
    character.selections.spellIds.push("spell.裂解重构");
    character.style.actionIds.push("styleAction.深海猎人.深海再生力");
    const ids = new Set(knowledgeCandidates(character).map((entry) => entry.id));
    expect(ids.has("spell.裂解重构")).toBe(false);
    expect(ids.has("styleAction.深海猎人.深海再生力")).toBe(false);
  });
});

describe("adding and removing soul items", () => {
  it("deducts ghost coins and records catalog source on add", () => {
    const character = withResources(0, 100);
    const result = tryAddSoulItem(character, itemId("引路灯残蕊"));
    expect(result.ok).toBe(true);
    expect(result.character.ghostCoins).toBe(85);
    expect(result.character.items).toHaveLength(1);
    expect(result.character.items?.[0]).toMatchObject({
      catalogId: "soulItem.引路灯残蕊",
      name: "引路灯残蕊",
      zone: "yellow",
    });
    expect(result.character.items?.[0]?.fixed).toBeUndefined();
    expect(derive(result.character).fixedItems).toBe(0);
  });

  it("charges fixed cap when adding a fixed item and restores it on removal", () => {
    const character = withResources(0, 200);
    const added = tryAddSoulItem(character, itemId("引路灯残蕊"), { fixed: true });
    expect(added.ok).toBe(true);
    expect(added.character.items?.[0]?.fixed).toBe(true);
    expect(derive(added.character).fixedItems).toBe(1);
    expect(derive(added.character).itemPointsMax).toBe(2);

    const instanceId = added.character.items?.[0]?.id ?? "";
    const removed = tryRemoveSoulItem(added.character, instanceId);
    expect(removed.ok).toBe(true);
    expect(removed.character.items).toHaveLength(0);
    expect(removed.character.ghostCoins).toBe(added.character.ghostCoins);
    expect(derive(removed.character).fixedItems).toBe(0);
    expect(derive(removed.character).itemPointsMax).toBe(3);
  });

  it("treats reusable/passive items as auto fixed", () => {
    const character = withResources(0, 200);
    const result = tryAddSoulItem(character, itemId("玻璃戒指"));
    expect(result.ok).toBe(true);
    expect(result.character.items?.[0]?.fixed).toBe(true);
    expect(derive(result.character).fixedItems).toBe(1);
    expect(result.character.ghostCoins).toBe(145);
  });

  it("refuses fixing consumables, over-cap fixing and insufficient coins", () => {
    const character = withResources(0, 200);
    expect(tryAddSoulItem(character, itemId("苦胆烈酒"), { fixed: true }).ok).toBe(false);
    const plain = tryAddSoulItem(character, itemId("苦胆烈酒"));
    expect(plain.ok).toBe(true);
    expect(plain.character.items?.[0]?.fixed).toBeUndefined();

    const noCap = { ...withResources(0, 200), fixedItems: 3 };
    expect(tryAddSoulItem(noCap, itemId("引路灯残蕊"), { fixed: true }).ok).toBe(false);
    expect(tryAddSoulItem(noCap, itemId("引路灯残蕊")).ok).toBe(true);

    expect(tryAddSoulItem(withResources(0, 14), itemId("引路灯残蕊")).ok).toBe(false);
  });

  it("keeps the five item limit", () => {
    const character = withResources(0, 500);
    character.items = Array.from({ length: 5 }, (_, index) => ({
      id: `item-${index}`,
      name: "自定义",
      description: "",
      effect: "效果",
    }));
    expect(tryAddSoulItem(character, itemId("引路灯残蕊")).ok).toBe(false);
  });
});
