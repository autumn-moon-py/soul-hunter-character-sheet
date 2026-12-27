import { describe, expect, it } from "vitest";
import type { SoulHunterCharacter } from "../types";
import { createLegalCharacter } from "./fixtures";
import { validate } from "./validate";
import { derive } from "./derive";
import { catalog } from "../content";
import {
  canExpandPockets,
  canPurchaseDhCard,
  canPurchaseDhStyleAction,
  dhCardReplacementTargets,
  dhPurchaseCandidates,
  dhStyleActionCandidates,
  dhStyleActionPool,
  tryExpandPockets,
  tryPurchaseDhCard,
  tryPurchaseDhStyleAction,
} from "./dh";
import { applyPurchasedStyleActions, requiredStyleActionIds } from "./quotas";

function withResources(exp: number, ghostCoins: number): SoulHunterCharacter {
  const character = structuredClone(createLegalCharacter());
  character.resources.exp = exp;
  character.ghostCoins = ghostCoins;
  return character;
}

describe("拓展口袋", () => {
  it("spends 4 exp and 50 ghost coins for +1 item point cap", () => {
    const character = withResources(6, 80);
    expect(canExpandPockets(character)).toBe(true);

    const result = tryExpandPockets(character);
    expect(result.ok).toBe(true);
    expect(result.character.resources.exp).toBe(2);
    expect(result.character.ghostCoins).toBe(30);
    expect(result.character.expandedPockets).toBe(1);
    expect(derive(result.character).itemPointsMax).toBe(derive(character).itemPointsMax + 1);
  });

  it("can be applied repeatedly", () => {
    const first = tryExpandPockets(withResources(8, 100));
    expect(first.ok).toBe(true);
    const second = tryExpandPockets(first.character);
    expect(second.ok).toBe(true);
    expect(second.character.expandedPockets).toBe(2);
    expect(derive(second.character).itemPointsMax).toBe(5);
  });

  it("refuses without enough exp or ghost coins", () => {
    expect(canExpandPockets(withResources(3, 100))).toBe(false);
    expect(tryExpandPockets(withResources(3, 100)).ok).toBe(false);
    expect(canExpandPockets(withResources(4, 49))).toBe(false);
    expect(tryExpandPockets(withResources(4, 49)).ok).toBe(false);
  });
});

