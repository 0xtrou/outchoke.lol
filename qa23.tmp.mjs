import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const gate = page.locator('[aria-label="terms confirmation"]');
if (await gate.count()) {
  await gate.locator("button[aria-pressed]").click();
  await gate.locator("button", { hasText: "enter the outdoors" }).click();
}
await page.waitForTimeout(2500);

// hover the strip area itself (host has pointer-events-none except links — hover a link currently in view)
await page.mouse.move(195, 60); // strip area
await page.waitForTimeout(250);
const hostHover = await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
// move precisely onto a visible link
const linkBox = await page.evaluate(() => {
  const links = [...document.querySelectorAll(".ticker-host a")];
  const vis = links.filter((a) => { const r = a.getBoundingClientRect(); return r.right > 40 && r.left < 350 && r.top < 80; });
  const t = vis[0];
  if (!t) return null;
  const r = t.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
if (linkBox) {
  await page.mouse.move(linkBox.x, linkBox.y);
  await page.waitForTimeout(250);
}
const onLink = await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
await page.mouse.move(195, 500);
await page.waitForTimeout(250);
const out = await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
console.log(`hover strip: ${hostHover} | hover link: ${onLink} | after out: ${out}`);

// touch pause + auto-resume
await page.touchscreen.tap(195, 60);
await page.waitForTimeout(300);
const t1 = await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
await page.waitForTimeout(3400);
const t2 = await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
console.log(`touch: ${t1} → after 3.4s: ${t2}`);
console.log(hostHover === "paused" || onLink === "paused" ? "HOVER PAUSE ✓" : "HOVER PAUSE ✗");
console.log(t1 === "paused" && t2 === "running" ? "TOUCH PAUSE ✓" : "TOUCH PAUSE ✗");
await browser.close();
