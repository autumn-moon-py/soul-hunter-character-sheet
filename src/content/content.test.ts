import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import { HIDDEN_RESOURCES } from "./hidden-resources";
import { SOUL_ITEMS } from "./soul-items";
import reportJson from "../../content/report.json";

describe("content catalog", () => {
  it("contains the expected number of entries", () => {
    expect(catalog.martialArts).toHaveLength(71 + HIDDEN_RESOURCES.martial.length);
    expect(catalog.spells).toHaveLength(145 + HIDDEN_RESOURCES.spells.length);
    expect(catalog.quickhacks).toHaveLength(18);
    expect(catalog.imprints).toHaveLength(26);
    expect(catalog.specialties).toHaveLength(30 + HIDDEN_RESOURCES.specialties.length);
    expect(catalog.ultimates).toHaveLength(10 + HIDDEN_RESOURCES.ultimates.length);
    expect(catalog.styleActions).toHaveLength(82 + HIDDEN_RESOURCES.styleActions.length);
    expect(catalog.styles).toHaveLength(17 + HIDDEN_RESOURCES.styles.length);
    expect(catalog.bonds).toHaveLength(48);
    expect(catalog.edgeBonds).toHaveLength(32);
    expect(catalog.runnerBonds).toHaveLength(24);
    expect(catalog.karmaTags).toHaveLength(16);
    expect(catalog.expansions).toHaveLength(2);
  });

  it("keeps 理术 and 阿戈尔 content as DH-only without adding expansions", () => {
    expect(catalog.martialArts.filter((card) => card.dhOnly)).toHaveLength(
      HIDDEN_RESOURCES.martial.length,
    );
    expect(catalog.spells.filter((card) => card.dhOnly)).toHaveLength(
      HIDDEN_RESOURCES.spells.length,
    );
    expect(catalog.styleActions.filter((card) => card.dhOnly)).toHaveLength(
      HIDDEN_RESOURCES.styleActions.length,
    );
    expect(catalog.styles.filter((style) => style.dhOnly)).toHaveLength(
      HIDDEN_RESOURCES.styles.length,
    );
    expect(HIDDEN_RESOURCES.martial.length).toBeGreaterThan(0);
    expect(HIDDEN_RESOURCES.spells.length).toBeGreaterThan(0);
    expect(HIDDEN_RESOURCES.styleActions.length).toBeGreaterThan(0);
    expect(HIDDEN_RESOURCES.styles.length).toBeGreaterThan(0);
    expect(catalog.byId.get("spell.裂解重构")?.kind).toBe("spell");
    expect(catalog.byId.get("spell.开天")?.kind).toBe("spell");
    expect(catalog.byId.get("martial.跃浪击")?.kind).toBe("martial");
    expect(catalog.styles.find((style) => style.id === "style.深海猎人")?.dhOnly).toBe(true);
  });

  it("marks default expansion content with its source", () => {
    expect(catalog.martialArts.filter((card) => card.sourceExpansion === "liuhang-spear")).toHaveLength(15);
    expect(catalog.spells.filter((card) => card.sourceExpansion === "weichi-talisman")).toHaveLength(16);
    expect(catalog.styleActions.filter((card) => card.sourceExpansion === "xiajie")).toHaveLength(10);
    expect(catalog.styleActions.filter((card) => card.sourceExpansion === "liuhang-spear")).toHaveLength(10);
    expect(catalog.styleActions.filter((card) => card.sourceExpansion === "weichi-talisman")).toHaveLength(10);
    expect(catalog.styles.filter((style) => style.sourceExpansion === "xiajie")).toHaveLength(2);
  });

  it("has unique ids across all card kinds", () => {
    const total =
      catalog.martialArts.length +
      catalog.spells.length +
      catalog.quickhacks.length +
      catalog.imprints.length +
      catalog.specialties.length +
      catalog.ultimates.length +
      catalog.styleActions.length +
      catalog.bonds.length;
    expect(catalog.byId.size).toBe(total);
  });

  it("keeps style packs complete", () => {
    const hiddenStyleIds = new Set(HIDDEN_RESOURCES.styles.map((style) => style.id));
    for (const style of catalog.styles) {
      if (hiddenStyleIds.has(style.id)) continue;
      expect(style.actionIds.length).toBeGreaterThan(0);
      for (const actionId of style.actionIds) {
        expect(catalog.byId.get(actionId)?.kind).toBe("styleAction");
      }
      if (style.name !== "通用") {
        expect(style.actionIds).toHaveLength(5);
      }
    }
  });

  it("keeps hidden resources dhOnly and structurally valid", () => {
    for (const action of HIDDEN_RESOURCES.styleActions) {
      expect(action.dhOnly).toBe(true);
      expect(action.effect.trim()).not.toBe("");
      expect(action.style.trim()).not.toBe("");
    }
    const hiddenStyleIds = new Set<string>();
    for (const style of HIDDEN_RESOURCES.styles) {
      expect(style.dhOnly).toBe(true);
      expect(style.actionIds.length).toBeGreaterThan(0);
      expect(hiddenStyleIds.has(style.id)).toBe(false);
      hiddenStyleIds.add(style.id);
      for (const actionId of style.actionIds) {
        expect(catalog.byId.get(actionId)?.kind).toBe("styleAction");
      }
    }
    for (const card of [
      ...HIDDEN_RESOURCES.martial,
      ...HIDDEN_RESOURCES.spells,
      ...HIDDEN_RESOURCES.ultimates,
      ...HIDDEN_RESOURCES.specialties,
    ]) {
      expect(card.dhOnly).toBe(true);
    }
  });

  it("has required fields on every spell", () => {
    for (const spell of catalog.spells) {
      expect(spell.name).not.toBe("");
      expect(spell.category).not.toBe("");
      expect(spell.type).not.toBe("");
      expect(spell.effect).not.toBe("");
    }
  });

  it("has no errors in the cross-validation report", () => {
    expect(reportJson.summary.errors).toBe(0);
  });

  it("uses the corrected 狩猎哨兵 name", () => {
    expect(catalog.byId.get("ultimate.狩猎哨兵")).toBeDefined();
    expect(catalog.byId.get("ultimate.狞猎哨兵")).toBeUndefined();
  });
});

