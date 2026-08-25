import { chromium } from "playwright";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const p = await ctx.newPage();
await p.goto("https://outchoke-b4gspbsc3-khangtd09s-projects.vercel.app/p/outchoke.lol", { waitUntil: "networkidle" });
const dlg = p.locator('[role="dialog"]');
if (await dlg.count()) {
  await dlg.locator("button").first().click();
  await p.waitForTimeout(300);
  await dlg.locator("button").nth(1).click();
}
await p.waitForTimeout(2500);
const rail = p.locator("nav[aria-label=primary]");
console.log("rail count:", await rail.count());
if (await rail.count()) console.log("text:", (await rail.innerText()).slice(0, 80).replace(/\n/g, " | "));
await b.close();
