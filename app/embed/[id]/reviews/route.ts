import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Iframe-target reviews widget: server-rendered receipt cards for one
 * project + a visible attribution backlink (the embed growth loop).
 * Every card hyperlinks its public receipt page (/receipts/pump|choke/:rid)
 * — dofollow, that's the flywheel. Paginates via ?page=N&per=M (legacy
 * ?limit= still honored); prev/next links preserve ?per=. Served as HTML;
 * safe to iframe anywhere.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const perRaw = Number(url.searchParams.get("per") ?? url.searchParams.get("limit") ?? 6);
  const per = Math.min(12, Math.max(1, perRaw || 6));
  const want = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);

  let name = id;
  let rows: Awaited<ReturnType<typeof store.projectHistory>>["rows"] = [];
  let page = want;
  let pages = 1;
  try {
    await store.ensureInit();
    const board = await store.listProjects();
    const p = board.find((x) => x.id === id);
    if (!p) return new Response("not found", { status: 404 });
    name = p.name;
    const hist = await store.projectHistory(id, want, per).catch(() => null);
    rows = hist?.rows ?? [];
    pages = Math.max(1, hist?.pages ?? 1);
    // The RPC offsets past the end instead of clamping — re-fetch the last real page.
    page = Math.min(want, pages);
    if (page !== want) {
      const fixed = await store.projectHistory(id, page, per).catch(() => null);
      rows = fixed?.rows ?? [];
    }
  } catch {
    /* fail open below */
  }

  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const ago = (ts: number) => {
    const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return `${s}s ago`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.round(h / 24)}d ago`;
  };
  const pageHref = (n: number) => `?page=${n}&per=${per}`;

  const cards = rows
    .map((r) => {
      const isPump = r.kind === "vote";
      const who = r.twHandle
        ? `@${esc(r.twHandle)}`
        : esc(r.handle || r.donor || "anon");
      const href = r.rid ? `${SITE_URL}/receipts/${isPump ? "pump" : "choke"}/${r.rid}` : null;
      const msg = r.msg || (isPump ? "money talks." : "hands were thrown.");
      const meta = isPump
        ? `pumped $${(r.amountCents / 100).toLocaleString("en-US")}`
        : "choked it";
      const inner = `
  <blockquote>&ldquo;${esc(msg)}&rdquo;</blockquote>
  <figcaption>
    <span class="who">${who}</span>
    <span class="meta">${meta} &middot; ${ago(r.ts)}</span>
  </figcaption>`;
      return href
        ? `\n  <a class="card ${isPump ? "pump" : "choke"}" href="${href}" target="_blank" rel="noopener" title="view receipt">${inner}\n  </a>`
        : `\n  <figure class="card ${isPump ? "pump" : "choke"}">${inner}\n  </figure>`;
    })
    .join("");

  const pager =
    pages > 1
      ? `
<nav class="pager">
  ${
    page > 1
      ? `<a href="${pageHref(page - 1)}" rel="prev">&larr; newer</a>`
      : `<span class="dim">&larr; newer</span>`
  }
  <span class="pos">${page} / ${pages}</span>
  ${
    page < pages
      ? `<a href="${pageHref(page + 1)}" rel="next">older &rarr;</a>`
      : `<span class="dim">older &rarr;</span>`
  }
</nav>`
      : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(name)} receipts on OUTCHOKE.LOL</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; margin: 0; }
  body {
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #0a0a0f; color: #f4f4f5;
    padding: 14px; display: grid; gap: 10px;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  }
  .card { border: 2px solid #26262e; border-radius: 14px; padding: 12px;
          display: flex; flex-direction: column; gap: 8px;
          text-decoration: none; color: inherit;
          transition: transform .12s ease, border-color .12s ease; }
  a.card:hover { transform: translateY(-2px); }
  a.card.pump:hover { border-color: rgba(132,204,22,.7); }
  a.card.choke:hover { border-color: rgba(248,113,113,.65); }
  .card.pump { border-color: rgba(132,204,22,.35); background: rgba(132,204,22,.06); }
  .card.choke { border-color: rgba(248,113,113,.3); background: rgba(248,113,113,.05); }
  blockquote { font-size: 13px; font-weight: 700; line-height: 1.35; flex: 1; }
  figcaption { display: flex; flex-direction: column; gap: 2px; }
  .who { font-size: 11px; font-weight: 900; }
  .who a { color: inherit; text-decoration: none; }
  .meta { font-size: 9px; font-weight: 800; letter-spacing: .08em;
          text-transform: uppercase; color: #9b9ba4; }
  .pager { grid-column: 1 / -1; display: flex; justify-content: center;
           align-items: center; gap: 16px; padding-top: 2px;
           font-size: 11px; font-weight: 900; letter-spacing: .08em;
           text-transform: uppercase; }
  .pager a { color: #84cc22; text-decoration: none; }
  .pager a:hover { text-decoration: underline; }
  .pager .pos { color: #9b9ba4; font-weight: 800; letter-spacing: .12em; }
  .pager .dim { color: #3d3d46; }
  .brand { grid-column: 1 / -1; text-align: center; padding-top: 2px; }
  .brand a { font-size: 10px; font-weight: 900; letter-spacing: .18em;
             text-transform: uppercase; color: #84cc22; text-decoration: none; }
</style>
</head>
<body>
${cards || '<p style="grid-column:1/-1;text-align:center;font-size:12px;color:#9b9ba4">no receipts yet — be the first</p>'}
${pager}
<p class="brand"><a href="${SITE_URL}/product/${encodeURIComponent(id)}/details" target="_blank" rel="noopener">live on outchoke.lol 🫳</a></p>
<script>setTimeout(function(){location.reload()},20000)</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
    },
  });
}
