import type { KarmaTagDefinition, SoulHunterKarmaTag } from "../types";

/**
 * 业力标签统一存成「标签：内容」。
 * 旧存档只存标签名时用规则数据补全，半角冒号也转成全角。
 */
export function expandKarmaTagNames(
  tags: SoulHunterKarmaTag[],
  definitions: KarmaTagDefinition[],
): SoulHunterKarmaTag[] {
  return tags.map((tag) => {
    if (tag.name.includes("：")) return tag;

    const halfColon = tag.name.indexOf(":");
    if (halfColon !== -1) {
      return {
        ...tag,
        name: `${tag.name.slice(0, halfColon)}：${tag.name.slice(halfColon + 1)}`,
      };
    }

    const definition = definitions.find((item) => item.name === tag.name);
    return definition
      ? {
          ...tag,
          name: `${definition.name}：${definition.description}`,
          starting: tag.starting ?? true,
        }
      : tag;
  });
}
