import { describe, expect, it } from "vitest";
import { catalog } from "../content";
import { createLegalCharacter } from "./fixtures";
import { simulateOps } from "./operations";

describe("simulateOps", () => {
  it("智慧低于 5 时，已有凝爆则不能再习得超感", () => {
    const base = createLegalCharacter();
    expect(base.attributes.mind).toBeLessThan(5);
    expect(base.selections.spellIds).toContain("spell.凝爆");

    const { character } = simulateOps(base, [
      { op: "addCard", kind: "spell", id: "spell.超感" },
    ]);

    expect(character.selections.spellIds).toContain("spell.凝爆");
    expect(character.selections.spellIds).not.toContain("spell.超感");
  });

  it("智慧达到 5 后可以同时习得凝爆与超感", () => {
    const base = createLegalCharacter();
    base.attributes.mind = 5;
    base.selections.spellIds = base.selections.spellIds.filter(
      (id) => id !== "spell.凝爆",
    );

    const { character } = simulateOps(base, [
      { op: "addCard", kind: "spell", id: "spell.凝爆" },
      { op: "addCard", kind: "spell", id: "spell.超感" },
    ]);

    expect(character.selections.spellIds).toContain("spell.凝爆");
    expect(character.selections.spellIds).toContain("spell.超感");
  });

  it("不能移除天生武技与天生术法", () => {
    const base = createLegalCharacter();
    const { character } = simulateOps(base, [
      { op: "removeCard", kind: "martial", id: "martial.常规攻击" },
      { op: "removeCard", kind: "spell", id: "spell.灵迹" },
    ]);

    expect(character.selections.martialArtIds).toContain("martial.常规攻击");
    expect(character.selections.spellIds).toContain("spell.灵迹");
  });

  it("心魂低于 SSS+ 时清除第二专精", () => {
    const base = createLegalCharacter();
    base.ability.specialization2 = "伤害";

    const { character } = simulateOps(base, [
      { op: "setAttribute", attribute: "soul", value: 2 },
    ]);

    expect(character.ability.specialization2).toBeUndefined();
  });

  it("选择预设风格时补全风格自带动作", () => {
    const base = createLegalCharacter();
    const { character } = simulateOps(base, [
      { op: "setStyle", styleId: "style.策定山河" },
    ]);

    expect(character.style.mode).toBe("preset");
    expect(character.style.styleId).toBe("style.策定山河");
    expect(character.style.actionIds.length).toBeGreaterThan(0);
    for (const actionId of character.style.actionIds) {
      expect(catalog.byId.get(actionId)?.kind).toBe("styleAction");
    }
  });

  it("切换羁绊时替换旧经历标签", () => {
    const base = createLegalCharacter();
    const previousTag = base.bond?.experienceTag;
    const target = catalog.bonds.find(
      (bond) => bond.experienceTag && bond.experienceTag !== previousTag,
    );
    expect(target).toBeDefined();

    const { character } = simulateOps(base, [
      { op: "setBond", category: target!.category, name: target!.name },
    ]);

    if (previousTag) {
      expect(character.experienceTags).not.toContain(previousTag);
    }
    expect(character.experienceTags).toContain(target!.experienceTag);
    expect(character.experienceTags.length).toBeLessThanOrEqual(3);
  });

  it("跳过不存在的卡片并给出警告", () => {
    const base = createLegalCharacter();
    const { character, warnings } = simulateOps(base, [
      { op: "addCard", kind: "spell", id: "spell.不存在的卡" },
    ]);

    expect(character.selections.spellIds).toEqual(base.selections.spellIds);
    expect(warnings).toHaveLength(1);
  });

  it("可写入灵魂武器名称、形态与外观", () => {
    const base = createLegalCharacter();
    const { character } = simulateOps(base, [
      { op: "setSoulWeaponField", field: "name", value: "回响" },
      { op: "setSoulWeaponField", field: "form", value: "短棍" },
      { op: "setSoulWeaponField", field: "appearance", value: "缠着胶带的旧麦克风" },
    ]);

    expect(character.soulWeapon).toEqual({
      name: "回响",
      form: "短棍",
      appearance: "缠着胶带的旧麦克风",
    });
  });

  it("未启用边缘行者时不写入义体", () => {
    const base = createLegalCharacter();
    const { character, warnings } = simulateOps(base, [
      {
        op: "addCyberware",
        id: "c1",
        name: "皮下护甲",
        slots: 1,
        categories: ["防御"],
        description: "植入皮下的复合装甲层。",
      },
    ]);

    expect(character.cyberware ?? []).toHaveLength(0);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it("启用边缘行者后可以新增、编辑与移除义体", () => {
    const base = createLegalCharacter();
    base.expansions = ["edge-runner"];

    const added = simulateOps(base, [
      {
        op: "addCyberware",
        id: "c1",
        name: "歧路司义眼",
        slots: 1,
        categories: ["感知"],
        description: "扫描追踪目标。",
      },
    ]).character;
    expect(added.cyberware).toEqual([
      {
        id: "c1",
        name: "歧路司义眼",
        slots: 1,
        categories: ["感知"],
        description: "扫描追踪目标。",
        broken: false,
      },
    ]);

    const updated = simulateOps(added, [
      { op: "updateCyberware", id: "c1", broken: true, description: "过载烧毁。" },
    ]).character;
    expect(updated.cyberware?.[0]).toMatchObject({ broken: true, description: "过载烧毁。" });

    const removed = simulateOps(updated, [{ op: "removeCyberware", id: "c1" }]).character;
    expect(removed.cyberware ?? []).toHaveLength(0);
  });

  it("可以通过操作启用边缘人，并清理互斥的边缘行者数据", () => {
    const base = createLegalCharacter();
    base.expansions = ["edge-runner"];
    base.cyberware = [
      {
        id: "c1",
        name: "歧路司义眼",
        slots: 1,
        categories: ["感知"],
        description: "扫描追踪目标。",
      },
    ];

    const { character } = simulateOps(base, [
      { op: "setExpansion", expansionId: "edge-dweller", enabled: true },
    ]);

    expect(character.expansions).toEqual(["edge-dweller"]);
    expect(character.cyberware ?? []).toHaveLength(0);
  });

  it("禁用边缘人时会移除该扩展下的风格动作", () => {
    const base = createLegalCharacter();
    base.expansions = ["edge-dweller"];
    base.style = {
      mode: "preset",
      styleId: "style.为所欲为.edge-dweller",
      actionIds: ["styleAction.为所欲为.横行无忌"],
    };

    const { character } = simulateOps(base, [
      { op: "setExpansion", expansionId: "edge-dweller", enabled: false },
    ]);

    expect(character.expansions).toEqual([]);
    expect(character.style.actionIds).toEqual([]);
    expect(character.style.styleId).toBe("");
  });

  it("启用边缘人后可以设置与羁绊类别对应的起始业力标签", () => {
    const base = createLegalCharacter();
    base.expansions = ["edge-dweller"];
    base.bond = { category: "性格", name: "自由" };

    const { character } = simulateOps(base, [
      { op: "setStartingKarmaTag", name: "狂傲" },
    ]);

    expect(character.karmaTags?.[0]).toMatchObject({ starting: true });
    expect(character.karmaTags?.[0]?.name.startsWith("狂傲：")).toBe(true);
  });

  it("起始业力标签可以写入自定义文本", () => {
    const base = createLegalCharacter();
    base.expansions = ["edge-dweller"];

    const { character } = simulateOps(base, [
      { op: "setStartingKarmaTag", name: "星蚀：你的灵魂是古老星神的容器。" },
    ]);

    expect(character.karmaTags?.[0]).toEqual({
      name: "星蚀：你的灵魂是古老星神的容器。",
      starting: true,
    });
  });
});
