import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Iframe-target reviews widget styled like a SaaS product-review wall:
 * header with project identity + verified-receipt count, star-rated cards,
 * verified pills and whole-card links to /receipts/pump|choke/:rid.
 * Card links ship rel="nofollow sponsored" ON PURPOSE — receipts embed on
 * third-party pages and we never promise followed juice for user actions;
 * the footer "live on outchoke.lol" credit stays followable (plain branding).
 * Paginates via ?page=N&per=M (legacy ?limit= honored); prev/next preserve
 * ?per=. Safe to iframe anywhere.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const perRaw = Number(url.searchParams.get("per") ?? url.searchParams.get("limit") ?? 6);
  const per = Math.min(12, Math.max(1, perRaw || 6));
  const want = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const light = url.searchParams.get("theme") === "light";

  let name = id;
  let rank = 0;
  let rows: Awaited<ReturnType<typeof store.projectHistory>>["rows"] = [];
  let page = want;
  let pages = 1;
  let total = 0;
  try {
    await store.ensureInit();
    const board = await store.listProjects();
    const p = board.find((x) => x.id === id);
    if (!p) return new Response("not found", { status: 404 });
    name = p.name;
    rank = p.rank ?? 0;
    const hist = await store.projectHistory(id, want, per).catch(() => null);
    rows = hist?.rows ?? [];
    pages = Math.max(1, hist?.pages ?? 1);
    total = Math.max(0, hist?.total ?? 0);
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
  // pagination must not silently drop the chosen theme
  const pageHref = (n: number) => `?page=${n}&per=${per}${light ? "&theme=light" : ""}`;

  // Header mark = the project's real logo via /api/logo/[id] (s2 → DuckDuckGo
  // → favicon.ico → brand-tile fallback, never 404s). Ring keeps the
  // rank-badge tile identity (gold/silver/bronze podium, lime otherwise);
  // 0x73 = 45% alpha, matching the badge tile stroke.
  const MARKS = light
    ? ["#d9770673", "#64748b73", "#b4530973"]
    : ["#fbbf2473", "#cbd5e173", "#f59e4273"];
  const markBorder =
    rank >= 1 && rank <= 3 ? MARKS[rank - 1] : light ? "#65a30d73" : "#ccff0073";
  const markHtml = `<img class="mark" src="${SITE_URL}/api/logo/${encodeURIComponent(id)}" alt="${esc(name)} logo">`;

  // Real user rating only — unrated receipts render no stars at all.
  const starPath =
    '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>';
  const stars = (rating?: number) => {
    const n = Math.round(Number(rating ?? 0));
    if (n < 1 || n > 5) return "";
    let out = `<span class="stars" aria-label="rated ${n} out of 5">`;
    for (let i = 1; i <= 5; i++)
      out += `<span class="st ${i <= n ? "on" : "off"}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${starPath}</svg></span>`;
    return out + "</span>";
  };

  const cards = rows
    .map((r, i) => {
      const isPump = r.kind === "vote";
      // show-gated label off the projection — @handle, anon# tag or legacy
      // nick; masked emails never reach this template
      const rawWho = r.who || "anon";
      const who = esc(rawWho);
      const initial = esc(rawWho.replace(/^@/, "").charAt(0).toUpperCase() || "?");
      const href = r.rid ? `${SITE_URL}/receipts/${isPump ? "pump" : "choke"}/${r.rid}` : null;
      const msg = r.msg || (isPump ? "pump. choke. cope." : "hands were thrown.");
      const pill = isPump
        ? "verified pump"
        : "verified choke";
      const inner = `
    <div class="head">
      <span class="ava ${isPump ? "pump" : "choke"}">${initial}</span>
      <span class="idc">
        <span class="who">${who}</span>
        <span class="when">${ago(r.ts)}</span>
      </span>
      ${stars(r.rating)}
    </div>
    <blockquote>&ldquo;${esc(msg)}&rdquo;</blockquote>
    <div class="foot">
      <span class="pill ${isPump ? "pump" : "choke"}"><svg class="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg> ${pill}</span>
      ${href ? '<span class="more">read receipt ↗</span>' : ""}
    </div>`;
      return href
        ? `\n    <a class="card" data-kind="${isPump ? "pump" : "choke"}" style="--d:${i * 40}ms" href="${href}" target="_blank" rel="noopener nofollow sponsored" title="view receipt">${inner}\n    </a>`
        : `\n    <figure class="card" data-kind="${isPump ? "pump" : "choke"}" style="--d:${i * 40}ms">${inner}\n    </figure>`;
    })
    .join("");

  const pager =
    pages > 1
      ? `
<nav class="pager">
  ${
    page > 1
      ? `<a class="btn" href="${pageHref(page - 1)}" rel="prev">&larr; newer</a>`
      : `<span class="btn off">&larr; newer</span>`
  }
  <span class="pos">page ${page} of ${pages}</span>
  ${
    page < pages
      ? `<a class="btn" href="${pageHref(page + 1)}" rel="next">older &rarr;</a>`
      : `<span class="btn off">older &rarr;</span>`
  }
</nav>`
      : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(name)} reviews on OUTCHOKE.LOL</title>
