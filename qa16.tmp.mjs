import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
const gate = page.locator('[aria-label="terms confirmation"]');
if (await gate.count()) {
  await gate.locator("button[aria-pressed]").click();
  await gate.locator("button", { hasText: "enter the outdoors" }).click();
}
await page.waitForTimeout(2500);
// force click skips the moving-element stability check — proves hit target + href work
await page.locator('[aria-label="live leaderboard ticker"] a').first().click({ force: true });
await page.waitForTimeout(1500);
console.log("ticker click →", page.url());
// floating btn + pump panel
await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
console.log("floating gift btn:", (await page.locator('button[aria-label="send a gift (vote with usd)"]').count()) === 0 ? "removed ✓" : "✗");
await page.locator('button', { hasText: "pump it" }).first().click();
await page.waitForTimeout(700);
console.log("panel 'exactly what u get':", (await page.locator("text=exactly what u get").count()) > 0 ? "✓" : "✗");
console.log("tier cards:", await page.locator('button[aria-pressed]').count());
await page.screenshot({ path: "/tmp/qa/55-pump-panel.png" });
await browser.close();
console.log("DONE");