describe("购买武技/术法与秘传", () => {
  it("only offers DH-only cards and excludes owned ones", () => {
    const character = withResources(10, 200);
    const regular = dhPurchaseCandidates(character, "regular");
    const secret = dhPurchaseCandidates(character, "secret");
    expect(regular.length).toBeGreaterThan(0);
    expect(secret.length).toBeGreaterThan(0);
    expect(regular.every((card) => card.dhOnly && !card.secret)).toBe(true);
    expect(secret.every((card) => card.dhOnly && card.secret)).toBe(true);
    expect(regular.some((card) => card.id === "martial.跃浪击")).toBe(true);
    expect(regular.some((card) => card.id === "spell.裂解重构")).toBe(true);
    expect(secret.some((card) => card.id === "spell.开天")).toBe(true);
    expect(secret.some((card) => card.id === "martial.涌潮悲歌")).toBe(true);

    const bought = tryPurchaseDhCard(character, "martial.跃浪击", {
      replaceId: "martial.转掌",
    });
    expect(bought.ok).toBe(true);
    expect(
      dhPurchaseCandidates(bought.character, "regular").some(
        (card) => card.id === "martial.跃浪击",
      ),
    ).toBe(false);
  });

  it("lists replaceable cards but excludes innate martial arts and spells", () => {
    const character = createLegalCharacter();
    expect(dhCardReplacementTargets(character, "martial.跃浪击").map((item) => item.id)).toEqual([
      "martial.转掌",
      "martial.云手受",
    ]);
    const spellTargets = dhCardReplacementTargets(character, "spell.裂解重构").map(
      (item) => item.id,
    );
    expect(spellTargets).toContain("spell.安宅符");
    expect(spellTargets).not.toContain("spell.灵迹");
    expect(spellTargets).not.toContain("spell.凝爆");
  });

  it("spends 3 exp and 30 ghost coins to replace an existing martial art", () => {
    const character = withResources(5, 50);
    expect(canPurchaseDhCard(character, "martial.跃浪击")).toBe(true);
    const result = tryPurchaseDhCard(character, "martial.跃浪击", {
      replaceId: "martial.转掌",
    });
    expect(result.ok).toBe(true);
    expect(result.character.resources.exp).toBe(2);
    expect(result.character.ghostCoins).toBe(20);
    expect(result.character.selections.martialArtIds).toContain("martial.跃浪击");
    expect(result.character.selections.martialArtIds).not.toContain("martial.转掌");
    expect(result.character.selections.martialArtIds).toHaveLength(
      character.selections.martialArtIds.length,
    );
  });

  it("spends 3 exp and 30 ghost coins to replace an existing spell", () => {
    const character = withResources(3, 30);
    const result = tryPurchaseDhCard(character, "spell.裂解重构", {
      replaceId: "spell.安宅符",
    });
    expect(result.ok).toBe(true);
    expect(result.character.resources.exp).toBe(0);
    expect(result.character.ghostCoins).toBe(0);
    expect(result.character.selections.spellIds).toContain("spell.裂解重构");
    expect(result.character.selections.spellIds).not.toContain("spell.安宅符");
  });

  it("spends 5 exp and 80 ghost coins to replace an existing spell with a secret card", () => {
    const character = withResources(6, 100);
    expect(canPurchaseDhCard(character, "spell.开天")).toBe(true);
    const result = tryPurchaseDhCard(character, "spell.开天", {
      replaceId: "spell.和合帖",
    });
    expect(result.ok).toBe(true);
    expect(result.character.resources.exp).toBe(1);
    expect(result.character.ghostCoins).toBe(20);
    expect(result.character.selections.spellIds).toContain("spell.开天");
    expect(result.character.selections.spellIds).not.toContain("spell.和合帖");

    // 秘传不能按常规价格购买
    expect(
      tryPurchaseDhCard(withResources(3, 30), "spell.开天", { replaceId: "spell.安宅符" }).ok,
    ).toBe(false);
  });

  it("requires a valid existing replacement target", () => {
    const character = withResources(10, 200);
    expect(tryPurchaseDhCard(character, "martial.跃浪击").ok).toBe(false);
    expect(
      tryPurchaseDhCard(character, "martial.跃浪击", { replaceId: "martial.不存在" }).ok,
    ).toBe(false);
    expect(
      tryPurchaseDhCard(character, "martial.跃浪击", { replaceId: "martial.常规攻击" }).ok,
    ).toBe(false);
  });

  it("refuses non-DH cards, duplicates and insufficient resources", () => {
    const character = withResources(10, 200);
    expect(canPurchaseDhCard(character, "martial.常规攻击")).toBe(false);
    expect(tryPurchaseDhCard(character, "martial.常规攻击").ok).toBe(false);
    expect(tryPurchaseDhCard(character, "martial.不存在").ok).toBe(false);

    const bought = tryPurchaseDhCard(character, "martial.跃浪击", {
      replaceId: "martial.转掌",
    }).character;
    expect(
      tryPurchaseDhCard(bought, "martial.跃浪击", { replaceId: "martial.云手受" }).ok,
    ).toBe(false);

    expect(canPurchaseDhCard(withResources(2, 30), "spell.裂解重构")).toBe(false);
    expect(canPurchaseDhCard(withResources(3, 29), "spell.裂解重构")).toBe(false);
    expect(
      tryPurchaseDhCard(withResources(5, 79), "spell.开天", { replaceId: "spell.安宅符" }).ok,
    ).toBe(false);
  });

  it("keeps quotas and secret gates valid after replacing cards", () => {
    const martial = tryPurchaseDhCard(withResources(10, 200), "martial.涌潮悲歌", {
      replaceId: "martial.转掌",
    });
    expect(martial.ok).toBe(true);
    const secretSpell = tryPurchaseDhCard(withResources(10, 200), "spell.开天", {
      replaceId: "spell.安宅符",
    });
    expect(secretSpell.ok).toBe(true);
    for (const character of [martial.character, secretSpell.character]) {
      const errors = validate(character).filter((issue) => issue.level === "error");
      expect(errors.map((issue) => issue.code)).not.toContain("martial-overflow");
      expect(errors.map((issue) => issue.code)).not.toContain("spell-overflow");
      expect(errors.map((issue) => issue.code)).not.toContain("secret-martial");
      expect(errors.map((issue) => issue.code)).not.toContain("secret-spell");
    }
  });
});