describe("soul item catalog", () => {
  it("contains 119 items split across the three zones", () => {
    expect(SOUL_ITEMS).toHaveLength(119);
    const counts = SOUL_ITEMS.reduce<Record<string, number>>((acc, item) => {
      acc[item.zone] = (acc[item.zone] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ green: 25, yellow: 62, red: 32 });
    expect(new Set(SOUL_ITEMS.map((item) => item.id)).size).toBe(SOUL_ITEMS.length);
    for (const item of SOUL_ITEMS) {
      expect(item.name.trim()).not.toBe("");
      expect(item.price).toBeGreaterThanOrEqual(0);
      if (item.zone === "green") {
        expect(item.effect.trim()).toBe("");
      } else {
        expect(item.effect.trim()).not.toBe("");
      }
    }
    expect(SOUL_ITEMS.filter((item) => item.zone === "green").every((item) => item.price === 2)).toBe(
      true,
    );
  });

  it("marks explicit consumables as not fixable and reusable items as auto fixed", () => {
    expect(
      new Set(SOUL_ITEMS.filter((item) => !item.fixable).map((item) => item.name)),
    ).toEqual(new Set(["苦胆烈酒", "髓海精华"]));
    expect(new Set(SOUL_ITEMS.filter((item) => item.autoFixed).map((item) => item.name))).toEqual(
      new Set([
        "暴食餐叉",
        "玻璃戒指",
        "马良的魔法水彩笔",
        "焦黑的硬币",
        "恐惧之卷",
        "刺激之卷",
        "联结之卷",
        "知识之卷",
        "欢乐家园的入场票根",
      ]),
    );
    expect(SOUL_ITEMS.find((item) => item.name === "死道友黄纸")).toBeDefined();
    expect(SOUL_ITEMS.find((item) => item.name === "引路灯残蕊")?.price).toBe(15);
  });
});
