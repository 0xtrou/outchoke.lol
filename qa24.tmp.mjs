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
await page.waitForTimeout(3000);

const head = () => page.evaluate(() => ({
  title: document.title,
  ogUrl: document.querySelector('meta[property="og:url"]')?.content,
  ogImage: document.querySelector('meta[property="og:image"]')?.content,
  canonical: document.querySelector('link[rel="canonical"]')?.href,
  desc: document.querySelector('meta[name="description"]')?.content?.slice(0, 50),
}));

console.log("slide 1 head:", JSON.stringify(await head(), null, 1).slice(0, 300));

// wheel to next project
await page.mouse.move(195, 400);
await page.mouse.wheel(0, 300);
await page.waitForTimeout(1200);
const h2 = await head();
console.log("after 1 wheel:", JSON.stringify(h2, null, 1).slice(0, 300));
const url = page.url();

// verify: title contains project of the URL slug
const slug = url.split("/p/")[1];
const titleHasProject = h2.title.toUpperCase().includes(decodeURIComponent(slug ?? "").split(".")[0].toUpperCase());
console.log("url:", url);
console.log("title matches slide:", titleHasProject ? "✓" : "✗", `| og:url slide: ${h2.ogUrl?.includes(slug) ? "✓" : "✗"} | og:image project: ${h2.ogImage?.includes(slug) ? "✓" : "✗"} | canonical: ${h2.canonical?.includes(slug) ? "✓" : "✗"}`);

// wheel again — third project
await page.mouse.wheel(0, 300);
await page.waitForTimeout(1200);
const h3 = await head();
console.log("after 2nd wheel title:", h3.title, "| differs:", h3.title !== h2.title ? "✓" : "✗");

// ranks view
await page.locator('button[aria-label="show leaderboard"]').click();
await page.waitForTimeout(1200);
console.log("ranks title:", document.title ? await page.title() : "", (await page.title()).includes("RANKS") ? "✓" : "✗");

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
