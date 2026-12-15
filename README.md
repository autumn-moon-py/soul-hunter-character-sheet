# 狩魂者车卡器

Next.js 16 + React 19 + TypeScript 的《狩魂者 TRPG》角色卡工具，数据保存在浏览器 localStorage，角色卡可导出 HTML，也支持骰娘录卡指令。

## 开发

```bash
npm install
npm run dev      # http://localhost:3000
npx tsc --noEmit
npx vitest run
npm run build
```

本地也可以用根目录的 `启动.bat`（内部调用 `scripts/dev.ps1`）一键起网页与 AI 服务：

```bash
启动.bat start           # 启动网页 + AI 服务
启动.bat stop            # 停止本机服务，连同子进程
启动.bat start --clean   # 启动前清掉 .next 缓存
```

页面反复整页重载、dev 卡死或内存暴涨时，多半是 `.next` 缓存脏了（比如 dev 被强杀、或在 dev 运行期间跑过 `npm run build`）：先 `启动.bat stop`，再 `启动.bat start --clean`。

## 结构

- `components/soulhunter/`：角色卡页面、卡牌选择、升级区、集章册、导出与存档弹窗
- `src/rules/`：属性推导、配额、成长、校验等纯规则函数
- `src/content/`：由 `content/*.json` 组装的卡牌目录
- `lib/soulhunter/`：Zustand store、localStorage 存档、HTML / 录卡导出
- `public/stamps/`：集章册章面素材

## 集章册

第三页「集章册」默认 4 个章格，桌面和打印 4 列、手机 2 列，可增删。每个章格沿用章面图的紫色标签板，在右侧米白留白内填写大文豪、模组名和日期，不额外覆盖白色输入面板。

数据存于角色存档的可选 `stampbook.slots`，旧存档和旧 HTML 导入会自动补 4 格。导出的 HTML 会包含这一页，章面图内联为 data URL，离线打开也能显示。

## 部署

站点是 `output: "export"` 的纯静态产物，构建到 `out/`，三处均可访问：

| 平台 | 地址 | 自动部署 |
|---|---|---|
| Cloudflare Pages | https://sh-cf.subrecovery.top | 已连接 GitHub `main` |
| Vercel | https://sh-vercel.subrecovery.top | 已连接 GitHub `main` |
| Netlify | https://sh-nf.subrecovery.top | 已连接 GitHub `main` |

平台默认地址：`soul-hunter-character-sheet.pages.dev`、`soul-hunter-character-sheet.netlify.app`、`out-eta-dusky.vercel.app`。

三个平台都由 Git 集成在 push `main` 后自动构建，构建命令 `npm run build`，输出目录 `out`。也可以手动部署：

```bash
npm run deploy:cf
npm run deploy:vercel   # 本机需开代理，Vercel API 直连会超时
npm run deploy:nf
npm run deploy:all
```

页面右下角会显示构建版本号，格式为 `YYYYMMDD-短哈希`，同时写入 `<meta name="app-version">`。核对线上版本：

```bash
curl -s https://sh-cf.subrecovery.top/ | grep app-version
```

版本号由 `next.config.mjs` 在构建时读取 git 提交生成。

注意：不要把 `wrangler` 加回 `devDependencies`。它依赖的 `@cloudflare/workers-utils` 声明了 `vitest ^4 || ^5` 的 peer，与本项目的 vitest 3 冲突，会让 Cloudflare 构建的 `npm ci` 因锁文件缺包而失败。部署统一用 `npx --yes wrangler@latest`。

## 拓展

边缘人、边缘行者、侠界之旅联动、刘航的枪术大全、韦迟的符咒手册。
