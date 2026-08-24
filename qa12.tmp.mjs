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
await page.waitForTimeout(3000);

// ticker exists + money green
const ticker = await page.locator('[aria-label="live leaderboard ticker"]').count();
const greenMoney = await page.evaluate(() => {
  const t = document.querySelector('[aria-label="live leaderboard ticker"]');
  if (!t) return false;
  const spans = [...t.querySelectorAll("span")];
  return spans.some((s) => s.className.includes("text-primary") && /^\$[\d,.]+$/.test(s.textContent.trim()));
});
console.log("ticker:", ticker > 0 ? "✓" : "✗", "| green money:", greenMoney ? "✓" : "✗");
await page.screenshot({ path: "/tmp/qa/48-ticker.png" });

// share button + sheet
await page.locator('button[aria-label^="share"]').first().click();
await page.waitForTimeout(600);
const sheet = await page.locator('[aria-label^="share"]').count();
const platforms = await page.locator('a[aria-label^="share to"]').count();
console.log("share sheet:", sheet > 1 ? "✓" : "✗", "| platforms:", platforms);
await page.screenshot({ path: "/tmp/qa/49-share.png" });
await page.keyboard.press("Escape");
await page.locator('[aria-label="share"]').first().click({ position: { x: 0, y: 0 } }).catch(() => {});
await page.mouse.click(195, 500);

// /p/{id} feed view lands on that project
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
const pTitle = await page.title();
console.log("/p/mapbid.lol focused:", focused, focused === "mapbid.lol" ? "✓" : "✗", "| title:", pTitle.slice(0, 45));

// legacy redirect
const resp = await page.request.get("http://localhost:3000/project/mapbid.lol", { maxRedirects: 0 });
console.log("legacy /project redirect:", resp.status(), resp.headers().location?.slice(0, 40));

// details page at new URL
const r2 = await page.request.get("http://localhost:3000/product/mapbid.lol/details");
console.log("/product/details:", r2.status());

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
