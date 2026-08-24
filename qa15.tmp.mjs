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

// 1. chart auto-load (fresh store, wait for demo events)
await page.waitForTimeout(9000);
const canvases = await page.locator("canvas").count();
console.log("1. chart auto-load:", canvases > 0 ? `✓ (${canvases})` : "✗");

// 2. ticker: bright + clickable links to details
const tickerInfo = await page.evaluate(() => {
  const t = document.querySelector('[aria-label="live leaderboard ticker"]');
  if (!t) return null;
  const link = t.querySelector("a");
  const span = t.querySelector("span");
  return {
    links: t.querySelectorAll("a").length,
    firstHref: link?.getAttribute("href"),
    color: span ? getComputedStyle(span).color : null,
    pointerEvents: getComputedStyle(t).pointerEvents,
  };
});
console.log("2. ticker:", JSON.stringify(tickerInfo));
await page.screenshot({ path: "/tmp/qa/54-ticker-links.png" });

// click a ticker link → details page
if (tickerInfo?.firstHref) {
  await page.locator(`[aria-label="live leaderboard ticker"] a`).first().click();
  await page.waitForTimeout(1500);
  console.log("   ticker click →", page.url());
}

// back home; 3. floating button gone, pump panel new
await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
const floating = await page.locator('button[aria-label="send a gift (vote with usd)"]').count();
console.log("3. floating gift btn:", floating === 0 ? "removed ✓" : "STILL THERE ✗");
await page.locator('button', { hasText: "pump it" }).first().click();
await page.waitForTimeout(700);
const whatGet = await page.locator("text=exactly what u get").count();
const tierCards = await page.locator('button[aria-pressed]').count();
console.log("4. pump panel:", { whatGet: whatGet > 0 ? "✓" : "✗", tierCards });
await page.screenshot({ path: "/tmp/qa/55-pump-panel.png" });

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
