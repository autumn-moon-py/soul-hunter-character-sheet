import { describe, expect, it } from "vitest";
import type { HiddenResources, StyleActionCard } from "../types";
import { BUILTIN_STYLE_NAMES } from "../content";
import { finalizeHiddenResources } from "./hidden-resources";

function emptyResources(): HiddenResources {
  return {
    martial: [],
    spells: [],
    styleActions: [],
    styles: [],
    ultimates: [],
    specialties: [],
  };
}

function styleAction(patch: Partial<StyleActionCard> & { id: string }): StyleActionCard {
  return {
    kind: "styleAction",
    name: "",
    style: "",
    cost: 5,
    effect: "",
    expansion: null,
    sourceExpansion: null,
    dhOnly: true,
    ...patch,
  };
}

describe("finalizeHiddenResources", () => {
  it("assigns prefixed ids and forces dhOnly for every kind", () => {
    const draft = emptyResources();
    draft.martial.push({
      id: "temp-1",
      kind: "martial",
      name: "  潮汐斩  ",
      expansion: "xiajie",
      sourceExpansion: "xiajie",
      dhOnly: false,
      support: true,
      secret: true,
      cost: " 1 点灵力值 ",
      target: " 单一 ",
      effect: " 造成伤害 ",
      flavor: " 风味 ",
    });
    draft.spells.push({
      id: "temp-2",
      kind: "spell",
      name: "回响",
      category: "理术",
      type: "效果术法",
      cost: "",
      target: "",
      secret: false,
      effect: " 效果 ",
      flavor: "",
    });
    draft.ultimates.push({
      id: "temp-3",
      kind: "ultimate",
      name: "归墟",
      tier: 2,
      soul: "尸狗魄",
      domain: "警觉",
      description: " 描述 ",
      effect: " 效果 ",
      expansion: null,
    });
    draft.specialties.push({
      id: "temp-4",
      kind: "specialty",
      name: "夜航",
      description: " 描述 ",
      expansion: null,
    });

    const result = finalizeHiddenResources(draft);
    expect(result.martial[0]).toMatchObject({
      id: "martial.潮汐斩",
      name: "潮汐斩",
      cost: "1 点灵力值",
      target: "单一",
      effect: "造成伤害",
      flavor: "风味",
      secret: true,
      support: true,
      dhOnly: true,
      expansion: null,
      sourceExpansion: null,
    });
    expect(result.spells[0]).toMatchObject({
      id: "spell.回响",
      name: "回响",
      dhOnly: true,
      expansion: null,
    });
    expect(result.ultimates[0]).toMatchObject({
      id: "ultimate.归墟",
      tier: 2,
      soul: "尸狗魄",
      domain: "警觉",
      dhOnly: true,
    });
    expect(result.specialties[0]).toMatchObject({
      id: "specialty.夜航",
      dhOnly: true,
    });
  });

  it("creates a hidden style automatically for a new style action name", () => {
    const draft = emptyResources();
    draft.styleActions.push(
      styleAction({
        id: "temp-a",
        name: "潮涌",
        style: "深海吟游",
        cost: 10,
        effect: "效果一",
      }),
      styleAction({
        id: "temp-b",
        name: "潮落",
        style: "深海吟游",
        cost: 5,
        effect: "效果二",
      }),
    );

    const result = finalizeHiddenResources(draft);
    expect(result.styleActions.map((action) => action.id)).toEqual([
      "styleAction.深海吟游.潮涌",
      "styleAction.深海吟游.潮落",
    ]);
    expect(result.styles).toHaveLength(1);
    expect(result.styles[0]).toMatchObject({
      id: "style.深海吟游",
      name: "深海吟游",
      dhOnly: true,
      actionIds: ["styleAction.深海吟游.潮涌", "styleAction.深海吟游.潮落"],
      costs: [5, 10],
    });
  });

  it("keeps actions already grouped under an existing hidden style", () => {
    const draft = emptyResources();
    draft.styleActions.push(
      styleAction({
        id: "styleAction.深海猎人.深海再生力",
        name: "深海再生力",
        style: "深海猎人",
        cost: 5,
        effect: "旧效果",
      }),
    );
    draft.styles.push({
      id: "style.深海猎人",
      kind: "style",
      name: "深海猎人",
      dhOnly: true,
      description: "",
      actionIds: ["styleAction.深海猎人.深海再生力"],
      costs: [5],
    });

    const result = finalizeHiddenResources(draft);
    expect(result.styles).toHaveLength(1);
    expect(result.styles[0]).toMatchObject({
      id: "style.深海猎人",
      actionIds: ["styleAction.深海猎人.深海再生力"],
      costs: [5],
    });
    expect(result.styleActions[0]?.id).toBe("styleAction.深海猎人.深海再生力");
  });

  it("maps temp action ids inside a style and sorts its costs", () => {
    const draft = emptyResources();
    draft.styleActions.push(
      styleAction({ id: "temp-1", name: "动作一", style: "旧名", cost: 15, effect: "一" }),
      styleAction({ id: "temp-2", name: "动作二", style: "旧名", cost: 5, effect: "二" }),
      styleAction({ id: "temp-3", name: "动作三", style: "旧名", cost: 15, effect: "三" }),
    );
    draft.styles.push({
      id: "temp-style",
      kind: "style",
      name: "新风格",
      dhOnly: true,
      description: " 描述 ",
      actionIds: ["temp-1", "temp-2", "temp-3"],
      costs: [],
    });

    const result = finalizeHiddenResources(draft);
    expect(result.styles).toHaveLength(1);
    expect(result.styles[0]).toMatchObject({
      id: "style.新风格",
      description: "",
      actionIds: [
        "styleAction.新风格.动作一",
        "styleAction.新风格.动作二",
        "styleAction.新风格.动作三",
      ],
      costs: [5, 15],
    });
    expect(result.styleActions.every((action) => action.style === "新风格")).toBe(true);
  });

  it("keeps existing saved ids stable on resave", () => {
    const draft = emptyResources();
    draft.martial.push({
      id: "martial.旧条目",
      kind: "martial",
      name: "改名后",
      cost: "",
      target: "",
      support: false,
      secret: false,
      effect: "效果",
      flavor: "",
    });

    const result = finalizeHiddenResources(draft);
    expect(result.martial[0]?.id).toBe("martial.旧条目");
    expect(result.martial[0]?.name).toBe("改名后");
  });

  it("avoids id collisions with builtin content", () => {
    const draft = emptyResources();
    draft.martial.push({
      id: "temp-1",
      kind: "martial",
      name: "常规攻击",
      cost: "",
      target: "",
      support: false,
      secret: false,
      effect: "效果",
      flavor: "",
    });

    const result = finalizeHiddenResources(draft);
    expect(result.martial[0]?.id).toBe("martial.常规攻击-2");
  });

  it("rejects missing fields and conflicting style names", () => {
    const emptyName = emptyResources();
    emptyName.martial.push({
      id: "temp-1",
      kind: "martial",
      name: "  ",
      cost: "",
      target: "",
      support: false,
      secret: false,
      effect: "效果",
      flavor: "",
    });
    expect(() => finalizeHiddenResources(emptyName)).toThrow("未填写名称的武技");

    const noStyle = emptyResources();
    noStyle.styleActions.push(styleAction({ id: "temp-1", name: "动作", effect: "效果" }));
    expect(() => finalizeHiddenResources(noStyle)).toThrow("缺少所属风格");

    const noEffect = emptyResources();
    noEffect.styleActions.push(
      styleAction({ id: "temp-1", name: "动作", style: "新风格" }),
    );
    expect(() => finalizeHiddenResources(noEffect)).toThrow("缺少效果");

    const emptyStyle = emptyResources();
    emptyStyle.styles.push({
      id: "temp-1",
      kind: "style",
      name: "空风格",
      actionIds: [],
      costs: [],
    });
    expect(() => finalizeHiddenResources(emptyStyle)).toThrow("至少需要一个动作");

    const builtinConflict = emptyResources();
    builtinConflict.styles.push({
      id: "temp-1",
      kind: "style",
      name: BUILTIN_STYLE_NAMES[0],
      actionIds: ["temp-2"],
      costs: [],
    });
    builtinConflict.styleActions.push(
      styleAction({ id: "temp-2", name: "动作", style: BUILTIN_STYLE_NAMES[0], effect: "效果" }),
    );
    expect(() => finalizeHiddenResources(builtinConflict)).toThrow("与现有风格重名");

    const duplicateStyles = emptyResources();
    for (const id of ["temp-1", "temp-2"]) {
      duplicateStyles.styles.push({
        id,
        kind: "style",
        name: "同名风格",
        actionIds: [`${id}-action`],
        costs: [],
      });
      duplicateStyles.styleActions.push(
        styleAction({
          id: `${id}-action`,
          name: `动作${id}`,
          style: "同名风格",
          effect: "效果",
        }),
      );
    }
    expect(() => finalizeHiddenResources(duplicateStyles)).toThrow("重名的时髦风格");
  });
});
