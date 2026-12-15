import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import type { SoulHunterCharacter } from "../types";
import { createLegalCharacter } from "./fixtures";
import { validate } from "./validate";

function clone(): SoulHunterCharacter {
  return structuredClone(createLegalCharacter());
}

function codes(character: SoulHunterCharacter): string[] {
  return validate(character).map((issue) => issue.code);
}

/** 组合风格：从所选基础风格中每档取一个动作，外加通用动作 */
function combinedStyleActionIds(extraUniversal: string[] = []): string[] {
  const comboStyleIds = ["style.策定山河", "style.玩世不恭"];
  const comboStyles = comboStyleIds.map(
    (id) => catalog.styles.find((style) => style.id === id)!,
  );
  const tiers = [5, 10, 15, 20, 25].flatMap((cost) => {
    const action = catalog.styleActions.find(
      (candidate) =>
        candidate.style !== "通用" &&
        candidate.cost === cost &&
        comboStyles.some((style) => style.actionIds.includes(candidate.id)),
    );
    return action ? [action.id] : [];
  });
  return [...tiers, "styleAction.通用.超灵觉醒", ...extraUniversal];
}

describe("validate", () => {
  it("accepts a legal creation character", () => {
    const issues = validate(createLegalCharacter());
    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
  });

  it("rejects insight that does not equal attribute sum", () => {
    const character = clone();
    character.insight = 10;
    expect(codes(character)).toContain("insight-mismatch");
  });

  it("rejects attributes above 5 during creation but allows them in advancement", () => {
    const character = clone();
    character.attributes = { body: 6, mind: 2, soul: 1 };
    character.insight = 9;
    expect(codes(character)).toContain("attribute-range");

    const advancement = validate(character, { mode: "advancement" });
    expect(advancement.some((issue) => issue.code === "attribute-range")).toBe(false);
  });

  it("rejects skill point overflow", () => {
    const character = clone();
    character.skills.operation = 3;
    expect(codes(character)).toContain("skill-overflow");
  });

  it("rejects martial arts over quota", () => {
    const character = clone();
    character.selections.martialArtIds.push("martial.太极云手");
    expect(codes(character)).toContain("martial-overflow");
  });

  it("rejects secret martial arts without the required body grade", () => {
    const character = clone();
    character.selections.martialArtIds.push("martial.炁贯百会");
    expect(codes(character)).toContain("secret-martial");
  });

  it("rejects cards that are not in the core content catalog", () => {
    const character = clone();
    character.selections.martialArtIds.push("martial.不存在的武技");
    expect(codes(character)).toContain("unknown-card");
  });

  it("requires one of 凝爆/超感 when mind is below 5", () => {
    const character = clone();
    character.selections.spellIds = character.selections.spellIds.filter(
      (id) => id !== "spell.凝爆",
    );
    expect(codes(character)).toContain("base-spell-choice-missing");
  });

  it("skips spell checks when the netrunner specialty is selected", () => {
    const character = clone();
    character.expansions = ["edge-runner"];
    character.selections.specialtyIds = ["specialty.网行者"];
    character.selections.spellIds = [];
    character.selections.quickhackIds = [];

    const result = codes(character);
    expect(result).not.toContain("base-spell-missing");
    expect(result).not.toContain("base-spell-choice-missing");
    expect(result).toContain("quickhack-missing");
  });

  it("checks cyberware category limits and descriptions", () => {
    const character = clone();
    character.expansions = ["edge-runner"];
    character.cyberware = [
      {
        id: "cw-overflow",
        name: "双重类别",
        slots: 1,
        categories: ["攻击", "防御"],
        description: "测试",
      },
      {
        id: "cw-no-category",
        name: "类别缺失",
        slots: 1,
        categories: [],
        description: "测试",
      },
      {
        id: "cw-no-description",
        name: "缺少描述",
        slots: 2,
        categories: ["网络"],
        description: "",
      },
    ];

    const result = codes(character);
    expect(result).toContain("cyberware-category-overflow");
    expect(result).toContain("cyberware-category-missing");
    expect(result).toContain("cyberware-description-empty");
  });

  it("does not subtract a missing innate spell from the free spell quota", () => {
    const character = clone();
    character.selections.spellIds = character.selections.spellIds.filter(
      (id) => id !== "spell.凝爆",
    );
    character.selections.spellIds.push("spell.五谷符");

    const result = codes(character);
    expect(result).toContain("base-spell-choice-missing");
    expect(result).toContain("spell-overflow");
  });

  it("requires both 凝爆/超感 when mind reaches 5", () => {
    const character = clone();
    character.attributes = { body: 3, mind: 5, soul: 1 };
    character.insight = 9;
    character.selections.spellIds = character.selections.spellIds.filter(
      (id) => id !== "spell.超感",
    );
    expect(codes(character)).toContain("base-spell-choice-incomplete");
  });

  it("rejects ability tags over the limit", () => {
    const character = clone();
    character.ability.description = "「甲」「乙」「丙」「丁」";
    expect(codes(character)).toContain("ability-tags-overflow");
  });

  it("does not count defect-section tags toward the ability tag limit", () => {
    const character = clone();
    character.ability.description = "「甲」「乙」「丙」\n缺陷：「丁」";

    const result = validate(character);
    expect(result.some((issue) => issue.code === "ability-tags-overflow")).toBe(false);
  });

  it("rejects imprints over quota", () => {
    const character = clone();
    character.selections.imprintIds.push("imprint.缩小");
    expect(codes(character)).toContain("imprint-overflow");
  });

  it("rejects out-of-range resources", () => {
    const character = clone();
    character.resources.hpCurrent = 99;
    expect(codes(character)).toContain("resource-range");
  });

  it("rejects ultimates before the insight threshold", () => {
    const character = clone();
    character.selections.ultimateTier1Id = "ultimate.狩猎哨兵";
    expect(codes(character)).toContain("ultimate1-not-unlocked");
  });

  it("warns when style actions are missing", () => {
    const character = clone();
    character.style.actionIds = character.style.actionIds.slice(0, 5);
    expect(codes(character)).toContain("style-actions-missing");
  });

  it("allows 7 combined actions when edge-runner adds a second universal action", () => {
    const character = clone();
    character.expansions = ["edge-runner"];
    character.style = {
      mode: "combined",
      name: "测试组合",
      styleIds: ["style.策定山河", "style.玩世不恭"],
      actionIds: combinedStyleActionIds(["styleAction.通用.运算超载"]),
    };

    const result = codes(character);
    expect(result).not.toContain("style-actions-overflow");
    expect(result).not.toContain("style-action-expansion-disabled");
  });

  it("rejects 运算超载 in a combined style when edge-runner is disabled", () => {
    const character = clone();
    character.style = {
      mode: "combined",
      name: "测试组合",
      styleIds: ["style.策定山河", "style.玩世不恭"],
      actionIds: combinedStyleActionIds(["styleAction.通用.运算超载"]),
    };

    const result = codes(character);
    expect(result).toContain("style-action-expansion-disabled");
    expect(result).toContain("style-actions-overflow");
  });

  it("ignores experience tags when edge-dweller is enabled", () => {
    const character = clone();
    character.expansions = ["edge-dweller"];
    character.experienceTags = ["重复", "重复", "", "甲", "乙"];

    const result = codes(character);
    expect(result).not.toContain("experience-tags-overflow");
    expect(result).not.toContain("experience-tag-empty");
    expect(result).not.toContain("experience-tag-duplicate");
  });

  it("treats unknown bonds as self-authored", () => {
    const character = clone();
    character.bond = { category: "自创", name: "不存在" };
    expect(codes(character)).toContain("bond-unknown");
  });

  it("warns when a bond category is chosen without a relation", () => {
    const character = clone();
    character.bond = { category: "家族", name: "" };
    expect(codes(character)).toContain("bond-incomplete");
  });

  it("rejects unknown expansions", () => {
    const character = clone();
    character.expansions.push("unknown-expansion");
    expect(codes(character)).toContain("unknown-expansion");
  });

  it("rejects duplicate and wrong-kind selections", () => {
    const character = clone();
    character.selections.martialArtIds.push("martial.转掌");
    character.selections.martialArtIds.push("spell.灵迹");
    const result = codes(character);
    expect(result).toContain("duplicate-selection");
    expect(result).toContain("wrong-card-kind");
  });
});
