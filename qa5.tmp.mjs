import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const errors = [];
const browser = await chromium.launch();

async function newPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 500 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  return { ctx, page };
}

// mobile smoke: feed + chart + fx + ranks
{
  const { ctx, page } = await newPage(390, 844);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: "/tmp/qa/32-final-feed.png" });
  const canvases = await page.locator("canvas").count();
  console.log("chart canvases:", canvases);

  // double-tap hearts
  await page.touchscreen.tap(195, 400);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(195, 400);
  await page.waitForTimeout(300);

  // ranks
  await page.locator('button[aria-label="show leaderboard"]').click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: "/tmp/qa/33-final-ranks.png" });

  // gift sheet opens
  await page.locator('button[aria-label="show leaderboard"]').click(); // back to feed
  await page.waitForTimeout(500);
  await page.locator('button[aria-label="send a gift (vote with usd)"]').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "/tmp/qa/34-final-gift.png" });
  await ctx.close();
}

// seo spot checks
{
  const { ctx, page } = await newPage(1280, 800);
  await page.goto(`${BASE}/project/mapbid.lol`, { waitUntil: "networkidle" });
  const title = await page.title();
  console.log("project page title:", title);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  const ld = await page.locator('script[type="application/ld+json"]').count();
  console.log("home JSON-LD blocks:", ld);
  await ctx.close();
}

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
