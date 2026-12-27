// 开发启动包装：同时拉起本地图鉴写文件服务与 next dev
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { startSoulItemService } from "./soul-item-service.mjs";

let service = null;
try {
  service = await startSoulItemService();
  console.log(`[soul-items] 本地图鉴服务已启动：http://127.0.0.1:${service.address()?.port}`);
} catch (error) {
  console.warn(
    "[soul-items] 本地图鉴服务未启动（可能是端口被占用），继续启动 next dev：",
    error instanceof Error ? error.message : error,
  );
}

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
});

const shutdown = () => {
  if (!child.killed) child.kill();
  service?.close();
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("SIGHUP", shutdown);

child.on("exit", (code) => {
  service?.close();
  process.exit(code ?? 0);
});
