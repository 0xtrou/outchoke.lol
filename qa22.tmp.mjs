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

// 1. hover pauses the animation
const pausedOnHover = await page.evaluate(() => {
  const host = document.querySelector(".ticker-host");
  const marquee = host.querySelector(".marquee");
  const before = getComputedStyle(marquee).animationPlayState;
  host.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  // CSS :hover needs real hover — emulate via matchMedia? use force state:
  return before;
});
// use playwright real hover
const animState = async () => await page.evaluate(() => getComputedStyle(document.querySelector(".ticker-host .marquee")).animationPlayState);
console.log("before hover:", await animState());
await page.locator(".ticker-host a").first().hover({ force: true });
await page.waitForTimeout(200);
console.log("on hover:", await animState());
await page.mouse.move(5, 500);
await page.waitForTimeout(200);
console.log("after hover out:", await animState());

// 2. touch pauses for 3s
await page.locator(".ticker-host").first().tap({ force: true }).catch(() => page.touchscreen.tap(195, 58));
await page.waitForTimeout(300);
const onTouch = await animState();
await page.waitForTimeout(3400);
const afterTouch = await animState();
console.log("on touch:", onTouch, "| 3.4s later:", afterTouch);

await browser.close();
console.log("DONE");