describe("购买时髦动作", () => {
  const action = catalog.styleActions.find(
    (entry) => entry.style === "深海猎人" && entry.cost === 10,
  )!;

  it("only lists edge/Aegir style actions and excludes mastered ones", () => {
    const character = withResources(10, 200);
    const candidates = dhStyleActionCandidates(character);
    expect(candidates).toHaveLength(dhStyleActionPool().length);
    expect(candidates.length).toBeGreaterThanOrEqual(30);
    expect(candidates.some((entry) => entry.id === action.id)).toBe(true);
    expect(candidates.some((entry) => entry.style === "通用")).toBe(false);
    expect(candidates.some((entry) => entry.style === "策定山河")).toBe(false);

    const bought = tryPurchaseDhStyleAction(character, action.id);
    expect(bought.ok).toBe(true);
    expect(
      dhStyleActionCandidates(bought.character).some((entry) => entry.id === action.id),
    ).toBe(false);
  });

  it("spends 2 exp and action cost ghost coins to replace the matching tier", () => {
    const character = withResources(5, 100);
    expect(canPurchaseDhStyleAction(character, action.id)).toBe(true);
    const result = tryPurchaseDhStyleAction(character, action.id);
    expect(result.ok).toBe(true);
    expect(result.character.resources.exp).toBe(3);
    expect(result.character.ghostCoins).toBe(100 - action.cost);
    expect(result.character.style.purchasedActionIds).toContain(action.id);
    expect(result.character.style.actionIds).toContain(action.id);
    expect(result.character.style.styleId).toBe(character.style.styleId);
    expect(result.character.style.mode).toBe(character.style.mode);
    const tierActions = result.character.style.actionIds.filter((id) => {
      const card = catalog.byId.get(id);
      return card?.kind === "styleAction" && card.style !== "通用" && card.cost === action.cost;
    });
    expect(tierActions).toEqual([action.id]);
    expect(validate(result.character).filter((issue) => issue.level === "error")).toEqual([]);
  });

  it("refuses insufficient resources, duplicates and non-extra actions", () => {
    expect(tryPurchaseDhStyleAction(withResources(1, 100), action.id).ok).toBe(false);
    expect(tryPurchaseDhStyleAction(withResources(5, action.cost - 1), action.id).ok).toBe(false);
    const bought = tryPurchaseDhStyleAction(withResources(10, 200), action.id).character;
    expect(tryPurchaseDhStyleAction(bought, action.id).ok).toBe(false);

    const coreAction = catalog.styleActions.find(
      (entry) => entry.style === "策定山河" && entry.cost === 5,
    )!;
    expect(tryPurchaseDhStyleAction(withResources(10, 200), coreAction.id).ok).toBe(false);
  });
});

describe("时髦动作购买", () => {
  it("keeps purchased style actions when rebuilding a preset style", () => {
    const actionId = "styleAction.深海猎人.深海再生力";
    const bought = tryPurchaseDhStyleAction(withResources(10, 200), actionId);
    expect(bought.ok).toBe(true);
    const purchased = bought.character.style.purchasedActionIds ?? [];
    expect(purchased).toContain(actionId);

    const baseIds = requiredStyleActionIds(
      catalog,
      { mode: "preset", styleId: "style.无畏守护", actionIds: [] },
      [],
    );
    const rebuilt = applyPurchasedStyleActions(catalog, baseIds, purchased);
    expect(rebuilt).toContain(actionId);
    const tierFive = rebuilt.filter((id) => {
      const card = catalog.byId.get(id);
      return card?.kind === "styleAction" && card.style !== "通用" && card.cost === 5;
    });
    expect(tierFive).toEqual([actionId]);

    const switched = {
      ...bought.character,
      style: { mode: "preset" as const, styleId: "style.无畏守护", actionIds: rebuilt, purchasedActionIds: purchased },
    };
    expect(validate(switched).filter((issue) => issue.level === "error")).toEqual([]);
  });
});
