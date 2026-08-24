import { chromium } from "playwright";
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 250)));

await page.goto("http://localhost:3000/product/outbit.lol/details", { waitUntil: "networkidle" });
await page.waitForTimeout(4000);
const info = await page.evaluate(() => {
  const box = [...document.querySelectorAll("div.rounded-2xl.border")].find((d) => d.querySelector("canvas"));
  const r = box?.getBoundingClientRect();
  return { chartH: r ? Math.round(r.height) : 0, chartW: r ? Math.round(r.width) : 0, canvases: document.querySelectorAll("canvas").length };
});
console.log("details chart size:", JSON.stringify(info), info.chartH >= 380 ? "✓ pro-size" : "small");
await page.screenshot({ path: "/tmp/qa/62-details-chart-big.png", fullPage: false });
await page.evaluate(() => window.scrollTo(0, 400));
await page.waitForTimeout(400);
await page.screenshot({ path: "/tmp/qa/63-details-chart-visible.png" });

await page.goto("http://localhost:3000/ranks", { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
await page.screenshot({ path: "/tmp/qa/64-system-chart.png" });
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
