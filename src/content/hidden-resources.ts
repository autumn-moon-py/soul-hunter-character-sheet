import hiddenJson from "../../content/hidden-resources.json";
import type { HiddenResources } from "../types";

export function emptyHiddenResources(): HiddenResources {
  return {
    martial: [],
    spells: [],
    styleActions: [],
    styles: [],
    ultimates: [],
    specialties: [],
  };
}

/** 构建时打包进目录的隐藏资源；本地开发时会被 4318 服务返回的最新内容覆盖 */
export const HIDDEN_RESOURCES: HiddenResources = {
  martial: hiddenJson.martial,
  spells: hiddenJson.spells,
  styleActions: hiddenJson.styleActions,
  styles: hiddenJson.styles,
  ultimates: hiddenJson.ultimates,
  specialties: hiddenJson.specialties,
} as HiddenResources;
