import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import reportJson from "../../content/report.json";

describe("content catalog", () => {
  it("contains the expected number of entries", () => {
    expect(catalog.martialArts).toHaveLength(71);
    expect(catalog.spells).toHaveLength(145);
    expect(catalog.quickhacks).toHaveLength(18);
    expect(catalog.imprints).toHaveLength(26);
    expect(catalog.specialties).toHaveLength(30);
    expect(catalog.ultimates).toHaveLength(10);
    expect(catalog.styleActions).toHaveLength(82);
    expect(catalog.styles).toHaveLength(17);
    expect(catalog.bonds).toHaveLength(48);
    expect(catalog.edgeBonds).toHaveLength(32);
    expect(catalog.runnerBonds).toHaveLength(24);
    expect(catalog.karmaTags).toHaveLength(16);
    expect(catalog.expansions).toHaveLength(2);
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
    for (const style of catalog.styles) {
      expect(style.actionIds.length).toBeGreaterThan(0);
      for (const actionId of style.actionIds) {
        expect(catalog.byId.get(actionId)?.kind).toBe("styleAction");
      }
      if (style.name !== "通用") {
        expect(style.actionIds).toHaveLength(5);
      }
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
