/**
 * 生成 README 用的界面截图。
 * 需要先在另一个终端跑 `npm run dev`（浏览器预览模式，读到的是 shared/sample-vault.json 示例库）。
 * 用法：npm run shots
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const URL = process.env.SHOT_URL ?? "http://localhost:5173/";
const OUT = "docs/screenshots";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1.5,
});

const shot = async (name) => {
  await page.waitForTimeout(520);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
};

await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await shot("reader");

// 全文搜索
await page.fill(".side-search input", "匹配");
await page.waitForTimeout(700);
await shot("search");
await page.fill(".side-search input", "");
await page.waitForTimeout(400);

// 编辑模式
await page.click('.doc-head .leaf-tabs [role="tab"]:has-text("编辑")');
await shot("edit");
await page.click('.doc-head .leaf-tabs [role="tab"]:has-text("阅读")');

// 版本历史（浏览器预览用 mock 的假历史，真实运行读本地 git）
await page.click('.doc-head .leaf-tabs [role="tab"]:has-text("历史")');
await page.waitForSelector(".hist-item");
await shot("history");

// 并排对比
await page.click('.doc-head .leaf-tabs [role="tab"]:has-text("阅读")');
await page.click('.tree-row:has-text("matching")', { button: "right" });
await page.waitForSelector(".radial-item");
await page.click('.radial-item:has-text("并排对比")');
await page.waitForSelector('.doc[data-pane="compare"]');
await shot("compare");
await page.click(".cmp-tag .doc-back");

// 快捷键面板
await page.click(".doc-title h1");
await page.keyboard.press("?");
await page.waitForSelector(".sheet-panel");
await shot("shortcuts");
await page.keyboard.press("Escape");

await browser.close();
