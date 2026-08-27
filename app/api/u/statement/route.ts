import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { fmtInt, toPower } from "@/lib/power";
import { buildPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_ROWS = 500;

/** Downloadable power statement — plain-text PDF, own-ledger only, session-
 *  scoped. Not an invoice: top-ups are paid via polar (their receipt email
 *  carries the payment proof); this documents credits + spends. */
export async function GET(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  if (!(await rateLimit("statement", clientIp(req), 6, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  try {
    const rows: Awaited<ReturnType<typeof store.powerLedger>>["rows"] = [];
    let total = 0;
    for (let page = 1; rows.length < MAX_ROWS; page++) {
      const res = await store.powerLedger(session.sub, page, 100);
      total = res.total;
      rows.push(...res.rows);
      if (res.rows.length === 0 || rows.length >= total) break;
    }

    let credited = 0;
    let spent = 0;
    for (const r of rows) {
      const p = toPower(r.powerStored);
      if (r.flow === "in") credited += p;
      else spent += p;
    }
    const wallet = await store.powerWallet(session.sub);

    const day = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
    const pdf = buildPdf({
      title: "ACCOUNT STATEMENT — POWER",
      sublines: [
        `account: @${session.handle}`,
        `generated: ${day}`,
        `total power: ${fmtInt(toPower(wallet.power))}`,
        "",
        "top-ups are paid through polar; the polar email is the payment receipt.",
        "credits are non-refundable and hold no cash value.",
        "",
      ],
      columns: [
        { label: "date", x: 40 },
        { label: "type", x: 140 },
        { label: "receipt", x: 330 },
        { label: "power", x: 470 },
      ],
      rows: rows.map((r) => [
        new Date(r.ts).toISOString().slice(0, 16).replace("T", " "),
        kindLabel(r),
        r.rid ? String(r.rid) : "-",
        `${r.flow === "in" ? "+" : "-"}${fmtInt(toPower(r.powerStored))}`,
      ]),
      footerLines: [
        rows.length > 0
          ? `Credited ${fmtInt(credited)} PWR · spent ${fmtInt(spent)} PWR${rows.length < total ? ` · showing newest ${rows.length} of ${fmtInt(total)}` : ""}`
          : "No account activity recorded.",
      ],
    });

    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="outchoke-power-statement.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[statement]", err);
    return Response.json({ error: "statement failed" }, { status: 500 });
  }
}

function kindLabel(r: { kind: string; projectId: string }): string {
  if (r.kind === "pack") return "power top-up";
  if (r.kind === "grant") return "welcome claim";
  if (r.kind === "vote") return `pump — ${r.projectId}`;
  return r.kind;
}
