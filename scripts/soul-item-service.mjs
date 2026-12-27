// 本地内容写文件服务：仅在开发时由 scripts/dev.mjs 启动，读写 content/soul-items.json 与 content/hidden-resources.json
import { createServer } from "node:http";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_FILE = join(ROOT, "content", "soul-items.json");
const HIDDEN_FILE = join(ROOT, "content", "hidden-resources.json");
const DEFAULT_PORT = 4318;
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function readItems() {
  const parsed = JSON.parse(readFileSync(CATALOG_FILE, "utf-8"));
  if (!parsed || !Array.isArray(parsed.items)) {
    throw new Error("soul-items.json 缺少 items 数组");
  }
  return parsed.items;
}

function normalizeItems(payload) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.items)) {
    throw new Error("请求体需要包含 items 数组");
  }
  const ids = new Set();
  return payload.items.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new Error(`第 ${index + 1} 项不是有效对象`);
    }
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const zone = raw.zone === "green" || raw.zone === "yellow" || raw.zone === "red" ? raw.zone : null;
    const price = Number(raw.price);
    if (!id) throw new Error(`第 ${index + 1} 项缺少 id`);
    if (!name) throw new Error(`第 ${index + 1} 项缺少名称`);
    if (!zone) throw new Error(`「${name}」区域无效`);
    if (!Number.isFinite(price) || price < 0) throw new Error(`「${name}」价格无效`);
    if (ids.has(id)) throw new Error(`存在重复 id：${id}`);
    ids.add(id);
    const fixable = raw.fixable !== false;
    const autoFixed = raw.autoFixed === true;
    return {
      id,
      name,
      zone,
      price: Math.round(price),
      description: typeof raw.description === "string" ? raw.description.trim() : "",
      effect: typeof raw.effect === "string" ? raw.effect.trim() : "",
      fixable: autoFixed ? true : fixable,
      autoFixed,
    };
  });
}

function writeJson(file, payload) {
  const text = JSON.stringify(payload, null, 2) + "\n";
  const tempFile = `${file}.tmp`;
  writeFileSync(tempFile, text, "utf-8");
  renameSync(tempFile, file);
}

function writeItems(items) {
  writeJson(CATALOG_FILE, { items });
}

const HIDDEN_FIELDS = ["martial", "spells", "styleActions", "styles", "ultimates", "specialties"];

function emptyHiddenResources() {
  return { martial: [], spells: [], styleActions: [], styles: [], ultimates: [], specialties: [] };
}

function readHiddenResources() {
  if (!existsSync(HIDDEN_FILE)) return emptyHiddenResources();
  const parsed = JSON.parse(readFileSync(HIDDEN_FILE, "utf-8"));
  const resources = emptyHiddenResources();
  for (const field of HIDDEN_FIELDS) {
    if (Array.isArray(parsed?.[field])) resources[field] = parsed[field];
  }
  return resources;
}

