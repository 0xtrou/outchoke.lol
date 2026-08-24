import { chromium } from "playwright";
const errors = [];
const browser = await chromium.launch();

// desktop: sidebar present, content offset, no overlap
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 250)));
  await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const gate = page.locator('[aria-label="terms confirmation"]');
  if (await gate.count()) {
    await gate.locator("button[aria-pressed]").click();
    await gate.locator("button", { hasText: "enter the outdoors" }).click();
  }
  await page.waitForTimeout(3000);
  const nav = await page.evaluate(() => {
    const aside = document.querySelector("aside");
    if (!aside) return null;
    const r = aside.getBoundingClientRect();
    const links = [...aside.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    const slide = document.querySelector("section[aria-label]")?.getBoundingClientRect();
    return { w: Math.round(r.width), visible: r.width > 0, links, slideLeft: slide ? Math.round(slide.left) : null };
  });
  console.log("sidebar:", JSON.stringify({ ...nav, links: nav?.links?.length }), nav && nav.visible && nav.w === 224 && (nav.slideLeft ?? 0) >= 224 ? "✓" : "check");
  await page.screenshot({ path: "/tmp/qa/70-sidebar.png" });

  // fullscreen chart
  await page.locator('button[aria-label="fullscreen chart"]').first().hover();
  await page.locator('button[aria-label="fullscreen chart"]').first().click();
  await page.waitForTimeout(1500);
  const fs = await page.evaluate(() => {
    const overlay = document.querySelector(".fixed.inset-0.z-\\[120\\]");
    const canvas = overlay?.querySelector("canvas");
    const r = canvas?.getBoundingClientRect();
    return { open: !!overlay, canvasH: r ? Math.round(r.height) : 0, title: overlay?.textContent?.slice(0, 40) };
  });
  console.log("fullscreen:", JSON.stringify(fs), fs.open && fs.canvasH > 500 ? "✓" : "check");
  await page.screenshot({ path: "/tmp/qa/71-fullscreen.png" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const closed = await page.evaluate(() => !document.querySelector(".fixed.inset-0.z-\\[120\\]"));
  console.log("esc closes:", closed ? "✓" : "✗");

  // legal from sidebar
  await page.locator('aside a[href="/terms"]').click();
  await page.waitForTimeout(1200);
  console.log("sidebar → terms:", page.url());
  await page.close();
}

// mobile: topbar menu with legal
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const sidebarHidden = await page.evaluate(() => {
    const aside = document.querySelector("aside");
    return !aside || getComputedStyle(aside).display === "none";
  });
  await page.locator('button[aria-label="menu"]').click();
  await page.waitForTimeout(700);
  const menuLinks = await page.locator('[data-state="open"] a[href="/terms"], [data-state="open"] a[href="/privacy"], [data-state="open"] a[href="/disclaimer"]').count();
  console.log("mobile: sidebar hidden:", sidebarHidden ? "✓" : "✗", "| menu legal links:", menuLinks === 3 ? "✓" : menuLinks);
  await page.screenshot({ path: "/tmp/qa/72-mobile-menu.png" });
  await page.close();
}

await browser.close();
console.log("console errors:", errors.length ? errors : "none");
console.log("DONE");
