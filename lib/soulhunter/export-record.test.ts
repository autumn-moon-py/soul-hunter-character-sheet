import { describe, expect, it } from "vitest";
import { createLegalCharacter } from "@/src/rules/fixtures";
import { buildDiceBotCommand } from "./export-record";

describe("骰娘录卡指令", () => {
  it("按空白卡模板只在姓名后保留一个连字符", () => {
    const command = buildDiceBotCommand(createLegalCharacter());

    expect(command.startsWith(".st 【血焰子】吴焰-")).toBe(true);
    expect(command.match(/-/g)).toHaveLength(1);
    expect(command).toContain("hpmax");
    expect(command).toContain("shmmax100");
    expect(command).toContain("道具点3");
    expect(command).toContain("运动");
    expect(command).toContain("狩魂学识");
  });

  it("没有代号时只输出姓名", () => {
    const character = createLegalCharacter();
    character.identity.codename = "";

    expect(buildDiceBotCommand(character).startsWith(".st 吴焰-")).toBe(true);
  });

  it("边缘人启用时把事件业力写入指令", () => {
    const character = createLegalCharacter();
    character.expansions = ["edge-dweller"];
    character.eventKarma = 4;

    expect(buildDiceBotCommand(character)).toContain("事件业力4");
  });

  it("有备而来时道具点上限提升为 4 并写入指令", () => {
    const character = createLegalCharacter();
    character.selections.specialtyIds = ["specialty.有备而来"];

    expect(buildDiceBotCommand(character)).toContain("道具点4");
  });

  it("固化道具只影响指令里的道具点，鬼币与固化道具本身不写入指令", () => {
    const character = createLegalCharacter();
    character.fixedItems = 1;
    character.ghostCoins = 120;

    const command = buildDiceBotCommand(character);
    expect(command).toContain("道具点2");
    expect(command).not.toContain("鬼币");
    expect(command).not.toContain("固化");
  });

  it("拓展口袋写入指令里的道具点，但不暴露拓展次数", () => {
    const character = createLegalCharacter();
    character.expandedPockets = 2;

    const command = buildDiceBotCommand(character);
    expect(command).toContain("道具点5");
    expect(command).not.toContain("拓展");
  });

  it("人名树影时时髦值至少为 20 并写入指令", () => {
    const character = createLegalCharacter();
    character.selections.specialtyIds = ["specialty.人名树影"];

    expect(buildDiceBotCommand(character)).toContain("shm20");
  });
});
