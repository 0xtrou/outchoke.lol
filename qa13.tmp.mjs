import { chromium } from "playwright";
const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));

await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const gate = page.locator('[aria-label="terms confirmation"]');
if (await gate.count()) {
  await gate.locator("button[aria-pressed]").click();
  await gate.locator("button", { hasText: "enter the outdoors" }).click();
}
await page.waitForTimeout(3500);

const ticker = await page.locator('[aria-label="live leaderboard ticker"]').count();
const greenMoney = await page.evaluate(() => {
  const t = document.querySelector('[aria-label="live leaderboard ticker"]');
  if (!t) return false;
  return [...t.querySelectorAll("span")].some((s) => s.className.includes("text-primary") && /^\$[\d,.]+$/.test(s.textContent.trim()));
});
console.log("ticker:", ticker > 0 ? "✓" : "✗", "| green money:", greenMoney ? "✓" : "✗");
await page.screenshot({ path: "/tmp/qa/48-ticker.png" });

await page.locator('button[aria-label^="share"]').first().click();
await page.waitForTimeout(600);
const platforms = await page.locator('a[aria-label^="share to"]').count();
console.log("share platforms:", platforms, platforms >= 4 ? "✓" : "✗");
await page.screenshot({ path: "/tmp/qa/49-share.png" });
await page.mouse.click(10, 500); // close via backdrop
await page.waitForTimeout(400);

await page.goto("http://localhost:3000/p/mapbid.lol", { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
const focused = await page.evaluate(() => {
  const root = document.querySelector(".snap-y");
  const rect = root.getBoundingClientRect();
  const mid = rect.top + rect.height / 2;
  let best = null, bd = Infinity;
  for (const k of document.querySelectorAll("[data-slide-id]")) {
    const r = k.getBoundingClientRect();
    const d = Math.abs(r.top + r.height / 2 - mid);
    if (d < bd) { bd = d; best = k.getAttribute("data-slide-id"); }
  }
  return best;
});
console.log("/p/mapbid.lol focused:", focused, focused === "mapbid.lol" ? "✓" : "✗", "| title:", (await page.title()).slice(0, 50));

const resp = await page.request.get("http://localhost:3000/project/mapbid.lol", { maxRedirects: 0 });
console.log("legacy redirect:", resp.status(), "→", (resp.headers().location ?? "").slice(0, 40));
const r2 = await page.request.get("http://localhost:3000/product/mapbid.lol/details");
console.log("/product/details:", r2.status());

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
