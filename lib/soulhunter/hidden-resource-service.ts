import type { HiddenResources } from "@/src/types";

const BASE = "http://127.0.0.1:4318";

const FIELDS = [
  "martial",
  "spells",
  "styleActions",
  "styles",
  "ultimates",
  "specialties",
] as const;

function isLocalHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

function parseResources(value: unknown): HiddenResources | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  for (const field of FIELDS) {
    if (!Array.isArray(raw[field])) return null;
  }
  return value as HiddenResources;
}

/** 仅本地开发时可用：读取 content/hidden-resources.json；线上或服务未启动时返回 null */
export async function loadLocalHiddenResources(
  timeoutMs = 1200,
): Promise<HiddenResources | null> {
  if (!isLocalHost()) return null;
  try {
    const health = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!health.ok) return null;
    const response = await fetch(`${BASE}/hidden-resources`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { ok?: boolean; resources?: unknown };
    if (!data.ok) return null;
    return parseResources(data.resources);
  } catch {
    return null;
  }
}

export async function saveLocalHiddenResources(
  resources: HiddenResources,
): Promise<{ ok: boolean; resources?: HiddenResources; error?: string }> {
  if (!isLocalHost()) {
    return { ok: false, error: "线上不可编辑隐藏资源" };
  }
  try {
    const response = await fetch(`${BASE}/hidden-resources`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resources }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      resources?: unknown;
      error?: string;
    };
    if (!response.ok || !data.ok) {
      return { ok: false, error: data.error ?? `保存失败（HTTP ${response.status}）` };
    }
    const saved = parseResources(data.resources);
    return { ok: true, resources: saved ?? resources };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "无法连接本地内容服务",
    };
  }
}
