import { chromium } from "playwright";
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 250)));

await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const gate = page.locator('[aria-label="terms confirmation"]');
if (await gate.count()) {
  await gate.locator("button[aria-pressed]").click();
  await gate.locator("button", { hasText: "enter the outdoors" }).click();
}

// 1. chart auto-loads (fresh store — wait for demo events to build data)
await page.waitForTimeout(9000);
const canvases = await page.locator("canvas").count();
console.log("chart auto-load:", canvases > 0 ? `✓ (${canvases} canvases)` : "✗");
await page.screenshot({ path: "/tmp/qa/51-chart-fixed.png" });

// 2. ticker brightness
const tickerStyle = await page.evaluate(() => {
  const t = document.querySelector('[aria-label="live leaderboard ticker"] span');
  return t ? getComputedStyle(t).color + " | opacity " + getComputedStyle(t).opacity : "none";
});
console.log("ticker label color:", tickerStyle);
await page.screenshot({ path: "/tmp/qa/52-ticker-bright.png" });

// 3. no floating gift button; PUMP opens the new panel
const floating = await page.locator('button[aria-label="send a gift (vote with usd)"]').count();
console.log("floating gift button removed:", floating === 0 ? "✓" : "✗ STILL THERE");
await page.locator('button', { hasText: "pump it" }).first().click();
await page.waitForTimeout(700);
const panel = await page.locator('[data-state="open"][role="dialog"]').count();
const whatGet = await page.locator("text=exactly what u get").count();
const perks = await page.locator("text=/\\+\\$\\d+ added to/").count();
console.log("pump panel:", { open: panel > 0 ? "✓" : "✗", whatGet: whatGet > 0 ? "✓" : "✗", perkLines: perks });
await page.screenshot({ path: "/tmp/qa/53-pump-panel.png" });

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
