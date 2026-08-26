import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Iframe-target reviews widget: server-rendered receipt cards for one
 * project + a visible attribution backlink (the embed growth loop).
 * Served as HTML; safe to iframe anywhere.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const limit = Math.min(12, Math.max(1, Number(url.searchParams.get("limit") ?? 6)));

  let rows: Awaited<ReturnType<typeof store.projectHistory>>["rows"] = [];
  let name = id;
  try {
    await store.ensureInit();
    const board = await store.listProjects();
    const p = board.find((x) => x.id === id);
    if (!p) return new Response("not found", { status: 404 });
    name = p.name;
    const hist = await store.projectHistory(id, 1, limit).catch(() => null);
    rows = hist?.rows ?? [];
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
      return `
      <figure class="card ${isPump ? "pump" : "choke"}">
        <blockquote>&ldquo;${esc(msg)}&rdquo;</blockquote>
        <figcaption>
          <span class="who">${href ? `<a href="${href}" target="_blank" rel="noopener">${who}</a>` : who}</span>
          <span class="meta">${meta} &middot; ${ago(r.ts)}</span>
        </figcaption>
      </figure>`;
    })
    .join("");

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
          display: flex; flex-direction: column; gap: 8px; }
  .card.pump { border-color: rgba(132,204,22,.35); background: rgba(132,204,22,.06); }
  .card.choke { border-color: rgba(248,113,113,.3); background: rgba(248,113,113,.05); }
  blockquote { font-size: 13px; font-weight: 700; line-height: 1.35; flex: 1; }
  figcaption { display: flex; flex-direction: column; gap: 2px; }
  .who { font-size: 11px; font-weight: 900; }
  .who a { color: inherit; text-decoration: none; }
  .meta { font-size: 9px; font-weight: 800; letter-spacing: .08em;
          text-transform: uppercase; color: #9b9ba4; }
  .brand { grid-column: 1 / -1; text-align: center; padding-top: 2px; }
  .brand a { font-size: 10px; font-weight: 900; letter-spacing: .18em;
             text-transform: uppercase; color: #84cc22; text-decoration: none; }
</style>
</head>
<body>
${cards || '<p style="grid-column:1/-1;text-align:center;font-size:12px;color:#9b9ba4">no receipts yet — be the first</p>'}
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
