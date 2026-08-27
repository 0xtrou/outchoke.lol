import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const env = Object.fromEntries(
  readFileSync("/Users/khangtran/Workspace/Cabin/outdoor.lol/.env.local", "utf8")
    .split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const secret = `${env.SUPABASE_SERVICE_ROLE_KEY}:ock-session`;
const b64u = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const body = b64u(JSON.stringify({ sub: `qafinal${String(now % 100000).padStart(5,"0")}`, handle: "QA_final", avatar: "", iat: now, exp: now + 3600 }));
const token = `${body}.${b64u(createHmac("sha256", secret).update(body).digest())}`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("outchoke-terms-accepted", "2026-08-27"));
await ctx.addCookies([{ name: "ock_session", value: encodeURIComponent(token), domain: "localhost", path: "/" }]);
const page = await ctx.newPage();

// dropdown label
await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
const chip = page.locator('nav[aria-label="primary"] button[aria-haspopup="menu"]');
await chip.click();
console.log("menu label Console:", await page.locator('[role="menu"]').getByText("Console", { exact: true }).count() > 0);
// balance chip next to handle
console.log("balance chip present:", await chip.locator('span[title="ur power balance"]').count() > 0);

await page.locator('[role="menu"]').getByText("Console", { exact: true }).click();
await page.waitForURL("**/console");
// claim formal offer
await page.getByRole("button", { name: /activate 25/i }).click();
await page.waitForResponse((r) => r.url().includes("/api/power/ledger"));
await page.waitForTimeout(400);
console.log("formal copy check:", await page.getByText("Available balance", { exact: false }).count() > 0,
            "| promo credit row:", await page.locator('[data-testid="ledger"]').getByText("Promotional credit").count() > 0);
console.log("statement button gone:", await page.getByText("full statement pdf", { exact: false }).count() === 0);

// receipt html page
const recLink = page.locator('[data-testid="ledger"] a[href^="/console/receipt/"]').first();
console.log("receipt link:", await recLink.isVisible());
const [docPage] = await Promise.all([
  ctx.waitForEvent("page"),
  recLink.click(),
]);
await docPage.waitForURL("**/console/receipt/**");
await docPage.waitForLoadState("networkidle");
console.log("doc title:", await docPage.getByText("Receipt of Transfer", { exact: false }).first().isVisible());
console.log("letterhead:", await docPage.getByText("OUTCHOKE.LOL", { exact: true }).count() > 0,
            "| print btn:", await docPage.getByText("Print / Save as PDF", { exact: false }).count() > 0);
await docPage.screenshot({ path: "/tmp/ock-shots/html-receipt.png" });

// polar-link negative paths
const rid = new URL(docPage.url()).pathname.split("/").pop();
const anon = await browser.newPage();
console.log("anon polar-link redirect:", (await anon.request.get(`http://localhost:3000/api/u/polar-link/${rid}`, { maxRedirects: 0 })).status());
const g = await docPage.request.get(`http://localhost:3000/api/u/polar-link/${rid}`, { maxRedirects: 0 });
console.log("authed non-paid polar-link:", g.status());

// robots
const robotsTxt = await (await ctx.request.get("http://localhost:3000/robots.txt")).text();
console.log("robots /console banned:", robotsTxt.includes("Disallow: /console"));

// old endpoints dead
for (const u of [`/api/u/statement`, `/api/u/receipt/${rid}/pdf`]) {
  console.log(u, "->", (await docPage.request.get(`http://localhost:3000${u}`)).status());
}
await browser.close();
