import { chromium } from "playwright";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const p = await ctx.newPage();
await p.goto("https://outchoke.vercel.app/p/outchoke.lol", { waitUntil: "networkidle" });
await p.waitForTimeout(4000);
const txt = (await p.locator('nav[aria-label="primary"]').innerText()).toLowerCase();
console.log(JSON.stringify(txt));
await b.close();
