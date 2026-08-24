import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const OUT = "/tmp/qa";
const errors = [];
const browser = await chromium.launch();

async function checkNoScroll(page, label) {
  const m = await page.evaluate(() => {
    const el = document.scrollingElement;
    return { scrollH: el.scrollHeight, clientH: el.clientHeight, bodyOverflow: getComputedStyle(document.body).overflowY };
  });
  const ok = m.scrollH <= m.clientH + 1;
  console.log(`${label}: page ${m.scrollH}px vs viewport ${m.clientH}px → ${ok ? "NO SCROLL ✓" : "SCROLLS ✗"}`);
  return ok;
}

async function newPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 500 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  return { ctx, page };
}

// seed some votes for a lively board
for (const [projectId, tier, n] of [["outbid.lol","king",1],["mapbid.lol","ice",2],["winbid.lol","fire",2]]) {
  for (let i = 0; i < n; i++) {
    await fetch(`${BASE}/api/checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, tier, name: "seed-bot", clientId: "qa" }) }).catch(() => {});
    await new Promise((r) => setTimeout(r, 300));
  }
}
await new Promise((r) => setTimeout(r, 2200));

// mobile
{
  const { ctx, page } = await newPage(390, 844);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  await checkNoScroll(page, "mobile spotlight");
  await page.screenshot({ path: `${OUT}/20-mobile-spotlight.png` });
  // swipe left → next project
  await page.touchscreen.tap(195, 300); // ensure no overlay
  await page.evaluate(() => window.scrollTo(0, 0));
  const card = page.locator("div.rounded-3xl").first();
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.5, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/21-mobile-swiped.png` });
  // ranks view
  await page.locator('button[aria-label="show leaderboard"]').click();
  await page.waitForTimeout(800);
  await checkNoScroll(page, "mobile ranks");
  await page.screenshot({ path: `${OUT}/22-mobile-ranks.png` });
  await ctx.close();
}

// small phone (iPhone SE)
{
  const { ctx, page } = await newPage(375, 667);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  await checkNoScroll(page, "SE spotlight");
  await page.locator('button[aria-label="show leaderboard"]').click();
  await page.waitForTimeout(600);
  await checkNoScroll(page, "SE ranks");
  await page.screenshot({ path: `${OUT}/23-se-ranks.png` });
  await ctx.close();
}

// desktop split
{
  const { ctx, page } = await newPage(1440, 900);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  await checkNoScroll(page, "desktop split");
  await page.screenshot({ path: `${OUT}/24-desktop-split.png` });
  await page.waitForTimeout(7500); // catch auto-rotate + fx
  await page.screenshot({ path: `${OUT}/25-desktop-rotated.png` });
  await ctx.close();
}

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
