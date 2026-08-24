import { chromium } from "playwright";
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 250)));

// 1. details page chart renders
await page.goto("http://localhost:3000/product/outbit.lol/details", { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
const canvases = await page.locator("canvas").count();
const label = await page.locator("text=$ per tap — efficiency").count();
console.log("details chart:", canvases > 0 ? `✓ (${canvases} canvases)` : "✗", "| label:", label > 0 ? "✓" : "✗");
await page.screenshot({ path: "/tmp/qa/60-details-chart.png" });

// 2. ranks system chart — no horizontal dashed gridlines
await page.goto("http://localhost:3000/ranks", { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
const gridCheck = await page.evaluate(() => {
  // scan the chart canvas pixels for the old dashed-border color grid —
  // simpler: count dashed-looking horizontal lines via computed style is
  // impossible on canvas; instead verify styles applied by checking the
  // chart drew (canvas exists) and take screenshot for visual confirm.
  const c = document.querySelector("canvas");
  return { hasCanvas: !!c, w: c?.width, h: c?.height };
});
console.log("ranks chart canvas:", JSON.stringify(gridCheck));
await page.screenshot({ path: "/tmp/qa/61-system-chart-clean.png" });
await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
