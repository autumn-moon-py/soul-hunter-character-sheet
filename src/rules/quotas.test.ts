import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import {
  freeImprintQuota,
  imprintQuota,
  martialQuota,
  spellQuota,
  selectedBaseSpellCount,
  specialtyQuota,
  styleActionQuota,
  ultimateQuota,
  universalStyleActions,
} from "./quotas";

describe("quotas", () => {
  it("computes martial arts quota by body grade", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(martialQuota)).toEqual([
      0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    ]);
  });

  it("computes spell quota by mind grade", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(spellQuota)).toEqual([
      0, 2, 4, 4, 6, 6, 8, 8, 10,
    ]);
  });

  it("counts only the innate spells actually selected", () => {
    expect(
      selectedBaseSpellCount(["spell.灵迹", "spell.凝爆", "spell.隐身符"], 4),
    ).toBe(2);
    // 缺少凝爆/超感时不能把一项自选误当成天生
    expect(selectedBaseSpellCount(["spell.灵迹", "spell.隐身符"], 4)).toBe(1);
    // 智慧低于 5 时，两张都选也只承认一张天生，另一张按自选处理
    expect(
      selectedBaseSpellCount(["spell.灵迹", "spell.凝爆", "spell.超感"], 4),
    ).toBe(2);
    expect(
      selectedBaseSpellCount(
        ["spell.灵迹", "spell.凝爆", "spell.超感", "spell.隐身符"],
        5,
      ),
    ).toBe(3);
    expect(selectedBaseSpellCount(["spell.灵迹"], 5)).toBe(1);
  });

  it("computes specialty and ultimate quotas by insight", () => {
    expect([9, 10, 12, 14, 15, 16, 18].map(specialtyQuota)).toEqual([0, 1, 1, 1, 1, 2, 2]);
    expect([9, 10, 13, 14, 17, 18].map(ultimateQuota)).toEqual([0, 0, 0, 1, 1, 2]);
  });

  it("caps imprints by soul strength after awakening", () => {
    expect(imprintQuota(9, 2)).toBe(0);
    expect(imprintQuota(9, 3)).toBe(1);
    expect(imprintQuota(12, 1)).toBe(1);
    expect(imprintQuota(12, 2)).toBe(1);
    expect(imprintQuota(9, 4)).toBe(1);
    expect(imprintQuota(9, 5)).toBe(2);
    expect(imprintQuota(16, 6)).toBe(3);
    expect(imprintQuota(16, 7)).toBe(3);
    expect(imprintQuota(18, 9)).toBe(4);
  });

  it("grants free imprints upon soul weapon awakening and soul reaching 5", () => {
    expect(freeImprintQuota(9, 2)).toBe(0);
    expect(freeImprintQuota(12, 1)).toBe(1);
    expect(freeImprintQuota(9, 4)).toBe(1);
    expect(freeImprintQuota(9, 5)).toBe(2);
    expect(freeImprintQuota(18, 9)).toBe(2);
  });

  it("counts style actions with universal actions", () => {
    expect(
      styleActionQuota(catalog, { mode: "preset", styleId: "style.策定山河", actionIds: [] }, []),
    ).toBe(6);
    expect(
      styleActionQuota(catalog, { mode: "preset", styleId: "style.通用", actionIds: [] }, []),
    ).toBe(1);
    expect(styleActionQuota(catalog, { mode: "preset", actionIds: [] }, [])).toBe(1);
    expect(styleActionQuota(catalog, { mode: "combined", actionIds: [] }, [])).toBe(6);
  });

  it("only includes universal actions from enabled expansions", () => {
    expect(universalStyleActions(catalog, [])).toEqual(["styleAction.通用.超灵觉醒"]);
    expect(universalStyleActions(catalog, ["edge-runner"])).toEqual([
      "styleAction.通用.超灵觉醒",
      "styleAction.通用.运算超载",
    ]);
    expect(styleActionQuota(catalog, { mode: "combined", actionIds: [] }, ["edge-runner"])).toBe(7);
    expect(
      styleActionQuota(catalog, { mode: "preset", styleId: "style.通用", actionIds: [] }, [
        "edge-runner",
      ]),
    ).toBe(2);
  });
});