<style>
  :root {
    color-scheme: ${light ? "light" : "dark"};
    --lime:${light ? "#4d7c0f" : "#ccff00"};
    --limeBright:${light ? "#65a30d" : "#ccff00"};
    --pink:#ff2e78;
    --ink:${light ? "#fafafa" : "#0b0b10"};
    --card:${light ? "#ffffff" : "#13131a"};
    --cardTop:${light ? "#ffffff" : "#15151d"};
    --line:${light ? "#e4e4ea" : "#23232e"};
    --mut:${light ? "#71717a" : "#9b9ba6"};
    --text:${light ? "#17171c" : "#f4f4f5"};
    --quote:${light ? "#27272a" : "#e4e4ea"};
    --starOff:${light ? "#d4d4da" : "#33333d"};
    --btnBg:${light ? "#f4f4f5" : "#17171f"};
    --btnText:${light ? "#3f3f46" : "#e4e4ea"};
    --pageGlow:${light ? "transparent" : "rgba(204,255,0,.07)"};
    --cardShadow:${light ? "none" : "inset 0 1px 0 rgba(255,255,255,.03), 0 8px 24px rgba(0,0,0,.35)"};
    --hoverRing:${light ? "none" : "0 12px 32px rgba(0,0,0,.5), 0 0 0 1px rgba(204,255,0,.18)"};
  }
  * { box-sizing: border-box; margin: 0; }
  body {
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    background:
      radial-gradient(600px 200px at 50% -80px, var(--pageGlow), transparent 70%),
      var(--ink);
    color: var(--text); padding: 18px;
  }
  .top { display:flex; align-items:center; justify-content:space-between; gap:12px;
         padding: 2px 2px 14px; border-bottom: 1px solid var(--line); margin-bottom: 14px; }
  .brand { display:flex; align-items:center; gap:10px; min-width:0; }
  .mark { width:34px; height:34px; flex:none; object-fit:contain; padding:2px;
          border-radius:9px; border:1px solid ${markBorder}; background:transparent; }
  .t1 { font-size:14px; font-weight:900; letter-spacing:-.01em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .t2 { font-size:10px; font-weight:800; letter-spacing:.14em; text-transform:uppercase; color:var(--mut); margin-top:2px; }
  .t2 .ilogo { height:12px; width:12px; object-fit:contain; vertical-align:-2px; border-radius:3px; }
  .count { flex:none; font-size:11px; font-weight:900; letter-spacing:.04em; color:${light ? "#3f6212" : "#d9f99d"};
           background:rgba(132,204,22,${light ? ".10" : ".08"}); border:1px solid ${light ? "rgba(101,163,13,.35)" : "rgba(204,255,0,.28)"}; padding:6px 12px; border-radius:999px; white-space:nowrap; }
  .grid { display:grid; gap:12px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .card { display:flex; flex-direction:column; gap:10px; text-decoration:none; color:inherit;
          background:linear-gradient(180deg,var(--cardTop) 0%,var(--card) 100%);
          border:1px solid var(--line); border-radius:16px; padding:16px;
          box-shadow:var(--cardShadow);
          opacity:0; transform:translateY(6px); animation:in .45s ease forwards; animation-delay:var(--d,0ms); }
  @keyframes in { to { opacity:1; transform:none; } }
  a.card { transition: transform .15s ease, border-color .15s ease, box-shadow .15s ease; }
  a.card:hover { transform: translateY(-3px); border-color: var(--limeBright);
                 box-shadow: var(--hoverRing); }
  .head { display:flex; align-items:center; gap:10px; }
  .ava { width:36px; height:36px; flex:none; display:flex; align-items:center; justify-content:center;
         border-radius:999px; font-size:14px; font-weight:900; color:#0b0b10; }
  .ava.pump { background:linear-gradient(135deg,${light ? "#bef264,#65a30d" : "#e8ff6a,#84cc16"}); }
  .ava.choke { background:linear-gradient(135deg,${light ? "#f9a8d4,#db2777" : "#ff7eb3,var(--pink)"}); }
  .idc { min-width:0; flex:1; display:flex; flex-direction:column; gap:1px; }
  .who { font-size:13px; font-weight:900; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .when { font-size:10px; font-weight:700; color:var(--mut); }
  .stars { display:flex; gap:1px; font-size:12px; line-height:1; flex:none; }
  .st { display:inline-flex; } .st svg { width:11px; height:11px; }
  .st.on { color:${light ? "#b45309" : "#fbbf24"}; } .st.off { color:var(--starOff); }
  blockquote { font-size:13.5px; font-weight:600; line-height:1.5; color:var(--quote); flex:1; }
  .foot { display:flex; align-items:center; justify-content:space-between; gap:8px; }
  .pill { display:inline-flex; align-items:center; gap:5px; font-size:9.5px; font-weight:900;
          letter-spacing:.09em; text-transform:uppercase; padding:5px 9px; border-radius:999px; }
  .pill svg.ck { width:10px; height:10px; }
  .pill.pump { color:${light ? "#3f6212" : "#d9f99d"}; background:rgba(132,204,22,${light ? ".10" : ".07"}); border:1px solid ${light ? "rgba(101,163,13,.35)" : "rgba(204,255,0,.25)"}; }
  .pill.choke { color:${light ? "#be185d" : "#ffb1cd"}; background:rgba(255,46,120,${light ? ".06" : ".08"}); border:1px solid rgba(255,46,120,${light ? ".30" : ".3"}); }
  .more { font-size:10px; font-weight:900; letter-spacing:.06em; text-transform:uppercase; color:var(--mut); }
  a.card:hover .more { color:var(--lime); }
  .pager { display:flex; align-items:center; justify-content:center; gap:12px; padding:16px 0 2px; }
  .btn { font-size:11px; font-weight:900; letter-spacing:.05em; text-transform:uppercase; color:var(--btnText);
         text-decoration:none; background:var(--btnBg); border:1px solid var(--line); border-radius:999px; padding:8px 14px; }
  a.btn:hover { border-color:var(--limeBright); color:var(--lime); }
  .btn.off { opacity:.32; }
  .pos { font-size:11px; font-weight:800; letter-spacing:.1em; text-transform:uppercase; color:var(--mut); }
  .brandfoot { text-align:center; padding-top:10px; }
  .brandfoot a { font-size:10px; font-weight:900; letter-spacing:.18em; text-transform:uppercase;
                 color:var(--lime); text-decoration:none; opacity:.85; }
  .empty { text-align:center; font-size:13px; color:var(--mut); padding:48px 0; }
</style>
</head>
<body>
<header class="top">
  <div class="brand">
    ${markHtml}
    <span>
      <div class="t1">${esc(name)}</div>
      <div class="t2">verified receipts · on <img class="ilogo" src="${SITE_URL}/api/logo/outchoke.lol" alt="" loading="lazy"> outchoke.lol</div>
    </span>
  </div>
  ${total > 0 ? `<span class="count">${total.toLocaleString("en-US")} receipts</span>` : ""}
</header>
${cards ? `<div class="grid">${cards}
</div>` : `<p class="empty">no receipts yet — be the first</p>`}
${pager}
<p class="brandfoot"><a href="${SITE_URL}/product/${encodeURIComponent(id)}/details" target="_blank" rel="noopener">live on outchoke.lol</a></p>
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
