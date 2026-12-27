import type { SoulItemDefinition } from "@/src/types";

const BASE = "http://127.0.0.1:4318";

function isLocalHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

function isValidItem(value: unknown): value is SoulItemDefinition {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    (item.zone === "green" || item.zone === "yellow" || item.zone === "red") &&
    typeof item.price === "number" &&
    typeof item.description === "string" &&
    typeof item.effect === "string" &&
    typeof item.fixable === "boolean" &&
    typeof item.autoFixed === "boolean"
  );
}

/** 仅本地开发时可用：读取 content/soul-items.json；线上或服务未启动时返回 null */
export async function loadLocalSoulItems(timeoutMs = 1200): Promise<SoulItemDefinition[] | null> {
  if (!isLocalHost()) return null;
  try {
    const health = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!health.ok) return null;
    const response = await fetch(`${BASE}/soul-items`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { ok?: boolean; items?: unknown };
    if (!data.ok || !Array.isArray(data.items)) return null;
    return data.items.filter(isValidItem);
  } catch {
    return null;
  }
}

export async function saveLocalSoulItems(
  items: SoulItemDefinition[],
): Promise<{ ok: boolean; items?: SoulItemDefinition[]; error?: string }> {
  if (!isLocalHost()) {
    return { ok: false, error: "线上不可编辑狩魂道具图鉴" };
  }
  try {
    const response = await fetch(`${BASE}/soul-items`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      items?: unknown;
      error?: string;
    };
    if (!response.ok || !data.ok) {
      return { ok: false, error: data.error ?? `保存失败（HTTP ${response.status}）` };
    }
    const saved = Array.isArray(data.items) ? data.items.filter(isValidItem) : items;
    return { ok: true, items: saved };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "无法连接本地图鉴服务",
    };
  }
}
