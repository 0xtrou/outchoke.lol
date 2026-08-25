import { chromium } from "playwright";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const p = await ctx.newPage();
await p.goto("https://outchoke.vercel.app/p/outchoke.lol", { waitUntil: "networkidle" });
const dlg = p.locator('[role="dialog"]');
if (await dlg.count()) {
  await dlg.locator("button").first().click();
  await p.waitForTimeout(300);
  await dlg.locator("button").nth(1).click();
}
await p.waitForTimeout(5000);
await p.waitForFunction(() => !!document.querySelector('nav[aria-label="primary"], nav[aria-label="primary"] ~ *'), null, { timeout: 8000 }).catch(() => {});
const rail = p.locator('nav[aria-label="primary"]');
const n = await rail.count();
console.log("rail count:", n);
if (n) {
  const txt = await rail.innerText();
  console.log("has labels:", txt.includes("the wave") && txt.includes("donor ranks"));
  console.log("width:", (await rail.boundingBox())?.width);
}
await p.screenshot({ path: "/tmp/prod-rail2.png" });
await b.close();
