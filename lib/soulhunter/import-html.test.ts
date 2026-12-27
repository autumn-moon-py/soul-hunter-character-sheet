import { describe, expect, it } from "vitest";
import { createLegalCharacter } from "@/src/rules/fixtures";
import { buildCharacterHtml } from "./export-html";
import {
  extractCharacterPayload,
  normalizeImportedCharacter,
} from "./import-html";

describe("character HTML round trip", () => {
  it("embeds a payload that restores the character as a new save", () => {
    const source = createLegalCharacter();
    source.identity.avatar = "data:image/png;base64,AAAA";
    source.resources.exp = 3;

    const html = buildCharacterHtml(source);
    const payload = extractCharacterPayload(html);
    const imported = normalizeImportedCharacter(payload);

    expect(payload).not.toBeNull();
    expect(imported).not.toBeNull();
    expect(imported?.id).not.toBe(source.id);
    expect(imported?.identity.name).toBe("吴焰");
    expect(imported?.identity.codename).toBe("血焰子");
    expect(imported?.identity.avatar).toBe("data:image/png;base64,AAAA");
    expect(imported?.attributes).toEqual(source.attributes);
    expect(imported?.selections.spellIds).toEqual(source.selections.spellIds);
    expect(imported?.style.actionIds).toEqual(source.style.actionIds);
    expect(imported?.resources.exp).toBe(3);
  });

  it("round trips ghost coins, fixed items and expanded pockets and defaults legacy saves to zero", () => {
    const source = createLegalCharacter();
    source.ghostCoins = 120;
    source.fixedItems = 2;
    source.expandedPockets = 1;

    const imported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(source)),
    );
    expect(imported?.ghostCoins).toBe(120);
    expect(imported?.fixedItems).toBe(2);
    expect(imported?.expandedPockets).toBe(1);

    const legacy = createLegalCharacter();
    delete legacy.ghostCoins;
    delete legacy.fixedItems;
    delete legacy.expandedPockets;
    const legacyImported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(legacy)),
    );
    expect(legacyImported?.ghostCoins).toBe(0);
    expect(legacyImported?.fixedItems).toBe(0);
    expect(legacyImported?.expandedPockets).toBe(0);
  });

  it("round trips soul items, caps at five and defaults legacy saves to empty", () => {
    const source = createLegalCharacter();
    source.items = [
      { id: "item-a", name: "护符", description: "", effect: "抵挡一次伤害" },
    ];

    const imported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(source)),
    );
    expect(imported?.items).toEqual([
      { id: "item-a", name: "护符", description: "", effect: "抵挡一次伤害" },
    ]);

    const legacy = createLegalCharacter();
    delete legacy.items;
    expect(
      normalizeImportedCharacter(extractCharacterPayload(buildCharacterHtml(legacy)))?.items,
    ).toEqual([]);

    const many = createLegalCharacter();
    many.items = Array.from({ length: 6 }, (_, index) => ({
      id: `item-${index}`,
      name: `道具${index}`,
      description: "",
      effect: "效果",
    }));
    expect(
      normalizeImportedCharacter(extractCharacterPayload(buildCharacterHtml(many)))?.items,
    ).toHaveLength(5);
  });

  it("round trips catalog soul items with fixed flags and purchased style actions", () => {
    const source = createLegalCharacter();
    source.items = [
      {
        id: "item-catalog",
        catalogId: "soulItem.玻璃戒指",
        name: "玻璃戒指",
        description: "描述",
        effect: "持有者免疫【火焰伤害】",
        zone: "yellow",
        fixed: true,
      },
      { id: "item-custom", name: "手搓道具", description: "", effect: "效果" },
    ];
    source.style.purchasedActionIds = ["styleAction.深海猎人.深海再生力"];

    const imported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(source)),
    );
    expect(imported?.items?.[0]).toEqual({
      id: "item-catalog",
      catalogId: "soulItem.玻璃戒指",
      name: "玻璃戒指",
      description: "描述",
      effect: "持有者免疫【火焰伤害】",
      zone: "yellow",
      fixed: true,
    });
    expect(imported?.items?.[1]).toEqual({
      id: "item-custom",
      name: "手搓道具",
      description: "",
      effect: "效果",
    });
    expect(imported?.style.purchasedActionIds).toEqual(["styleAction.深海猎人.深海再生力"]);
  });

  it("round trips the stampbook and falls back to four slots", () => {
    const source = createLegalCharacter();
    source.stampbook = {
      slots: [
        { id: "stamp-test", dh: "张三", moduleName: "测试模组", date: "2026.11.30" },
      ],
    };

    const imported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(source)),
    );

    expect(imported?.stampbook?.slots).toHaveLength(1);
    expect(imported?.stampbook?.slots[0].moduleName).toBe("测试模组");

    const legacy = createLegalCharacter();
    delete legacy.stampbook;
    const legacyImported = normalizeImportedCharacter(
      extractCharacterPayload(buildCharacterHtml(legacy)),
    );
    expect(legacyImported?.stampbook?.slots).toHaveLength(4);
  });

  it("does not let card text close the data script early", () => {
    const source = createLegalCharacter();
    source.identity.name = "</script><script>alert(1)</script>";

    const payload = extractCharacterPayload(buildCharacterHtml(source));
    const imported = normalizeImportedCharacter(payload);

    expect(imported?.identity.name).toBe("</script><script>alert(1)</script>");
  });

  it("keeps edge karma data through export and import", () => {
    const source = createLegalCharacter();
    source.expansions = ["edge-dweller"];
    source.bond = { category: "指引", name: "引路" };
    source.karmaTags = [
      { name: "盲从:你曾不问对错地追随某个偏向黑暗的存在。", starting: true },
      { name: "越界" },
    ];
    source.eventKarma = 3;

    const payload = extractCharacterPayload(buildCharacterHtml(source));
    const imported = normalizeImportedCharacter(payload);

    expect(imported?.karmaTags).toEqual([
      { name: "盲从：你曾不问对错地追随某个偏向黑暗的存在。", starting: true },
      { name: "越界" },
    ]);
    expect(imported?.eventKarma).toBe(3);
    expect(imported?.bond?.name).toBe("引路");
  });

  it("rejects html without a payload and unsupported versions", () => {
    expect(extractCharacterPayload("<html><body>没有数据</body></html>")).toBeNull();
    expect(normalizeImportedCharacter({ schemaVersion: 2 })).toBeNull();
    expect(normalizeImportedCharacter("not a character")).toBeNull();
  });
});
