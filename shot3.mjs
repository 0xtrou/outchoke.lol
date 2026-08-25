import { chromium } from "playwright";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
const p = await ctx.newPage();
await p.goto("http://localhost:3000/p/outchoke.lol", { waitUntil: "networkidle" });
const dlg = p.locator('[role="dialog"]');
if (await dlg.count()) {
  await dlg.locator("button").first().click();   // consent toggle
  await p.waitForTimeout(300);
  await dlg.locator("button").nth(1).click();   // ENTER
}
await p.waitForTimeout(3500);
await p.screenshot({ path: "/tmp/slide.png" });
console.log("done");
await b.close();
