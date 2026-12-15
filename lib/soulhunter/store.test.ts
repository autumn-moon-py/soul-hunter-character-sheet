import { beforeEach, describe, expect, it } from "vitest";
import { catalog } from "@/src/content";
import { createInitialCharacter } from "@/src/rules/create-character";
import { useCharacterStore } from "./store";

const bond = catalog.bonds.find(
  (candidate) => candidate.category === "关系" && candidate.name === "救赎",
);

beforeEach(() => {
  useCharacterStore.getState().setCharacter(createInitialCharacter("test-bond"));
});

describe("setBond", () => {
  it("keeps a category-only empty state", () => {
    useCharacterStore.getState().setBond("关系", "");
    const character = useCharacterStore.getState().character;

    expect(character.bond).toEqual({ category: "关系", name: "" });
    expect(character.experienceTags).toEqual([]);
  });

  it("adds the bond experience tag and removes it when the relation is cleared", () => {
    expect(bond).toBeDefined();

    useCharacterStore.getState().setBond("关系", "救赎");
    const tagged = useCharacterStore.getState().character;
    expect(tagged.bond?.name).toBe("救赎");
    expect(tagged.experienceTags).toContain(bond?.experienceTag);

    useCharacterStore.getState().setBond("关系", "");
    const cleared = useCharacterStore.getState().character;
    expect(cleared.bond).toEqual({ category: "关系", name: "" });
    expect(cleared.experienceTags).not.toContain(bond?.experienceTag);
  });

  it("clears everything when the category is cleared", () => {
    useCharacterStore.getState().setBond("关系", "救赎");
    useCharacterStore.getState().setBond("", "");

    const character = useCharacterStore.getState().character;
    expect(character.bond).toBeUndefined();
    expect(character.experienceTags).toEqual([]);
  });
});

describe("edge karma", () => {
  it("switches to edge bonds after enabling the expansion", () => {
    const store = useCharacterStore.getState();
    store.setExpansionEnabled("edge-dweller", true);
    store.setBond("指引", "引路");

    const character = useCharacterStore.getState().character;
    expect(character.bond?.category).toBe("指引");
    expect(character.bond?.name).toBe("引路");
    expect(character.experienceTags).toEqual([]);
  });

  it("records starting and custom karma tags", () => {
    const store = useCharacterStore.getState();
    store.setExpansionEnabled("edge-dweller", true);
    store.setBond("指引", "引路");
    store.setStartingKarmaTag("盲从");
    store.addEmptyKarmaTag();
    store.renameKarmaTag(1, "越界");

    const character = useCharacterStore.getState().character;
    expect(character.karmaTags).toEqual([
      { name: "盲从：你曾不问对错地追随某个偏向黑暗的存在，并助其行事。", starting: true },
      { name: "越界" },
    ]);
  });

  it("stores event karma as a numeric value", () => {
    const store = useCharacterStore.getState();
    store.setEventKarma(3);
    expect(useCharacterStore.getState().character.eventKarma).toBe(3);

    store.setEventKarma(-1);
    expect(useCharacterStore.getState().character.eventKarma).toBe(0);
  });

  it("clears edge data when the expansion is disabled", () => {
    const store = useCharacterStore.getState();
    store.setExpansionEnabled("edge-dweller", true);
    store.setBond("性格", "唯我");
    store.addEmptyKarmaTag();
    store.renameKarmaTag(0, "狂傲：你极度自信。");
    store.setEventKarma(2);
    store.setExpansionEnabled("edge-dweller", false);

    const character = useCharacterStore.getState().character;
    expect(character.bond).toBeUndefined();
    expect(character.karmaTags).toEqual([]);
    expect(character.eventKarma).toBe(0);
  });
});

describe("style universal actions", () => {
  it("adds 运算超载 when edge-runner is enabled and removes it when disabled", () => {
    const store = useCharacterStore.getState();
    store.setCombinedStyle({
      name: "测试组合",
      styleIds: ["style.策定山河", "style.玩世不恭"],
      actionIds: ["styleAction.通用.超灵觉醒"],
    });

    store.setExpansionEnabled("edge-runner", true);
    expect(useCharacterStore.getState().character.style.actionIds).toContain(
      "styleAction.通用.运算超载",
    );

    store.setExpansionEnabled("edge-runner", false);
    expect(useCharacterStore.getState().character.style.actionIds).not.toContain(
      "styleAction.通用.运算超载",
    );
  });
});

describe("base spells", () => {
  it("allows switching the low-mind innate choice", () => {
    const store = useCharacterStore.getState();
    store.setAttribute("mind", 4);
    store.addCard("spell", "spell.凝爆");

    store.replaceCard("spell", "spell.凝爆", "spell.超感");
    const ids = useCharacterStore.getState().character.selections.spellIds;
    expect(ids).toContain("spell.灵迹");
    expect(ids).toContain("spell.超感");
    expect(ids).not.toContain("spell.凝爆");
  });

  it("allows removing the low-mind choice but not at mind 5", () => {
    const store = useCharacterStore.getState();
    store.setAttribute("mind", 4);
    store.addCard("spell", "spell.凝爆");
    store.removeCard("spell", "spell.凝爆");
    expect(
      useCharacterStore.getState().character.selections.spellIds,
    ).not.toContain("spell.凝爆");

    store.setAttribute("mind", 5);
    store.addCard("spell", "spell.凝爆");
    store.removeCard("spell", "spell.凝爆");
    expect(
      useCharacterStore.getState().character.selections.spellIds,
    ).toContain("spell.凝爆");
  });
});

describe("stampbook", () => {
  it("adds and removes slots while keeping existing text", () => {
    const store = useCharacterStore.getState();
    const first = useCharacterStore.getState().character.stampbook!.slots[0];
    store.setStampSlotField(first.id, "moduleName", "测试模组");
    store.addStampSlot();

    const slots = useCharacterStore.getState().character.stampbook!.slots;
    expect(slots).toHaveLength(5);
    expect(slots[0].moduleName).toBe("测试模组");
    expect(slots[4].moduleName).toBe("");

    store.removeStampSlot(slots[4].id);
    expect(useCharacterStore.getState().character.stampbook!.slots).toHaveLength(4);
  });
});

describe("soul items", () => {
  it("adds, updates, removes and caps at five items", () => {
    const store = useCharacterStore.getState();
    for (let index = 0; index < 6; index += 1) {
      store.addItem({ name: `道具${index}`, description: "", effect: "效果" });
    }

    let items = useCharacterStore.getState().character.items!;
    expect(items).toHaveLength(5);
    expect(items[0].name).toBe("道具0");

    store.updateItem(items[0].id, { name: "改名", description: "描述" });
    items = useCharacterStore.getState().character.items!;
    expect(items[0]).toMatchObject({ name: "改名", description: "描述", effect: "效果" });

    store.removeItem(items[0].id);
    expect(useCharacterStore.getState().character.items).toHaveLength(4);
  });
});