function normalizeHiddenResources(payload) {
  const source = payload && typeof payload === "object" ? payload.resources ?? payload : null;
  if (!source || typeof source !== "object") {
    throw new Error("请求体需要包含 resources 对象");
  }
  const usedIds = new Set();
  const str = (raw, key) => (typeof raw[key] === "string" ? raw[key].trim() : "");
  const listOf = (field) => {
    const list = source[field];
    if (list == null) return [];
    if (!Array.isArray(list)) throw new Error(`${field} 必须是数组`);
    return list;
  };
  const baseOf = (raw, kind, index, label) => {
    if (!raw || typeof raw !== "object") throw new Error(`${label}第 ${index + 1} 项不是有效对象`);
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!id) throw new Error(`${label}第 ${index + 1} 项缺少 id`);
    if (!name) throw new Error(`${label}第 ${index + 1} 项缺少名称`);
    if (!id.startsWith(`${kind}.`)) throw new Error(`${label}「${name}」的 id 必须以 ${kind}. 开头`);
    if (usedIds.has(id)) throw new Error(`存在重复 id：${id}`);
    usedIds.add(id);
    return { id, name };
  };
  const required = (raw, key, fieldLabel, name) => {
    const value = str(raw, key);
    if (!value) throw new Error(`「${name}」缺少${fieldLabel}`);
    return value;
  };

  const resources = emptyHiddenResources();
  resources.martial = listOf("martial").map((raw, index) => {
    const { id, name } = baseOf(raw, "martial", index, "武技");
    return {
      id,
      kind: "martial",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      category: null,
      cost: str(raw, "cost"),
      target: str(raw, "target"),
      support: raw.support === true,
      secret: raw.secret === true,
      effect: required(raw, "effect", "效果", name),
      flavor: str(raw, "flavor"),
    };
  });
  resources.spells = listOf("spells").map((raw, index) => {
    const { id, name } = baseOf(raw, "spell", index, "术法");
    return {
      id,
      kind: "spell",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      category: required(raw, "category", "类别", name),
      type: required(raw, "type", "类型", name),
      cost: str(raw, "cost"),
      target: str(raw, "target"),
      secret: raw.secret === true,
      effect: required(raw, "effect", "效果", name),
      flavor: str(raw, "flavor"),
    };
  });
  resources.styleActions = listOf("styleActions").map((raw, index) => {
    const { id, name } = baseOf(raw, "styleAction", index, "时髦动作");
    const style = required(raw, "style", "所属风格", name);
    const cost = Number(raw.cost);
    if (!Number.isFinite(cost) || cost < 0) throw new Error(`时髦动作「${name}」时髦值无效`);
    return {
      id,
      kind: "styleAction",
      name,
      style,
      cost: Math.round(cost),
      effect: required(raw, "effect", "效果", name),
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
    };
  });
  const actionIds = new Set(resources.styleActions.map((action) => action.id));
  resources.styles = listOf("styles").map((raw, index) => {
    const { id, name } = baseOf(raw, "style", index, "时髦风格");
    const ids = Array.isArray(raw.actionIds)
      ? raw.actionIds.filter((value) => typeof value === "string")
      : [];
    if (ids.length === 0) throw new Error(`时髦风格「${name}」至少需要一个动作`);
    for (const actionId of ids) {
      if (!actionIds.has(actionId)) {
        throw new Error(`时髦风格「${name}」引用了不存在的动作 ${actionId}`);
      }
    }
    const costs = Array.isArray(raw.costs) ? raw.costs.map(Number).filter(Number.isFinite) : [];
    return {
      id,
      kind: "style",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      description: str(raw, "description"),
      actionIds: ids,
      costs: [...new Set(costs)].sort((left, right) => left - right),
    };
  });
  resources.ultimates = listOf("ultimates").map((raw, index) => {
    const { id, name } = baseOf(raw, "ultimate", index, "绝技");
    const tier = Number(raw.tier);
    if (tier !== 1 && tier !== 2) throw new Error(`绝技「${name}」档位无效`);
    return {
      id,
      kind: "ultimate",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      tier,
      soul: str(raw, "soul"),
      domain: str(raw, "domain"),
      description: required(raw, "description", "描述", name),
      effect: required(raw, "effect", "效果", name),
    };
  });
  resources.specialties = listOf("specialties").map((raw, index) => {
    const { id, name } = baseOf(raw, "specialty", index, "专长");
    return {
      id,
      kind: "specialty",
      name,
      expansion: null,
      sourceExpansion: null,
      dhOnly: true,
      description: required(raw, "description", "描述", name),
    };
  });
  return resources;
}

function writeHiddenResources(resources) {
  writeJson(HIDDEN_FILE, resources);
}

function corsHeaders(origin) {
  if (!origin || !LOCAL_ORIGIN.test(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function sendJson(res, status, body, origin) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...corsHeaders(origin),
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

export async function startSoulItemService(options = {}) {
  const port = Number(options.port ?? process.env.SOUL_ITEM_SERVICE_PORT ?? DEFAULT_PORT);
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", `http://${HOST}:${port}`);

    if (origin && !LOCAL_ORIGIN.test(origin)) {
      sendJson(res, 403, { ok: false, error: "仅允许本地页面访问" });
      return;
    }
    if (method === "OPTIONS") {
      res.writeHead(204, corsHeaders(origin));
      res.end();
      return;
    }

    try {
      if (method === "GET" && url.pathname === "/health") {
        sendJson(res, 200, { ok: true, service: "soul-items", pid: process.pid }, origin);
        return;
      }
      if (method === "GET" && url.pathname === "/soul-items") {
        sendJson(res, 200, { ok: true, items: readItems() }, origin);
        return;
      }
      if (method === "PUT" && url.pathname === "/soul-items") {
        const body = JSON.parse(await readBody(req));
        const items = normalizeItems(body);
        writeItems(items);
        sendJson(res, 200, { ok: true, items }, origin);
        return;
      }
      if (method === "GET" && url.pathname === "/hidden-resources") {
        sendJson(res, 200, { ok: true, resources: readHiddenResources() }, origin);
        return;
      }
      if (method === "PUT" && url.pathname === "/hidden-resources") {
        const body = JSON.parse(await readBody(req));
        const resources = normalizeHiddenResources(body);
        writeHiddenResources(resources);
        sendJson(res, 200, { ok: true, resources }, origin);
        return;
      }
      sendJson(res, 404, { ok: false, error: "接口不存在" }, origin);
    } catch (error) {
      sendJson(
        res,
        400,
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        origin,
      );
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => resolve());
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startSoulItemService()
    .then((server) => {
      const port = server.address()?.port;
      console.log(`[soul-items] 本地图鉴服务已启动：http://${HOST}:${port}`);
    })
    .catch((error) => {
      console.error("[soul-items] 启动失败：", error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
